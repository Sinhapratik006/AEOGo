ALTER TABLE "github_pull_requests" ALTER COLUMN "number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ALTER COLUMN "url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ALTER COLUMN "branch" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ALTER COLUMN "changed" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ALTER COLUMN "manual" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ALTER COLUMN "state" SET DEFAULT 'queued';--> statement-breakpoint
ALTER TABLE "github_pull_requests" ADD COLUMN "manual_items" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "github_pull_requests" ADD COLUMN "started_at" timestamp with time zone;