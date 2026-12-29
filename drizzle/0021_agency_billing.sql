ALTER TABLE "agencies" ADD COLUMN "pending_tier" text;--> statement-breakpoint
ALTER TABLE "agency_checkouts" ADD COLUMN "completed_at" timestamp with time zone;