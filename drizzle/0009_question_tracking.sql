ALTER TABLE "websites" ADD COLUMN "tracked_questions" jsonb;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "competitors" jsonb DEFAULT '[]'::jsonb NOT NULL;