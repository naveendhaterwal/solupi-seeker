CREATE TYPE "public"."pay_token" AS ENUM('USDC', 'SOL');--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "pay_token" "pay_token" DEFAULT 'USDC' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "sol_lamports" text;