import { useState } from 'react';
import { Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react';
import type { Agent, EquipmentItem, Workstation } from '../types/inventory.ts';
import { Avatar, EmptyState } from './ui.tsx';

interface AgentsViewProps {
  selectedFloor: number | 'ALL';
  agents: Agent[];
  workstations: Workstation[];
  equipment: EquipmentItem[];
  onAddAgent: () => void;
  onEditAgent: (agent: Agent) => void;
  onDeleteAgent: (agent: Agent) => void;
}

export function AgentsView({
  selectedFloor,
  agents,
  workstations,
  equipment,
  onAddAgent,
  onEditAgent,
  onDeleteAgent,
}: AgentsViewProps) {
  const [query, setQuery] = useState('');

  const floorAgents =
    selectedFloor === 'ALL'
      ? agents
      : agents.filter((a) => a.floorNumber === selectedFloor);

  const normalized = query.trim().toLowerCase();
  const visibleAgents = floorAgents.filter((agent) => {
    if (!normalized) return true;
    const assignedAssets = equipment
      .filter((e) => e.agentId === agent.id)
      .map((e) => e.assetNumber)
      .join(' ');
    const haystack = [
      agent.fullName,
      agent.matricule,
      agent.department,
      agent.email,
      assignedAssets,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });

  return (
    <section
      className="card overflow-hidden animate-fade-up"
      aria-label="Table des agents et affectations"
    >
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Agents &amp; affectations</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {visibleAgents.length} agent{visibleAgents.length > 1 ? 's' : ''}{' '}
            {selectedFloor === 'ALL' ? 'sur les 6 étages' : `à l’étage ${selectedFloor}`}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="agents-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom, matricule ou N° PC…"
              aria-label="Rechercher un agent"
              className="input pl-9 pr-10 bg-slate-50/80 focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button type="button" onClick={onAddAgent} className="btn-secondary">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Ajouter agent</span>
          </button>
        </div>
      </div>

      {visibleAgents.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" aria-hidden="true" />}
          title="Aucun agent trouvé"
          description={
            query
              ? 'Aucun agent ne correspond à votre recherche.'
              : 'Ajoutez un agent pour lui affecter un poste et du matériel.'
          }
          action={
            query ? (
              <button type="button" onClick={() => setQuery('')} className="btn-secondary">
                Effacer la recherche
              </button>
            ) : (
              <button type="button" onClick={onAddAgent} className="btn-primary">
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Ajouter agent</span>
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
                  <th className="py-3 px-5">Agent</th>
                  <th className="py-3 px-4">Service / Étage</th>
                  <th className="py-3 px-4">Poste</th>
                  <th className="py-3 px-4">Matériel affecté</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleAgents.map((agent) => {
                  const ws = workstations.find((w) => w.agentId === agent.id);
                  const assigned = equipment.filter((e) => e.agentId === agent.id);
                  return (
                    <tr
                      key={agent.id}
                      onDoubleClick={() => onEditAgent(agent)}
                      className="group hover:bg-indigo-50/40 transition-colors"
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <Avatar name={agent.fullName} />
                          <div>
                            <div className="font-medium text-slate-900">{agent.fullName}</div>
                            <div className="text-[11px] font-mono text-slate-400">{agent.matricule}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        <div className="font-medium text-slate-800">{agent.department}</div>
                        <div className="text-slate-500 mt-0.5">Étage {agent.floorNumber}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {ws ? (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-xs font-medium text-slate-900">
                            {ws.code}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Aucun</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {assigned.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {assigned.map((item) => (
                              <span
                                key={item.id}
                                className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] text-slate-700"
                              >
                                {item.assetNumber}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Aucun matériel</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        <div>{agent.email || '—'}</div>
                        {agent.phone && (
                          <div className="mt-0.5 font-mono text-[11px]">{agent.phone}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => onEditAgent(agent)}
                            aria-label={`Modifier ${agent.fullName}`}
                            title="Modifier"
                            className="btn-icon"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAgent(agent)}
                            aria-label={`Supprimer ${agent.fullName}`}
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

          {/* Mobile list */}
          <div className="md:hidden divide-y divide-slate-100">
            {visibleAgents.map((agent) => {
              const ws = workstations.find((w) => w.agentId === agent.id);
              const assigned = equipment.filter((e) => e.agentId === agent.id);
              return (
                <div key={agent.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onEditAgent(agent)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <Avatar name={agent.fullName} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{agent.fullName}</p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          <span className="font-mono">{agent.matricule}</span> · {agent.department} · É{agent.floorNumber}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditAgent(agent)}
                        aria-label={`Modifier ${agent.fullName}`}
                        className="btn-icon min-h-[44px] min-w-[44px]"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAgent(agent)}
                        aria-label={`Supprimer ${agent.fullName}`}
                        className="btn-icon-danger min-h-[44px] min-w-[44px]"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-slate-700">
                      {ws ? ws.code : 'Sans poste'}
                    </span>
                    {assigned.length > 0 ? (
                      assigned.map((item) => (
                        <span
                          key={item.id}
                          className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] text-slate-700"
                        >
                          {item.assetNumber}
                        </span>
                      ))
                    ) : (
                      <span className="text-slate-400">Aucun matériel</span>
                    )}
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
