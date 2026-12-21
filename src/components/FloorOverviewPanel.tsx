import { ArrowRight } from 'lucide-react';
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  type BuildingSummary,
  type EquipmentStatus,
  type EquipmentType,
  type FloorStats,
} from '../types/inventory.ts';

interface FloorOverviewPanelProps {
  selectedFloor: number | 'ALL';
  floorStats: FloorStats | null;
  buildingSummary: BuildingSummary;
  onSelectFloor: (floor: number) => void;
  onQuickFilter: (type: EquipmentType, status: EquipmentStatus) => void;
}

const STATUS_TEXT_COLOR: Record<EquipmentStatus, string> = {
  PRODUCTION: 'text-emerald-700',
  STOCK: 'text-blue-700',
  PANNE: 'text-red-700',
  NOUVEAU: 'text-amber-700',
};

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
    breakdown: FloorStats['pc'];
  }[] = [
    { type: 'PC', label: 'PC', breakdown: activeStats.pc },
    { type: 'ECRAN', label: 'Écrans', breakdown: activeStats.ecran },
    { type: 'CASQUE', label: 'Casques', breakdown: activeStats.casque },
  ];

  return (
    <section className="space-y-5" aria-label="Compteurs du parc">
      {/* Primary KPI Strip - Single Flat Container with Uniform 1px Hairlines */}
      <div className="bg-slate-200 border border-slate-200 rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px">
        <div className="bg-white p-4 sm:p-5" data-testid="kpi-pc">
          <p className="text-xs font-medium text-slate-500">Total PC</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {activeStats.pc.total}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums leading-relaxed">
            {activeStats.pc.PRODUCTION} prod · {activeStats.pc.STOCK} stock ·{' '}
            {activeStats.pc.PANNE} panne · {activeStats.pc.NOUVEAU} neuf
            {activeStats.pc.NOUVEAU > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5" data-testid="kpi-ecran">
          <p className="text-xs font-medium text-slate-500">Total Écrans</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {activeStats.ecran.total}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums leading-relaxed">
            {activeStats.ecran.PRODUCTION} prod · {activeStats.ecran.STOCK}{' '}
            stock · {activeStats.ecran.PANNE} panne ·{' '}
            {activeStats.ecran.NOUVEAU} neuf
            {activeStats.ecran.NOUVEAU > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5" data-testid="kpi-casque">
          <p className="text-xs font-medium text-slate-500">Total Casques</p>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {activeStats.casque.total}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums leading-relaxed">
            {activeStats.casque.PRODUCTION} prod · {activeStats.casque.STOCK}{' '}
            stock · {activeStats.casque.PANNE} panne ·{' '}
            {activeStats.casque.NOUVEAU} neuf
            {activeStats.casque.NOUVEAU > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5" data-testid="kpi-postes">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              Postes de travail
            </p>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {activeStats.occupancyRate}%
            </span>
          </div>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {activeStats.occupiedPostes}
            <span className="text-base font-normal text-slate-400">
              {' '}
              / {activeStats.totalPostes}
            </span>
          </p>
          <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 rounded-full transition-all duration-200"
              style={{ width: `${activeStats.occupancyRate}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            {activeStats.occupiedPostes} occupé
            {activeStats.occupiedPostes > 1 ? 's' : ''} ·{' '}
            {activeStats.freePostes} libre
            {activeStats.freePostes > 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {/* 4-Status Matrix for PC, Ecrans, Casques */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Détail par statut —{' '}
              {selectedFloor === 'ALL'
                ? 'Tous les étages (1 à 6)'
                : `Étage ${selectedFloor}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Appuyez sur un compteur pour filtrer la liste ci-dessous.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Total : {activeStats.totalEquipment}
          </span>
        </div>

        {/* Desktop & Tablet 6-Column Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 sm:px-5">Catégorie</th>
                {EQUIPMENT_STATUSES.map((status) => (
                  <th
                    key={status}
                    className="py-3 px-3 sm:px-4 text-right whitespace-nowrap"
                  >
                    <span className={STATUS_TEXT_COLOR[status]}>
                      {EQUIPMENT_STATUS_LABELS[status]}
                    </span>
                  </th>
                ))}
                <th className="py-3 px-4 sm:px-5 text-right whitespace-nowrap text-slate-900">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {categories.map((cat) => (
                <tr
                  key={cat.type}
                  className="hover:bg-slate-50/70 transition-colors"
                >
                  <td className="py-3 px-4 sm:px-5 font-semibold text-slate-900 whitespace-nowrap">
                    {cat.label}
                  </td>
                  {EQUIPMENT_STATUSES.map((status) => (
                    <td key={status} className="py-2 px-2 sm:px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onQuickFilter(cat.type, status)}
                        aria-label={`Filtrer ${cat.label} ${EQUIPMENT_STATUS_LABELS[status]} (${cat.breakdown[status]})`}
                        className={`inline-flex items-center justify-end min-h-[36px] min-w-[44px] px-2.5 py-1 rounded-md font-mono tabular-nums font-medium hover:bg-slate-100 transition-colors cursor-pointer ${STATUS_TEXT_COLOR[status]}`}
                      >
                        {cat.breakdown[status]}
                      </button>
                    </td>
                  ))}
                  <td className="py-3 px-4 sm:px-5 text-right font-mono tabular-nums font-bold text-slate-900">
                    {cat.breakdown.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Native 4-Status Breakdown (Zero Horizontal Clipping) */}
        <div className="sm:hidden divide-y divide-slate-200">
          {categories.map((cat) => (
            <div key={cat.type} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  {cat.label}
                </span>
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                  Total {cat.breakdown.total}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { status: 'PRODUCTION', short: 'Prod' },
                    { status: 'STOCK', short: 'Stock' },
                    { status: 'PANNE', short: 'Panne' },
                    { status: 'NOUVEAU', short: 'Neufs' },
                  ] as const
                ).map(({ status, short }) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => onQuickFilter(cat.type, status)}
                    aria-label={`Filtrer ${cat.label} ${EQUIPMENT_STATUS_LABELS[status]} (${cat.breakdown[status]})`}
                    className="min-h-[48px] px-1.5 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 active:bg-slate-200/70 flex flex-col items-center justify-center transition-colors cursor-pointer"
                  >
                    <span
                      className={`text-sm font-mono tabular-nums font-bold ${STATUS_TEXT_COLOR[status]}`}
                    >
                      {cat.breakdown[status]}
                    </span>
                    <span className="text-[11px] text-slate-600 mt-0.5">
                      {short}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Building Floor-by-Floor Comparison when in Global View */}
      {selectedFloor === 'ALL' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Récapitulatif des 6 étages
            </h2>
            <span className="text-xs text-slate-500">
              Sélectionnez un étage pour le détail
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {buildingSummary.floors.map((floor) => (
              <div
                key={floor.floorNumber}
                className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center justify-between sm:justify-start gap-4">
                  <span className="text-sm font-semibold text-slate-900 min-w-[76px]">
                    Étage {floor.floorNumber}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    Postes :{' '}
                    <strong className="font-mono text-slate-900">
                      {floor.occupiedPostes}
                    </strong>{' '}
                    occupés ·{' '}
                    <strong className="font-mono text-slate-700">
                      {floor.freePostes}
                    </strong>{' '}
                    libres ({floor.totalPostes})
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-5 text-xs tabular-nums">
                  <div className="flex items-center gap-4 font-mono text-slate-700">
                    <span>
                      PC <strong className="text-slate-900">{floor.pc.total}</strong>
                    </span>
                    <span>
                      Écrans{' '}
                      <strong className="text-slate-900">{floor.ecran.total}</strong>
                    </span>
                    <span>
                      Casques{' '}
                      <strong className="text-slate-900">{floor.casque.total}</strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectFloor(floor.floorNumber)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-blue-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <span>Ouvrir</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
