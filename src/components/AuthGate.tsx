import { useState, type FormEvent } from 'react';
import { Building2, Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';

interface AuthGateProps {
  onLogin: (username: string, password: string) => Promise<void>;
  notice?: string | null;
}

export function AuthGate({ onLogin, notice }: AuthGateProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Saisissez votre identifiant et votre mot de passe.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onLogin(username.trim(), password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Connexion impossible. Réessayez.');
      setPassword('');
      setLoading(false);
    }
  };

  return (
    <div className="auth-bg relative min-h-screen overflow-hidden flex flex-col justify-center px-4 py-12">
      <div className="relative mx-auto w-full max-w-sm animate-pop-in">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-11 h-11 rounded-2xl bg-linear-to-br from-indigo-400 to-sky-500 text-white flex items-center justify-center shadow-[0_10px_30px_-8px_rgb(99_102_241/0.8)]">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">ParcIT</h1>
            <p className="text-xs text-indigo-200/80">Inventaire informatique multi-étages</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-3xl bg-white p-7 sm:p-8 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/20"
        >
          <h2 className="text-xl font-bold text-slate-900">Connexion</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Connectez-vous pour gérer le parc informatique.
          </p>

          {(error || notice) && (
            <div
              role="alert"
              className={`mt-5 p-3 rounded-xl border text-sm animate-fade-in ${
                error
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {error ?? notice}
            </div>
          )}

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-username" className="field-label">
                Identifiant
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ex: admin"
                  className="input pl-9 min-h-[46px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="field-label">
                Mot de passe
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pl-9 pr-11 min-h-[46px]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full min-h-[48px] mt-6 text-[15px]"
          >
            {loading ? (
              <span
                className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin"
                aria-hidden="true"
              />
            ) : (
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{loading ? 'Connexion…' : 'Se connecter'}</span>
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-indigo-200/70">
          6 étages · PC · Écrans · Casques · Postes · Agents
        </p>
      </div>
    </div>
  );
}
