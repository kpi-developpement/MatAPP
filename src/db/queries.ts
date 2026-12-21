import { asc, eq } from 'drizzle-orm';
import { db, pool } from './index.ts';
import { accounts, agents, equipment, workstations } from './schema.ts';
import { buildSeedInventory } from '../data/seedInventory.ts';
import type {
  Agent,
  EquipmentItem,
  EquipmentStatus,
  EquipmentType,
  InventorySnapshot,
  Workstation,
} from '../types/inventory.ts';

function sanitizeDbError(context: string, error: unknown): never {
  console.error(`${context}:`, error);
  const pgCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  if (pgCode === '23505') {
    throw new Error('Cet identifiant existe déjà dans l’inventaire.', {
      cause: error,
    });
  }
  throw new Error('Erreur lors de l’accès aux données. Veuillez réessayer.', {
    cause: error,
  });
}

/* ---------- Schema bootstrap ---------- */

// Idempotent: creates the tables on a fresh database and leaves existing
// ones untouched, so the app works with or without docker/db/init.sql.
const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS "app_settings" (
  "key" text PRIMARY KEY NOT NULL,
  "value" text NOT NULL
);
CREATE TABLE IF NOT EXISTS "accounts" (
  "id" serial PRIMARY KEY NOT NULL,
  "username" text NOT NULL,
  "display_name" text DEFAULT '' NOT NULL,
  "password_hash" text NOT NULL,
  "created_at" timestamp DEFAULT now(),
  CONSTRAINT "accounts_username_unique" UNIQUE("username")
);
CREATE TABLE IF NOT EXISTS "agents" (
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
CREATE TABLE IF NOT EXISTS "workstations" (
  "id" serial PRIMARY KEY NOT NULL,
  "floor_number" integer NOT NULL,
  "code" text NOT NULL,
  "zone" text NOT NULL,
  "is_occupied" boolean DEFAULT false NOT NULL,
  "agent_id" integer REFERENCES "agents"("id") ON DELETE SET NULL,
  "notes" text DEFAULT '' NOT NULL,
  "created_at" timestamp DEFAULT now(),
  CONSTRAINT "workstations_code_unique" UNIQUE("code")
);
CREATE TABLE IF NOT EXISTS "equipment" (
  "id" serial PRIMARY KEY NOT NULL,
  "asset_number" text NOT NULL,
  "serial_number" text DEFAULT '' NOT NULL,
  "type" text NOT NULL,
  "status" text NOT NULL,
  "brand_model" text NOT NULL,
  "floor_number" integer NOT NULL,
  "workstation_id" integer REFERENCES "workstations"("id") ON DELETE SET NULL,
  "agent_id" integer REFERENCES "agents"("id") ON DELETE SET NULL,
  "notes" text DEFAULT '' NOT NULL,
  "updated_at" timestamp DEFAULT now(),
  CONSTRAINT "equipment_asset_number_unique" UNIQUE("asset_number")
);
`;

export async function ensureSchema(): Promise<void> {
  await pool.query(SCHEMA_SQL);
}

/** Returns the stored value for key, storing `create()` first if missing. */
export async function getOrCreateSetting(
  key: string,
  create: () => string,
): Promise<string> {
  await pool.query(
    'INSERT INTO "app_settings" ("key", "value") VALUES ($1, $2) ON CONFLICT ("key") DO NOTHING',
    [key, create()],
  );
  const result = await pool.query<{ value: string }>(
    'SELECT "value" FROM "app_settings" WHERE "key" = $1',
    [key],
  );
  return result.rows[0].value;
}

/* ---------- Accounts ---------- */

export type AccountRow = typeof accounts.$inferSelect;

export async function countAccounts(): Promise<number> {
  const rows = await db.select({ id: accounts.id }).from(accounts);
  return rows.length;
}

export async function findAccountByUsername(
  username: string,
): Promise<AccountRow | undefined> {
  const rows = await db
    .select()
    .from(accounts)
    .where(eq(accounts.username, username))
    .limit(1);
  return rows[0];
}

export async function findAccountById(id: number): Promise<AccountRow | undefined> {
  const rows = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
  return rows[0];
}

export async function createAccount(input: {
  username: string;
  displayName: string;
  passwordHash: string;
}): Promise<AccountRow> {
  const rows = await db.insert(accounts).values(input).returning();
  return rows[0];
}

export async function updateAccountPassword(
  id: number,
  passwordHash: string,
): Promise<void> {
  await db.update(accounts).set({ passwordHash }).where(eq(accounts.id, id));
}

export async function ensureInitialSeed(): Promise<void> {
  try {
    const existingAgents = await db
      .select({ id: agents.id })
      .from(agents)
      .limit(1);
    const existingWorkstations = await db
      .select({ id: workstations.id })
      .from(workstations)
      .limit(1);
    if (existingAgents.length > 0 || existingWorkstations.length > 0) {
      return;
    }

    const seed = buildSeedInventory();

    const insertedAgents = await db
      .insert(agents)
      .values(
        seed.agents.map((a) => ({
          matricule: a.matricule,
          fullName: a.fullName,
          department: a.department,
          email: a.email,
          phone: a.phone,
          floorNumber: a.floorNumber,
        })),
      )
      .onConflictDoNothing()
      .returning();

    const allAgents =
      insertedAgents.length > 0 ? insertedAgents : await db.select().from(agents);
    const agentIdByMatricule = new Map(allAgents.map((a) => [a.matricule, a.id]));
    const seedAgentMatriculeById = new Map(
      seed.agents.map((a) => [a.id, a.matricule]),
    );

    const insertedWorkstations = await db
      .insert(workstations)
      .values(
        seed.workstations.map((w) => {
          const mat = w.agentId ? seedAgentMatriculeById.get(w.agentId) : undefined;
          const dbAgentId = mat ? agentIdByMatricule.get(mat) ?? null : null;
          return {
            floorNumber: w.floorNumber,
            code: w.code,
            zone: w.zone,
            isOccupied: w.isOccupied,
            agentId: dbAgentId,
            notes: w.notes,
          };
        }),
      )
      .onConflictDoNothing()
      .returning();

    const allWorkstations =
      insertedWorkstations.length > 0
        ? insertedWorkstations
        : await db.select().from(workstations);
    const wsIdByCode = new Map(allWorkstations.map((w) => [w.code, w.id]));
    const seedWsCodeById = new Map(seed.workstations.map((w) => [w.id, w.code]));

    await db
      .insert(equipment)
      .values(
        seed.equipment.map((e) => {
          const mat = e.agentId ? seedAgentMatriculeById.get(e.agentId) : undefined;
          const dbAgentId = mat ? agentIdByMatricule.get(mat) ?? null : null;
          const wsCode = e.workstationId
            ? seedWsCodeById.get(e.workstationId)
            : undefined;
          const dbWsId = wsCode ? wsIdByCode.get(wsCode) ?? null : null;
          return {
            assetNumber: e.assetNumber,
            serialNumber: e.serialNumber,
            type: e.type,
            status: e.status,
            brandModel: e.brandModel,
            floorNumber: e.floorNumber,
            workstationId: dbWsId,
            agentId: dbAgentId,
            notes: e.notes,
          };
        }),
      )
      .onConflictDoNothing();
  } catch (error) {
    sanitizeDbError('Seed initialization failed', error);
  }
}

export async function getFullInventory(): Promise<InventorySnapshot> {
  try {
    const [agentRows, wsRows, eqRows] = await Promise.all([
      db.select().from(agents).orderBy(asc(agents.floorNumber), asc(agents.fullName)),
      db
        .select()
        .from(workstations)
        .orderBy(asc(workstations.floorNumber), asc(workstations.code)),
      db
        .select()
        .from(equipment)
        .orderBy(asc(equipment.floorNumber), asc(equipment.assetNumber)),
    ]);

    return {
      agents: agentRows.map(
        (a): Agent => ({
          id: a.id,
          matricule: a.matricule,
          fullName: a.fullName,
          department: a.department,
          email: a.email,
          phone: a.phone,
          floorNumber: a.floorNumber,
        }),
      ),
      workstations: wsRows.map(
        (w): Workstation => ({
          id: w.id,
          floorNumber: w.floorNumber,
          code: w.code,
          zone: w.zone,
          isOccupied: w.isOccupied,
          agentId: w.agentId,
          notes: w.notes,
        }),
      ),
      equipment: eqRows.map(
        (e): EquipmentItem => ({
          id: e.id,
          assetNumber: e.assetNumber,
          serialNumber: e.serialNumber,
          type: e.type as EquipmentType,
          status: e.status as EquipmentStatus,
          brandModel: e.brandModel,
          floorNumber: e.floorNumber,
          workstationId: e.workstationId,
          agentId: e.agentId,
          notes: e.notes,
          updatedAt: e.updatedAt ? e.updatedAt.toISOString() : new Date().toISOString(),
        }),
      ),
    };
  } catch (error) {
    sanitizeDbError('Fetch full inventory failed', error);
  }
}

export async function createEquipmentRecord(input: {
  assetNumber: string;
  serialNumber: string;
  type: EquipmentType;
  status: EquipmentStatus;
  brandModel: string;
  floorNumber: number;
  workstationId: number | null;
  agentId: number | null;
  notes: string;
}): Promise<EquipmentItem> {
  try {
    const [row] = await db
      .insert(equipment)
      .values({
        assetNumber: input.assetNumber.trim().toUpperCase(),
        serialNumber: input.serialNumber.trim(),
        type: input.type,
        status: input.status,
        brandModel: input.brandModel.trim(),
        floorNumber: input.floorNumber,
        workstationId: input.workstationId,
        agentId: input.agentId,
        notes: input.notes.trim(),
        updatedAt: new Date(),
      })
      .returning();

    return {
      id: row.id,
      assetNumber: row.assetNumber,
      serialNumber: row.serialNumber,
      type: row.type as EquipmentType,
      status: row.status as EquipmentStatus,
      brandModel: row.brandModel,
      floorNumber: row.floorNumber,
      workstationId: row.workstationId,
      agentId: row.agentId,
      notes: row.notes,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    sanitizeDbError('Create equipment failed', error);
  }
}

export async function updateEquipmentRecord(
  id: number,
  input: {
    assetNumber: string;
    serialNumber: string;
    type: EquipmentType;
    status: EquipmentStatus;
    brandModel: string;
    floorNumber: number;
    workstationId: number | null;
    agentId: number | null;
    notes: string;
  },
): Promise<EquipmentItem | null> {
  try {
    const [row] = await db
      .update(equipment)
      .set({
        assetNumber: input.assetNumber.trim().toUpperCase(),
        serialNumber: input.serialNumber.trim(),
        type: input.type,
        status: input.status,
        brandModel: input.brandModel.trim(),
        floorNumber: input.floorNumber,
        workstationId: input.workstationId,
        agentId: input.agentId,
        notes: input.notes.trim(),
        updatedAt: new Date(),
      })
      .where(eq(equipment.id, id))
      .returning();

    if (!row) return null;

    return {
      id: row.id,
      assetNumber: row.assetNumber,
      serialNumber: row.serialNumber,
      type: row.type as EquipmentType,
      status: row.status as EquipmentStatus,
      brandModel: row.brandModel,
      floorNumber: row.floorNumber,
      workstationId: row.workstationId,
      agentId: row.agentId,
      notes: row.notes,
      updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
    };
  } catch (error) {
    sanitizeDbError('Update equipment failed', error);
  }
}

export async function deleteEquipmentRecord(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(equipment)
      .where(eq(equipment.id, id))
      .returning({ id: equipment.id });
    return deleted.length > 0;
  } catch (error) {
    sanitizeDbError('Delete equipment failed', error);
  }
}

export async function createWorkstationRecord(input: {
  floorNumber: number;
  code: string;
  zone: string;
  isOccupied: boolean;
  agentId: number | null;
  notes: string;
}): Promise<Workstation> {
  try {
    const [row] = await db
      .insert(workstations)
      .values({
        floorNumber: input.floorNumber,
        code: input.code.trim().toUpperCase(),
        zone: input.zone.trim(),
        isOccupied: input.isOccupied,
        agentId: input.isOccupied ? input.agentId : null,
        notes: input.notes.trim(),
      })
      .returning();

    return {
      id: row.id,
      floorNumber: row.floorNumber,
      code: row.code,
      zone: row.zone,
      isOccupied: row.isOccupied,
      agentId: row.agentId,
      notes: row.notes,
    };
  } catch (error) {
    sanitizeDbError('Create workstation failed', error);
  }
}

export async function updateWorkstationRecord(
  id: number,
  input: {
    floorNumber: number;
    code: string;
    zone: string;
    isOccupied: boolean;
    agentId: number | null;
    notes: string;
  },
): Promise<Workstation | null> {
  try {
    const [row] = await db
      .update(workstations)
      .set({
        floorNumber: input.floorNumber,
        code: input.code.trim().toUpperCase(),
        zone: input.zone.trim(),
        isOccupied: input.isOccupied,
        agentId: input.isOccupied ? input.agentId : null,
        notes: input.notes.trim(),
      })
      .where(eq(workstations.id, id))
      .returning();

    if (!row) return null;

    return {
      id: row.id,
      floorNumber: row.floorNumber,
      code: row.code,
      zone: row.zone,
      isOccupied: row.isOccupied,
      agentId: row.agentId,
      notes: row.notes,
    };
  } catch (error) {
    sanitizeDbError('Update workstation failed', error);
  }
}

export async function deleteWorkstationRecord(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(workstations)
      .where(eq(workstations.id, id))
      .returning({ id: workstations.id });
    return deleted.length > 0;
  } catch (error) {
    sanitizeDbError('Delete workstation failed', error);
  }
}

export async function createAgentRecord(input: {
  matricule: string;
  fullName: string;
  department: string;
  email: string;
  phone: string;
  floorNumber: number;
}): Promise<Agent> {
  try {
    const [row] = await db
      .insert(agents)
      .values({
        matricule: input.matricule.trim().toUpperCase(),
        fullName: input.fullName.trim(),
        department: input.department.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        floorNumber: input.floorNumber,
      })
      .returning();

    return {
      id: row.id,
      matricule: row.matricule,
      fullName: row.fullName,
      department: row.department,
      email: row.email,
      phone: row.phone,
      floorNumber: row.floorNumber,
    };
  } catch (error) {
    sanitizeDbError('Create agent failed', error);
  }
}

export async function updateAgentRecord(
  id: number,
  input: {
    matricule: string;
    fullName: string;
    department: string;
    email: string;
    phone: string;
    floorNumber: number;
  },
): Promise<Agent | null> {
  try {
    const [row] = await db
      .update(agents)
      .set({
        matricule: input.matricule.trim().toUpperCase(),
        fullName: input.fullName.trim(),
        department: input.department.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        floorNumber: input.floorNumber,
      })
      .where(eq(agents.id, id))
      .returning();

    if (!row) return null;

    return {
      id: row.id,
      matricule: row.matricule,
      fullName: row.fullName,
      department: row.department,
      email: row.email,
      phone: row.phone,
      floorNumber: row.floorNumber,
    };
  } catch (error) {
    sanitizeDbError('Update agent failed', error);
  }
}

export async function deleteAgentRecord(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(agents)
      .where(eq(agents.id, id))
      .returning({ id: agents.id });
    return deleted.length > 0;
  } catch (error) {
    sanitizeDbError('Delete agent failed', error);
  }
}
