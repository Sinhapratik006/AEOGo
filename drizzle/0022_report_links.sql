DROP INDEX "report_links_token_key";--> statement-breakpoint
ALTER TABLE "report_links" DROP COLUMN "token_hash";--> statement-breakpoint
ALTER TABLE "report_links" ADD COLUMN "token" text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "report_links_token_key" ON "report_links" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "report_links_active_key" ON "report_links" USING btree ("website_id") WHERE revoked_at is null;