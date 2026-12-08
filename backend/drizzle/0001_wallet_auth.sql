CREATE TYPE "public"."auth_provider" AS ENUM('privy', 'demo');--> statement-breakpoint
CREATE TYPE "public"."upi_confirmation_source" AS ENUM('provider', 'demo');--> statement-breakpoint
ALTER TABLE "payment_events" ALTER COLUMN "to_status" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "payer_contact" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_events" ADD COLUMN "type" text;--> statement-breakpoint
UPDATE "payment_events" SET "type" = CASE WHEN "from_status" IS NULL THEN 'PAYMENT_CREATED' ELSE "to_status"::text END;--> statement-breakpoint
ALTER TABLE "payment_events" ALTER COLUMN "type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "upi_confirmation_source" "upi_confirmation_source";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "auth_provider" "auth_provider";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "auth_provider_user_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "users_auth_identity_idx" ON "users" USING btree ("auth_provider","auth_provider_user_id");