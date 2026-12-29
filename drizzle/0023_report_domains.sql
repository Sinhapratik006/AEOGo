DROP INDEX "agency_domains_domain_key";--> statement-breakpoint
DROP INDEX "agency_domains_agency_idx";--> statement-breakpoint
ALTER TABLE "agency_domains" ADD COLUMN "proof" text NOT NULL;--> statement-breakpoint
ALTER TABLE "agency_domains" ADD COLUMN "records" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "agency_domains" ADD COLUMN "attached" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "agency_domains_agency_key" ON "agency_domains" USING btree ("agency_id");--> statement-breakpoint
CREATE UNIQUE INDEX "agency_domains_attached_key" ON "agency_domains" USING btree ("domain") WHERE attached;