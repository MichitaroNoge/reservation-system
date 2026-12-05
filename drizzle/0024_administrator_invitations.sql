CREATE TABLE "administrator_invitation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(254) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"invited_by" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepting_uid" text,
	"accepted_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cleanup_pending" boolean DEFAULT false NOT NULL,
	"mail_status" text DEFAULT 'pending' NOT NULL,
	CONSTRAINT "administrator_invitation_email_unique" UNIQUE("email"),
	CONSTRAINT "administrator_invitation_token_hash_unique" UNIQUE("token_hash")
);
