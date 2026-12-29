CREATE TABLE "business_reports" (
	"business_id" uuid PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"finding_overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"include_mobile" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_reports_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "business_reports" ADD CONSTRAINT "business_reports_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;