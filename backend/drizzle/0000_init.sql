CREATE TYPE "public"."message_status" AS ENUM('NOT_SENT', 'SENT', 'SIMULATED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('CREATED', 'SOLANA_PENDING', 'SOLANA_CONFIRMED', 'UPI_LINK_CREATED', 'MESSAGE_SENT', 'WAITING_FOR_UPI', 'UPI_CONFIRMED', 'COMPLETED', 'EXPIRED', 'SOLANA_FAILED', 'UPI_LINK_FAILED', 'MESSAGE_FAILED', 'UPI_FAILED', 'UPI_EXPIRED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."solana_status" AS ENUM('NOT_SUBMITTED', 'PENDING', 'CONFIRMED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."upi_status" AS ENUM('NOT_CREATED', 'LINK_CREATED', 'PENDING', 'CONFIRMED', 'FAILED', 'EXPIRED');--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payment_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"payment_id" text NOT NULL,
	"from_status" "payment_status",
	"to_status" "payment_status" NOT NULL,
	"note" text,
	"data" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"merchant_name" text NOT NULL,
	"merchant_upi" text NOT NULL,
	"inr_amount" numeric(12, 2) NOT NULL,
	"usdc_amount" numeric(18, 6) NOT NULL,
	"exchange_rate" numeric(12, 4) NOT NULL,
	"solana_tx_signature" text,
	"solana_status" "solana_status" DEFAULT 'NOT_SUBMITTED' NOT NULL,
	"upi_uri" text,
	"upi_status" "upi_status" DEFAULT 'NOT_CREATED' NOT NULL,
	"upi_reference" text,
	"payer_contact" text NOT NULL,
	"message_status" "message_status" DEFAULT 'NOT_SENT' NOT NULL,
	"status" "payment_status" DEFAULT 'CREATED' NOT NULL,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "payments_solana_tx_signature_unique" UNIQUE("solana_tx_signature")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wallet_address" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_wallet_address_unique" UNIQUE("wallet_address")
);
--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_events_payment_idx" ON "payment_events" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "payments_user_idx" ON "payments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "payments_status_idx" ON "payments" USING btree ("status");