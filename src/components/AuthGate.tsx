import { Building2, Headphones, Layers, LogIn, Monitor, MonitorSmartphone } from 'lucide-react';

interface AuthGateProps {
  onGoogleSignIn: () => void;
  onEnterDemo: () => void;
  loading: boolean;
  error: string | null;
}

const FEATURES = [
  { icon: MonitorSmartphone, label: 'PC', hint: 'par statut' },
  { icon: Monitor, label: 'Écrans', hint: 'par étage' },
  { icon: Headphones, label: 'Casques', hint: 'par agent' },
];

export function AuthGate({
  onGoogleSignIn,
  onEnterDemo,
  loading,
  error,
}: AuthGateProps) {
  return (
    <div className="auth-bg relative min-h-screen overflow-hidden flex flex-col justify-center px-4 py-12">
      <div className="relative mx-auto w-full max-w-md animate-pop-in">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-11 h-11 rounded-2xl bg-linear-to-br from-indigo-400 to-sky-500 text-white flex items-center justify-center shadow-[0_10px_30px_-8px_rgb(99_102_241/0.8)]">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">ParcIT</h1>
            <p className="text-xs text-indigo-200/80">Inventaire informatique multi-étages</p>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-7 sm:p-8 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/20">
          <h2 className="text-xl font-bold text-slate-900">Bienvenue 👋</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Suivez vos PC, écrans et casques sur les 6 étages, l’occupation des
            postes et les affectations par agent — depuis l’ordinateur ou le mobile.
          </p>

          <div className="mt-6 grid grid-cols-3 gap-2 stagger">
            {FEATURES.map(({ icon: Icon, label, hint }) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 px-2 py-3 text-center"
              >
                <Icon className="w-5 h-5 mx-auto text-indigo-600" aria-hidden="true" />
                <p className="mt-1.5 text-xs font-semibold text-slate-900">{label}</p>
                <p className="text-[11px] text-slate-500">{hint}</p>
              </div>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-700 animate-fade-in"
            >
              {error}
            </div>
          )}

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={loading}
              className="btn-primary w-full min-h-[48px] text-[15px]"
            >
              {loading ? (
                <span
                  className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{loading ? 'Connexion en cours…' : 'Se connecter avec Google'}</span>
            </button>

            <button
              type="button"
              onClick={onEnterDemo}
              disabled={loading}
              className="btn-secondary w-full min-h-[48px]"
            >
              <Layers className="w-4 h-4 shrink-0 text-slate-500" aria-hidden="true" />
              <span>Explorer la démo (sans compte)</span>
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-indigo-200/70">
          6 étages · PC · Écrans · Casques · Postes · Agents
        </p>
      </div>
    </div>
  );
}
