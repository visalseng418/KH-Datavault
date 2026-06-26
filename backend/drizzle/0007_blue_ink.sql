ALTER TABLE "datasets" ALTER COLUMN "category" SET DATA TYPE text;--> statement-breakpoint
UPDATE "datasets" SET "category" = 'economics' WHERE "category" = 'other';--> statement-breakpoint
DROP TYPE "public"."dataset_category";--> statement-breakpoint
CREATE TYPE "public"."dataset_category" AS ENUM('economics', 'health', 'education', 'environment', 'population', 'infrastructure', 'agriculture', 'technology', 'business', 'tourism', 'energy', 'labor', 'governance');--> statement-breakpoint
ALTER TABLE "datasets" ALTER COLUMN "category" SET DATA TYPE "public"."dataset_category" USING "category"::"public"."dataset_category";