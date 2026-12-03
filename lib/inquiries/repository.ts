import "server-only";
import { notificationEmailsEnabled, notificationEmailsDisabledMessage } from "../outbound-policy";

import { availabilityDateError, inquiryMessageText } from "./availability";
import { ZodError } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { repositoryProvider } from "../db/environment";
import { getDatabase } from "../db/client";
import { account, accountDeletion, emailDelivery, inquiry, inquiryReply, reservation } from "../db/schema";
import { consumeDatabaseLimits } from "../db/abuse-limit-store";
import type { Limit } from "../abuse-limits";
import type { ReservationDatabase } from "../repositories/drizzle-reservation-repository";
import { InquiryError, inquiryDate, inquiryNumber, type Inquiry, type InquiryDetail, type InquiryQuery, type SenderSnapshot } from "./types";
export { InquiryError } from "./types";
export const conflict = () => new InquiryError("情報が更新されています。再読み込みして確認してください。");
export const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
type Row = typeof inquiry.$inferSelect;
type ReplyRow = typeof inquiryReply.$inferSelect;
export type MailTarget = {
    number: string;
    replyId?: string;
};
const mailKey = (row: Row, reply?: ReplyRow) => reply ? `inquiry-reply:${reply.id}` : `inquiry-receipt:${row.id}`;
function availabilityDetails(row: Row) {
    return row.mealDate && row.mealStartTime && row.people !== null ? { mealDate: row.mealDate, mealStartTime: row.mealStartTime, people: row.people } : null;
}
function publicRow(row: Row, reservationNumber: string | null): Inquiry {
    return { number: `INQ-${row.inquiryNumber}`, reservationNumber, name: row.name, email: row.email, category: row.category, subject: row.subject, body: row.body, availability: availabilityDetails(row), status: row.status, createdAt: row.createdAt, updatedAt: row.updatedAt, revision: row.revision, receiptEmailStatus: row.receiptEmailStatus };
}
export class InquiryRepository {
    constructor(public db: ReservationDatabase) { }
    private async assertCustomerAccess(uid: string) {
        const [deleted] = await this.db.select({ uid: accountDeletion.firebaseUid }).from(accountDeletion).where(eq(accountDeletion.firebaseUid, uid)).limit(1);
        if (deleted) throw new InquiryError("このアカウントは削除手続き中、または削除済みです。", 403);
        const [customer] = await this.db.select({ active: account.active }).from(account).where(eq(account.firebaseUid, uid)).limit(1);
        // Users may contact us before saving a customer profile.
        if (customer && !customer.active) throw new InquiryError("このアカウントは無効化されています。管理者にお問い合わせください。", 403);
    }
    private async locked<T>(key: string, work: (repo: InquiryRepository) => Promise<T>): Promise<T> {
        return this.db.transaction(async (tx) => {
            await tx.execute(sql `select pg_advisory_xact_lock(hashtextextended(${`inquiry:${key}`},0))`);
            return work(new InquiryRepository(tx as unknown as ReservationDatabase));
        });
    }
    /** Public history is sufficient for members; anonymous recipients need delivery or explicit resolution. */
    private async syncAnswerStatus(row: Row, time = new Date().toISOString()) {
        const [replies] = await this.db.select({ total: count(), unresolved: sql<number>`count(*) filter (where ${inquiryReply.emailStatus} not in ('sent', 'not_sent'))::int` }).from(inquiryReply).where(eq(inquiryReply.inquiryId, row.id));
        const status = replies.total > 0 && (row.firebaseUid !== null || replies.unresolved === 0) ? "answered" : "unhandled";
        await this.db.update(inquiry).set({ status, revision: row.revision + 1, updatedAt: time }).where(eq(inquiry.id, row.id));
    }
    async ownedReservation(code: string, uid: string) {
        await this.assertCustomerAccess(uid);
        if (!/^RSV-[0-9]{1,25}$/.test(code))
            throw new InquiryError("予約が見つかりません。", 404);
        const [row] = await this.db.select({ id: reservation.id, number: reservation.reservationCode }).from(reservation).innerJoin(account, eq(account.id, reservation.accountId)).where(and(eq(reservation.reservationCode, code), eq(account.firebaseUid, uid), eq(account.active, true)));
        if (!row)
            throw new InquiryError("この予約へのアクセス権限がありません。", 403);
        return row;
    }
    async reservationHistory(code: string, query: InquiryQuery, uid?: string) {
        if (!/^RSV-[0-9]{1,25}$/.test(code)) throw new InquiryError("予約が見つかりません。", 404);
        const booking = uid === undefined
            ? (await this.db.select({ id: reservation.id }).from(reservation).where(eq(reservation.reservationCode, code)))[0]
            : await this.ownedReservation(code, uid);
        if (!booking) throw new InquiryError("予約が見つかりません。", 404);
        return this.list(query, uid, booking.id);
    }
    async reservationInquiryCounts(uid: string, codes: string[]) {
        if (!codes.length) return {};
        const rows = await this.db.select({ code: reservation.reservationCode, total: count() }).from(inquiry)
            .innerJoin(reservation, eq(reservation.id, inquiry.reservationId))
            .innerJoin(account, eq(account.id, reservation.accountId))
            .where(and(eq(account.firebaseUid, uid), eq(account.active, true), eq(inquiry.firebaseUid, uid), inArray(reservation.reservationCode, codes)))
            .groupBy(reservation.reservationCode);
        const totals = new Map(rows.map(row => [row.code, row.total]));
        return Object.fromEntries(codes.map(code => [code, totals.get(code) ?? 0]));
    }
    async row(number: string, uid?: string) {
        if (uid !== undefined) await this.assertCustomerAccess(uid);
        const [result] = await this.db.select({ row: inquiry, reservationNumber: reservation.reservationCode }).from(inquiry).leftJoin(reservation, eq(reservation.id, inquiry.reservationId)).where(and(eq(inquiry.inquiryNumber, inquiryNumber(number)), uid === undefined ? undefined : eq(inquiry.firebaseUid, uid)));
        if (!result)
            throw new InquiryError("問い合わせが見つかりません。", 404);
        return result;
    }
    async detail(number: string, uid?: string): Promise<InquiryDetail> {
        const { row, reservationNumber } = await this.row(number, uid);
        // Replies are saved only on explicit submission; email delivery does not control history visibility.
        const replies = await this.db.select().from(inquiryReply).where(eq(inquiryReply.inquiryId, row.id)).orderBy(inquiryReply.createdAt, inquiryReply.id);
        return { inquiry: publicRow(row, reservationNumber), replies: replies.map(r => ({ id: r.id, subject: r.subject, body: r.body, emailStatus: r.emailStatus, sentAt: r.sentAt, createdAt: r.createdAt, ...(uid === undefined ? { adminLabel: r.adminLabel, lastError: r.lastError, resolution: r.resolution } : {}) })) };
    }
    async list(query: InquiryQuery, uid?: string, reservationId?: string) {
        if (uid !== undefined) await this.assertCustomerAccess(uid);
        const escaped = query.keyword.replace(/[\\%_]/g, "\\$&");
        const where = and(reservationId === undefined ? undefined : eq(inquiry.reservationId, reservationId), uid === undefined ? undefined : eq(inquiry.firebaseUid, uid), query.status ? eq(inquiry.status, query.status) : undefined, query.category ? eq(inquiry.category, query.category) : undefined, escaped ? or(ilike(inquiry.subject, `%${escaped}%`), ilike(inquiry.name, `%${escaped}%`), ilike(inquiry.email, `%${escaped}%`), sql `('INQ-' || ${inquiry.inquiryNumber}::text) ilike ${`%${escaped}%`}`) : undefined);
        const rows = await this.db.select({ row: inquiry, reservationNumber: reservation.reservationCode }).from(inquiry).leftJoin(reservation, eq(inquiry.reservationId, reservation.id)).where(where).orderBy(desc(inquiry.createdAt), desc(inquiry.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
        const [total] = await this.db.select({ count: count() }).from(inquiry).where(where);
        return { inquiries: rows.map(r => publicRow(r.row, r.reservationNumber)), total: total.count, page: query.page, pageSize: query.pageSize };
    }
    async create(input: {
        name: string;
        email: string;
        category: Row["category"];
        mealDate?: string; mealStartTime?: string; people?: number;
        subject: string;
        body: string;
        requestKey: string;
    }, actor: string, uid: string | null, reservationId: string | null, limits: Limit[]) {
        const requestHash = hash({ input, actor, reservationId });
        return this.locked(`request:${input.requestKey}`, async (repo) => {
            if (uid !== null) {
                // Serialize with account deactivation/reactivation/deletion, including idempotent replays.
                await repo.db.execute(sql `select pg_advisory_xact_lock(hashtextextended(${`account:${uid}`},0))`);
                await repo.assertCustomerAccess(uid);
            }
            const [existing] = await repo.db.select().from(inquiry).where(eq(inquiry.requestKey, input.requestKey));
            if (existing) {
                if (existing.requestHash !== requestHash)
                    throw new InquiryError("同じ送信識別子で内容を変更できません。", 409);
                return `INQ-${existing.inquiryNumber}`;
            }
            const dateError = input.category === "availability" ? availabilityDateError(input.mealDate) : undefined;
            if (dateError) throw new ZodError([{ code: "custom", path: ["mealDate"], message: dateError }]);
            await consumeDatabaseLimits(repo.db, limits);
            const emailsEnabled = await notificationEmailsEnabled(repo.db);
            const [row] = await repo.db.insert(inquiry).values({ ...input, requestHash, firebaseUid: uid, reservationId, receiptEmailStatus: emailsEnabled ? "pending" : "not_sent" }).returning();
            const { reservationNumber } = await repo.row(`INQ-${row.inquiryNumber}`);
            const body = [`お問い合わせを受け付けました。`, `問い合わせ番号: INQ-${row.inquiryNumber}`, `受付日時: ${inquiryDate(row.createdAt)}`, reservationNumber ? `予約番号: ${reservationNumber}` : "", `件名: ${row.subject}`, "", inquiryMessageText({ ...row, availability: availabilityDetails(row) })].filter(v => v !== "").join("\n");
            await repo.db.insert(emailDelivery).values({ deliveryKey: mailKey(row), templateKey: "inquiry_receipt", recipient: row.email, subject: `[INQ-${row.inquiryNumber}] お問い合わせ受付`, body, status: emailsEnabled ? "pending" : "failed", lastError: emailsEnabled ? null : notificationEmailsDisabledMessage });
            if (emailsEnabled) await (await import("../mail-dispatch")).enqueueMail(repo.db, { kind: "inquiry", number: `INQ-${row.inquiryNumber}` });
            return `INQ-${row.inquiryNumber}`;
        });
    }
    async prepareReply(number: string, input: {
        subject: string;
        body: string;
        requestKey: string;
        revision: number;
    }, adminUid: string, adminLabel: string | null) {
        return this.locked(number, async (repo) => {
            const { row, reservationNumber } = await repo.row(number);
            const requestHash = hash({ subject: input.subject, body: input.body, adminUid, number });
            const [existing] = await repo.db.select().from(inquiryReply).where(eq(inquiryReply.requestKey, input.requestKey));
            if (existing) {
                if (existing.requestHash !== requestHash || existing.inquiryId !== row.id)
                    throw new InquiryError("同じ送信識別子で内容を変更できません。");
                return existing.id;
            }
            if (row.revision !== input.revision)
                throw conflict();
            const emailsEnabled = await notificationEmailsEnabled(repo.db);
            const pending = await repo.db.select({ id: inquiryReply.id }).from(inquiryReply).where(and(eq(inquiryReply.inquiryId, row.id), sql `${inquiryReply.emailStatus} not in ('sent', 'not_sent')`)).limit(1);
            if (emailsEnabled && pending.length)
                throw new InquiryError("未送信の回答があります。回答履歴から同じ回答を再試行してください。");
            const [reply] = await repo.db.insert(inquiryReply).values({ inquiryId: row.id, adminFirebaseUid: adminUid, adminLabel, subject: input.subject, body: input.body, requestKey: input.requestKey, requestHash, emailStatus: emailsEnabled ? "pending" : "not_sent", lastError: emailsEnabled ? null : notificationEmailsDisabledMessage }).returning();
            const body = [`問い合わせ番号: ${number}`, reservationNumber ? `予約番号: ${reservationNumber}` : "", ...(availabilityDetails(row) ? ["", "【お問い合わせの内容】", inquiryMessageText({ ...row, availability: availabilityDetails(row) }), "", "【回答】"] : []), "", reply.body].join("\n");
            await repo.db.insert(emailDelivery).values({ deliveryKey: mailKey(row, reply), templateKey: "inquiry_reply", recipient: row.email, subject: reply.subject, body, status: emailsEnabled ? "pending" : "failed", lastError: emailsEnabled ? null : notificationEmailsDisabledMessage });
            await repo.syncAnswerStatus(row);
            if (emailsEnabled) await (await import("../mail-dispatch")).enqueueMail(repo.db, { kind: "inquiry", number, replyId: reply.id });
            return reply.id;
        });
    }
    /** An explicit provider-history check closes an ambiguous delivery without sending again. */
    async resolveReplyMail(number: string, replyId: string, outcome: "sent" | "not_sent", revision: number, adminUid: string, now = Date.now()) {
        return this.locked(number, async repo => {
            const { row } = await repo.row(number);
            const [reply] = await repo.db.select().from(inquiryReply).where(and(eq(inquiryReply.id, replyId), eq(inquiryReply.inquiryId, row.id)));
            if (!reply) throw new InquiryError("回答が見つかりません。", 404);
            // Repeated confirmation is a no-op even after its response was lost.
            if (reply.resolution?.outcome === outcome) return;
            if (row.revision !== revision) throw conflict();
            if (reply.emailStatus === "sent" || reply.emailStatus === "not_sent") throw conflict();
            if (reply.leaseUntil && Date.parse(reply.leaseUntil) > now) throw new InquiryError("メールを送信中です。送信完了後に再読み込みしてください。");
            const time = new Date(now).toISOString();
            await repo.db.update(inquiryReply).set({ emailStatus: outcome, sentAt: outcome === "sent" ? time : null, leaseToken: null, leaseUntil: null, resolution: { outcome, resolvedAt: time, adminUid }, lastError: null }).where(eq(inquiryReply.id, replyId));
            await repo.db.update(emailDelivery).set({ status: outcome === "sent" ? "sent" : "failed", sentAt: outcome === "sent" ? time : null, lastError: outcome === "not_sent" ? "delivery_closed_by_admin" : null }).where(eq(emailDelivery.deliveryKey, mailKey(row, reply)));
            await repo.syncAnswerStatus(row, time);
        });
    }
    async frozenSender(target: MailTarget) {
        const { row } = await this.row(target.number);
        if (!target.replyId)
            return row.receiptSender;
        const [reply] = await this.db.select().from(inquiryReply).where(and(eq(inquiryReply.id, target.replyId), eq(inquiryReply.inquiryId, row.id)));
        if (!reply)
            throw new InquiryError("回答が見つかりません。", 404);
        return reply.sender;
    }
    async claimMail(target: MailTarget, sender: SenderSnapshot, now = Date.now()) {
        return this.locked(target.number, async (repo) => {
            const { row } = await repo.row(target.number);
            const reply = target.replyId ? (await repo.db.select().from(inquiryReply).where(and(eq(inquiryReply.id, target.replyId), eq(inquiryReply.inquiryId, row.id))))[0] : undefined;
            if (target.replyId && !reply)
                throw new InquiryError("回答が見つかりません。", 404);
            const status = reply?.emailStatus ?? row.receiptEmailStatus;
            if (status === "sent" || status === "not_sent")
                return null;
            const first = reply ? reply.firstAttemptAt : row.receiptFirstAttemptAt;
            const lease = reply ? reply.leaseUntil : row.receiptLeaseUntil;
            const attempts = reply ? reply.attempts : row.receiptAttempts;
            if (lease && Date.parse(lease) > now)
                throw new InquiryError("メールを送信中です。少し待って再読み込みしてください。");
            if (first && (now - Date.parse(first) > 23 * 3600000 || attempts >= 5))
                throw new InquiryError("安全な再送期限または試行回数を超えました。Resendの送信履歴を管理者が確認してください。");
            const token = randomUUID(), time = new Date(now).toISOString(), until = new Date(now + 60000).toISOString();
            const frozen = (reply ? reply.sender : row.receiptSender) ?? sender;
            if (reply)
                await repo.db.update(inquiryReply).set({ emailStatus: "sending", firstAttemptAt: first ?? time, lastAttemptAt: time, attempts: attempts + 1, leaseUntil: until, leaseToken: token, sender: frozen }).where(eq(inquiryReply.id, reply.id));
            else
                await repo.db.update(inquiry).set({ receiptEmailStatus: "sending", receiptFirstAttemptAt: first ?? time, receiptLastAttemptAt: time, receiptAttempts: attempts + 1, receiptLeaseUntil: until, receiptLeaseToken: token, receiptSender: frozen }).where(eq(inquiry.id, row.id));
            const [delivery] = await repo.db.select().from(emailDelivery).where(eq(emailDelivery.deliveryKey, mailKey(row, reply)));
            if (!delivery)
                throw new InquiryError("送信記録が見つかりません。管理者にお問い合わせください。", 503);
            return { token, sender: frozen, delivery };
        });
    }
    async finishMail(target: MailTarget, token: string, result: {
        id: string;
    } | {
        error: "failed" | "unknown";
    } | {
        deferred: true;
    }) {
        return this.locked(target.number, async (repo) => {
            const { row } = await repo.row(target.number);
            const reply = target.replyId ? (await repo.db.select().from(inquiryReply).where(and(eq(inquiryReply.id, target.replyId), eq(inquiryReply.inquiryId, row.id))))[0] : undefined;
            if (target.replyId && !reply)
                throw new InquiryError("回答が見つかりません。", 404);
            if ((reply ? reply.leaseToken : row.receiptLeaseToken) !== token)
                throw conflict();
            if ("deferred" in result) {
                // A local limit prevented the provider call. Release this claim only;
                // preserve any earlier genuine attempt and its safe retry deadline.
                const [delivery] = await repo.db.select({ status: emailDelivery.status }).from(emailDelivery).where(eq(emailDelivery.deliveryKey, mailKey(row, reply)));
                const status = delivery?.status === "unknown" ? "unknown" : delivery?.status === "failed" ? "failed" : "pending";
                if (reply) {
                    await repo.db.update(inquiryReply).set({ emailStatus: status, attempts: Math.max(0, reply.attempts - 1), firstAttemptAt: reply.attempts > 1 ? reply.firstAttemptAt : null, leaseUntil: null, leaseToken: null }).where(eq(inquiryReply.id, reply.id));
                } else {
                    await repo.db.update(inquiry).set({ receiptEmailStatus: status, receiptAttempts: Math.max(0, row.receiptAttempts - 1), receiptFirstAttemptAt: row.receiptAttempts > 1 ? row.receiptFirstAttemptAt : null, receiptLeaseUntil: null, receiptLeaseToken: null }).where(eq(inquiry.id, row.id));
                }
                return;
            }
            const sent = "id" in result, status = sent ? "sent" : result.error, time = new Date().toISOString();
            if (reply) {
                await repo.db.update(inquiryReply).set({ emailStatus: status, resendMessageId: sent ? result.id : null, sentAt: sent ? time : null, leaseUntil: null, leaseToken: null, lastError: sent ? null : status }).where(eq(inquiryReply.id, reply.id));
                if (sent)
                    await repo.syncAnswerStatus(row, time);
            }
            else
                await repo.db.update(inquiry).set({ receiptEmailStatus: status, receiptMessageId: sent ? result.id : null, receiptLeaseUntil: null, receiptLeaseToken: null }).where(eq(inquiry.id, row.id));
            await repo.db.update(emailDelivery).set({ status, sentAt: sent ? time : null, lastError: sent ? null : status }).where(eq(emailDelivery.deliveryKey, mailKey(row, reply)));
        });
    }
}
export async function inquiryRepository() {
  if (repositoryProvider() !== "drizzle") throw new InquiryError("問い合わせ機能にはDrizzleのDB設定が必要です。",503);
  return new InquiryRepository(await getDatabase());
}
