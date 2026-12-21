import { useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { Agent, EquipmentItem, Workstation } from '../types/inventory.ts';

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
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      aria-label="Table des agents et affectations"
    >
      <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Agents &amp; affectations matériel
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {visibleAgents.length} agent{visibleAgents.length > 1 ? 's' : ''}{' '}
            {selectedFloor === 'ALL'
              ? 'sur les 6 étages'
              : `à l’étage ${selectedFloor}`}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative w-full sm:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom, matricule ou N° PC..."
              aria-label="Rechercher un agent"
              className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <button
            type="button"
            onClick={onAddAgent}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Ajouter agent</span>
          </button>
        </div>
      </div>

      {visibleAgents.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            Aucun agent trouvé
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Ajoutez un agent pour lui affecter un poste et du matériel.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Agent</th>
                  <th className="py-3 px-4">Service / Étage</th>
                  <th className="py-3 px-4">Poste</th>
                  <th className="py-3 px-4">Matériel affecté (N°)</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {visibleAgents.map((agent) => {
                  const ws = workstations.find((w) => w.agentId === agent.id);
                  const assigned = equipment.filter((e) => e.agentId === agent.id);
                  return (
                    <tr
                      key={agent.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3 px-5 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {agent.fullName}
                        </div>
                        <div className="text-xs font-mono text-slate-400">
                          {agent.matricule}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-600">
                        <div className="font-medium text-slate-800">
                          {agent.department}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          Étage {agent.floorNumber}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-slate-900">
                        {ws ? ws.code : <span className="font-sans text-slate-400">Aucun</span>}
                      </td>
                      <td className="py-3 px-4">
                        {assigned.length > 0 ? (
                          <div className="font-mono text-xs text-slate-800 leading-relaxed">
                            {assigned.map((item) => item.assetNumber).join(' · ')}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Aucun matériel affecté
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        <div>{agent.email || '—'}</div>
                        {agent.phone && (
                          <div className="mt-0.5 font-mono text-[11px]">
                            {agent.phone}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditAgent(agent)}
                            aria-label={`Modifier ${agent.fullName}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteAgent(agent)}
                            aria-label={`Supprimer ${agent.fullName}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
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

          {/* Mobile List */}
          <div className="md:hidden divide-y divide-slate-200">
            {visibleAgents.map((agent) => {
              const ws = workstations.find((w) => w.agentId === agent.id);
              const assigned = equipment.filter((e) => e.agentId === agent.id);
              return (
                <div key={agent.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {agent.fullName}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">{agent.matricule}</span> ·{' '}
                        {agent.department} · Étage {agent.floorNumber}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditAgent(agent)}
                        aria-label={`Modifier ${agent.fullName}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAgent(agent)}
                        aria-label={`Supprimer ${agent.fullName}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    <div>
                      Poste :{' '}
                      <span className="font-mono font-medium text-slate-900">
                        {ws ? ws.code : 'Aucun'}
                      </span>
                    </div>
                    <div>
                      Matériel :{' '}
                      <span className="font-mono text-slate-800">
                        {assigned.length > 0
                          ? assigned.map((item) => item.assetNumber).join(' · ')
                          : 'Non affecté'}
                      </span>
                    </div>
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
