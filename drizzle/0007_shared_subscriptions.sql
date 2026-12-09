DROP INDEX "websites_subscription_id_key";--> statement-breakpoint
CREATE INDEX "websites_subscription_id_idx" ON "websites" USING btree ("subscription_id");