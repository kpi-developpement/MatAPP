import { Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABELS,
  EQUIPMENT_TYPE_PLURALS,
  type Agent,
  type EquipmentItem,
  type EquipmentStatus,
  type EquipmentType,
  type Workstation,
} from '../types/inventory.ts';

interface EquipmentTableProps {
  items: EquipmentItem[];
  agents: Agent[];
  workstations: Workstation[];
  typeFilter: EquipmentType | 'ALL';
  statusFilter: EquipmentStatus | 'ALL';
  searchQuery: string;
  onTypeFilterChange: (type: EquipmentType | 'ALL') => void;
  onStatusFilterChange: (status: EquipmentStatus | 'ALL') => void;
  onSearchQueryChange: (q: string) => void;
  onResetFilters: () => void;
  onAddEquipment: () => void;
  onEditEquipment: (item: EquipmentItem) => void;
  onDeleteEquipment: (item: EquipmentItem) => void;
}

const STATUS_STYLE: Record<EquipmentStatus, string> = {
  PRODUCTION: 'text-emerald-700 font-medium',
  STOCK: 'text-blue-700 font-medium',
  PANNE: 'text-red-700 font-medium',
  NOUVEAU: 'text-amber-700 font-medium',
};

export function EquipmentTable({
  items,
  agents,
  workstations,
  typeFilter,
  statusFilter,
  searchQuery,
  onTypeFilterChange,
  onStatusFilterChange,
  onSearchQueryChange,
  onResetFilters,
  onAddEquipment,
  onEditEquipment,
  onDeleteEquipment,
}: EquipmentTableProps) {
  const agentById = new Map(agents.map((a) => [a.id, a]));
  const wsById = new Map(workstations.map((w) => [w.id, w]));
  const hasFilters =
    typeFilter !== 'ALL' || statusFilter !== 'ALL' || searchQuery.trim() !== '';

  return (
    <section
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      aria-label="Liste du matériel"
    >
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Inventaire du matériel
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {items.length} élément{items.length > 1 ? 's' : ''} affiché
              {items.length > 1 ? 's' : ''}
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="N° PC, série, modèle ou agent..."
              aria-label="Rechercher du matériel"
              className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        {/* Segmented Type & Status Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Filtrer par catégorie"
          >
            <button
              type="button"
              onClick={() => onTypeFilterChange('ALL')}
              className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                typeFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tous types
            </button>
            {EQUIPMENT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onTypeFilterChange(type)}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === type
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {EQUIPMENT_TYPE_PLURALS[type]}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg overflow-x-auto max-w-full no-scrollbar"
            role="group"
            aria-label="Filtrer par statut"
          >
            <button
              type="button"
              onClick={() => onStatusFilterChange('ALL')}
              className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tous statuts
            </button>
            {EQUIPMENT_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => onStatusFilterChange(status)}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {EQUIPMENT_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {items.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            Aucun matériel trouvé
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {hasFilters
              ? 'Aucun équipement ne correspond aux filtres sélectionnés.'
              : 'Ajoutez un premier PC, écran ou casque sur cet étage.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {hasFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
              >
                Effacer les filtres
              </button>
            ) : (
              <button
                type="button"
                onClick={onAddEquipment}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Ajouter matériel</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Numéro</th>
                  <th className="py-3 px-4">Matériel</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4">Étage / Poste</th>
                  <th className="py-3 px-4">Agent affecté</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {items.map((item) => {
                  const agent = item.agentId ? agentById.get(item.agentId) : null;
                  const ws = item.workstationId
                    ? wsById.get(item.workstationId)
                    : null;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900 text-xs">
                          {item.assetNumber}
                        </div>
                        {item.serialNumber && (
                          <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                            {item.serialNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {EQUIPMENT_TYPE_LABELS[item.type]} · {item.brandModel}
                        </div>
                        {item.notes && (
                          <div className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                            {item.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <span className={STATUS_STYLE[item.status]}>
                          {EQUIPMENT_STATUS_LABELS[item.status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                        <span>Étage {item.floorNumber}</span>
                        {ws && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono font-medium text-slate-900">
                              {ws.code}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {agent ? (
                          <div>
                            <div className="text-sm font-medium text-slate-900">
                              {agent.fullName}
                            </div>
                            <div className="text-xs font-mono text-slate-400">
                              {agent.matricule}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Non affecté
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditEquipment(item)}
                            aria-label={`Modifier ${item.assetNumber}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEquipment(item)}
                            aria-label={`Supprimer ${item.assetNumber}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (Zero Horizontal Overflow) */}
          <div className="md:hidden divide-y divide-slate-200">
            {items.map((item) => {
              const agent = item.agentId ? agentById.get(item.agentId) : null;
              const ws = item.workstationId ? wsById.get(item.workstationId) : null;
              return (
                <div key={item.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900">
                          {item.assetNumber}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className={STATUS_STYLE[item.status]}>
                          {EQUIPMENT_STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 mt-1 truncate">
                        {EQUIPMENT_TYPE_LABELS[item.type]} — {item.brandModel}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditEquipment(item)}
                        aria-label={`Modifier ${item.assetNumber}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEquipment(item)}
                        aria-label={`Supprimer ${item.assetNumber}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>Étage {item.floorNumber}</span>
                    {ws && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700">
                          Poste {ws.code}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      {agent ? `${agent.fullName} (${agent.matricule})` : 'Non affecté'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
