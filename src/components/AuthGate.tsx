import { Building2, LogIn, Layers } from 'lucide-react';

interface AuthGateProps {
  onGoogleSignIn: () => void;
  onEnterDemo: () => void;
  loading: boolean;
  error: string | null;
}

export function AuthGate({
  onGoogleSignIn,
  onEnterDemo,
  loading,
  error,
}: AuthGateProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              ParcIT
            </h1>
            <p className="text-xs text-slate-500">
              Inventaire informatique multi-étages
            </p>
          </div>
        </div>

        <h2 className="text-lg font-semibold text-slate-900 mb-2">
          Gestion du parc sur 6 étages
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Consultez en temps réel les compteurs de PC, écrans et casques par
          statut (en production, en stock, en panne, nouveaux), l’occupation des
          postes et les affectations par agent depuis votre ordinateur ou mobile.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-5 p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={loading}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {loading ? 'Connexion en cours...' : 'Se connecter avec Google'}
            </span>
          </button>

          <button
            type="button"
            onClick={onEnterDemo}
            disabled={loading}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 shrink-0 text-slate-500" aria-hidden="true" />
            <span>Explorer l’aperçu démo (6 étages)</span>
          </button>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
          <span>6 étages configurés</span>
          <span>PC · Écrans · Casques · Postes</span>
        </div>
      </div>
    </div>
  );
}
