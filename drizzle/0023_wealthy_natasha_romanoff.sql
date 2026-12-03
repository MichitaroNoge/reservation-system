CREATE TABLE "outbound_settings" (
	"setting_key" text PRIMARY KEY NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"notification_emails_enabled" boolean DEFAULT false NOT NULL,
	"google_calendar_sync_enabled" boolean DEFAULT false NOT NULL
);
