import type { EquipmentType } from '../types/inventory.ts';
import { apiFetch, parseResponse } from './http.ts';

export interface VisionScanResult {
  assetNumber: string | null;
  type: EquipmentType | null;
  brandModel: string | null;
  confidence: 'high' | 'medium' | 'low';
}

/** Whether the local AI (Ollama) is configured and its model installed. */
export async function fetchVisionEnabled(): Promise<boolean> {
  try {
    const res = await apiFetch('/api/scan/vision');
    if (!res.ok) return false;
    return ((await res.json()) as { enabled?: boolean }).enabled === true;
  } catch {
    return false;
  }
}

/** Sends the photo (downscaled to 1280 px to keep local inference fast) for AI reading. */
export async function scanPhotoWithAi(photo: HTMLCanvasElement): Promise<VisionScanResult> {
  const scale = Math.min(1, 1280 / Math.max(photo.width, photo.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  canvas.getContext('2d')!.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const image = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  const res = await apiFetch('/api/scan/vision', {
    method: 'POST',
    body: JSON.stringify({ image }),
  });
  return parseResponse<VisionScanResult>(res);
}
