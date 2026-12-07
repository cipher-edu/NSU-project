-- Partial unique indexes (allow reusing paths/slugs of soft-deleted rows) + performance indexes
DROP INDEX IF EXISTS "pages_path_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "pages_path_uq" ON "pages" USING btree ("path") WHERE "deleted_at" IS NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "navigation_menu_key_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "navigation_menu_key_uq" ON "navigation" USING btree ("menu","key") WHERE "deleted_at" IS NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "news_slug_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "news_slug_uq" ON "news" USING btree ("slug") WHERE "deleted_at" IS NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "programs_level_slug_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "programs_level_slug_uq" ON "programs" USING btree ("level","slug") WHERE "deleted_at" IS NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "media_path_uq";--> statement-breakpoint
CREATE UNIQUE INDEX "media_path_uq" ON "media" USING btree ("path") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sessions_last_seen_idx" ON "sessions" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "audit_entity_action_at_idx" ON "audit_log" USING btree ("entity","entity_id","action","at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pages_deleted_idx" ON "pages" USING btree ("deleted_at") WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "navigation_deleted_idx" ON "navigation" USING btree ("deleted_at") WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "news_deleted_idx" ON "news" USING btree ("deleted_at") WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "programs_deleted_idx" ON "programs" USING btree ("deleted_at") WHERE "deleted_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "media_deleted_idx" ON "media" USING btree ("deleted_at") WHERE "deleted_at" IS NOT NULL;
