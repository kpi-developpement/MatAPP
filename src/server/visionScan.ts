import { HP_MODELS } from '../lib/assetCodes.ts';
import type { EquipmentType } from '../types/inventory.ts';

/**
 * Optional AI reading of a photo with a local vision model served by Ollama
 * (runs on your own server: no API key, no credits). Enabled when OLLAMA_URL
 * is set; otherwise the app keeps its built-in OCR only.
 */

const OLLAMA_URL = (process.env.OLLAMA_URL ?? '').trim().replace(/\/+$/, '');
const OLLAMA_MODEL = (process.env.OLLAMA_MODEL ?? '').trim() || 'qwen2.5vl:3b';
// CPU-only servers can take a while on a photo.
const TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS) || 180_000;

export interface VisionScanResult {
  assetNumber: string | null;
  type: EquipmentType | null;
  brandModel: string | null;
  confidence: 'high' | 'medium' | 'low';
}

export type VisionStatus =
  | { enabled: false; reason: 'not_configured' | 'unreachable' | 'model_missing'; model: string }
  | { enabled: true; model: string };

export class VisionScanError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const SCHEMA = {
  type: 'object',
  properties: {
    asset_number: { type: ['string', 'null'] },
    equipment_type: { type: ['string', 'null'], enum: ['PC', 'ECRAN', 'CASQUE', null] },
    hp_model: { type: ['string', 'null'] },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['asset_number', 'equipment_type', 'hp_model', 'confidence'],
};

const PROMPT = `You read photos of office IT equipment for an inventory app. Answer in JSON.

asset_number: the inventory sticker number exactly as printed. Formats:
- PC (laptops, desktops): KM-145, KM-270 (KM- then 3 digits)
- Monitors: KPI-ECRN-046 (KPI-ECRN- then 3 digits)
- Headsets: KPI-<code>-<3 digits>
The sticker can be tilted, small, or on a silver lid. Never invent digits: use null if unreadable.

equipment_type: PC (laptop or desktop), ECRAN (monitor) or CASQUE (headset), judged from the device shape, or from the sticker prefix if the device is not visible. null if none.

hp_model: best guess among these HP models, or null if unsure:
PC: ${HP_MODELS.PC.join(', ')}
ECRAN: ${HP_MODELS.ECRAN.join(', ')}
CASQUE: ${HP_MODELS.CASQUE.join(', ')}

confidence: high, medium or low.`;

const TYPES: EquipmentType[] = ['PC', 'ECRAN', 'CASQUE'];

async function ollama(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  return fetch(`${OLLAMA_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(init.timeoutMs ?? 5_000),
  });
}

async function modelInstalled(): Promise<boolean> {
  const res = await ollama('/api/tags');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { models = [] } = (await res.json()) as { models?: { name: string }[] };
  const wanted = OLLAMA_MODEL.includes(':') ? OLLAMA_MODEL : `${OLLAMA_MODEL}:latest`;
  return models.some((m) => m.name === wanted || m.name === OLLAMA_MODEL);
}

export async function getVisionStatus(): Promise<VisionStatus> {
  if (!OLLAMA_URL) return { enabled: false, reason: 'not_configured', model: OLLAMA_MODEL };
  try {
    return (await modelInstalled())
      ? { enabled: true, model: OLLAMA_MODEL }
      : { enabled: false, reason: 'model_missing', model: OLLAMA_MODEL };
  } catch {
    return { enabled: false, reason: 'unreachable', model: OLLAMA_MODEL };
  }
}

/**
 * Downloads the vision model in the background on first start (a few GB,
 * once). Retries while the Ollama container is still starting.
 */
export async function ensureVisionModel(): Promise<void> {
  if (!OLLAMA_URL) return;
  for (let attempt = 1; attempt <= 20; attempt++) {
    try {
      if (await modelInstalled()) {
        console.log(`[ia] Modèle ${OLLAMA_MODEL} prêt.`);
        return;
      }
      console.log(`[ia] Téléchargement du modèle ${OLLAMA_MODEL} (une seule fois, plusieurs minutes)…`);
      const res = await ollama('/api/pull', {
        method: 'POST',
        body: JSON.stringify({ model: OLLAMA_MODEL, stream: false }),
        timeoutMs: 60 * 60_000,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text()}`);
      console.log(`[ia] Modèle ${OLLAMA_MODEL} téléchargé.`);
      return;
    } catch (error) {
      if (attempt === 20) {
        console.warn(`[ia] Ollama indisponible (${OLLAMA_URL}) : ${(error as Error).message}. Lecture IA désactivée.`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 15_000));
    }
  }
}

export async function scanWithVision(imageBase64: string): Promise<VisionScanResult> {
  if (!OLLAMA_URL) throw new VisionScanError('Lecture IA non configurée (OLLAMA_URL).', 503);

  let res: Response;
  try {
    res = await ollama('/api/chat', {
      method: 'POST',
      timeoutMs: TIMEOUT_MS,
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        format: SCHEMA,
        options: { temperature: 0 },
        messages: [{ role: 'user', content: PROMPT, images: [imageBase64] }],
      }),
    });
  } catch (error) {
    if ((error as Error).name === 'TimeoutError') {
      throw new VisionScanError('L’IA a mis trop de temps à répondre. Réessayez.', 504);
    }
    throw new VisionScanError('Serveur IA (Ollama) injoignable.', 502);
  }
  if (res.status === 404) {
    throw new VisionScanError(`Modèle IA ${OLLAMA_MODEL} pas encore installé (téléchargement en cours ?).`, 503);
  }
  if (!res.ok) throw new VisionScanError(`Erreur du serveur IA (${res.status}).`, 502);

  let raw: Record<string, unknown>;
  try {
    const payload = (await res.json()) as { message?: { content?: string } };
    raw = JSON.parse(payload.message?.content ?? '') as Record<string, unknown>;
  } catch {
    throw new VisionScanError('Réponse illisible du serveur IA.', 502);
  }

  const assetNumber =
    typeof raw.asset_number === 'string' && raw.asset_number.trim()
      ? raw.asset_number.trim().toUpperCase().slice(0, 40)
      : null;
  const type = TYPES.includes(raw.equipment_type as EquipmentType) ? (raw.equipment_type as EquipmentType) : null;
  const brandModel =
    typeof raw.hp_model === 'string' && raw.hp_model.trim() ? raw.hp_model.trim().slice(0, 80) : null;
  const confidence = raw.confidence === 'high' || raw.confidence === 'medium' ? raw.confidence : 'low';
  return { assetNumber, type, brandModel, confidence };
}
