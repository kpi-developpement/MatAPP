-- Schema initial de ParcIT (genere depuis src/db/schema.ts avec drizzle-kit).
-- Execute automatiquement par Postgres au premier demarrage (volume vide).

CREATE TABLE "agents" (
	"id" serial PRIMARY KEY NOT NULL,
	"matricule" text NOT NULL,
	"full_name" text NOT NULL,
	"department" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"floor_number" integer NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "agents_matricule_unique" UNIQUE("matricule")
);

CREATE TABLE "equipment" (
	"id" serial PRIMARY KEY NOT NULL,
	"asset_number" text NOT NULL,
	"serial_number" text DEFAULT '' NOT NULL,
	"type" text NOT NULL,
	"status" text NOT NULL,
	"brand_model" text NOT NULL,
	"floor_number" integer NOT NULL,
	"workstation_id" integer,
	"agent_id" integer,
	"notes" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "equipment_asset_number_unique" UNIQUE("asset_number")
);

CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);

CREATE TABLE "workstations" (
	"id" serial PRIMARY KEY NOT NULL,
	"floor_number" integer NOT NULL,
	"code" text NOT NULL,
	"zone" text NOT NULL,
	"is_occupied" boolean DEFAULT false NOT NULL,
	"agent_id" integer,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "workstations_code_unique" UNIQUE("code")
);

ALTER TABLE "equipment" ADD CONSTRAINT "equipment_workstation_id_workstations_id_fk" FOREIGN KEY ("workstation_id") REFERENCES "public"."workstations"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "workstations" ADD CONSTRAINT "workstations_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;