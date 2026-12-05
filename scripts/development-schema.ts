import { assertLocalAccountSchema } from "./local-account-schema";

/** Read-only startup checks shared by Docker and Neon. No migrations run on startup. */
export async function assertDevelopmentSchema(query: (text: string) => Promise<{ rows: { ready?: boolean; enumlabel?: string }[] }>) {
  await assertLocalAccountSchema(query);
  for (const statement of [
    "select category from menu limit 0",
    "select revision, reservation_lead_days, acceptance_capacity, blocked_periods from system_settings limit 0",
    "select revision, notification_emails_enabled, google_calendar_sync_enabled from outbound_settings limit 0",
    "select bucket_key from abuse_limit limit 0",
    "select firebase_uid from account_deletion limit 0",
    "select token_hash, revision, cleanup_pending from administrator_invitation limit 0",
    "select request_key from reservation_submission limit 0",
    "select id, meal_date, meal_start_time, people from inquiry limit 0",
    "select id, resolution from inquiry_reply limit 0",
    "select id, revision from inquiry_reply_template limit 0",
    "select reservation_id from google_calendar_sync limit 0",
    "select snapshot_key, next_attempt_at, stopped_at from approval_email_delivery limit 0",
    "select revision, cancellation_previous_status, confirmation_email_generation from reservation limit 0",
    "select key from transactional_mail_job limit 0",
  ]) await query(statement);
  const states = await query("select e.enumlabel from pg_enum e join pg_type t on t.oid=e.enumtypid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typname='inquiry_status' order by e.enumsortorder");
  if (JSON.stringify(states.rows.map(row => row.enumlabel)) !== JSON.stringify(["unhandled", "answered"])) throw new Error("問い合わせステータスのマイグレーションが未適用です。");
}
