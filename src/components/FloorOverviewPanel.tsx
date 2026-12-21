import { ArrowRight, Headphones, LayoutGrid, Monitor, MonitorSmartphone } from 'lucide-react';
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  type BuildingSummary,
  type EquipmentStatus,
  type EquipmentType,
  type FloorStats,
} from '../types/inventory.ts';
import { AnimatedNumber, STATUS_TONE } from './ui.tsx';

interface FloorOverviewPanelProps {
  selectedFloor: number | 'ALL';
  floorStats: FloorStats | null;
  buildingSummary: BuildingSummary;
  onSelectFloor: (floor: number) => void;
  onQuickFilter: (type: EquipmentType, status: EquipmentStatus | 'ALL') => void;
}

const SHORT_LABEL: Record<EquipmentStatus, string> = {
  PRODUCTION: 'Prod',
  STOCK: 'Stock',
  PANNE: 'Panne',
  NOUVEAU: 'Neufs',
};

function StatusBar({ breakdown }: { breakdown: FloorStats['pc'] }) {
  const total = breakdown.total || 1;
  return (
    <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
      {EQUIPMENT_STATUSES.map((s) =>
        breakdown[s] > 0 ? (
          <div
            key={s}
            className={`h-full ${STATUS_TONE[s].bar} transition-[width] duration-500 ease-out`}
            style={{ width: `${(breakdown[s] / total) * 100}%` }}
            title={`${EQUIPMENT_STATUS_LABELS[s]} : ${breakdown[s]}`}
          />
        ) : null,
      )}
    </div>
  );
}

export function FloorOverviewPanel({
  selectedFloor,
  floorStats,
  buildingSummary,
  onSelectFloor,
  onQuickFilter,
}: FloorOverviewPanelProps) {
  const activeStats =
    selectedFloor === 'ALL' ? buildingSummary : floorStats ?? buildingSummary;

  const categories: {
    type: EquipmentType;
    label: string;
    icon: typeof Monitor;
    tint: string;
    breakdown: FloorStats['pc'];
  }[] = [
    { type: 'PC', label: 'PC', icon: MonitorSmartphone, tint: 'from-indigo-500 to-violet-500', breakdown: activeStats.pc },
    { type: 'ECRAN', label: 'Écrans', icon: Monitor, tint: 'from-sky-500 to-cyan-500', breakdown: activeStats.ecran },
    { type: 'CASQUE', label: 'Casques', icon: Headphones, tint: 'from-fuchsia-500 to-pink-500', breakdown: activeStats.casque },
  ];

  return (
    <section className="space-y-5" aria-label="Compteurs du parc">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 stagger">
        {categories.map((cat) => {
          const Icon = cat.icon;
          return (
            <button
              key={cat.type}
              type="button"
              onClick={() => onQuickFilter(cat.type, 'ALL')}
              data-testid={`kpi-${cat.type.toLowerCase()}`}
              aria-label={`Afficher tous les ${cat.label} (${cat.breakdown.total})`}
              className="card card-hover p-4 sm:p-5 text-left cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Total {cat.label}</p>
                <span
                  className={`w-8 h-8 rounded-xl bg-linear-to-br ${cat.tint} text-white flex items-center justify-center shadow-sm transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 text-3xl font-bold font-display tabular-nums text-slate-900">
                <AnimatedNumber value={cat.breakdown.total} />
              </p>
              <StatusBar breakdown={cat.breakdown} />
              <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
                <span className="text-emerald-700 font-medium">{cat.breakdown.PRODUCTION}</span> prod ·{' '}
                <span className="text-rose-700 font-medium">{cat.breakdown.PANNE}</span> panne
              </p>
            </button>
          );
        })}

        <div className="card p-4 sm:p-5" data-testid="kpi-postes">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Postes occupés</p>
            <span className="w-8 h-8 rounded-xl bg-linear-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-sm">
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold font-display tabular-nums text-slate-900">
            <AnimatedNumber value={activeStats.occupiedPostes} />
            <span className="text-base font-medium text-slate-400"> / {activeStats.totalPostes}</span>
          </p>
          <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-linear-to-r from-emerald-500 to-teal-400 rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${activeStats.occupancyRate}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
            <span className="font-medium text-slate-700">{activeStats.occupancyRate}%</span> ·{' '}
            {activeStats.freePostes} libre{activeStats.freePostes > 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {/* Status matrix */}
      <div className="card overflow-hidden animate-fade-up">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Détail par statut —{' '}
              {selectedFloor === 'ALL' ? 'tous les étages' : `étage ${selectedFloor}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cliquez sur un chiffre pour filtrer la liste.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            {EQUIPMENT_STATUSES.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${STATUS_TONE[s].dot}`} aria-hidden="true" />
                {EQUIPMENT_STATUS_LABELS[s]}
              </span>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {categories.map((cat) => (
            <div
              key={cat.type}
              className="px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-[110px_1fr_70px] items-center gap-2.5 sm:gap-4"
            >
              <div className="flex items-center justify-between sm:block">
                <span className="text-sm font-semibold text-slate-900">{cat.label}</span>
                <span className="sm:hidden text-xs font-mono tabular-nums font-semibold text-slate-600">
                  Total {cat.breakdown.total}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {EQUIPMENT_STATUSES.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => onQuickFilter(cat.type, status)}
                    aria-label={`Filtrer ${cat.label} ${EQUIPMENT_STATUS_LABELS[status]} (${cat.breakdown[status]})`}
                    className={`min-h-[48px] rounded-xl px-2 py-1.5 flex flex-col items-center justify-center cursor-pointer transition-[background-color,transform] duration-150 active:scale-95 ${STATUS_TONE[status].soft}`}
                  >
                    <span className={`text-base font-bold font-mono tabular-nums ${STATUS_TONE[status].text}`}>
                      {cat.breakdown[status]}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500">
                      {SHORT_LABEL[status]}
                    </span>
                  </button>
                ))}
              </div>
              <span className="hidden sm:block text-right font-mono tabular-nums font-bold text-slate-900">
                {cat.breakdown.total}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Building overview (global view) */}
      {selectedFloor === 'ALL' && (
        <div className="space-y-3 animate-fade-up">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-slate-900">Les 6 étages</h2>
            <span className="text-xs text-slate-500">Cliquez sur un étage pour le détail</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 stagger">
            {buildingSummary.floors.map((floor) => {
              const rate = floor.totalPostes
                ? Math.round((floor.occupiedPostes / floor.totalPostes) * 100)
                : 0;
              return (
                <button
                  key={floor.floorNumber}
                  type="button"
                  onClick={() => onSelectFloor(floor.floorNumber)}
                  className="card card-hover p-4 text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-xl bg-slate-900 text-white font-display font-bold flex items-center justify-center">
                        {floor.floorNumber}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Étage {floor.floorNumber}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {floor.occupiedPostes}/{floor.totalPostes} postes occupés
                        </p>
                      </div>
                    </div>
                    <ArrowRight
                      className="w-4 h-4 text-slate-400 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-indigo-600"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-3 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-linear-to-r from-indigo-500 to-sky-400 rounded-full transition-[width] duration-700 ease-out"
                      style={{ width: `${rate}%` }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: 'PC', v: floor.pc.total },
                      { label: 'Écrans', v: floor.ecran.total },
                      { label: 'Casques', v: floor.casque.total },
                    ].map((x) => (
                      <div key={x.label} className="rounded-lg bg-slate-50 py-1.5">
                        <p className="text-sm font-bold font-mono tabular-nums text-slate-900">{x.v}</p>
                        <p className="text-[10px] text-slate-500">{x.label}</p>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
