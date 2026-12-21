import { PackageSearch, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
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
import { Avatar, EmptyState, StatusBadge } from './ui.tsx';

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
      id="equipment-list"
      className="card overflow-hidden scroll-mt-20 animate-fade-up"
      aria-label="Liste du matériel"
    >
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Inventaire du matériel</h2>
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
              id="equipment-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="N° PC, série, modèle ou agent…"
              aria-label="Rechercher du matériel"
              className="input pl-9 pr-16 bg-slate-50/80 focus:bg-white"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <span className="kbd absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex">/</span>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="seg overflow-x-auto max-w-full no-scrollbar" role="group" aria-label="Filtrer par catégorie">
            <button
              type="button"
              onClick={() => onTypeFilterChange('ALL')}
              aria-pressed={typeFilter === 'ALL'}
              className={`seg-btn ${typeFilter === 'ALL' ? 'seg-btn-active' : ''}`}
            >
              Tous types
            </button>
            {EQUIPMENT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onTypeFilterChange(type)}
                aria-pressed={typeFilter === type}
                className={`seg-btn ${typeFilter === type ? 'seg-btn-active' : ''}`}
              >
                {EQUIPMENT_TYPE_PLURALS[type]}
              </button>
            ))}
          </div>

          <div className="seg overflow-x-auto max-w-full no-scrollbar" role="group" aria-label="Filtrer par statut">
            <button
              type="button"
              onClick={() => onStatusFilterChange('ALL')}
              aria-pressed={statusFilter === 'ALL'}
              className={`seg-btn ${statusFilter === 'ALL' ? 'seg-btn-active' : ''}`}
            >
              Tous statuts
            </button>
            {EQUIPMENT_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => onStatusFilterChange(status)}
                aria-pressed={statusFilter === status}
                className={`seg-btn ${statusFilter === status ? 'seg-btn-active' : ''}`}
              >
                {EQUIPMENT_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium text-indigo-600 hover:bg-indigo-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer animate-fade-in"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<PackageSearch className="w-6 h-6" aria-hidden="true" />}
          title="Aucun matériel trouvé"
          description={
            hasFilters
              ? 'Aucun équipement ne correspond aux filtres sélectionnés.'
              : 'Ajoutez un premier PC, écran ou casque sur cet étage.'
          }
          action={
            hasFilters ? (
              <button type="button" onClick={onResetFilters} className="btn-secondary">
                Effacer les filtres
              </button>
            ) : (
              <button type="button" onClick={onAddEquipment} className="btn-primary">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Ajouter matériel</span>
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide font-semibold text-slate-500">
                  <th className="py-3 px-5">Numéro</th>
                  <th className="py-3 px-4">Matériel</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4">Étage / Poste</th>
                  <th className="py-3 px-4">Agent affecté</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((item) => {
                  const agent = item.agentId ? agentById.get(item.agentId) : null;
                  const ws = item.workstationId ? wsById.get(item.workstationId) : null;
                  return (
                    <tr
                      key={item.id}
                      onDoubleClick={() => onEditEquipment(item)}
                      className="group hover:bg-indigo-50/40 transition-colors"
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
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                        <span>Étage {item.floorNumber}</span>
                        {ws && (
                          <>
                            <span aria-hidden="true" className="text-slate-300"> · </span>
                            <span className="font-mono font-medium text-slate-900">{ws.code}</span>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {agent ? (
                          <div className="flex items-center gap-2.5">
                            <Avatar name={agent.fullName} size="sm" />
                            <div>
                              <div className="text-sm font-medium text-slate-900">{agent.fullName}</div>
                              <div className="text-[11px] font-mono text-slate-400">{agent.matricule}</div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Non affecté</span>
                        )}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => onEditEquipment(item)}
                            aria-label={`Modifier ${item.assetNumber}`}
                            title="Modifier"
                            className="btn-icon"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEquipment(item)}
                            aria-label={`Supprimer ${item.assetNumber}`}
                            title="Supprimer"
                            className="btn-icon-danger"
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

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {items.map((item) => {
              const agent = item.agentId ? agentById.get(item.agentId) : null;
              const ws = item.workstationId ? wsById.get(item.workstationId) : null;
              return (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onEditEquipment(item)}
                      className="min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {item.assetNumber}
                        </span>
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="text-sm font-medium text-slate-900 mt-1.5 truncate">
                        {EQUIPMENT_TYPE_LABELS[item.type]} — {item.brandModel}
                      </p>
                    </button>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditEquipment(item)}
                        aria-label={`Modifier ${item.assetNumber}`}
                        className="btn-icon min-h-[44px] min-w-[44px]"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEquipment(item)}
                        aria-label={`Supprimer ${item.assetNumber}`}
                        className="btn-icon-danger min-h-[44px] min-w-[44px]"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      Étage {item.floorNumber}
                    </span>
                    {ws && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-slate-700">
                        {ws.code}
                      </span>
                    )}
                    <span className="truncate">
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
