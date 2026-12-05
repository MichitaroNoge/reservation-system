import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, sql } from "drizzle-orm";
import type { DecodedIdToken } from "firebase-admin/auth";
import type { ReservationDatabase } from "../repositories/drizzle-reservation-repository";
import { getDatabase } from "./client";
import { accountDeletion, administratorInvitation as table } from "./schema";
import { assertRecentPasswordAuthentication } from "../auth";
import { hasCurrentAdminAccess, isAllowListedAdminEmail } from "../admin-access";
import { adminManagementError as fail, type AdministratorAuth } from "../services/administrator-service";
import { invitationLifetimeMs, type AdministratorInvitation } from "../administrator-invitations";
import { normalizeLoginEmail } from "../login-email";
import { isAdministratorInvitationCurrent } from "./administrator-invitation-access";

type Row = typeof table.$inferSelect;
export const invitationHash = (token: string) => createHash("sha256").update(token).digest("hex");
const claimKey = (row: Row) => `${row.id}:${row.revision}`;
function view(row: Row, now = Date.now()): AdministratorInvitation {
  const status = row.cleanupPending ? "cleanup" : row.cancelledAt ? "cancelled" : row.acceptedAt ? "accepted" : new Date(row.expiresAt).getTime() <= now ? "expired" : row.acceptingUid ? "accepting" : "pending";
  return { id: row.id, email: row.email, revision: row.revision, issuedAt: row.issuedAt, expiresAt: row.expiresAt, status, mailStatus: row.mailStatus as AdministratorInvitation["mailStatus"] };
}
export class AdministratorInvitations {
  constructor(private db: ReservationDatabase, private auth: AdministratorAuth, private now = () => Date.now()) {}
  private lock<T>(work: (db: ReservationDatabase) => Promise<T>) {
    return this.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('administrator-access', 0))`);
      return work(tx as unknown as ReservationDatabase);
    });
  }
  private async actor(uid: string, db: ReservationDatabase) {
    const user = await this.auth.getUser(uid);
    if (!hasCurrentAdminAccess(user) || !await isAdministratorInvitationCurrent(user, db)) throw fail("管理者権限を確認できません。ログインし直してください。", 403);
  }
  private async row(db: ReservationDatabase, id: string) {
    const [row] = await db.select().from(table).where(eq(table.id, id));
    if (!row) throw fail("招待が見つかりません。再読み込みしてください。", 404);
    return row;
  }
  private usable(row: Row, tokenHash?: string) {
    if (tokenHash && row.tokenHash !== tokenHash || row.cancelledAt || row.cleanupPending || this.now() >= Date.parse(row.expiresAt)) throw fail("招待リンクは期限切れ、取り消し済み、または再送により無効になりました。管理者に再招待を依頼してください。", 410);
  }
  async list(page = 1) {
    const pageSize = 20;
    const [totals] = await this.db.select({ total: count() }).from(table);
    const rows = await this.db.select().from(table).orderBy(desc(table.issuedAt), desc(table.id)).limit(pageSize).offset((page - 1) * pageSize);
    return { items: rows.map(row => view(row, this.now())), page, pageSize, total: totals.total };
  }
  async preview(token: string) {
    const [row] = await this.db.select().from(table).where(eq(table.tokenHash, invitationHash(token)));
    if (!row) throw fail("招待リンクが無効です。最新の招待メールから開いてください。", 410);
    this.usable(row);
    // Preview never consumes a link, including when email scanners visit it.
    return { email: row.email, expiresAt: row.expiresAt };
  }
  async issue(actor: DecodedIdToken, input: { email: string } | { id: string; revision: number }) {
    assertRecentPasswordAuthentication(actor);
    const token = randomBytes(32).toString("base64url"), now = this.now();
    const row = await this.lock(async db => {
      await this.actor(actor.uid, db);
      let previous: Row | undefined;
      if ("id" in input) {
        previous = await this.row(db, input.id);
        if (previous.revision !== input.revision) throw fail("他の画面で招待が更新されました。再読み込みしてください。");
      } else [previous] = await db.select().from(table).where(eq(table.email, normalizeLoginEmail(input.email)));
      const email = previous?.email ?? normalizeLoginEmail((input as { email: string }).email);
      if (previous?.cleanupPending || previous?.acceptingUid && !previous.cancelledAt && !previous.acceptedAt) throw fail("登録処理中の招待です。取り消してから再招待してください。");
      if (!("id" in input) && previous && !previous.cancelledAt && !previous.acceptedAt && Date.parse(previous.expiresAt) > now) throw fail("このアドレスは招待済みです。一覧から再送してください。");
      if (previous && now - Date.parse(previous.issuedAt) < 60_000) throw Object.assign(fail("再送は前回の送信から60秒以上あけてください。", 429), { retryAfter: Math.ceil((60_000 - now + Date.parse(previous.issuedAt)) / 1000) });
      let target;
      try { target = await this.auth.getUserByEmail(email); }
      catch (error) { if (!(error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found")) throw error; }
      if (isAllowListedAdminEmail(email) || target && hasCurrentAdminAccess(target)) throw fail("このアドレスは既に管理者です。");
      if (target?.disabled) throw fail("無効なアカウントには招待できません。");
      const values = { email, tokenHash: invitationHash(token), revision: (previous?.revision ?? 0) + 1, invitedBy: actor.uid, issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + invitationLifetimeMs).toISOString(), acceptingUid: null, acceptedAt: null, cancelledAt: null, cleanupPending: false, mailStatus: "pending" };
      const [saved] = previous ? await db.update(table).set(values).where(eq(table.id, previous.id)).returning() : await db.insert(table).values(values).returning();
      return saved;
    });
    console.info(JSON.stringify({ event: "administrator_invitation_issued", actor: actor.uid, invitation: row.id, revision: row.revision }));
    return { invitation: view(row, now), token };
  }
  async recordMail(id: string, revision: number, status: AdministratorInvitation["mailStatus"]) {
    await this.db.update(table).set({ mailStatus: status }).where(and(eq(table.id, id), eq(table.revision, revision)));
  }
  private async recipient(db: ReservationDatabase, row: Row, proof: DecodedIdToken) {
    assertRecentPasswordAuthentication(proof);
    await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`account:${proof.uid}`}, 0))`);
    const user = await this.auth.getUser(proof.uid);
    if (proof.email_verified !== true || !proof.email || normalizeLoginEmail(proof.email) !== row.email || !user.email || normalizeLoginEmail(user.email) !== row.email || !user.emailVerified || user.disabled || !user.providerData.some(p => p.providerId === "password")) throw fail("招待先のメールアドレスでメール確認・パスワード認証を完了してください。", 403);
    if ((await db.select().from(accountDeletion).where(eq(accountDeletion.firebaseUid, user.uid))).length) throw fail("削除中・削除済みのアカウントは登録できません。");
    await this.actor(row.invitedBy, db);
    return user;
  }
  async accept(token: string, proof: DecodedIdToken) {
    const hash = invitationHash(token);
    // Persist the target UID BEFORE the external claim write. A lost Firebase/DB response is recoverable.
    const staged = await this.lock(async db => {
      const [row] = await db.select().from(table).where(eq(table.tokenHash, hash));
      if (!row) throw fail("招待リンクが無効です。最新のメールから開いてください。", 410);
      this.usable(row, hash);
      const user = await this.recipient(db, row, proof);
      if (row.acceptingUid && row.acceptingUid !== user.uid) throw fail("この招待は別のアカウントで処理されています。", 409);
      if (row.acceptedAt) {
        if (!hasCurrentAdminAccess(user) || user.customClaims?.adminInvitation !== claimKey(row)) throw fail("この招待は使用済みです。管理者に再招待を依頼してください。", 410);
        return row;
      }
      if (hasCurrentAdminAccess(user) && user.customClaims?.adminInvitation !== claimKey(row)) throw fail("既に管理者権限があります。管理画面へログインしてください。");
      const [saved] = await db.update(table).set({ acceptingUid: user.uid }).where(eq(table.id, row.id)).returning();
      return saved;
    });
    return this.lock(async db => {
      const row = await this.row(db, staged.id);
      this.usable(row, hash);
      const user = await this.recipient(db, row, proof);
      if (row.acceptingUid !== user.uid) throw fail("招待の状態が変わりました。最新のメールから開き直してください。");
      if (!row.acceptedAt) {
        if (hasCurrentAdminAccess(user) && user.customClaims?.adminInvitation !== claimKey(row)) throw fail("管理者権限の状態が変わりました。画面を開き直してください。");
        await this.auth.setCustomUserClaims(user.uid, { ...user.customClaims, admin: true, adminInvitation: claimKey(row) });
        await db.update(table).set({ acceptedAt: new Date(this.now()).toISOString() }).where(eq(table.id, row.id));
      } else if (!hasCurrentAdminAccess(user) || user.customClaims?.adminInvitation !== claimKey(row)) throw fail("この招待は使用済みです。", 410);
      console.info(JSON.stringify({ event: "administrator_invitation_accepted", actor: user.uid, invitation: row.id }));
      return { accepted: true as const };
    });
  }
  async cancel(actor: DecodedIdToken, id: string, revision: number) {
    assertRecentPasswordAuthentication(actor);
    // Commit invalidation before any external cleanup. Failure never reactivates a link.
    await this.lock(async db => {
      await this.actor(actor.uid, db);
      const row = await this.row(db, id);
      if (row.revision !== revision) throw fail("他の画面で招待が更新されました。再読み込みしてください。");
      if (row.acceptingUid === actor.uid) throw fail("自分自身の権限が付く招待は取り消せません。別の管理者に依頼してください。");
      if (row.acceptedAt && !row.cancelledAt) throw fail("登録済みです。管理者一覧から権限を解除してください。");
      await db.update(table).set({ cancelledAt: row.cancelledAt ?? new Date(this.now()).toISOString(), cleanupPending: row.cleanupPending || !!row.acceptingUid }).where(eq(table.id, id));
    });
    return this.lock(async db => {
      await this.actor(actor.uid, db);
      const row = await this.row(db, id);
      if (row.revision !== revision || !row.cancelledAt) throw fail("招待の状態が変わりました。再読み込みしてください。");
      if (row.cleanupPending && row.acceptingUid) {
        await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`account:${row.acceptingUid}`}, 0))`);
        let user;
        try { user = await this.auth.getUser(row.acceptingUid); }
        catch (error) { if (!(error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found")) throw error; }
        if (user) {
          if (user.customClaims?.adminInvitation === claimKey(row)) {
            const claims = { ...user.customClaims }; delete claims.admin; if (claims.role === "admin") delete claims.role; delete claims.adminInvitation;
            await this.auth.setCustomUserClaims(user.uid, claims);
          }
          await this.auth.revokeRefreshTokens(user.uid);
        }
        await db.update(table).set({ cleanupPending: false }).where(eq(table.id, id));
      }
      console.info(JSON.stringify({ event: "administrator_invitation_cancelled", actor: actor.uid, invitation: id }));
      return view({ ...row, cleanupPending: false }, this.now());
    });
  }
  async retireForRevoke(actor: DecodedIdToken, uid: string, email: string) {
    assertRecentPasswordAuthentication(actor);
    return this.lock(async db => {
      await this.actor(actor.uid, db);
      const user = await this.auth.getUser(uid);
      if (uid === actor.uid || !user.email || normalizeLoginEmail(user.email) !== normalizeLoginEmail(email) || isAllowListedAdminEmail(user.email)) throw fail("この管理者の権限は解除できません。対象を確認してください。");
      await db.update(table).set({ cancelledAt: new Date(this.now()).toISOString(), cleanupPending: sql`${table.acceptingUid} is not null` }).where(eq(table.email, normalizeLoginEmail(email)));
    });
  }
  async completeRevoke(uid: string) {
    await this.db.update(table).set({ cleanupPending: false }).where(and(eq(table.acceptingUid, uid), sql`${table.cancelledAt} is not null`));
  }
}
export async function getAdministratorInvitations(auth: AdministratorAuth) { return new AdministratorInvitations(await getDatabase(), auth); }
