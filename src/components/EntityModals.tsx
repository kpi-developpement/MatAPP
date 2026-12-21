import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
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
import { HP_MODELS } from '../lib/assetCodes.ts';
import type {
  AgentPayload,
  EquipmentPayload,
  WorkstationPayload,
} from '../services/inventoryApi.ts';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  size?: 'md' | 'sm' | 'lg';
}

export function ModalShell({ title, subtitle, onClose, children, size = 'md' }: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // Focus the first field on desktop (or the panel on touch devices,
    // so the on-screen keyboard doesn't pop up uninvited).
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const first = coarse
      ? panel?.querySelector<HTMLElement>('[data-autofocus]')
      : panel?.querySelector<HTMLElement>('input, select, textarea, [data-autofocus]');
    (first ?? panel)?.focus();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const focusables = panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative w-full ${
          size === 'sm' ? 'sm:max-w-md' : size === 'lg' ? 'sm:max-w-3xl' : 'sm:max-w-lg'
        } bg-white rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-[0_30px_80px_-20px_rgb(15_23_42/0.45)] ring-1 ring-slate-900/5 animate-sheet-up sm:animate-pop-in focus:outline-none`}
      >
        <div className="sm:hidden mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-200" aria-hidden="true" />
        <div className="px-5 pt-4 pb-3.5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            title="Fermer (Échap)"
            className="btn-icon -mr-1.5 -mt-1"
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
      subtitle="Les champs marqués * sont obligatoires."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700 animate-fade-in"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="eq-asset-number"
              className="field-label"
            >
              Numéro d’inventaire *
            </label>
            <input
              id="eq-asset-number"
              type="text"
              value={assetNumber}
              onChange={(e) => setAssetNumber(e.target.value)}
              placeholder="ex: PC-E1-099"
              className="input font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="eq-serial"
              className="field-label"
            >
              Numéro de série
            </label>
            <input
              id="eq-serial"
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="ex: SN1PC2048"
              className="input font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="eq-type"
              className="field-label"
            >
              Catégorie *
            </label>
            <select
              id="eq-type"
              value={type}
              onChange={(e) => setType(e.target.value as EquipmentType)}
              className="input"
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
              className="field-label"
            >
              Statut *
            </label>
            <select
              id="eq-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as EquipmentStatus)}
              className="input"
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
              className="field-label"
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
              className="input"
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
            className="field-label"
          >
            Marque &amp; Modèle *
          </label>
          <input
            id="eq-model"
            type="text"
            value={brandModel}
            onChange={(e) => setBrandModel(e.target.value)}
            placeholder="ex: HP EliteBook 840 G6"
            list="eq-model-suggestions"
            className="input"
          />
          <datalist id="eq-model-suggestions">
            {HP_MODELS[type].map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="eq-agent"
              className="field-label"
            >
              Agent affecté
            </label>
            <select
              id="eq-agent"
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="input"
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
              className="field-label"
            >
              Poste (Étage {floorNumber})
            </label>
            <select
              id="eq-ws"
              value={workstationId}
              onChange={(e) => setWorkstationId(e.target.value)}
              className="input"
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
            className="field-label"
          >
            Remarques
          </label>
          <input
            id="eq-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ex: Affectation suite à remplacement"
            className="input"
          />
        </div>

        <div className="pt-4 mt-1 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary min-h-[44px] px-4"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary min-h-[44px] px-5"
          >
            {saving ? 'Enregistrement…' : initial ? 'Enregistrer' : 'Ajouter'}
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
      subtitle="Les champs marqués * sont obligatoires."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700 animate-fade-in"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ws-code"
              className="field-label"
            >
              Code poste *
            </label>
            <input
              id="ws-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ex: E1-P11"
              className="input font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="ws-floor"
              className="field-label"
            >
              Étage *
            </label>
            <select
              id="ws-floor"
              value={floorNumber}
              onChange={(e) => setFloorNumber(Number(e.target.value))}
              className="input"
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
              className="field-label"
            >
              Zone *
            </label>
            <input
              id="ws-zone"
              type="text"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              placeholder="ex: Zone A"
              className="input"
            />
          </div>

          <div>
            <label
              htmlFor="ws-state"
              className="field-label"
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
              className="input"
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
              className="field-label"
            >
              Agent installé sur ce poste
            </label>
            <select
              id="ws-agent"
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="input"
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
            className="field-label"
          >
            Remarques
          </label>
          <input
            id="ws-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="ex: Double écran prêt"
            className="input"
          />
        </div>

        <div className="pt-4 mt-1 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary min-h-[44px] px-4"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary min-h-[44px] px-5"
          >
            {saving ? 'Enregistrement…' : initial ? 'Enregistrer' : 'Ajouter'}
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
      subtitle="Les champs marqués * sont obligatoires."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700 animate-fade-in"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ag-matricule"
              className="field-label"
            >
              Matricule *
            </label>
            <input
              id="ag-matricule"
              type="text"
              value={matricule}
              onChange={(e) => setMatricule(e.target.value)}
              placeholder="ex: AGT-120"
              className="input font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="ag-floor"
              className="field-label"
            >
              Étage *
            </label>
            <select
              id="ag-floor"
              value={floorNumber}
              onChange={(e) => setFloorNumber(Number(e.target.value))}
              className="input"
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
            className="field-label"
          >
            Nom complet *
          </label>
          <input
            id="ag-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="ex: Ilyas Benkirane"
            className="input"
          />
        </div>

        <div>
          <label
            htmlFor="ag-dept"
            className="field-label"
          >
            Service / Équipe *
          </label>
          <input
            id="ag-dept"
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="ex: Support Client FR"
            className="input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="ag-email"
              className="field-label"
            >
              Email
            </label>
            <input
              id="ag-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="agent@entreprise.ma"
              className="input"
            />
          </div>

          <div>
            <label
              htmlFor="ag-phone"
              className="field-label"
            >
              Téléphone
            </label>
            <input
              id="ag-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+212 6 ..."
              className="input"
            />
          </div>
        </div>

        <div className="pt-4 mt-1 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary min-h-[44px] px-4"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary min-h-[44px] px-5"
          >
            {saving ? 'Enregistrement…' : initial ? 'Enregistrer' : 'Ajouter'}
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
    <ModalShell title={title} onClose={onCancel} size="sm">
      <div className="flex items-start gap-3.5">
        <span className="w-10 h-10 shrink-0 rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100 flex items-center justify-center">
          <Trash2 className="w-5 h-5" aria-hidden="true" />
        </span>
        <p className="text-sm text-slate-600 leading-relaxed pt-1">{description}</p>
      </div>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          data-autofocus
          className="btn-secondary min-h-[44px] px-4"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={deleting}
          className="btn-danger min-h-[44px] px-5"
        >
          {deleting ? 'Suppression…' : 'Supprimer'}
        </button>
      </div>
    </ModalShell>
  );
}

interface ChangePasswordModalProps {
  onClose: () => void;
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
}

export function ChangePasswordModal({ onClose, onSubmit }: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      setError('Remplissez tous les champs.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(currentPassword, newPassword);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Impossible de changer le mot de passe.');
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="Changer le mot de passe"
      subtitle="Au moins 8 caractères."
      onClose={onClose}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700 animate-fade-in"
          >
            {error}
          </div>
        )}
        <div>
          <label htmlFor="pw-current" className="field-label">
            Mot de passe actuel
          </label>
          <input
            id="pw-current"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="pw-new" className="field-label">
            Nouveau mot de passe
          </label>
          <input
            id="pw-new"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="pw-confirm" className="field-label">
            Confirmer le nouveau mot de passe
          </label>
          <input
            id="pw-confirm"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="input"
          />
        </div>
        <div className="pt-4 mt-1 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} className="btn-secondary min-h-[44px] px-4">
            Annuler
          </button>
          <button type="submit" disabled={saving} className="btn-primary min-h-[44px] px-5">
            {saving ? 'Enregistrement…' : 'Changer'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
