import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  EQUIPMENT_STATUS_LABELS,
  type EquipmentStatus,
} from '../types/inventory.ts';

/* ---------- Status colours (shared) ---------- */

export const STATUS_TONE: Record<
  EquipmentStatus,
  { text: string; dot: string; badge: string; bar: string; soft: string }
> = {
  PRODUCTION: {
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    bar: 'bg-emerald-500',
    soft: 'bg-emerald-50 hover:bg-emerald-100/80',
  },
  STOCK: {
    text: 'text-sky-700',
    dot: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    bar: 'bg-sky-500',
    soft: 'bg-sky-50 hover:bg-sky-100/80',
  },
  PANNE: {
    text: 'text-rose-700',
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    bar: 'bg-rose-500',
    soft: 'bg-rose-50 hover:bg-rose-100/80',
  },
  NOUVEAU: {
    text: 'text-amber-700',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/25',
    bar: 'bg-amber-500',
    soft: 'bg-amber-50 hover:bg-amber-100/80',
  },
};

export function StatusBadge({ status }: { status: EquipmentStatus }) {
  const tone = STATUS_TONE[status];
  return (
    <span className={`badge ${tone.badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      {EQUIPMENT_STATUS_LABELS[status]}
    </span>
  );
}

/* ---------- Initials avatar ---------- */

const AVATAR_TONES = [
  'from-indigo-500 to-violet-500',
  'from-sky-500 to-indigo-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-cyan-500 to-blue-500',
];

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  const dim = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';
  return (
    <span
      className={`${dim} shrink-0 rounded-full bg-linear-to-br ${tone} text-white font-semibold inline-flex items-center justify-center shadow-sm`}
      aria-hidden="true"
    >
      {initials || '?'}
    </span>
  );
}

/* ---------- Animated number ---------- */

export function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const from = fromRef.current;
    if (reduce || from === value) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }
    const duration = 500;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = value;
    };
  }, [value]);

  return <>{display}</>;
}

/* ---------- Toasts ---------- */

export interface ToastItem {
  id: number;
  kind: 'success' | 'error';
  message: string;
}

export function Toaster({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div
      className="fixed z-[60] bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 lg:left-auto lg:right-6 lg:translate-x-0 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className="pointer-events-auto animate-toast-in flex items-start gap-3 rounded-2xl bg-slate-900/95 backdrop-blur text-white px-4 py-3 shadow-[0_16px_40px_-12px_rgb(15_23_42/0.5)] ring-1 ring-white/10"
        >
          {t.kind === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" aria-hidden="true" />
          )}
          <p className="text-sm leading-snug flex-1">{t.message}</p>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Fermer la notification"
            className="text-slate-400 hover:text-white cursor-pointer -mr-1"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ---------- Keyboard helpers ---------- */

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/* ---------- Empty state ---------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-14 text-center animate-fade-in">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center ring-1 ring-indigo-100">
        {icon}
      </div>
      <p className="mt-4 text-sm font-semibold text-slate-900">{title}</p>
      <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{description}</p>
      {action && <div className="mt-5 flex items-center justify-center gap-2">{action}</div>}
    </div>
  );
}
