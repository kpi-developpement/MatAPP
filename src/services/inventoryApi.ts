import { authFetch } from '../lib/firebase.ts';
import type {
  Agent,
  EquipmentItem,
  EquipmentStatus,
  EquipmentType,
  InventorySnapshot,
  Workstation,
} from '../types/inventory.ts';

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Erreur serveur (${res.status})`;
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // Ignore non-JSON body
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function fetchInventory(): Promise<InventorySnapshot> {
  const res = await authFetch('/api/inventory');
  return parseResponse<InventorySnapshot>(res);
}

export interface EquipmentPayload {
  assetNumber: string;
  serialNumber: string;
  type: EquipmentType;
  status: EquipmentStatus;
  brandModel: string;
  floorNumber: number;
  workstationId: number | null;
  agentId: number | null;
  notes: string;
}

export async function apiCreateEquipment(
  payload: EquipmentPayload,
): Promise<EquipmentItem> {
  const res = await authFetch('/api/equipment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseResponse<EquipmentItem>(res);
}

export async function apiUpdateEquipment(
  id: number,
  payload: EquipmentPayload,
): Promise<EquipmentItem> {
  const res = await authFetch(`/api/equipment/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseResponse<EquipmentItem>(res);
}

export async function apiDeleteEquipment(id: number): Promise<void> {
  const res = await authFetch(`/api/equipment/${id}`, {
    method: 'DELETE',
  });
  await parseResponse<void>(res);
}

export interface WorkstationPayload {
  floorNumber: number;
  code: string;
  zone: string;
  isOccupied: boolean;
  agentId: number | null;
  notes: string;
}

export async function apiCreateWorkstation(
  payload: WorkstationPayload,
): Promise<Workstation> {
  const res = await authFetch('/api/workstations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseResponse<Workstation>(res);
}

export async function apiUpdateWorkstation(
  id: number,
  payload: WorkstationPayload,
): Promise<Workstation> {
  const res = await authFetch(`/api/workstations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseResponse<Workstation>(res);
}

export async function apiDeleteWorkstation(id: number): Promise<void> {
  const res = await authFetch(`/api/workstations/${id}`, {
    method: 'DELETE',
  });
  await parseResponse<void>(res);
}

export interface AgentPayload {
  matricule: string;
  fullName: string;
  department: string;
  email: string;
  phone: string;
  floorNumber: number;
}

export async function apiCreateAgent(payload: AgentPayload): Promise<Agent> {
  const res = await authFetch('/api/agents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseResponse<Agent>(res);
}

export async function apiUpdateAgent(
  id: number,
  payload: AgentPayload,
): Promise<Agent> {
  const res = await authFetch(`/api/agents/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseResponse<Agent>(res);
}

export async function apiDeleteAgent(id: number): Promise<void> {
  const res = await authFetch(`/api/agents/${id}`, {
    method: 'DELETE',
  });
  await parseResponse<void>(res);
}
