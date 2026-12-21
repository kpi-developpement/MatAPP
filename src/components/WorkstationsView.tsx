import { useState } from 'react';
import { LayoutGrid, Pencil, Plus, Trash2, UserCheck, UserMinus } from 'lucide-react';
import type { Agent, EquipmentItem, Workstation } from '../types/inventory.ts';
import { AnimatedNumber, Avatar, EmptyState } from './ui.tsx';

interface WorkstationsViewProps {
  selectedFloor: number | 'ALL';
  workstations: Workstation[];
  agents: Agent[];
  equipment: EquipmentItem[];
  onAddWorkstation: () => void;
  onEditWorkstation: (ws: Workstation) => void;
  onToggleOccupancy: (ws: Workstation) => void;
  onDeleteWorkstation: (ws: Workstation) => void;
}

export function WorkstationsView({
  selectedFloor,
  workstations,
  agents,
  equipment,
  onAddWorkstation,
  onEditWorkstation,
  onToggleOccupancy,
  onDeleteWorkstation,
}: WorkstationsViewProps) {
  const [filter, setFilter] = useState<'ALL' | 'OCCUPIED' | 'FREE'>('ALL');

  const agentById = new Map(agents.map((a) => [a.id, a]));
  const floorWorkstations =
    selectedFloor === 'ALL'
      ? workstations
      : workstations.filter((w) => w.floorNumber === selectedFloor);

  const occupiedCount = floorWorkstations.filter((w) => w.isOccupied).length;
  const freeCount = floorWorkstations.length - occupiedCount;
  const rate = floorWorkstations.length
    ? Math.round((occupiedCount / floorWorkstations.length) * 100)
    : 0;

  const visibleWorkstations = floorWorkstations.filter((w) => {
    if (filter === 'OCCUPIED') return w.isOccupied;
    if (filter === 'FREE') return !w.isOccupied;
    return true;
  });

  const filters = [
    { key: 'ALL', label: 'Tous', count: floorWorkstations.length },
    { key: 'OCCUPIED', label: 'Occupés', count: occupiedCount },
    { key: 'FREE', label: 'Libres', count: freeCount },
  ] as const;

  return (
    <section className="space-y-5" aria-label="Gestion des postes">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4 stagger">
        <div className="card p-4 sm:p-5" data-testid="postes-total">
          <p className="text-xs font-medium text-slate-500">Total postes</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-display tabular-nums text-slate-900">
            <AnimatedNumber value={floorWorkstations.length} />
          </p>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-linear-to-r from-emerald-500 to-teal-400 rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${rate}%` }}
            />
          </div>
        </div>
        <div className="card p-4 sm:p-5" data-testid="postes-occupied">
          <p className="text-xs font-medium text-emerald-700">Occupés</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-display tabular-nums text-emerald-700">
            <AnimatedNumber value={occupiedCount} />
          </p>
          <p className="mt-2 text-[11px] text-slate-500 tabular-nums">{rate}% d’occupation</p>
        </div>
        <div className="card p-4 sm:p-5" data-testid="postes-free">
          <p className="text-xs font-medium text-slate-500">Libres</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-display tabular-nums text-slate-900">
            <AnimatedNumber value={freeCount} />
          </p>
          <p className="mt-2 text-[11px] text-slate-500">disponibles</p>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="seg" role="group" aria-label="Filtrer les postes par occupation">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
              className={`seg-btn ${filter === f.key ? 'seg-btn-active' : ''}`}
            >
              {f.label} <span className="tabular-nums text-slate-400">({f.count})</span>
            </button>
          ))}
        </div>

        <button type="button" onClick={onAddWorkstation} className="btn-secondary">
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nouveau poste</span>
        </button>
      </div>

      {/* Grid */}
      {visibleWorkstations.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<LayoutGrid className="w-6 h-6" aria-hidden="true" />}
            title="Aucun poste dans cette vue"
            description="Ajoutez un poste de travail ou changez le filtre d’occupation."
            action={
              <button type="button" onClick={onAddWorkstation} className="btn-primary">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Nouveau poste</span>
              </button>
            }
          />
        </div>
      ) : (
        <div key={filter} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 stagger">
          {visibleWorkstations.map((ws) => {
            const agent = ws.agentId ? agentById.get(ws.agentId) : null;
            const linkedAssets = equipment.filter((e) => e.workstationId === ws.id);

            return (
              <article
                key={ws.id}
                className={`card card-hover relative overflow-hidden p-4 flex flex-col justify-between gap-4 ${
                  ws.isOccupied ? '' : 'border-dashed'
                }`}
              >
                <span
                  className={`absolute inset-y-0 left-0 w-1 ${
                    ws.isOccupied ? 'bg-linear-to-b from-emerald-400 to-teal-500' : 'bg-slate-200'
                  }`}
                  aria-hidden="true"
                />
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-mono text-base font-bold text-slate-900">{ws.code}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Étage {ws.floorNumber} · {ws.zone}
                      </p>
                    </div>
                    <span
                      className={`badge ${
                        ws.isOccupied
                          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                          : 'bg-slate-50 text-slate-600 ring-slate-500/20'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          ws.isOccupied ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {ws.isOccupied ? 'Occupé' : 'Libre'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
                    {agent ? (
                      <>
                        <Avatar name={agent.fullName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{agent.fullName}</p>
                          <p className="text-[11px] font-mono text-slate-400">{agent.matricule}</p>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 py-1">
                        {ws.isOccupied ? 'Occupé (agent non attribué)' : 'Aucun agent'}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {linkedAssets.length > 0 ? (
                      linkedAssets.map((a) => (
                        <span
                          key={a.id}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] text-slate-700"
                        >
                          {a.assetNumber}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">Aucun équipement lié</span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleOccupancy(ws)}
                    aria-label={
                      ws.isOccupied
                        ? `Libérer le poste ${ws.code}`
                        : `Marquer le poste ${ws.code} occupé`
                    }
                    className={`btn min-h-[36px] px-3 text-xs border ${
                      ws.isOccupied
                        ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {ws.isOccupied ? (
                      <>
                        <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Libérer</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Marquer occupé</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => onEditWorkstation(ws)}
                      aria-label={`Modifier poste ${ws.code}`}
                      title="Modifier"
                      className="btn-icon"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkstation(ws)}
                      aria-label={`Supprimer poste ${ws.code}`}
                      title="Supprimer"
                      className="btn-icon-danger"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
