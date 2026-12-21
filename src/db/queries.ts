import { asc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { agents, equipment, users, workstations } from './schema.ts';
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

export async function getOrCreateOperator(
  uid: string,
  email: string,
  displayName: string,
) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName },
      })
      .returning();
    return result[0];
  } catch (error) {
    sanitizeDbError('Operator upsert failed', error);
  }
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
