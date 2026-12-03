import { defaultOutboundSettings, type OutboundSettings } from "./outbound-settings";
import type { ReservationDatabase } from "./repositories/drizzle-reservation-repository";
export type OutboundPolicySource = { getOutboundSettings?: () => Promise<OutboundSettings> } | ReservationDatabase;
/** Read per operation so changes apply across app/worker processes without restart. */
async function settings(source?: OutboundPolicySource): Promise<OutboundSettings> {
  if (source && "getOutboundSettings" in source) return source.getOutboundSettings ? source.getOutboundSettings() : defaultOutboundSettings();
  if (source && !("select" in source)) return defaultOutboundSettings();
  const { readOutboundSettings } = await import("./db/outbound-settings-store");
  return readOutboundSettings(source as ReservationDatabase | undefined);
}
export const notificationEmailsEnabled = async (source?: OutboundPolicySource) => (await settings(source)).notificationEmailsEnabled;
export const googleCalendarSyncEnabled = async (source?: OutboundPolicySource) => (await settings(source)).googleCalendarSyncEnabled;

export const notificationEmailsDisabledMessage = "予約・問い合わせの通知メール送信は停止中です。";

export class NotificationEmailsDisabledError extends Error {
  readonly statusCode = 409;
  constructor() { super(notificationEmailsDisabledMessage); }
}

export async function assertNotificationEmailsEnabled(source?: OutboundPolicySource) {
  if (!await notificationEmailsEnabled(source)) throw new NotificationEmailsDisabledError();
}

export type EmailPurpose = "notification" | "authentication";
