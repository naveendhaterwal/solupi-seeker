ALTER TYPE "public"."upi_confirmation_source" ADD VALUE 'operator';--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "upi_proof_file_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "upi_approved_by" text;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_upi_reference_unique" UNIQUE("upi_reference");