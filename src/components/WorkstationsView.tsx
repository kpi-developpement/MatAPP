import { useState } from 'react';
import { Pencil, Plus, Trash2, UserCheck, UserMinus } from 'lucide-react';
import type { Agent, EquipmentItem, Workstation } from '../types/inventory.ts';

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

  const visibleWorkstations = floorWorkstations.filter((w) => {
    if (filter === 'OCCUPIED') return w.isOccupied;
    if (filter === 'FREE') return !w.isOccupied;
    return true;
  });

  return (
    <section className="space-y-5" aria-label="Gestion des postes">
      {/* Postes Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="grid grid-cols-3 divide-x divide-slate-200">
          <div className="p-4 sm:p-5" data-testid="postes-total">
            <p className="text-xs font-medium text-slate-500">Total postes</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {floorWorkstations.length}
            </p>
          </div>
          <div className="p-4 sm:p-5" data-testid="postes-occupied">
            <p className="text-xs font-medium text-emerald-700">Occupés</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {occupiedCount}
            </p>
          </div>
          <div className="p-4 sm:p-5" data-testid="postes-free">
            <p className="text-xs font-medium text-slate-600">Libres</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {freeCount}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg"
          role="group"
          aria-label="Filtrer les postes par occupation"
        >
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tous ({floorWorkstations.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('OCCUPIED')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'OCCUPIED'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Occupés ({occupiedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('FREE')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'FREE'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Libres ({freeCount})
          </button>
        </div>

        <button
          type="button"
          onClick={onAddWorkstation}
          className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nouveau poste</span>
        </button>
      </div>

      {/* Workstations Grid */}
      {visibleWorkstations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            Aucun poste dans cette vue
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Ajoutez un poste de travail ou modifiez votre filtre d’occupation.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleWorkstations.map((ws) => {
            const agent = ws.agentId ? agentById.get(ws.agentId) : null;
            const linkedAssets = equipment.filter((e) => e.workstationId === ws.id);

            return (
              <article
                key={ws.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-mono text-base font-bold text-slate-900">
                        {ws.code}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Étage {ws.floorNumber} · {ws.zone}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        ws.isOccupied ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {ws.isOccupied ? 'Occupé' : 'Libre'}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Agent</span>
                      <span className="font-medium text-slate-900 truncate">
                        {agent
                          ? `${agent.fullName} (${agent.matricule})`
                          : ws.isOccupied
                            ? 'Occupé (non attribué)'
                            : 'Aucun'}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-500 shrink-0">Matériel</span>
                      <span className="font-mono text-[11px] text-slate-700 text-right">
                        {linkedAssets.length > 0
                          ? linkedAssets.map((a) => a.assetNumber).join(' · ')
                          : 'Aucun équipement lié'}
                      </span>
                    </div>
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
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {ws.isOccupied ? (
                      <>
                        <UserMinus className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>Libérer</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Marquer occupé</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditWorkstation(ws)}
                      aria-label={`Modifier poste ${ws.code}`}
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkstation(ws)}
                      aria-label={`Supprimer poste ${ws.code}`}
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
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
