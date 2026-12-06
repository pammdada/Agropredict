CREATE TABLE "farm_campaigns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"farm_id" uuid NOT NULL,
	"campaign" text NOT NULL,
	"yield_t_ha" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "farm_campaigns" ADD CONSTRAINT "farm_campaigns_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "farm_campaigns" ADD CONSTRAINT "farm_campaigns_farm_id_farms_id_fk" FOREIGN KEY ("farm_id") REFERENCES "public"."farms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "farm_campaigns_org_farm_campaign" ON "farm_campaigns" USING btree ("org_id","farm_id","campaign");--> statement-breakpoint
CREATE INDEX "farm_campaigns_org_farm" ON "farm_campaigns" USING btree ("org_id","farm_id");