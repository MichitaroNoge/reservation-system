import assert from "node:assert/strict";
import { test } from "node:test";
import { notificationEmailsEnabled, googleCalendarSyncEnabled, NotificationEmailsDisabledError } from "../lib/outbound-policy";
import { defaultOutboundSettings } from "../lib/outbound-settings";
import { ResendEmailClient } from "../lib/email/resend-email-client";
import { sendReceiptEmailForReservation, sendPendingReceiptEmails } from "../lib/services/receipt-email-service";
import { sendConfirmationEmailForReservation, sendDueConfirmationEmails } from "../lib/services/confirmation-email-service";
import { requestAndSendApprovalEmail, sendApprovalEmailDelivery, sendPendingApprovalEmails } from "../lib/services/approval-email-service";
import { recoverReservationNotification } from "../lib/services/reservation-notification-recovery";
import type { ReservationRepository } from "../lib/repositories/reservation-repository";

test("saved settings are read on every operation and disabled delivery never mutates reservation data", async () => {
  let saved = defaultOutboundSettings();
  const source = { async getOutboundSettings() { return saved; } };
  assert.equal(await notificationEmailsEnabled(source), false); assert.equal(await googleCalendarSyncEnabled(source), false);
  const repository = new Proxy(source as ReservationRepository, { get(target, key) { if (key === "getOutboundSettings") return target.getOutboundSettings; throw new Error("Disabled notifications must not read or mutate delivery data"); } });
  const emailClient = { async send(): Promise<{ id: string }> { throw new Error("Must not send"); } };
  for (const action of [
    () => sendReceiptEmailForReservation(repository, "RSV-1", { emailClient }),
    () => sendConfirmationEmailForReservation(repository, "RSV-1", { emailClient }),
    () => requestAndSendApprovalEmail(repository, "RSV-1", "reservation_approved", undefined, { emailClient }),
    () => sendApprovalEmailDelivery(repository, "key", { emailClient }),
    () => recoverReservationNotification(repository, "key", 0, "send_current"),
  ]) await assert.rejects(action, NotificationEmailsDisabledError);
  for (const result of await Promise.all([sendPendingReceiptEmails(repository), sendDueConfirmationEmails(repository), sendPendingApprovalEmails(repository)])) { assert.equal(result.sent, 0); assert.equal(result.failed, 0); }
  saved = { ...saved, notificationEmailsEnabled: true };
  assert.equal(await notificationEmailsEnabled(source), true); assert.equal(await googleCalendarSyncEnabled(source), false);
  saved = { ...saved, notificationEmailsEnabled: false, googleCalendarSyncEnabled: true };
  assert.equal(await notificationEmailsEnabled(source), false); assert.equal(await googleCalendarSyncEnabled(source), true);
});

test("an already created email client observes live settings while authentication mail stays usable", async () => {
  let enabled = false, sends = 0;
  const input = { to: "member@example.test", subject: "確認", text: "確認", html: "<p>確認</p>", idempotencyKey: "test-only" };
  const options = { apiKey: "re_test", from: "sender@example.test", notificationPolicy: async () => enabled };
  const notification = new ResendEmailClient(options), authentication = new ResendEmailClient({ ...options, purpose: "authentication" });
  for (const client of [notification, authentication]) Object.assign(client, { resend: { emails: { async send() { sends++; return { data: { id: "mock-id" }, error: null }; } } } });
  await assert.rejects(() => notification.send(input), NotificationEmailsDisabledError); assert.equal(sends, 0);
  await authentication.send(input); assert.equal(sends, 1);
  enabled = true; await notification.send(input); assert.equal(sends, 2);
  enabled = false; await assert.rejects(() => notification.send(input), NotificationEmailsDisabledError); assert.equal(sends, 2);
});
