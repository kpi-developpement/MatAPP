import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Crop,
  ImageUp,
  Loader2,
  RotateCcw,
  ScanLine,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { ModalShell } from './EntityModals.tsx';
import { STATUS_TONE } from './ui.tsx';
import { HP_MODELS, typeFromAssetNumber } from '../lib/assetCodes.ts';
import { getOcrWorker, loadPhoto, scanPhoto, type Box } from '../lib/labelScanner.ts';
import {
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABELS,
  FLOOR_NUMBERS,
  type EquipmentItem,
  type EquipmentStatus,
  type EquipmentType,
} from '../types/inventory.ts';
import { validateEquipmentInput } from '../utils/inventoryStats.ts';
import type { EquipmentPayload } from '../services/inventoryApi.ts';
import { fetchVisionEnabled, scanPhotoWithAi } from '../services/visionApi.ts';

interface ScanModalProps {
  equipment: EquipmentItem[];
  defaultFloor: number;
  onClose: () => void;
  /** Creates the item, or updates `existing` when the number is already known. */
  onSave: (payload: EquipmentPayload, existing: EquipmentItem | null) => Promise<void>;
}

type Phase = 'pick' | 'scanning' | 'result';

const STATUS_SHORT: Record<EquipmentStatus, string> = {
  PRODUCTION: 'En prod',
  STOCK: 'Stock',
  PANNE: 'Panne',
  NOUVEAU: 'Nouveau',
};

function findExisting(equipment: EquipmentItem[], assetNumber: string): EquipmentItem | null {
  const key = assetNumber.trim().toUpperCase();
  if (!key) return null;
  return equipment.find((e) => e.assetNumber.trim().toUpperCase() === key) ?? null;
}

export function ScanModal({ equipment, defaultFloor, onClose, onSave }: ScanModalProps) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoBoxRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  const [phase, setPhase] = useState<Phase>('pick');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [step, setStep] = useState('');
  const [detectedBox, setDetectedBox] = useState<Box | null>(null);
  const [drawBox, setDrawBox] = useState<Box | null>(null);
  const [autoDetected, setAutoDetected] = useState(false);
  const [guessed, setGuessed] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);

  const [assetNumber, setAssetNumber] = useState('');
  const [type, setType] = useState<EquipmentType>('PC');
  const [brandModel, setBrandModel] = useState('');
  const [status, setStatus] = useState<EquipmentStatus>('PRODUCTION');
  const [floorNumber, setFloorNumber] = useState(defaultFloor);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  const existing = findExisting(equipment, assetNumber);

  // Warm up the OCR engine while the user takes the photo.
  useEffect(() => {
    void getOcrWorker().catch(() => undefined);
    void fetchVisionEnabled().then(setAiEnabled);
  }, []);

  // Known item: show what the inventory already holds for it.
  const existingId = existing?.id ?? null;
  useEffect(() => {
    if (!existing) return;
    setType(existing.type);
    setBrandModel(existing.brandModel);
    setStatus(existing.status);
    setFloorNumber(existing.floorNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingId]);

  const applyNumber = (value: string) => {
    setAssetNumber(value);
    const guessed = typeFromAssetNumber(value);
    if (guessed) setType(guessed);
  };

  const runScan = async (region: Box | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPhase('scanning');
    setError(null);
    try {
      const result = await scanPhoto(canvas, { region, onStep: setStep });
      setDetectedBox(result.box);
      if (result.code) {
        setAutoDetected(true);
        setGuessed(Boolean(result.code.guessed));
        setAssetNumber(result.code.assetNumber);
        if (result.code.type) setType(result.code.type);
      } else if (!region) {
        setAutoDetected(false);
        // Built-in OCR found nothing: let the local AI try (free, ~1 min).
        if (aiEnabledRef.current) void runAiScanRef.current();
      } else {
        setError('Rien de lisible dans cette zone. Encadrez l’étiquette de plus près ou saisissez le numéro.');
      }
    } catch {
      setError('Le moteur de lecture n’a pas pu démarrer. Saisissez le numéro à la main.');
    } finally {
      setPhase('result');
      setDrawBox(null);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLastSaved(null);
    setAssetNumber('');
    setAutoDetected(false);
    setBrandModel('');
    setStatus('PRODUCTION');
    setFloorNumber(defaultFloor);
    setDetectedBox(null);
    setAiNote(null);
    setAiBusy(false);
    setStep('Préparation de la photo…');
    setPhase('scanning');
    try {
      const canvas = await loadPhoto(file);
      canvasRef.current = canvas;
      setPhotoUrl(canvas.toDataURL('image/jpeg', 0.85));
      await runScan(null);
    } catch {
      setPhase('pick');
      setError('Impossible de lire cette image. Réessayez avec une autre photo.');
    }
  };

  const openCamera = () => cameraInput.current?.click();

  // AI reading (local Ollama model, free): on demand, or by itself when the OCR finds nothing.
  const runAiScan = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setAiBusy(true);
    setError(null);
    setAiNote(null);
    try {
      const result = await scanPhotoWithAi(canvas);
      if (canvasRef.current !== canvas) return; // another photo was taken meanwhile
      if (result.assetNumber) {
        setAssetNumber(result.assetNumber);
        setAutoDetected(true);
        setGuessed(!result.confident);
      }
      if (result.type) setType(result.type);
      setAiNote(
        result.assetNumber
          ? `IA : ${result.assetNumber}${result.type ? ` · ${EQUIPMENT_TYPE_LABELS[result.type]}` : ''}${result.confident ? '' : ' (à vérifier)'}`
          : 'L’IA n’a pas trouvé de numéro lisible sur cette photo.',
      );
    } catch (err: unknown) {
      if (canvasRef.current === canvas) setError(err instanceof Error ? err.message : 'Lecture IA impossible.');
    } finally {
      if (canvasRef.current === canvas) setAiBusy(false);
    }
  };
  const runAiScanRef = useRef(runAiScan);
  runAiScanRef.current = runAiScan;
  const aiEnabledRef = useRef(false);
  aiEnabledRef.current = aiEnabled;

  /* ---- Manual framing: drag a rectangle over the label ---- */
  const pointerToFraction = (e: ReactPointerEvent) => {
    const rect = photoBoxRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (phase !== 'result') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStart.current = pointerToFraction(e);
    setDrawBox(null);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const p = pointerToFraction(e);
    const s = dragStart.current;
    setDrawBox({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
  };
  const onPointerUp = () => {
    if (!dragStart.current) return;
    dragStart.current = null;
    if (drawBox && drawBox.w > 0.04 && drawBox.h > 0.02) void runScan(drawBox);
    else setDrawBox(null);
  };

  const handleSave = async () => {
    const check = validateEquipmentInput({ assetNumber, brandModel, type, status, floorNumber });
    if (!check.valid) {
      setError(
        !assetNumber.trim()
          ? 'Indiquez le numéro d’inventaire.'
          : !brandModel.trim()
            ? 'Choisissez un modèle HP dans la liste.'
            : (check.error ?? 'Vérifiez les champs.'),
      );
      return;
    }
    setError(null);
    setSaving(true);
    const number = assetNumber.trim().toUpperCase();
    try {
      await onSave(
        {
          assetNumber: number,
          serialNumber: existing?.serialNumber ?? '',
          type,
          status,
          brandModel: brandModel.trim(),
          floorNumber,
          workstationId: existing?.workstationId ?? null,
          agentId: existing?.agentId ?? null,
          notes: existing?.notes ?? '',
        },
        existing,
      );
      // Ready for the next item.
      setLastSaved(number);
      setPhase('pick');
      setPhotoUrl(null);
      canvasRef.current = null;
      setAssetNumber('');
      setBrandModel('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer.');
    } finally {
      setSaving(false);
    }
  };

  const boxStyle = (b: Box) => ({
    left: `${b.x * 100}%`,
    top: `${b.y * 100}%`,
    width: `${b.w * 100}%`,
    height: `${b.h * 100}%`,
  });

  return (
    <ModalShell
      title="Scanner un matériel"
      subtitle="Prenez l’étiquette en photo : le numéro et la catégorie sont détectés automatiquement."
      onClose={onClose}
      size={phase === 'pick' ? 'md' : 'lg'}
    >
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="scan-file-input"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {phase === 'pick' && (
        <div className="space-y-4 animate-fade-in">
          {lastSaved && (
            <div
              role="status"
              className="flex items-center gap-2 p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-800"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-mono font-semibold">{lastSaved}</span> enregistré. Scannez le suivant.
              </span>
            </div>
          )}
          {error && (
            <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700">
              {error}
            </div>
          )}
          <button
            type="button"
            data-autofocus
            onClick={openCamera}
            className="w-full flex flex-col items-center justify-center gap-3 py-10 rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 text-indigo-700 hover:bg-indigo-50 hover:border-indigo-300 transition-colors cursor-pointer"
          >
            <span className="w-14 h-14 rounded-2xl bg-indigo-600 text-white grid place-items-center shadow-lg shadow-indigo-600/30">
              <Camera className="w-7 h-7" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold">Prendre une photo</span>
            <span className="text-xs text-indigo-600/80 px-6 text-center">
              Cadrez l’étiquette blanche (KM-145, KPI-ECRN-046…) bien nette, sans reflet.
            </span>
          </button>
          <button type="button" onClick={() => galleryInput.current?.click()} className="btn-secondary w-full">
            <ImageUp className="w-4 h-4" aria-hidden="true" />
            Choisir une photo existante
          </button>
        </div>
      )}

      {phase !== 'pick' && photoUrl && (
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] animate-fade-in">
          {/* Photo + detected label */}
          <div className="space-y-2">
            <div
              ref={photoBoxRef}
              className="relative rounded-xl overflow-hidden bg-slate-900 select-none touch-none cursor-crosshair"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <img src={photoUrl} alt="Photo du matériel" className="w-full max-h-[46vh] object-contain" draggable={false} />
              {detectedBox && !drawBox && phase === 'result' && (
                <div
                  className={`absolute rounded-md ring-2 ${autoDetected && !guessed ? 'ring-emerald-400 bg-emerald-400/10' : 'ring-amber-400 bg-amber-400/10'}`}
                  style={boxStyle(detectedBox)}
                  aria-hidden="true"
                />
              )}
              {drawBox && (
                <div className="absolute rounded-md ring-2 ring-indigo-400 bg-indigo-400/15" style={boxStyle(drawBox)} aria-hidden="true" />
              )}
              {phase === 'scanning' && (
                <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[1px] grid place-items-center text-white">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
                    <span className="text-sm font-medium" role="status">{step || 'Lecture…'}</span>
                  </div>
                  <div className="absolute inset-x-0 h-0.5 bg-indigo-400/80 shadow-[0_0_12px_2px] shadow-indigo-400/60 animate-scan-line" aria-hidden="true" />
                </div>
              )}
            </div>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Crop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Numéro mal lu ? Encadrez l’étiquette avec le doigt pour la relire.
            </p>
            {aiEnabled && (
              <button
                type="button"
                onClick={() => void runAiScan()}
                className="btn-secondary w-full border-violet-200 text-violet-700 hover:bg-violet-50"
                disabled={phase === 'scanning' || aiBusy}
                title="Analyse la photo avec l’IA locale (numéro, catégorie et modèle HP)."
              >
                {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
                {aiBusy ? 'Analyse IA en cours (peut prendre 1 min)…' : 'Analyser avec l’IA'}
              </button>
            )}
            {aiNote && (
              <p role="status" className="text-xs text-violet-700 bg-violet-50 border border-violet-100 rounded-lg px-2.5 py-1.5">
                {aiNote}
              </p>
            )}
            <button type="button" onClick={openCamera} className="btn-secondary w-full" disabled={phase === 'scanning'}>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reprendre la photo
            </button>
          </div>

          {/* Form */}
          <div className="space-y-4">
            {error && (
              <div role="alert" className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-700 animate-fade-in">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="scan-asset-number" className="field-label flex items-center justify-between gap-2">
                <span>Numéro d’inventaire *</span>
                {phase === 'result' &&
                  (autoDetected && guessed ? (
                    <span className="badge bg-amber-50 text-amber-700 ring-amber-600/25">
                      <TriangleAlert className="w-3 h-3" aria-hidden="true" /> À vérifier
                    </span>
                  ) : autoDetected ? (
                    <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-600/20">
                      <ScanLine className="w-3 h-3" aria-hidden="true" /> Détecté
                    </span>
                  ) : (
                    <span className="badge bg-amber-50 text-amber-700 ring-amber-600/25">
                      <TriangleAlert className="w-3 h-3" aria-hidden="true" /> À saisir
                    </span>
                  ))}
              </label>
              <input
                id="scan-asset-number"
                type="text"
                value={assetNumber}
                onChange={(e) => {
                  setAutoDetected(false);
                  applyNumber(e.target.value);
                }}
                placeholder="ex: KM-145"
                autoCapitalize="characters"
                className="input font-mono text-base tracking-wide"
                disabled={phase === 'scanning'}
              />
              {existing ? (
                <p className="mt-1.5 text-xs text-indigo-700">
                  Déjà dans l’inventaire (étage {existing.floorNumber}, {EQUIPMENT_STATUS_LABELS[existing.status].toLowerCase()}) : il sera mis à jour.
                </p>
              ) : (
                assetNumber.trim() && <p className="mt-1.5 text-xs text-slate-500">Nouveau matériel : il sera ajouté.</p>
              )}
            </div>

            <div>
              <span className="field-label">Catégorie *</span>
              <div className="seg w-full" role="radiogroup" aria-label="Catégorie">
                {EQUIPMENT_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={type === t}
                    onClick={() => {
                      setType(t);
                      if (!HP_MODELS[t].includes(brandModel)) setBrandModel('');
                    }}
                    className={`seg-btn flex-1 ${type === t ? 'seg-btn-active' : ''}`}
                  >
                    {EQUIPMENT_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="field-label">Modèle HP *</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Modèle HP">
                {HP_MODELS[type].map((model) => {
                  const active = brandModel === model;
                  return (
                    <button
                      key={model}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setBrandModel(model)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60'
                      }`}
                    >
                      {model.replace(/^HP /, '')}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                aria-label="Autre modèle"
                value={HP_MODELS[type].includes(brandModel) ? '' : brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                placeholder="Autre modèle (ex: HP EliteBook 845 G9)"
                className="input mt-2 text-sm"
              />
            </div>

            <div>
              <span className="field-label">Statut *</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="radiogroup" aria-label="Statut">
                {EQUIPMENT_STATUSES.map((s) => {
                  const active = status === s;
                  const tone = STATUS_TONE[s];
                  return (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setStatus(s)}
                      className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active ? `${tone.badge} ring-1 ring-inset border-transparent` : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${tone.dot}`} aria-hidden="true" />
                      {STATUS_SHORT[s]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="scan-floor" className="field-label">Étage *</label>
              <select
                id="scan-floor"
                value={floorNumber}
                onChange={(e) => setFloorNumber(Number(e.target.value))}
                className="input"
              >
                {FLOOR_NUMBERS.map((f) => (
                  <option key={f} value={f}>Étage {f}</option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="btn-secondary flex-1">
                Fermer
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || phase === 'scanning'}
                className="btn-primary flex-[2]"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
                {existing ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
