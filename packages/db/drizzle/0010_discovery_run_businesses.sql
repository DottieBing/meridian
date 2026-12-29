CREATE TABLE "discovery_run_businesses" (
	"run_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"is_new" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discovery_run_businesses_run_id_business_id_pk" PRIMARY KEY("run_id","business_id")
);
--> statement-breakpoint
ALTER TABLE "discovery_run_businesses" ADD CONSTRAINT "discovery_run_businesses_run_id_discovery_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."discovery_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discovery_run_businesses" ADD CONSTRAINT "discovery_run_businesses_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discovery_run_businesses_business_idx" ON "discovery_run_businesses" USING btree ("business_id");