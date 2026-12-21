import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Building2,
  LayoutGrid,
  LogIn,
  LogOut,
  Monitor,
  Plus,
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

type NavTab = 'INVENTORY' | 'POSTES' | 'AGENTS';

type DeleteTarget =
  | { kind: 'equipment'; item: EquipmentItem }
  | { kind: 'workstation'; item: Workstation }
  | { kind: 'agent'; item: Agent };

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

  const [selectedFloor, setSelectedFloor] = useState<number | 'ALL'>(1);
  const [activeTab, setActiveTab] = useState<NavTab>('INVENTORY');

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
        setDataError(
          err instanceof Error
            ? err.message
            : 'Erreur lors de la mise à jour du poste.',
        );
      }
    } else {
      setInventory((prev) => ({
        ...prev,
        workstations: prev.workstations.map((w) =>
          w.id === ws.id ? { ...w, ...nextPayload } : w,
        ),
      }));
    }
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
      setDeleteTarget(null);
    } catch (err: unknown) {
      setDataError(
        err instanceof Error ? err.message : 'Erreur lors de la suppression.',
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

  if (!authReady && !demoMode) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500">Chargement de ParcIT...</p>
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
    selectedFloor === 'ALL'
      ? 'Vue globale (6 étages)'
      : `Étage ${selectedFloor}`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (240px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-14 px-5 flex items-center gap-2.5 border-b border-slate-200 shrink-0">
          <div className="w-7 h-7 rounded-md bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ParcIT
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* Primary Section Navigation */}
          <nav aria-label="Navigation principale" className="space-y-1">
            <p className="px-2.5 pb-1 text-xs font-medium text-slate-400">
              Modules
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('INVENTORY')}
              className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'INVENTORY'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Inventaire</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('POSTES')}
              className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'POSTES'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Postes</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('AGENTS')}
              className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'AGENTS'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Agents</span>
            </button>
          </nav>

          {/* 6-Floor Selector */}
          <nav aria-label="Sélection des étages" className="space-y-1">
            <p className="px-2.5 pb-1 text-xs font-medium text-slate-400">
              Étages (1 à 6)
            </p>
            <button
              type="button"
              onClick={() => setSelectedFloor('ALL')}
              className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-sm flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap ${
                selectedFloor === 'ALL'
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>Vue globale</span>
              <span
                className={`text-xs font-mono tabular-nums ${
                  selectedFloor === 'ALL' ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                {buildingSummary.totalEquipment}
              </span>
            </button>

            {FLOOR_NUMBERS.map((floor) => {
              const st = buildingSummary.floors[floor - 1];
              const active = selectedFloor === floor;
              return (
                <button
                  key={floor}
                  type="button"
                  onClick={() => setSelectedFloor(floor)}
                  className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-sm flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>Étage {floor}</span>
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {st.occupiedPostes}/{st.totalPostes}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account Footer */}
        <div className="p-3 border-t border-slate-200">
          {user ? (
            <div className="space-y-2">
              <p className="px-2 text-xs text-slate-600 truncate">
                {user.email}
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Déconnexion</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authLoading}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              <span>Connexion Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar (h-14 = 56px) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              ParcIT
            </span>
            <span
              className="lg:hidden text-slate-300"
              aria-hidden="true"
            >
              /
            </span>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {floorLabel}
              <span className="hidden sm:inline font-normal text-slate-400">
                {' '}
                /{' '}
                {activeTab === 'INVENTORY'
                  ? 'Inventaire'
                  : activeTab === 'POSTES'
                    ? 'Postes'
                    : 'Agents'}
              </span>
            </h1>
          </div>

          <button
            type="button"
            onClick={handlePrimaryAction}
            className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{primaryActionLabel}</span>
          </button>
        </header>

        {/* Mobile Floor Strip (non-sticky so mobile sticky surfaces stay < 15% of viewport) */}
        <div
          className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 overflow-x-auto no-scrollbar"
          aria-label="Sélecteur d’étages mobile"
        >
          <div className="flex items-center gap-2 w-max">
            <button
              type="button"
              onClick={() => setSelectedFloor('ALL')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedFloor === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Global
            </button>
            {FLOOR_NUMBERS.map((floor) => (
              <button
                key={floor}
                type="button"
                onClick={() => setSelectedFloor(floor)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedFloor === floor
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Étage {floor}
              </button>
            ))}
          </div>
        </div>

        {/* Page Body */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 lg:pb-10 space-y-6">
          {dataError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700 flex items-center justify-between gap-3"
            >
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => setDataError(null)}
                className="text-xs font-medium underline cursor-pointer shrink-0"
              >
                Fermer
              </button>
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4" aria-busy="true">
              <div className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
              <div className="h-56 rounded-xl bg-white border border-slate-200 animate-pulse" />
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
                    }}
                    onQuickFilter={(type, status) => {
                      setTypeFilter(type);
                      setStatusFilter(status);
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
                    onAddEquipment={() =>
                      setEquipmentModal({ open: true, item: null })
                    }
                    onEditEquipment={(item) =>
                      setEquipmentModal({ open: true, item })
                    }
                    onDeleteEquipment={(item) =>
                      setDeleteTarget({ kind: 'equipment', item })
                    }
                  />
                </>
              )}

              {activeTab === 'POSTES' && (
                <WorkstationsView
                  selectedFloor={selectedFloor}
                  workstations={inventory.workstations}
                  agents={inventory.agents}
                  equipment={inventory.equipment}
                  onAddWorkstation={() =>
                    setWorkstationModal({ open: true, item: null })
                  }
                  onEditWorkstation={(item) =>
                    setWorkstationModal({ open: true, item })
                  }
                  onToggleOccupancy={handleToggleWorkstationOccupancy}
                  onDeleteWorkstation={(item) =>
                    setDeleteTarget({ kind: 'workstation', item })
                  }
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
                  onDeleteAgent={(item) =>
                    setDeleteTarget({ kind: 'agent', item })
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (h-[60px] — keeps sticky total at 116px <= 15% of 844px) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => setActiveTab('INVENTORY')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            activeTab === 'INVENTORY' ? 'text-blue-700' : 'text-slate-500'
          }`}
        >
          <Monitor className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-medium">Inventaire</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('POSTES')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            activeTab === 'POSTES' ? 'text-blue-700' : 'text-slate-500'
          }`}
        >
          <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-medium">Postes</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('AGENTS')}
          className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            activeTab === 'AGENTS' ? 'text-blue-700' : 'text-slate-500'
          }`}
        >
          <Users className="w-5 h-5" aria-hidden="true" />
          <span className="text-[11px] font-medium">Agents</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (user) {
              void handleSignOut();
            } else {
              void handleGoogleSignIn();
            }
          }}
          className="h-full flex flex-col items-center justify-center gap-0.5 text-slate-500 cursor-pointer"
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
    </div>
  );
}
