CREATE TABLE "repo_commits" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"website_id" uuid NOT NULL,
	"sha" text NOT NULL,
	"message" text NOT NULL,
	"author" text NOT NULL,
	"url" text,
	"audit_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audits" ADD COLUMN "fix_list" jsonb;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "repo_secret" text;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "repo_name" text;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "repo_deploy_minutes" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "repo_commits" ADD CONSTRAINT "repo_commits_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repo_commits" ADD CONSTRAINT "repo_commits_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "repo_commits_website_sha_key" ON "repo_commits" USING btree ("website_id","sha");--> statement-breakpoint
CREATE INDEX "repo_commits_website_id_idx" ON "repo_commits" USING btree ("website_id","created_at");--> statement-breakpoint
CREATE INDEX "repo_commits_waiting_idx" ON "repo_commits" USING btree ("website_id") WHERE audit_id is null;