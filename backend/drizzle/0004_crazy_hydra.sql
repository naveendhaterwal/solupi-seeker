ALTER TYPE "public"."pay_token" ADD VALUE 'SPL';--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "pay_mint" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "pay_token_amount" text;