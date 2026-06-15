CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS datasets_title_trgm_idx ON datasets USING gin (title gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS datasets_description_trgm_idx ON datasets USING gin (description gin_trgm_ops);
