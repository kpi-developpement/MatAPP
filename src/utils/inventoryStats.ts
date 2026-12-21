import {
  FLOOR_NUMBERS,
  type Agent,
  type BuildingSummary,
  type EquipmentItem,
  type EquipmentStatus,
  type EquipmentType,
  type FloorStats,
  type StatusBreakdown,
  type Workstation,
} from '../types/inventory.ts';

function emptyBreakdown(): StatusBreakdown {
  return {
    total: 0,
    PRODUCTION: 0,
    STOCK: 0,
    PANNE: 0,
    NOUVEAU: 0,
  };
}

function addBreakdowns(target: StatusBreakdown, source: StatusBreakdown): void {
  target.total += source.total;
  target.PRODUCTION += source.PRODUCTION;
  target.STOCK += source.STOCK;
  target.PANNE += source.PANNE;
  target.NOUVEAU += source.NOUVEAU;
}

export function computeFloorStats(
  floorNumber: number,
  equipment: EquipmentItem[],
  workstations: Workstation[],
): FloorStats {
  const pc = emptyBreakdown();
  const ecran = emptyBreakdown();
  const casque = emptyBreakdown();

  for (const item of equipment) {
    if (item.floorNumber !== floorNumber) continue;
    const target =
      item.type === 'PC' ? pc : item.type === 'ECRAN' ? ecran : casque;
    target.total += 1;
    target[item.status] += 1;
  }

  let totalPostes = 0;
  let occupiedPostes = 0;
  let freePostes = 0;

  for (const ws of workstations) {
    if (ws.floorNumber !== floorNumber) continue;
    totalPostes += 1;
    if (ws.isOccupied) {
      occupiedPostes += 1;
    } else {
      freePostes += 1;
    }
  }

  const occupancyRate =
    totalPostes > 0 ? Math.round((occupiedPostes / totalPostes) * 100) : 0;

  return {
    floorNumber,
    pc,
    ecran,
    casque,
    totalEquipment: pc.total + ecran.total + casque.total,
    totalPostes,
    occupiedPostes,
    freePostes,
    occupancyRate,
  };
}

export function computeBuildingSummary(
  equipment: EquipmentItem[],
  workstations: Workstation[],
  agents: Agent[],
): BuildingSummary {
  const floors = FLOOR_NUMBERS.map((floorNumber) =>
    computeFloorStats(floorNumber, equipment, workstations),
  );

  const pc = emptyBreakdown();
  const ecran = emptyBreakdown();
  const casque = emptyBreakdown();
  let totalPostes = 0;
  let occupiedPostes = 0;
  let freePostes = 0;

  for (const f of floors) {
    addBreakdowns(pc, f.pc);
    addBreakdowns(ecran, f.ecran);
    addBreakdowns(casque, f.casque);
    totalPostes += f.totalPostes;
    occupiedPostes += f.occupiedPostes;
    freePostes += f.freePostes;
  }

  const occupancyRate =
    totalPostes > 0 ? Math.round((occupiedPostes / totalPostes) * 100) : 0;

  return {
    floors,
    pc,
    ecran,
    casque,
    totalEquipment: pc.total + ecran.total + casque.total,
    totalPostes,
    occupiedPostes,
    freePostes,
    occupancyRate,
    totalAgents: agents.length,
  };
}

export interface EquipmentFilters {
  floorNumber: number | 'ALL';
  type: EquipmentType | 'ALL';
  status: EquipmentStatus | 'ALL';
  query: string;
}

export function filterEquipment(
  equipment: EquipmentItem[],
  agents: Agent[],
  workstations: Workstation[],
  filters: EquipmentFilters,
): EquipmentItem[] {
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const wsMap = new Map(workstations.map((w) => [w.id, w]));
  const normalizedQuery = filters.query.trim().toLowerCase();

  return equipment.filter((item) => {
    if (filters.floorNumber !== 'ALL' && item.floorNumber !== filters.floorNumber) {
      return false;
    }
    if (filters.type !== 'ALL' && item.type !== filters.type) {
      return false;
    }
    if (filters.status !== 'ALL' && item.status !== filters.status) {
      return false;
    }
    if (normalizedQuery) {
      const agent = item.agentId ? agentMap.get(item.agentId) : undefined;
      const ws = item.workstationId ? wsMap.get(item.workstationId) : undefined;
      const haystack = [
        item.assetNumber,
        item.serialNumber,
        item.brandModel,
        item.notes,
        agent?.fullName ?? '',
        agent?.matricule ?? '',
        ws?.code ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateEquipmentInput(input: {
  assetNumber: string;
  brandModel: string;
  type: string;
  status: string;
  floorNumber: number;
}): ValidationResult {
  if (!input.assetNumber.trim()) {
    return { valid: false, error: 'Le numéro d’inventaire (ex: PC-E1-001) est obligatoire.' };
  }
  if (!input.brandModel.trim()) {
    return { valid: false, error: 'La marque / modèle est obligatoire.' };
  }
  if (!['PC', 'ECRAN', 'CASQUE'].includes(input.type)) {
    return { valid: false, error: 'Type de matériel invalide.' };
  }
  if (!['PRODUCTION', 'STOCK', 'PANNE', 'NOUVEAU'].includes(input.status)) {
    return { valid: false, error: 'Statut de matériel invalide.' };
  }
  if (!Number.isInteger(input.floorNumber) || input.floorNumber < 1 || input.floorNumber > 6) {
    return { valid: false, error: 'L’étage doit être compris entre 1 et 6.' };
  }
  return { valid: true };
}

export function validateWorkstationInput(input: {
  code: string;
  zone: string;
  floorNumber: number;
}): ValidationResult {
  if (!input.code.trim()) {
    return { valid: false, error: 'Le code du poste (ex: E1-P01) est obligatoire.' };
  }
  if (!input.zone.trim()) {
    return { valid: false, error: 'La zone du poste est obligatoire.' };
  }
  if (!Number.isInteger(input.floorNumber) || input.floorNumber < 1 || input.floorNumber > 6) {
    return { valid: false, error: 'L’étage doit être compris entre 1 et 6.' };
  }
  return { valid: true };
}

export function validateAgentInput(input: {
  matricule: string;
  fullName: string;
  department: string;
  floorNumber: number;
}): ValidationResult {
  if (!input.matricule.trim()) {
    return { valid: false, error: 'Le matricule agent est obligatoire.' };
  }
  if (!input.fullName.trim()) {
    return { valid: false, error: 'Le nom complet de l’agent est obligatoire.' };
  }
  if (!input.department.trim()) {
    return { valid: false, error: 'Le service / équipe est obligatoire.' };
  }
  if (!Number.isInteger(input.floorNumber) || input.floorNumber < 1 || input.floorNumber > 6) {
    return { valid: false, error: 'L’étage doit être compris entre 1 et 6.' };
  }
  return { valid: true };
}
