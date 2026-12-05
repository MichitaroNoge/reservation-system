import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { eq } from "drizzle-orm";
import { getAuth, type DecodedIdToken, type UserRecord } from "firebase-admin/auth";
import { getFirebaseAdminApp } from "../../lib/auth";
import { requireAdmin } from "../../lib/auth";
import { getDatabase } from "../../lib/db/client";
import { accountDeletion, administratorInvitation, outboundSettings } from "../../lib/db/schema";
import { AdministratorInvitations, invitationHash } from "../../lib/db/administrator-invitations";
import { changeAdministrator } from "../../lib/services/administrator-service";
import { isAdministratorInvitationCurrent } from "../../lib/db/administrator-invitation-access";
import { ResendEmailClient, type SendEmailInput } from "../../lib/email/resend-email-client";
import { POST as invite, PATCH as update } from "../../app/api/admin/administrator-invitations/route";
import { POST as preview, PUT as accept } from "../../app/api/auth/administrator-invitation/route";
import { GET as administrators, PUT as change } from "../../app/api/admin/administrators/route";
import { createCalendarFixture } from "./calendar-fixture";

async function fixture() {
  const base = await createCalendarFixture(), db = await getDatabase(), auth = getAuth(getFirebaseAdminApp());
  const users = new Map<string, UserRecord>(["actor", "target", "other"].map(uid => [uid, { uid, email: `${uid}@example.test`, emailVerified: true, disabled: false, providerData: [{ providerId: "password" }], customClaims: uid === "actor" ? { admin: true } : { customerGoogleVersion: "preserve", role: "viewer" } } as unknown as UserRecord]));
  const proof = (uid = "actor", overrides: object = {}) => ({ uid, sub: uid, aud: "test", iss: "test", iat: 1, exp: 2, email: users.get(uid)?.email, email_verified: true, admin: uid === "actor", auth_time: Math.floor(Date.now() / 1000), firebase: { identities: {}, sign_in_provider: "password" }, ...overrides }) as DecodedIdToken;
  const patches = [
    mock.method(auth, "getUser", async (uid: string) => { const user = users.get(uid); if (!user) throw Object.assign(new Error("private"), { code: "auth/user-not-found" }); return user; }),
    mock.method(auth, "getUserByEmail", async (email: string) => { const user = [...users.values()].find(user => user.email === email); if (!user) throw Object.assign(new Error("private"), { code: "auth/user-not-found" }); return user; }),
    mock.method(auth, "setCustomUserClaims", async (uid: string, claims: object) => { users.set(uid, { ...users.get(uid)!, customClaims: claims } as UserRecord); }),
    mock.method(auth, "revokeRefreshTokens", async () => {}),
    mock.method(auth, "verifyIdToken", async (uid: string) => { if (!users.has(uid)) throw new Error("invalid"); return proof(uid); }),
    mock.method(auth, "listUsers", async () => ({ users: [...users.values()] })),
  ];
  let now = Date.now();
  const store = new AdministratorInvitations(db, auth, () => now);
  const close = async () => { for (const patch of patches.reverse()) patch.mock.restore(); await base.close(); };
  return { ...base, close, db, auth, users, proof, store, get grantCount() { return patches[2].mock.callCount(); }, advance(ms: number) { now += ms; } };
}
const request = (method: string, body?: object, uid = "actor", origin = "http://localhost") => new Request("http://localhost/api/admin/administrator-invitations", { method, headers: { origin, "content-type": "application/json", ...(uid ? { authorization: `Bearer ${uid}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });

test("single-use invitations bind verified password identities, preserve existing customer data, and cannot reactivate after revoke", async () => {
  const f = await fixture();
  try {
    const account = await f.repo.createAccount({ firebaseUid: "target", name: "既存のお客様", contact: "target@example.test", phone: "09000000000" });
    const issued = await f.store.issue(f.proof(), { email: " TARGET@EXAMPLE.TEST " });
    const [row] = await f.db.select().from(administratorInvitation);
    assert.equal(row.tokenHash, invitationHash(issued.token)); assert.doesNotMatch(JSON.stringify(row), new RegExp(issued.token));
    assert.equal(f.users.get("target")?.customClaims?.admin, undefined);
    assert.equal((await f.store.preview(issued.token)).email, "target@example.test"); await f.store.preview(issued.token);
    for (const proof of [f.proof("other"), f.proof("target", { email_verified: false }), f.proof("target", { auth_time: 1 }), f.proof("target", { firebase: { sign_in_provider: "custom" }, customerGoogleSub: "google" })]) await assert.rejects(f.store.accept(issued.token, proof));
    const target = f.users.get("target")!;
    for (const changed of [{ emailVerified: false }, { disabled: true }, { providerData: [] }, { email: "changed@example.test" }]) {
      f.users.set("target", { ...target, ...changed } as UserRecord);
      await assert.rejects(f.store.accept(issued.token, f.proof("target", { email: "target@example.test" })), /メール確認/);
    }
    f.users.set("target", target);
    await f.db.insert(accountDeletion).values({ firebaseUid: "target" });
    await assert.rejects(f.store.accept(issued.token, f.proof("target")), /削除中/); await f.db.delete(accountDeletion);
    assert.equal((await f.store.accept(issued.token, f.proof("target"))).accepted, true);
    await f.store.accept(issued.token, f.proof("target")); // Lost HTTP response retry, no second role grant.
    assert.equal(f.users.get("target")?.customClaims?.admin, true); assert.equal(f.users.get("target")?.customClaims?.customerGoogleVersion, "preserve");
    assert.deepEqual(await f.repo.findAccountByFirebaseUid("target"), account);
    assert.equal(f.grantCount, 1);
    // The 24-hour lifetime limits enrollment, not the administrator's subsequent access.
    await f.db.update(administratorInvitation).set({ expiresAt: new Date(Date.now() - 1000).toISOString() });
    assert.equal(await isAdministratorInvitationCurrent(f.users.get("target")!, f.db), true);
    await f.db.update(administratorInvitation).set({ expiresAt: issued.invitation.expiresAt });
    await f.store.retireForRevoke(f.proof(), "target", "target@example.test");
    await changeAdministrator(f.auth, f.proof(), { uid: "target", email: "target@example.test", action: "revoke", confirmed: true }); await f.store.completeRevoke("target");
    await assert.rejects(f.store.accept(issued.token, f.proof("target")), /無効/);
    assert.equal(f.users.get("target")?.customClaims?.admin, undefined);
  } finally { await f.close(); }
});

test("resend rotates secrets, cancellation/expiry reject old links, and current inviter authority is required", async () => {
  const f = await fixture();
  try {
    const first = await f.store.issue(f.proof(), { email: "target@example.test" });
    await assert.rejects(f.store.issue(f.proof(), { email: "target@example.test" }), /招待済み/);
    await assert.rejects(f.store.issue(f.proof(), { id: first.invitation.id, revision: 99 }), /更新/);
    await assert.rejects(f.store.issue(f.proof(), first.invitation), /60秒/);
    f.advance(60_000); const second = await f.store.issue(f.proof(), first.invitation);
    assert.notEqual(first.token, second.token); assert.equal(second.invitation.revision, 2); await assert.rejects(f.store.preview(first.token), /無効/);
    const actor = f.users.get("actor")!; f.users.set("actor", { ...actor, customClaims: {} } as UserRecord);
    await assert.rejects(f.store.accept(second.token, f.proof("target")), /管理者権限/); f.users.set("actor", actor);
    await f.store.cancel(f.proof(), second.invitation.id, second.invitation.revision);
    await assert.rejects(f.store.accept(second.token, f.proof("target")), /無効/);
    f.advance(60_000); const third = await f.store.issue(f.proof(), second.invitation); f.advance(24 * 60 * 60 * 1000);
    await assert.rejects(f.store.preview(third.token), /期限切れ/);
    assert.equal((await f.store.list()).items[0].status, "expired");
    assert.equal(f.users.get("target")?.customClaims?.admin, undefined);
  } finally { await f.close(); }
});

test("a lost Firebase grant response is recoverable; committed cancellation stays invalid across cleanup failure and retry", async () => {
  const f = await fixture();
  const grant = mock.method(f.auth, "setCustomUserClaims", async (uid: string, claims: object) => { f.users.set(uid, { ...f.users.get(uid)!, customClaims: claims } as UserRecord); throw new Error("lost Firebase response PRIVATE"); });
  let revoke: { mock: { restore: () => void } } | undefined;
  try {
    const issued = await f.store.issue(f.proof(), { email: "target@example.test" });
    await assert.rejects(f.store.accept(issued.token, f.proof("target")), /lost/);
    assert.equal((await f.store.list()).items[0].status, "accepting"); assert.equal(f.users.get("target")?.customClaims?.admin, true);
    await assert.rejects(f.store.cancel(f.proof("target"), issued.invitation.id, 1), /権限|自分自身/);
    grant.mock.restore();
    revoke = mock.method(f.auth, "revokeRefreshTokens", async () => { throw new Error("revocation temporarily unavailable"); });
    await assert.rejects(f.store.cancel(f.proof(), issued.invitation.id, 1));
    assert.equal((await f.store.list()).items[0].status, "cleanup"); assert.equal(f.users.get("target")?.customClaims?.admin, undefined);
    await assert.rejects(f.store.accept(issued.token, f.proof("target")), /無効/);
    f.advance(60_000); await assert.rejects(f.store.issue(f.proof(), issued.invitation), /登録処理中/);
    revoke.mock.restore(); revoke = undefined;
    await f.store.cancel(f.proof(), issued.invitation.id, 1); assert.equal((await f.store.list()).items[0].status, "cancelled");
    await assert.rejects(f.store.accept(issued.token, f.proof("target")), /無効/);
    // A Firebase request can complete after a timeout. A late write must not restore local admin access.
    f.users.set("target", { ...f.users.get("target")!, customClaims: { admin: true, adminInvitation: `${issued.invitation.id}:1` } } as unknown as UserRecord);
    const oldToken = mock.method(f.auth, "verifyIdToken", async () => f.proof("target", { admin: true }));
    try { await assert.rejects(requireAdmin(request("GET", undefined, "target")), /Admin permission/); }
    finally { oldToken.mock.restore(); }
    await assert.rejects(f.store.issue(f.proof("target", { admin: true }), { email: "another@example.test" }), /管理者権限/);
  } finally { revoke?.mock.restore(); grant.mock.restore(); await f.close(); }
});

test("HTTP invitation flow sends authentication mail with notifications stopped, rejects forged access, and never returns or logs invitation secrets", async () => {
  const f = await fixture(), mails: SendEmailInput[] = [], events: string[] = [];
  const info = mock.method(console, "info", (value: unknown) => events.push(String(value)));
  const mail = mock.method(ResendEmailClient.prototype, "send", async (input: SendEmailInput) => { mails.push(input); return { id: "mock-invitation" }; });
  const previousFrom = process.env.RESEND_FROM_EMAIL, previousKey = process.env.RESEND_API_KEY;
  try {
    process.env.RESEND_FROM_EMAIL = "sender@example.test"; process.env.RESEND_API_KEY = "re_mock";
    await f.db.update(outboundSettings).set({ notificationEmailsEnabled: false, googleCalendarSyncEnabled: false });
    const input = { email: "target@example.test", confirmed: true };
    for (const [uid, status] of [["", 401], ["other", 403], ["invalid", 401]] as const) assert.equal((await invite(request("POST", input, uid))).status, status);
    assert.equal((await invite(request("POST", input, "actor", "https://foreign.test"))).status, 403);
    assert.equal((await invite(request("POST", { ...input, confirmed: false }))).status, 400);
    const sent = await invite(request("POST", input)); assert.equal(sent.status, 200); const result = await sent.json(); assert.equal(result.invitation.mailStatus, "sent"); assert.equal(mails.length, 1);
    const link = mails[0].text.match(/http:\/\/localhost\/admin-invitation#token=([\w-]+)/)!; assert.ok(link); const token = link[1];
    assert.doesNotMatch(JSON.stringify(result), new RegExp(token)); assert.equal(mails[0].to, "target@example.test");
    const adminList = await administrators(request("GET")); assert.equal(adminList.status, 200); assert.doesNotMatch(await adminList.text(), /tokenHash|token_hash/);
    assert.equal((await preview(request("POST", { token }, ""))).status, 200);
    assert.equal((await preview(request("POST", { token: "invalid" }, ""))).status, 400);
    assert.equal((await preview(request("POST", { token }, "", "https://foreign.test"))).status, 403);
    assert.equal((await accept(request("PUT", { token }, ""))).status, 401);
    assert.equal((await accept(request("PUT", { token }, "other"))).status, 403);
    assert.equal((await accept(request("PUT", { token }, "target"))).status, 200);
    assert.equal((await change(request("PUT", { uid: "other", email: "other@example.test", action: "grant", confirmed: true }))).status, 400);
    assert.equal((await update(request("PATCH", { id: result.invitation.id, revision: 1, action: "cancel", confirmed: true }))).status, 409);
    assert.doesNotMatch(events.join("\n"), new RegExp(`${token}|target@example.test|token=`));
    const [flags] = await f.db.select().from(outboundSettings); assert.equal(flags.notificationEmailsEnabled, false); assert.equal(flags.googleCalendarSyncEnabled, false);
    mail.mock.restore(); const failedMail = mock.method(ResendEmailClient.prototype, "send", async () => { throw new Error("PRIVATE_PROVIDER_KEY"); });
    try { const response = await invite(request("POST", { ...input, email: "new@example.test" })); assert.equal(response.status, 200); const failed = await response.json(); assert.equal(failed.invitation.mailStatus, "failed"); assert.doesNotMatch(JSON.stringify(failed), /PRIVATE|PROVIDER/); assert.equal((await update(request("PATCH", { id: failed.invitation.id, revision: 1, action: "resend", confirmed: true }))).status, 429); }
    finally { failedMail.mock.restore(); }
    const rows = await f.db.select().from(administratorInvitation).where(eq(administratorInvitation.email, "new@example.test")); assert.equal(rows[0].mailStatus, "failed");
  } finally { process.env.RESEND_FROM_EMAIL = previousFrom ?? ""; process.env.RESEND_API_KEY = previousKey ?? ""; mail.mock.restore(); info.mock.restore(); await f.close(); }
});
