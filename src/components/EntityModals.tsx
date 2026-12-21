import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABELS,
  FLOOR_NUMBERS,
  type Agent,
  type EquipmentItem,
  type EquipmentStatus,
  type EquipmentType,
  type Workstation,
} from '../types/inventory.ts';
import {
  validateAgentInput,
  validateEquipmentInput,
  validateWorkstationInput,
} from '../utils/inventoryStats.ts';
import type {
  AgentPayload,
  EquipmentPayload,
  WorkstationPayload,
} from '../services/inventoryApi.ts';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, onClose, children }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full sm:max-w-lg bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

interface EquipmentModalProps {
  initial: EquipmentItem | null;
  defaultFloor: number;
  agents: Agent[];
  workstations: Workstation[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: EquipmentPayload) => Promise<void>;
}

export function EquipmentModal({
  initial,
  defaultFloor,
  agents,
  workstations,
  saving,
  onClose,
  onSubmit,
}: EquipmentModalProps) {
  const [assetNumber, setAssetNumber] = useState(initial?.assetNumber ?? '');
  const [serialNumber, setSerialNumber] = useState(initial?.serialNumber ?? '');
  const [type, setType] = useState<EquipmentType>(initial?.type ?? 'PC');
  const [status, setStatus] = useState<EquipmentStatus>(
    initial?.status ?? 'PRODUCTION',
  );
  const [brandModel, setBrandModel] = useState(initial?.brandModel ?? '');
  const [floorNumber, setFloorNumber] = useState<number>(
    initial?.floorNumber ?? defaultFloor,
  );
  const [workstationId, setWorkstationId] = useState<string>(
    initial?.workstationId ? String(initial.workstationId) : '',
  );
  const [agentId, setAgentId] = useState<string>(
    initial?.agentId ? String(initial.agentId) : '',
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const floorWorkstations = workstations.filter(
    (w) => w.floorNumber === floorNumber,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateEquipmentInput({
      assetNumber,
      brandModel,
      type,
      status,
      floorNumber,
    });
    if (!check.valid) {
      setError(check.error ?? 'Vérifiez les champs obligatoires.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        assetNumber: assetNumber.trim().toUpperCase(),
        serialNumber: serialNumber.trim(),
        type,
        status,
        brandModel: brandModel.trim(),
        floorNumber,
        workstationId: workstationId ? Number(workstationId) : null,
        agentId: agentId ? Number(agentId) : null,
        notes: notes.trim(),
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer.',
      );
    }
  };

  return (
    <ModalShell
      title={initial ? `Modifier ${initial.assetNumber}` : 'Ajouter un matériel'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="eq-asset-number"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Numéro d’inventaire *
            </label>
            <input
              id="eq-asset-number"
              type="text"
              value={assetNumber}
              onChange={(e) => setAssetNumber(e.target.value)}
              placeholder="ex: PC-E1-099"
              className="w-full min-h-[40px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label
              htmlFor="eq-serial"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Numéro de série
            </label>
            <input
              id="eq-serial"
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="ex: SN1PC2048"
              className="w-full min-h-[40px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="eq-type"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Catégorie *
            </label>
            <select
              id="eq-type"
              value={type}
              onChange={(e) => setType(e.target.value as EquipmentType)}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {EQUIPMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EQUIPMENT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="eq-status"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Statut *
            </label>
            <select
              id="eq-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as EquipmentStatus)}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {EQUIPMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EQUIPMENT_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="eq-floor"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Étage *
            </label>
            <select
              id="eq-floor"
              value={floorNumber}
              onChange={(e) => {
                setFloorNumber(Number(e.target.value));
                setWorkstationId('');
              }}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {FLOOR_NUMBERS.map((f) => (
                <option key={f} value={f}>
                  Étage {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="eq-model"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Marque &amp; Modèle *
          </label>
          <input
            id="eq-model"
            type="text"
            value={brandModel}
            onChange={(e) => setBrandModel(e.target.value)}
            placeholder="ex: Dell OptiPlex 7010"
            className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="eq-agent"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Agent affecté
            </label>
            <select
              id="eq-agent"
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              <option value="">Non affecté</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName} ({a.matricule} · E{a.floorNumber})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="eq-ws"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Poste (Étage {floorNumber})
            </label>
            <select
              id="eq-ws"
              value={workstationId}
              onChange={(e) => setWorkstationId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              <option value="">Aucun poste</option>
              {floorWorkstations.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} ({w.zone} · {w.isOccupied ? 'Occupé' : 'Libre'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="eq-notes"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Remarques
          </label>
          <input
            id="eq-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ex: Affectation suite à remplacement"
            className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface WorkstationModalProps {
  initial: Workstation | null;
  defaultFloor: number;
  agents: Agent[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: WorkstationPayload) => Promise<void>;
}

export function WorkstationModal({
  initial,
  defaultFloor,
  agents,
  saving,
  onClose,
  onSubmit,
}: WorkstationModalProps) {
  const [code, setCode] = useState(initial?.code ?? '');
  const [floorNumber, setFloorNumber] = useState<number>(
    initial?.floorNumber ?? defaultFloor,
  );
  const [zone, setZone] = useState(initial?.zone ?? 'Zone A');
  const [isOccupied, setIsOccupied] = useState<boolean>(
    initial?.isOccupied ?? false,
  );
  const [agentId, setAgentId] = useState<string>(
    initial?.agentId ? String(initial.agentId) : '',
  );
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateWorkstationInput({ code, zone, floorNumber });
    if (!check.valid) {
      setError(check.error ?? 'Vérifiez les champs obligatoires.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        code: code.trim().toUpperCase(),
        floorNumber,
        zone: zone.trim(),
        isOccupied,
        agentId: isOccupied && agentId ? Number(agentId) : null,
        notes: notes.trim(),
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer le poste.',
      );
    }
  };

  return (
    <ModalShell
      title={initial ? `Modifier poste ${initial.code}` : 'Ajouter un poste'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ws-code"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Code poste *
            </label>
            <input
              id="ws-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ex: E1-P11"
              className="w-full min-h-[40px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="ws-floor"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Étage *
            </label>
            <select
              id="ws-floor"
              value={floorNumber}
              onChange={(e) => setFloorNumber(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {FLOOR_NUMBERS.map((f) => (
                <option key={f} value={f}>
                  Étage {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ws-zone"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Zone *
            </label>
            <input
              id="ws-zone"
              type="text"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              placeholder="ex: Zone A"
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="ws-state"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              État du poste
            </label>
            <select
              id="ws-state"
              value={isOccupied ? 'OCCUPIED' : 'FREE'}
              onChange={(e) => {
                const occ = e.target.value === 'OCCUPIED';
                setIsOccupied(occ);
                if (!occ) setAgentId('');
              }}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              <option value="FREE">Libre</option>
              <option value="OCCUPIED">Occupé</option>
            </select>
          </div>
        </div>

        {isOccupied && (
          <div>
            <label
              htmlFor="ws-agent"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Agent installé sur ce poste
            </label>
            <select
              id="ws-agent"
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              <option value="">Occupé sans agent nommé</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fullName} ({a.matricule} · E{a.floorNumber})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor="ws-notes"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Remarques
          </label>
          <input
            id="ws-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ex: Double écran prêt"
            className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface AgentModalProps {
  initial: Agent | null;
  defaultFloor: number;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: AgentPayload) => Promise<void>;
}

export function AgentModal({
  initial,
  defaultFloor,
  saving,
  onClose,
  onSubmit,
}: AgentModalProps) {
  const [matricule, setMatricule] = useState(initial?.matricule ?? '');
  const [fullName, setFullName] = useState(initial?.fullName ?? '');
  const [department, setDepartment] = useState(initial?.department ?? '');
  const [floorNumber, setFloorNumber] = useState<number>(
    initial?.floorNumber ?? defaultFloor,
  );
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateAgentInput({
      matricule,
      fullName,
      department,
      floorNumber,
    });
    if (!check.valid) {
      setError(check.error ?? 'Vérifiez les champs obligatoires.');
      return;
    }
    setError(null);
    try {
      await onSubmit({
        matricule: matricule.trim().toUpperCase(),
        fullName: fullName.trim(),
        department: department.trim(),
        email: email.trim(),
        phone: phone.trim(),
        floorNumber,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer l’agent.',
      );
    }
  };

  return (
    <ModalShell
      title={initial ? `Modifier ${initial.fullName}` : 'Ajouter un agent'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ag-matricule"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Matricule *
            </label>
            <input
              id="ag-matricule"
              type="text"
              value={matricule}
              onChange={(e) => setMatricule(e.target.value)}
              placeholder="ex: AGT-120"
              className="w-full min-h-[40px] px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="ag-floor"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Étage *
            </label>
            <select
              id="ag-floor"
              value={floorNumber}
              onChange={(e) => setFloorNumber(Number(e.target.value))}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-600"
            >
              {FLOOR_NUMBERS.map((f) => (
                <option key={f} value={f}>
                  Étage {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="ag-name"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Nom complet *
          </label>
          <input
            id="ag-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="ex: Ilyas Benkirane"
            className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div>
          <label
            htmlFor="ag-dept"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Service / Équipe *
          </label>
          <input
            id="ag-dept"
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="ex: Support Client FR"
            className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ag-email"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Email
            </label>
            <input
              id="ag-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="agent@entreprise.ma"
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="ag-phone"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Téléphone
            </label>
            <input
              id="ag-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+212 6 ..."
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface ConfirmDeleteModalProps {
  title: string;
  description: string;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmDeleteModal({
  title,
  description,
  deleting,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <ModalShell title={title} onClose={onCancel}>
      <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
      <div className="mt-5 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 cursor-pointer"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={deleting}
          className="min-h-[42px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
        >
          {deleting ? 'Suppression...' : 'Supprimer'}
        </button>
      </div>
    </ModalShell>
  );
}
