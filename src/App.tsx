import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Building2,
  Keyboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Monitor,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import { buildSeedInventory } from './data/seedInventory.ts';
import {
  FLOOR_NUMBERS,
  type Agent,
  type EquipmentItem,
  type EquipmentStatus,
  type EquipmentType,
  type InventorySnapshot,
  type Workstation,
} from './types/inventory.ts';
import {
  computeBuildingSummary,
  computeFloorStats,
  filterEquipment,
} from './utils/inventoryStats.ts';
import {
  apiCreateAgent,
  apiCreateEquipment,
  apiCreateWorkstation,
  apiDeleteAgent,
  apiDeleteEquipment,
  apiDeleteWorkstation,
  apiUpdateAgent,
  apiUpdateEquipment,
  apiUpdateWorkstation,
  fetchInventory,
  type AgentPayload,
  type EquipmentPayload,
  type WorkstationPayload,
} from './services/inventoryApi.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { FloorOverviewPanel } from './components/FloorOverviewPanel.tsx';
import { EquipmentTable } from './components/EquipmentTable.tsx';
import { WorkstationsView } from './components/WorkstationsView.tsx';
import { AgentsView } from './components/AgentsView.tsx';
import {
  AgentModal,
  ConfirmDeleteModal,
  EquipmentModal,
  WorkstationModal,
} from './components/EntityModals.tsx';
import { Avatar, Toaster, isTypingTarget, type ToastItem } from './components/ui.tsx';

type NavTab = 'INVENTORY' | 'POSTES' | 'AGENTS';

type DeleteTarget =
  | { kind: 'equipment'; item: EquipmentItem }
  | { kind: 'workstation'; item: Workstation }
  | { kind: 'agent'; item: Agent };

const NAV_ITEMS: { tab: NavTab; label: string; icon: typeof Monitor }[] = [
  { tab: 'INVENTORY', label: 'Inventaire', icon: Monitor },
  { tab: 'POSTES', label: 'Postes', icon: LayoutGrid },
  { tab: 'AGENTS', label: 'Agents', icon: Users },
];

const TAB_LABEL: Record<NavTab, string> = {
  INVENTORY: 'Inventaire',
  POSTES: 'Postes',
  AGENTS: 'Agents',
};

function readStored<T>(key: string, fallback: T, valid: (v: unknown) => boolean): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return valid(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function isAutostartRequested(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [demoMode, setDemoMode] = useState<boolean>(() => isAutostartRequested());
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [inventory, setInventory] = useState<InventorySnapshot>(() =>
    buildSeedInventory(),
  );
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [selectedFloor, setSelectedFloor] = useState<number | 'ALL'>(() =>
    readStored<number | 'ALL'>('parcit.floor', 'ALL', (v) =>
      v === 'ALL' || (FLOOR_NUMBERS as readonly number[]).includes(v as number),
    ),
  );
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    readStored<NavTab>('parcit.tab', 'INVENTORY', (v) =>
      v === 'INVENTORY' || v === 'POSTES' || v === 'AGENTS',
    ),
  );

  useEffect(() => {
    try {
      window.localStorage.setItem('parcit.floor', JSON.stringify(selectedFloor));
      window.localStorage.setItem('parcit.tab', JSON.stringify(activeTab));
    } catch {
      /* storage unavailable: ignore */
    }
  }, [selectedFloor, activeTab]);

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);
  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);
  const notify = useCallback(
    (message: string, kind: ToastItem['kind'] = 'success') => {
      const id = ++toastId.current;
      setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
      window.setTimeout(() => dismissToast(id), kind === 'error' ? 6000 : 3200);
    },
    [dismissToast],
  );

  const [typeFilter, setTypeFilter] = useState<EquipmentType | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<EquipmentStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [equipmentModal, setEquipmentModal] = useState<{
    open: boolean;
    item: EquipmentItem | null;
  }>({ open: false, item: null });
  const [workstationModal, setWorkstationModal] = useState<{
    open: boolean;
    item: Workstation | null;
  }>({ open: false, item: null });
  const [agentModal, setAgentModal] = useState<{
    open: boolean;
    item: Agent | null;
  }>({ open: false, item: null });
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [saving, setSaving] = useState(false);

  const loadRemoteInventory = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    try {
      const snapshot = await fetchInventory();
      setInventory(snapshot);
    } catch (err: unknown) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données.',
      );
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        setDemoMode(false);
        void loadRemoteInventory();
      }
    });
    return () => unsubscribe();
  }, [loadRemoteInventory]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'La connexion Google a échoué. Veuillez réessayer.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (user) {
      await logOut();
    }
    setDemoMode(false);
    setInventory(buildSeedInventory());
  };

  const buildingSummary = useMemo(
    () =>
      computeBuildingSummary(
        inventory.equipment,
        inventory.workstations,
        inventory.agents,
      ),
    [inventory],
  );

  const activeFloorStats = useMemo(() => {
    if (selectedFloor === 'ALL') return null;
    return computeFloorStats(
      selectedFloor,
      inventory.equipment,
      inventory.workstations,
    );
  }, [selectedFloor, inventory.equipment, inventory.workstations]);

  const filteredEquipment = useMemo(
    () =>
      filterEquipment(inventory.equipment, inventory.agents, inventory.workstations, {
        floorNumber: selectedFloor,
        type: typeFilter,
        status: statusFilter,
        query: searchQuery,
      }),
    [
      inventory.equipment,
      inventory.agents,
      inventory.workstations,
      selectedFloor,
      typeFilter,
      statusFilter,
      searchQuery,
    ],
  );

  const defaultFloorForForm = selectedFloor === 'ALL' ? 1 : selectedFloor;

  // CRUD Handlers (live PostgreSQL when signed in, deterministic state in Demo mode)
  const handleSaveEquipment = async (payload: EquipmentPayload) => {
    setSaving(true);
    try {
      if (user) {
        if (equipmentModal.item) {
          const updated = await apiUpdateEquipment(equipmentModal.item.id, payload);
          setInventory((prev) => ({
            ...prev,
            equipment: prev.equipment.map((e) => (e.id === updated.id ? updated : e)),
          }));
        } else {
          const created = await apiCreateEquipment(payload);
          setInventory((prev) => ({
            ...prev,
            equipment: [created, ...prev.equipment],
          }));
        }
      } else {
        // Demo preview local update with duplicate check
        const duplicate = inventory.equipment.find(
          (e) =>
            e.assetNumber.toUpperCase() === payload.assetNumber.toUpperCase() &&
            e.id !== equipmentModal.item?.id,
        );
        if (duplicate) {
          throw new Error('Ce numéro d’inventaire existe déjà.');
        }
        if (equipmentModal.item) {
          const updated: EquipmentItem = {
            ...equipmentModal.item,
            ...payload,
            updatedAt: new Date().toISOString(),
          };
          setInventory((prev) => ({
            ...prev,
            equipment: prev.equipment.map((e) => (e.id === updated.id ? updated : e)),
          }));
        } else {
          const nextId =
            Math.max(0, ...inventory.equipment.map((e) => e.id)) + 1;
          const created: EquipmentItem = {
            id: nextId,
            ...payload,
            updatedAt: new Date().toISOString(),
          };
          setInventory((prev) => ({
            ...prev,
            equipment: [created, ...prev.equipment],
          }));
        }
      }
      notify(
        equipmentModal.item
          ? `Matériel ${payload.assetNumber} mis à jour.`
          : `Matériel ${payload.assetNumber} ajouté.`,
      );
      setEquipmentModal({ open: false, item: null });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkstation = async (payload: WorkstationPayload) => {
    setSaving(true);
    try {
      if (user) {
        if (workstationModal.item) {
          const updated = await apiUpdateWorkstation(
            workstationModal.item.id,
            payload,
          );
          setInventory((prev) => ({
            ...prev,
            workstations: prev.workstations.map((w) =>
              w.id === updated.id ? updated : w,
            ),
          }));
        } else {
          const created = await apiCreateWorkstation(payload);
          setInventory((prev) => ({
            ...prev,
            workstations: [...prev.workstations, created],
          }));
        }
      } else {
        const duplicate = inventory.workstations.find(
          (w) =>
            w.code.toUpperCase() === payload.code.toUpperCase() &&
            w.id !== workstationModal.item?.id,
        );
        if (duplicate) {
          throw new Error('Ce code poste existe déjà.');
        }
        if (workstationModal.item) {
          const updated: Workstation = {
            ...workstationModal.item,
            ...payload,
          };
          setInventory((prev) => ({
            ...prev,
            workstations: prev.workstations.map((w) =>
              w.id === updated.id ? updated : w,
            ),
          }));
        } else {
          const nextId =
            Math.max(0, ...inventory.workstations.map((w) => w.id)) + 1;
          const created: Workstation = { id: nextId, ...payload };
          setInventory((prev) => ({
            ...prev,
            workstations: [...prev.workstations, created],
          }));
        }
      }
      notify(
        workstationModal.item
          ? `Poste ${payload.code} mis à jour.`
          : `Poste ${payload.code} ajouté.`,
      );
      setWorkstationModal({ open: false, item: null });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleWorkstationOccupancy = async (ws: Workstation) => {
    const nextPayload: WorkstationPayload = {
      floorNumber: ws.floorNumber,
      code: ws.code,
      zone: ws.zone,
      isOccupied: !ws.isOccupied,
      agentId: !ws.isOccupied ? ws.agentId : null,
      notes: ws.notes,
    };
    if (user) {
      try {
        const updated = await apiUpdateWorkstation(ws.id, nextPayload);
        setInventory((prev) => ({
          ...prev,
          workstations: prev.workstations.map((w) =>
            w.id === updated.id ? updated : w,
          ),
        }));
      } catch (err: unknown) {
        notify(
          err instanceof Error
            ? err.message
            : 'Erreur lors de la mise à jour du poste.',
          'error',
        );
        return;
      }
    } else {
      setInventory((prev) => ({
        ...prev,
        workstations: prev.workstations.map((w) =>
          w.id === ws.id ? { ...w, ...nextPayload } : w,
        ),
      }));
    }
    notify(
      nextPayload.isOccupied
        ? `Poste ${ws.code} marqué occupé.`
        : `Poste ${ws.code} libéré.`,
    );
  };

  const handleSaveAgent = async (payload: AgentPayload) => {
    setSaving(true);
    try {
      if (user) {
        if (agentModal.item) {
          const updated = await apiUpdateAgent(agentModal.item.id, payload);
          setInventory((prev) => ({
            ...prev,
            agents: prev.agents.map((a) => (a.id === updated.id ? updated : a)),
          }));
        } else {
          const created = await apiCreateAgent(payload);
          setInventory((prev) => ({
            ...prev,
            agents: [created, ...prev.agents],
          }));
        }
      } else {
        const duplicate = inventory.agents.find(
          (a) =>
            a.matricule.toUpperCase() === payload.matricule.toUpperCase() &&
            a.id !== agentModal.item?.id,
        );
        if (duplicate) {
          throw new Error('Ce matricule existe déjà.');
        }
        if (agentModal.item) {
          const updated: Agent = { ...agentModal.item, ...payload };
          setInventory((prev) => ({
            ...prev,
            agents: prev.agents.map((a) => (a.id === updated.id ? updated : a)),
          }));
        } else {
          const nextId = Math.max(0, ...inventory.agents.map((a) => a.id)) + 1;
          const created: Agent = { id: nextId, ...payload };
          setInventory((prev) => ({
            ...prev,
            agents: [created, ...prev.agents],
          }));
        }
      }
      notify(
        agentModal.item
          ? `Agent ${payload.fullName} mis à jour.`
          : `Agent ${payload.fullName} ajouté.`,
      );
      setAgentModal({ open: false, item: null });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      if (deleteTarget.kind === 'equipment') {
        if (user) await apiDeleteEquipment(deleteTarget.item.id);
        setInventory((prev) => ({
          ...prev,
          equipment: prev.equipment.filter((e) => e.id !== deleteTarget.item.id),
        }));
      } else if (deleteTarget.kind === 'workstation') {
        if (user) await apiDeleteWorkstation(deleteTarget.item.id);
        setInventory((prev) => ({
          ...prev,
          workstations: prev.workstations.filter(
            (w) => w.id !== deleteTarget.item.id,
          ),
          equipment: prev.equipment.map((e) =>
            e.workstationId === deleteTarget.item.id
              ? { ...e, workstationId: null }
              : e,
          ),
        }));
      } else {
        if (user) await apiDeleteAgent(deleteTarget.item.id);
        setInventory((prev) => ({
          ...prev,
          agents: prev.agents.filter((a) => a.id !== deleteTarget.item.id),
          workstations: prev.workstations.map((w) =>
            w.agentId === deleteTarget.item.id
              ? { ...w, agentId: null, isOccupied: false }
              : w,
          ),
          equipment: prev.equipment.map((e) =>
            e.agentId === deleteTarget.item.id ? { ...e, agentId: null } : e,
          ),
        }));
      }
      notify(
        deleteTarget.kind === 'equipment'
          ? `Matériel ${deleteTarget.item.assetNumber} supprimé.`
          : deleteTarget.kind === 'workstation'
            ? `Poste ${deleteTarget.item.code} supprimé.`
            : `Agent ${deleteTarget.item.fullName} supprimé.`,
      );
      setDeleteTarget(null);
    } catch (err: unknown) {
      notify(
        err instanceof Error ? err.message : 'Erreur lors de la suppression.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePrimaryAction = () => {
    if (activeTab === 'POSTES') {
      setWorkstationModal({ open: true, item: null });
    } else if (activeTab === 'AGENTS') {
      setAgentModal({ open: true, item: null });
    } else {
      setEquipmentModal({ open: true, item: null });
    }
  };

  const primaryActionLabel =
    activeTab === 'POSTES'
      ? 'Ajouter poste'
      : activeTab === 'AGENTS'
        ? 'Ajouter agent'
        : 'Ajouter matériel';

  const anyModalOpen =
    equipmentModal.open || workstationModal.open || agentModal.open || deleteTarget !== null;
  const inApp = Boolean(user) || demoMode;

  // Keyboard shortcuts: N = new, / = search, 0 = global, 1-6 = floors, I/P/A = tabs
  useEffect(() => {
    if (!inApp) return;
    const onKey = (e: KeyboardEvent) => {
      if (anyModalOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        handlePrimaryAction();
      } else if (key === '/') {
        const input = document.getElementById(
          activeTab === 'AGENTS' ? 'agents-search' : 'equipment-search',
        );
        if (input) {
          e.preventDefault();
          input.focus();
        }
      } else if (key === '0') {
        setSelectedFloor('ALL');
      } else if (/^[1-6]$/.test(key)) {
        setSelectedFloor(Number(key));
      } else if (key === 'i') {
        setActiveTab('INVENTORY');
      } else if (key === 'p') {
        setActiveTab('POSTES');
      } else if (key === 'a') {
        setActiveTab('AGENTS');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const scrollToList = () => {
    window.requestAnimationFrame(() => {
      document
        .getElementById('equipment-list')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  if (!authReady && !demoMode) {
    return (
      <div className="min-h-screen auth-bg relative flex items-center justify-center p-6">
        <div className="relative flex flex-col items-center gap-4 animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-linear-to-br from-indigo-400 to-sky-500 text-white flex items-center justify-center shadow-[0_10px_30px_-8px_rgb(99_102_241/0.8)] animate-pulse">
            <Building2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm text-indigo-100/80">Chargement de ParcIT…</p>
        </div>
      </div>
    );
  }

  if (!user && !demoMode) {
    return (
      <AuthGate
        onGoogleSignIn={handleGoogleSignIn}
        onEnterDemo={() => setDemoMode(true)}
        loading={authLoading}
        error={authError}
      />
    );
  }

  const floorLabel =
    selectedFloor === 'ALL' ? 'Vue globale' : `Étage ${selectedFloor}`;
  const floorSubtitle =
    selectedFloor === 'ALL'
      ? `${buildingSummary.totalEquipment} équipements · ${buildingSummary.occupiedPostes}/${buildingSummary.totalPostes} postes occupés`
      : activeFloorStats
        ? `${activeFloorStats.totalEquipment} équipements · ${activeFloorStats.occupiedPostes}/${activeFloorStats.totalPostes} postes occupés`
        : '';

  return (
    <div className="min-h-screen text-slate-900 flex">
      {/* Animated background */}
      <div className="app-bg" aria-hidden="true">
        <div className="blob blob-1" />
        <div className="blob blob-2" />
        <div className="blob blob-3" />
      </div>

      {/* Desktop sidebar */}
      <aside className="sidebar-bg hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 z-30 text-slate-300">
        <div className="h-16 px-5 flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-linear-to-br from-indigo-400 to-sky-500 text-white flex items-center justify-center shadow-[0_8px_20px_-6px_rgb(99_102_241/0.8)]">
            <Building2 className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-bold font-display tracking-tight text-white">ParcIT</span>
            <span className="block text-[11px] text-slate-400">
              {user ? 'Données en direct' : 'Mode démo'}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-6">
          <nav aria-label="Navigation principale" className="space-y-1">
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Modules
            </p>
            {NAV_ITEMS.map(({ tab, label, icon: Icon }) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-white/10 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-linear-to-b from-indigo-400 to-sky-400 animate-fade-in" aria-hidden="true" />
                  )}
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-300' : ''}`} aria-hidden="true" />
                  <span className="flex-1 text-left">{label}</span>
                  <span className="kbd border-white/10 bg-white/5 text-slate-500">{label[0]}</span>
                </button>
              );
            })}
          </nav>

          <nav aria-label="Sélection des étages" className="space-y-1">
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Étages
            </p>
            <button
              type="button"
              onClick={() => setSelectedFloor('ALL')}
              aria-current={selectedFloor === 'ALL' ? 'true' : undefined}
              className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-sm flex items-center justify-between transition-colors duration-150 cursor-pointer ${
                selectedFloor === 'ALL'
                  ? 'bg-linear-to-r from-indigo-500 to-indigo-600 text-white font-medium shadow-[0_8px_20px_-8px_rgb(99_102_241/0.9)]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span>Vue globale</span>
              <span className="text-xs font-mono tabular-nums opacity-70">
                {buildingSummary.totalEquipment}
              </span>
            </button>

            {FLOOR_NUMBERS.map((floor) => {
              const st = buildingSummary.floors[floor - 1];
              const active = selectedFloor === floor;
              const rate = st.totalPostes ? (st.occupiedPostes / st.totalPostes) * 100 : 0;
              return (
                <button
                  key={floor}
                  type="button"
                  onClick={() => setSelectedFloor(floor)}
                  aria-current={active ? 'true' : undefined}
                  className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-sm flex items-center gap-3 transition-colors duration-150 cursor-pointer ${
                    active
                      ? 'bg-linear-to-r from-indigo-500 to-indigo-600 text-white font-medium shadow-[0_8px_20px_-8px_rgb(99_102_241/0.9)]'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="w-16 text-left">Étage {floor}</span>
                  <span className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                    <span
                      className={`block h-full rounded-full ${active ? 'bg-white' : 'bg-indigo-400/70'}`}
                      style={{ width: `${rate}%` }}
                    />
                  </span>
                  <span className="text-xs font-mono tabular-nums opacity-70">
                    {st.occupiedPostes}/{st.totalPostes}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="mx-1 rounded-xl border border-white/10 bg-white/5 p-3 text-[11px] text-slate-400 space-y-1.5">
            <p className="flex items-center gap-1.5 font-semibold text-slate-300">
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" /> Raccourcis
            </p>
            <p className="flex justify-between"><span>Ajouter</span><span className="kbd border-white/10 bg-white/5 text-slate-400">N</span></p>
            <p className="flex justify-between"><span>Rechercher</span><span className="kbd border-white/10 bg-white/5 text-slate-400">/</span></p>
            <p className="flex justify-between"><span>Étage 1–6 · global</span><span className="kbd border-white/10 bg-white/5 text-slate-400">1–6 · 0</span></p>
          </div>
        </div>

        <div className="p-3 border-t border-white/10">
          {user ? (
            <div className="flex items-center gap-2.5 px-1.5">
              <Avatar name={user.displayName || user.email || 'Utilisateur'} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-white truncate">{user.displayName || 'Connecté'}</p>
                <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Déconnexion"
                title="Déconnexion"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authLoading}
              className="btn w-full bg-white/10 text-white hover:bg-white/15 border border-white/10"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Connexion Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/70 backdrop-blur-xl border-b border-slate-200/70">
          <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 max-w-7xl mx-auto w-full">
            <div className="flex items-center gap-3 min-w-0">
              <div className="lg:hidden w-9 h-9 rounded-xl bg-linear-to-br from-indigo-500 to-sky-500 text-white flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate leading-tight">
                  {floorLabel}
                  <span className="font-medium text-slate-400"> · {TAB_LABEL[activeTab]}</span>
                </h1>
                <p className="hidden sm:block text-xs text-slate-500 truncate tabular-nums">
                  {floorSubtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!user && (
                <span className="hidden md:inline-flex badge bg-amber-50 text-amber-700 ring-amber-600/25">
                  Mode démo
                </span>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() => void loadRemoteInventory()}
                  disabled={dataLoading}
                  aria-label="Actualiser les données"
                  title="Actualiser"
                  className="btn-icon"
                >
                  <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={handlePrimaryAction}
                title={`${primaryActionLabel} (N)`}
                className="btn-primary"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{primaryActionLabel}</span>
                <span className="sm:hidden">Ajouter</span>
              </button>
            </div>
          </div>

          {/* Mobile floor chips */}
          <div className="lg:hidden px-4 pb-3 overflow-x-auto no-scrollbar" aria-label="Sélecteur d’étages">
            <div className="flex items-center gap-2 w-max">
              {(['ALL', ...FLOOR_NUMBERS] as const).map((floor) => {
                const active = selectedFloor === floor;
                return (
                  <button
                    key={floor}
                    type="button"
                    onClick={() => setSelectedFloor(floor)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-[background-color,color,box-shadow] duration-150 cursor-pointer active:scale-95 ${
                      active
                        ? 'bg-slate-900 text-white shadow-[0_6px_14px_-6px_rgb(15_23_42/0.6)]'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200'
                    }`}
                  >
                    {floor === 'ALL' ? 'Global' : `Étage ${floor}`}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        <main
          key={`${activeTab}-${selectedFloor}`}
          className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-28 lg:pb-12 space-y-5 sm:space-y-6"
        >
          {dataError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50/90 text-sm text-rose-700 flex items-center justify-between gap-3 animate-fade-in"
            >
              <span>{dataError}</span>
              <div className="flex items-center gap-3 shrink-0">
                {user && (
                  <button
                    type="button"
                    onClick={() => void loadRemoteInventory()}
                    className="text-xs font-semibold underline cursor-pointer"
                  >
                    Réessayer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDataError(null)}
                  className="text-xs font-medium underline cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4" aria-busy="true" aria-label="Chargement">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-32" />
                ))}
              </div>
              <div className="skeleton h-48" />
              <div className="skeleton h-72" />
            </div>
          ) : (
            <>
              {activeTab === 'INVENTORY' && (
                <>
                  <FloorOverviewPanel
                    selectedFloor={selectedFloor}
                    floorStats={activeFloorStats}
                    buildingSummary={buildingSummary}
                    onSelectFloor={(floor) => {
                      setSelectedFloor(floor);
                      setTypeFilter('ALL');
                      setStatusFilter('ALL');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onQuickFilter={(type, status) => {
                      setTypeFilter(type);
                      setStatusFilter(status);
                      scrollToList();
                    }}
                  />

                  <EquipmentTable
                    items={filteredEquipment}
                    agents={inventory.agents}
                    workstations={inventory.workstations}
                    typeFilter={typeFilter}
                    statusFilter={statusFilter}
                    searchQuery={searchQuery}
                    onTypeFilterChange={setTypeFilter}
                    onStatusFilterChange={setStatusFilter}
                    onSearchQueryChange={setSearchQuery}
                    onResetFilters={() => {
                      setTypeFilter('ALL');
                      setStatusFilter('ALL');
                      setSearchQuery('');
                    }}
                    onAddEquipment={() => setEquipmentModal({ open: true, item: null })}
                    onEditEquipment={(item) => setEquipmentModal({ open: true, item })}
                    onDeleteEquipment={(item) => setDeleteTarget({ kind: 'equipment', item })}
                  />
                </>
              )}

              {activeTab === 'POSTES' && (
                <WorkstationsView
                  selectedFloor={selectedFloor}
                  workstations={inventory.workstations}
                  agents={inventory.agents}
                  equipment={inventory.equipment}
                  onAddWorkstation={() => setWorkstationModal({ open: true, item: null })}
                  onEditWorkstation={(item) => setWorkstationModal({ open: true, item })}
                  onToggleOccupancy={handleToggleWorkstationOccupancy}
                  onDeleteWorkstation={(item) => setDeleteTarget({ kind: 'workstation', item })}
                />
              )}

              {activeTab === 'AGENTS' && (
                <AgentsView
                  selectedFloor={selectedFloor}
                  agents={inventory.agents}
                  workstations={inventory.workstations}
                  equipment={inventory.equipment}
                  onAddAgent={() => setAgentModal({ open: true, item: null })}
                  onEditAgent={(item) => setAgentModal({ open: true, item })}
                  onDeleteAgent={(item) => setDeleteTarget({ kind: 'agent', item })}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-30 h-16 rounded-2xl bg-slate-900/90 backdrop-blur-xl shadow-[0_16px_40px_-12px_rgb(15_23_42/0.6)] ring-1 ring-white/10 grid grid-cols-4 items-center px-1.5"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        {NAV_ITEMS.map(({ tab, label, icon: Icon }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-current={active ? 'page' : undefined}
              className={`h-[52px] mx-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors duration-150 ${
                active ? 'bg-white/10 text-white' : 'text-slate-400'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-indigo-300' : ''}`} aria-hidden="true" />
              <span className="text-[11px] font-medium">{label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            if (user) void handleSignOut();
            else void handleGoogleSignIn();
          }}
          className="h-[52px] mx-0.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-400 cursor-pointer"
        >
          {user ? (
            <>
              <LogOut className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium">Sortir</span>
            </>
          ) : (
            <>
              <LogIn className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium">Connexion</span>
            </>
          )}
        </button>
      </nav>

      {/* Modals */}
      {equipmentModal.open && (
        <EquipmentModal
          initial={equipmentModal.item}
          defaultFloor={defaultFloorForForm}
          agents={inventory.agents}
          workstations={inventory.workstations}
          saving={saving}
          onClose={() => setEquipmentModal({ open: false, item: null })}
          onSubmit={handleSaveEquipment}
        />
      )}

      {workstationModal.open && (
        <WorkstationModal
          initial={workstationModal.item}
          defaultFloor={defaultFloorForForm}
          agents={inventory.agents}
          saving={saving}
          onClose={() => setWorkstationModal({ open: false, item: null })}
          onSubmit={handleSaveWorkstation}
        />
      )}

      {agentModal.open && (
        <AgentModal
          initial={agentModal.item}
          defaultFloor={defaultFloorForForm}
          saving={saving}
          onClose={() => setAgentModal({ open: false, item: null })}
          onSubmit={handleSaveAgent}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title="Confirmer la suppression"
          description={
            deleteTarget.kind === 'equipment'
              ? `Supprimer définitivement le matériel ${deleteTarget.item.assetNumber} ?`
              : deleteTarget.kind === 'workstation'
                ? `Supprimer le poste ${deleteTarget.item.code} ? Le matériel lié sera simplement détaché.`
                : `Supprimer l’agent ${deleteTarget.item.fullName} (${deleteTarget.item.matricule}) ? Son poste et son matériel resteront dans l’inventaire.`
          }
          deleting={saving}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
