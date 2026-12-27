-- Renumbered from 0513_records (fork B005 RECORDS): upstream took 0513. Every statement is idempotent so a database
-- that already ran 0513_records applies this file as a no-op once its drizzle row is removed.
CREATE SCHEMA IF NOT EXISTS "records";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "records"."tables" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"created_by_kind" text NOT NULL,
	"created_by_user_id" text,
	"created_by_agent_id" uuid,
	"created_run_id" uuid,
	"confirmed_by_user_id" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "records_tables_org_name" UNIQUE("org_id","name"),
	CONSTRAINT "records_tables_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "tables_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "records"."fields" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"table_id" uuid NOT NULL,
	"name" text NOT NULL,
	"label" text NOT NULL,
	"type" text NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"unique" boolean DEFAULT false NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by_kind" text NOT NULL,
	"created_by_user_id" text,
	"created_by_agent_id" uuid,
	"created_run_id" uuid,
	"confirmed_by_user_id" text,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "records_fields_table_name" UNIQUE("table_id","name"),
	CONSTRAINT "records_fields_org_table_id_id" UNIQUE("org_id","table_id","id"),
	CONSTRAINT "fields_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "fields_org_id_table_id_tables_org_id_id_fk" FOREIGN KEY ("org_id","table_id") REFERENCES "records"."tables"("org_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "records"."grants" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"table_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"level" text NOT NULL,
	"granted_by_user_id" text,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "records_grants_table_agent" UNIQUE("table_id","agent_id"),
	CONSTRAINT "grants_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "grants_org_id_table_id_tables_org_id_id_fk" FOREIGN KEY ("org_id","table_id") REFERENCES "records"."tables"("org_id","id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "grants_org_id_agent_id_agents_org_id_id_fk" FOREIGN KEY ("org_id","agent_id") REFERENCES "public"."agents"("org_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "records"."history" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"table_id" uuid NOT NULL,
	"row_id" uuid,
	"field_id" uuid,
	"kind" text NOT NULL,
	"changes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_agent_id" uuid,
	"actor_user_id" text,
	"run_id" uuid,
	"on_behalf_of_user_id" text,
	"approved_by_user_id" text,
	"approval_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "history_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "history_org_id_table_id_tables_org_id_id_fk" FOREIGN KEY ("org_id","table_id") REFERENCES "records"."tables"("org_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "records"."rows" (
	"id" uuid PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"table_id" uuid NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_by_kind" text NOT NULL,
	"created_by_user_id" text,
	"created_by_agent_id" uuid,
	"created_run_id" uuid,
	"updated_by_kind" text,
	"updated_by_user_id" text,
	"updated_by_agent_id" uuid,
	"updated_run_id" uuid,
	"deleted_by_kind" text,
	"deleted_by_user_id" text,
	"deleted_by_agent_id" uuid,
	"deleted_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "records_rows_org_id_id" UNIQUE("org_id","id"),
	CONSTRAINT "rows_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "rows_org_id_table_id_tables_org_id_id_fk" FOREIGN KEY ("org_id","table_id") REFERENCES "records"."tables"("org_id","id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "records_fields_table" ON "records"."fields" USING btree ("org_id","table_id","position");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "records_grants_agent" ON "records"."grants" USING btree ("org_id","agent_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "records_history_table" ON "records"."history" USING btree ("org_id","table_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "records_history_row" ON "records"."history" USING btree ("org_id","row_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "records_rows_table" ON "records"."rows" USING btree ("org_id","table_id") WHERE "records"."rows"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "records_tables_org" ON "records"."tables" USING btree ("org_id");--> statement-breakpoint
CREATE OR REPLACE FUNCTION "records"."history_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'records.history is append-only' USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'records_history_append_only') THEN
    CREATE TRIGGER "records_history_append_only" BEFORE UPDATE OR DELETE ON "records"."history"
      FOR EACH ROW EXECUTE FUNCTION "records"."history_append_only"();
  END IF;
END;
$$;
