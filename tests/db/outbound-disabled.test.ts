import { readOutboundSettings, saveOutboundSettings } from "../../lib/db/outbound-settings-store";
import type { ReservationDatabase } from "../../lib/repositories/drizzle-reservation-repository";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mock, test } from "node:test";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { getFirebaseAdminApp } from "../../lib/auth";
import { getDatabase } from "../../lib/db/client";
import * as s from "../../lib/db/schema";
import { dispatchQueuedMail, enqueueMail } from "../../lib/mail-dispatch";
import { InquiryRepository } from "../../lib/inquiries/repository";
import { deliverInquiryMail } from "../../lib/inquiries/mail-service";
import * as inquiries from "../../lib/inquiries/controllers";
import { ResendEmailClient, type SendEmailInput } from "../../lib/email/resend-email-client";
import { repositoryEmailClient } from "../../lib/email/email-sender-settings";
import { notifyAuthenticationChange } from "../../lib/services/authentication-notification-service";
import { sendAccountEmailChangedNotification } from "../../lib/services/account-email-change-service";
import { recoverReservationNotification, reservationNotificationProblems } from "../../lib/services/reservation-notification-recovery";
import { runCalendarSync } from "../../lib/google-calendar/sync";
import { beginCalendarOAuth, completeCalendarOAuth } from "../../lib/google-calendar/oauth";
import { calendarSettings, changeCalendarSettings, createOrRecoverCalendar } from "../../lib/google-calendar/settings";
import { googleCalendarClient } from "../../lib/google-calendar/client";
import { CalendarError, encrypt } from "../../lib/google-calendar/security";
import { calendarAdmin, calendarJob } from "../../lib/google-calendar/http";
import { NotificationEmailsDisabledError } from "../../lib/outbound-policy";
import { createCalendarFixture } from "./calendar-fixture";

async function setEnabled(db: ReservationDatabase, values: Partial<import("../../lib/outbound-settings").OutboundSettings>) { await saveOutboundSettings({ ...await readOutboundSettings(db), ...values }, db); }
const booking = { name: "通知停止確認", email: "member@example.test", phone: "09012345678", date: "2099-11-15", startTime: "12:00", people: 10, menuItems: ["検証メニュー"], status: "confirmed_requested" as const };
const req = (body?: object, token = "calendar-test-admin") => new Request("http://localhost/api/test", { method: body ? "POST" : "GET", headers: { origin: "http://localhost", "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });

test("disabled notifications preserve existing queues, save new bookings and repeated inquiry replies, and reject manual retries", async () => {
  const fixture = await createCalendarFixture(), db = await getDatabase(), repo = new InquiryRepository(db);
  const send = mock.method(ResendEmailClient.prototype, "send", async () => { throw new Error("Unexpected notification send"); });
  try {
    await setEnabled(db, { notificationEmailsEnabled: true });
    const oldBooking = await fixture.repo.createReservation({ ...booking, receiptEmailRequestedAt: new Date().toISOString() });
    const oldInquiry = await repo.create({ name: "本人", email: "member@example.test", category: "other", subject: "以前の質問", body: "質問", requestKey: randomUUID() }, "test", "calendar-test-user", null, []);
    const oldReply = await repo.prepareReply(oldInquiry, { subject: "以前の回答", body: "回答", requestKey: randomUUID(), revision: (await repo.detail(oldInquiry)).inquiry.revision }, "calendar-test-user", "管理者");
    const oldJobs = await db.select().from(s.transactionalMailJob);
    const oldDetails = await repo.detail(oldInquiry);
    await setEnabled(await getDatabase(), { notificationEmailsEnabled: false });
    const deliver = mock.fn(async () => {});
    assert.deepEqual(await dispatchQueuedMail(fixture.repo, db, deliver), { processed: 0, disabled: true });
    assert.equal(deliver.mock.callCount(), 0);
    await assert.rejects(() => deliverInquiryMail(repo, { number: oldInquiry, replyId: oldReply }), NotificationEmailsDisabledError);
    assert.deepEqual(await repo.detail(oldInquiry), oldDetails);
    await assert.rejects(() => enqueueMail(db, { kind: "reservation_receipt", reservationId: oldBooking.id }, true), NotificationEmailsDisabledError);

    const reservation = await fixture.repo.createReservation({ ...booking, receiptEmailRequestedAt: new Date().toISOString() });
    assert.equal(reservation.receiptEmailRequestedAt, null);
    const { PATCH: approve } = await import("../../app/api/reservations/[id]/status/route");
    const response = await approve(new Request("http://localhost/api/status", { method: "PATCH", headers: { authorization: "Bearer calendar-test-admin", "content-type": "application/json" }, body: JSON.stringify({ status: "confirmed" }) }), { params: Promise.resolve({ id: reservation.id }) });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).approvalEmail.status, "not_requested");
    const [approval] = await fixture.repo.listApprovalEmailDeliveries();
    assert.ok(approval.stoppedAt); assert.equal(approval.sentAt, null); assert.equal(approval.retryCount, 0);
    assert.equal((await reservationNotificationProblems(fixture.repo)).notifications[0].canSendCurrent, false);
    await assert.rejects(() => recoverReservationNotification(fixture.repo, approval.deliveryKey, 0, "send_current"), NotificationEmailsDisabledError);

    const submitted = await inquiries.submit(req({ name: "本人", email: "member@example.test", category: "other", subject: "新しい質問", body: "質問", requestKey: randomUUID() }, "calendar-test-member"));
    assert.equal(submitted.status, 201);
    const result = await submitted.json();
    assert.equal(result.receiptEmailSent, false); assert.equal(result.receiptEmailQueued, false);
    assert.equal((await repo.detail(result.number)).inquiry.receiptEmailStatus, "not_sent");
    // An earlier pending reply must not prevent saving a new answer while all delivery is disabled.
    for (const number of [oldInquiry, result.number, result.number]) {
      const detail = await repo.detail(number);
      const answer = await inquiries.reply(req({ subject: "回答", body: "履歴で確認できる回答", requestKey: randomUUID(), revision: detail.inquiry.revision }), number);
      assert.equal(answer.status, 200);
      const updated = await answer.json();
      assert.equal(updated.replies.at(-1).emailStatus, "not_sent"); assert.equal(updated.replies.at(-1).sentAt, null);
    }
    assert.equal((await repo.detail(result.number, "calendar-test-user")).replies.length, 2);
    for (const response of [await inquiries.reply(req({}), oldInquiry, oldReply), await inquiries.reply(req({}), oldInquiry, undefined, true)]) {
      assert.equal(response.status, 409); assert.match((await response.json()).error, /停止中/);
    }
    assert.equal((await inquiries.reply(req({}, ""), oldInquiry, oldReply)).status, 401);
    assert.deepEqual(await db.select().from(s.transactionalMailJob), oldJobs);
    assert.equal(send.mock.callCount(), 0);
    const deliveries = await db.select().from(s.emailDelivery);
    assert.ok(deliveries.every(delivery => delivery.status !== "sent" && !delivery.sentAt));
  } finally { send.mock.restore(); await fixture.close(); }
});

test("authentication email call sites remain usable when business notifications are disabled", async () => {
  const fixture = await createCalendarFixture();
  const keys: string[] = [];
  const send = mock.method(ResendEmailClient.prototype, "send", async (input: SendEmailInput) => { keys.push(input.idempotencyKey); return { id: "mock-auth-mail" }; });
  const user = mock.method(getAuth(getFirebaseAdminApp()), "getUser", async () => ({ uid: "calendar-test-user", email: "login@example.test", emailVerified: true }) as UserRecord);
  try {
    await setEnabled(await getDatabase(), { notificationEmailsEnabled: false });
    process.env.RESEND_API_KEY = "re_test"; process.env.RESEND_FROM_EMAIL = "sender@example.test";
    const account = await fixture.repo.createAccount({ firebaseUid: "calendar-test-user", name: "本人", contact: "login@example.test", phone: "09012345678" });
    await assert.rejects(() => repositoryEmailClient(fixture.repo), NotificationEmailsDisabledError);
    assert.equal(await notifyAuthenticationChange(fixture.repo, "calendar-test-user", "ログイン方法を変更しました"), "sent");
    assert.equal((await sendAccountEmailChangedNotification(fixture.repo, account, "old@example.test", "new@example.test", new Date().toISOString())).status, "sent");
    const { POST: addContact } = await import("../../app/api/accounts/me/contact-emails/route");
    assert.equal((await addContact(req({ email: "extra@example.test" }, "calendar-test-member"))).status, 201);
    assert.equal(send.mock.callCount(), 3);
    for (const prefix of ["auth-change/", "account-email-changed/", "additional-email-verification/"]) assert.ok(keys.some(key => key.startsWith(prefix)));
  } finally { send.mock.restore(); user.mock.restore(); await fixture.close(); }
});

test("calendar sync, manual operations and OAuth remain disabled even with an active stored connection", async () => {
  const fixture = await createCalendarFixture(), db = await getDatabase();
  try {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = "test.apps.googleusercontent.com";
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = "test-secret";
    process.env.GOOGLE_CALENDAR_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    // Production-style HTTPS avoids weakening the origin checks for the test.
    process.env.GOOGLE_CALENDAR_REDIRECT_URI = "https://calendar.example.test/api/admin/google-calendar/callback";
    await db.insert(s.googleCalendarConnection).values({ key: "default", googleSub: "test-sub", email: "admin@example.test", refreshToken: encrypt("test-refresh"), calendarId: "existing-calendar", connectedBy: "calendar-test-user", enabled: true });
    const reservation = await fixture.repo.createReservation(booking);
    await fixture.repo.updateReservationStatus(reservation.id, "confirmed");
    const before = await db.select().from(s.googleCalendarSync), connection = await db.select().from(s.googleCalendarConnection);
    const factory = mock.fn(async () => { throw new Error("Must not contact Google"); });
    await setEnabled(db, { googleCalendarSyncEnabled: false });
    assert.deepEqual(await runCalendarSync(db, factory), { processed: 0, failed: 0, disabled: true });
    await setEnabled(db, { googleCalendarSyncEnabled: false });
    for (const operation of [
      () => createOrRecoverCalendar(db, undefined, factory),
      () => createOrRecoverCalendar(db, "existing-calendar", factory),
      () => changeCalendarSettings(db, "resume"), () => changeCalendarSettings(db, "retry"),
      () => beginCalendarOAuth(db, req({}), "calendar-test-user"),
      () => completeCalendarOAuth(db, req()), () => googleCalendarClient("test-refresh"),
    ]) await assert.rejects(operation, (error: unknown) => error instanceof CalendarError && error.code === "integration_disabled");
    assert.equal((await calendarSettings(db)).connection?.enabled, false);
    assert.equal((await calendarAdmin(req({ action: "retry" }))).status, 409);
    assert.equal((await calendarAdmin(req({ action: "retry" }, ""))).status, 401);
    process.env.CRON_SECRET = "test-cron";
    assert.equal((await calendarJob(req())).status, 401);
    const result = await calendarJob(new Request("http://localhost/api/job", { headers: { authorization: "Bearer test-cron" } }));
    assert.equal(result.status, 200); assert.equal((await result.json()).disabled, true);
    assert.equal(factory.mock.callCount(), 0);
    assert.deepEqual(await db.select().from(s.googleCalendarSync), before);
    assert.deepEqual(await db.select().from(s.googleCalendarConnection), connection);
    assert.equal((await db.select().from(s.googleCalendarFlow)).length, 0);
  } finally { await fixture.close(); }
});
