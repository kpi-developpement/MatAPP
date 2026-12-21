export type EquipmentType = 'PC' | 'ECRAN' | 'CASQUE';

export type EquipmentStatus = 'PRODUCTION' | 'STOCK' | 'PANNE' | 'NOUVEAU';

export const FLOOR_NUMBERS = [1, 2, 3, 4, 5, 6] as const;
export type FloorNumber = (typeof FLOOR_NUMBERS)[number];

export const EQUIPMENT_TYPES: EquipmentType[] = ['PC', 'ECRAN', 'CASQUE'];

export const EQUIPMENT_STATUSES: EquipmentStatus[] = [
  'PRODUCTION',
  'STOCK',
  'PANNE',
  'NOUVEAU',
];

export const EQUIPMENT_TYPE_LABELS: Record<EquipmentType, string> = {
  PC: 'PC',
  ECRAN: 'Écran',
  CASQUE: 'Casque',
};

export const EQUIPMENT_TYPE_PLURALS: Record<EquipmentType, string> = {
  PC: 'PC',
  ECRAN: 'Écrans',
  CASQUE: 'Casques',
};

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  PRODUCTION: 'En production',
  STOCK: 'En stock',
  PANNE: 'En panne',
  NOUVEAU: 'Nouveaux',
};

export interface Agent {
  id: number;
  matricule: string;
  fullName: string;
  department: string;
  email: string;
  phone: string;
  floorNumber: number;
}

export interface Workstation {
  id: number;
  floorNumber: number;
  code: string;
  zone: string;
  isOccupied: boolean;
  agentId: number | null;
  notes: string;
}

export interface EquipmentItem {
  id: number;
  assetNumber: string;
  serialNumber: string;
  type: EquipmentType;
  status: EquipmentStatus;
  brandModel: string;
  floorNumber: number;
  workstationId: number | null;
  agentId: number | null;
  notes: string;
  updatedAt: string;
}

export interface StatusBreakdown {
  total: number;
  PRODUCTION: number;
  STOCK: number;
  PANNE: number;
  NOUVEAU: number;
}

export interface FloorStats {
  floorNumber: number;
  pc: StatusBreakdown;
  ecran: StatusBreakdown;
  casque: StatusBreakdown;
  totalEquipment: number;
  totalPostes: number;
  occupiedPostes: number;
  freePostes: number;
  occupancyRate: number;
}

export interface BuildingSummary {
  floors: FloorStats[];
  pc: StatusBreakdown;
  ecran: StatusBreakdown;
  casque: StatusBreakdown;
  totalEquipment: number;
  totalPostes: number;
  occupiedPostes: number;
  freePostes: number;
  occupancyRate: number;
  totalAgents: number;
}

export interface InventorySnapshot {
  agents: Agent[];
  workstations: Workstation[];
  equipment: EquipmentItem[];
}
