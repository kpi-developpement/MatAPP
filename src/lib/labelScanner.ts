import type { Worker } from 'tesseract.js';
import { parseAssetCode, type DetectedCode } from './assetCodes.ts';

/** Region of the photo, in fractions (0–1) of its width and height. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Tilt of the sticker in degrees (from its shape), when detected. */
  angle?: number;
  /** Thickness of the sticker (its short side), as a fraction of the photo height. */
  thickness?: number;
}

export interface ScanResult {
  code: DetectedCode | null;
  box: Box | null;
  text: string;
}

const MAX_PHOTO_SIDE = 1600;

/* ---------- Photo loading ---------- */

/** Decodes the photo (respecting EXIF rotation) into a canvas of bounded size. */
export async function loadPhoto(file: Blob): Promise<HTMLCanvasElement> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Image illisible.'));
      img.src = URL.createObjectURL(file);
    });
  }
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  if ('close' in source) source.close();
  return canvas;
}

/* ---------- Label detection (white sticker with dark text) ---------- */

function toGray(canvas: HTMLCanvasElement, width: number): { gray: Uint8Array; w: number; h: number } {
  const w = width;
  const h = Math.max(1, Math.round((canvas.height / canvas.width) * width));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;
  }
  return { gray, w, h };
}

function percentile(gray: Uint8Array, p: number): number {
  const hist = new Uint32Array(256);
  for (const v of gray) hist[v]++;
  const target = gray.length * p;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= target) return v;
  }
  return 255;
}

function iou(a: Box, b: Box): number {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return inter / (a.w * a.h + b.w * b.h - inter);
}

/** Finds bright, roughly rectangular regions that contain dark marks (text). */
export function detectLabelBoxes(canvas: HTMLCanvasElement, max = 5): Box[] {
  const { gray, w, h } = toGray(canvas, 320);
  const n = w * h;
  const candidates: (Box & { score: number })[] = [];
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);

  for (const p of [0.97, 0.94, 0.9, 0.85, 0.78]) {
    const thr = Math.max(120, percentile(gray, p));
    seen.fill(0);
    for (let start = 0; start < n; start++) {
      if (seen[start] || gray[start] < thr) continue;
      let top = 0;
      stack[top++] = start;
      seen[start] = 1;
      let count = 0;
      let minX = w, maxX = 0, minY = h, maxY = 0;
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
      while (top > 0) {
        const idx = stack[--top];
        count++;
        const x = idx % w;
        const y = (idx - x) / w;
        sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        const neighbors = [idx - 1, idx + 1, idx - w, idx + w];
        for (let k = 0; k < 4; k++) {
          const nb = neighbors[k];
          if (nb < 0 || nb >= n) continue;
          if ((k === 0 && x === 0) || (k === 1 && x === w - 1)) continue;
          if (!seen[nb] && gray[nb] >= thr) {
            seen[nb] = 1;
            stack[top++] = nb;
          }
        }
      }
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const ratio = bw / bh;
      const fill = count / (bw * bh);
      if (count < n * 0.0015 || bw > w * 0.85 || bh > h * 0.6) continue;
      if (ratio < 1.3 || ratio > 9 || fill < 0.45) continue;

      // The sticker must contain dark marks (the printed number).
      let dark = 0;
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          if (gray[y * w + x] < thr - 45) dark++;
        }
      }
      const darkRatio = dark / (bw * bh);
      if (darkRatio < 0.015 || darkRatio > 0.45) continue;

      // Orientation and thickness of the sticker from its second moments.
      const mx = sx / count;
      const my = sy / count;
      const mu20 = sxx / count - mx * mx;
      const mu02 = syy / count - my * my;
      const mu11 = sxy / count - mx * my;
      const theta = 0.5 * Math.atan2(2 * mu11, mu20 - mu02);
      const spread = Math.sqrt(((mu20 - mu02) / 2) ** 2 + mu11 ** 2);
      const minor = Math.max(0, (mu20 + mu02) / 2 - spread);
      const angle = (theta * 180) / Math.PI;

      candidates.push({
        x: minX / w,
        y: minY / h,
        w: bw / w,
        h: bh / h,
        angle: Math.abs(angle) <= 35 ? angle : 0,
        thickness: Math.sqrt(12 * minor) / h,
        score: count * fill,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const kept: Box[] = [];
  for (const c of candidates) {
    if (kept.some((k) => iou(k, c) > 0.5)) continue;
    kept.push({ x: c.x, y: c.y, w: c.w, h: c.h, angle: c.angle, thickness: c.thickness });
    if (kept.length >= max) break;
  }
  return kept;
}

/* ---------- OCR ---------- */

let workerPromise: Promise<Worker> | null = null;

/** Starts the OCR engine (served locally from /tesseract). */
export function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng', 1, {
        workerPath: '/tesseract/worker.min.js',
        corePath: '/tesseract/core',
        langPath: '/tesseract/lang',
        workerBlobURL: false,
      });
      await worker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-',
      });
      return worker;
    })().catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/** Crops a region, straightens it by `angle` degrees and boosts contrast. */
function prepareRegion(canvas: HTMLCanvasElement, box: Box | null, angle: number): HTMLCanvasElement {
  const pad = box ? 0.08 : 0;
  const sx = box ? Math.max(0, (box.x - box.w * pad) * canvas.width) : 0;
  const sy = box ? Math.max(0, (box.y - box.h * pad * 2) * canvas.height) : 0;
  const sw = box ? Math.min(canvas.width - sx, box.w * (1 + pad * 2) * canvas.width) : canvas.width;
  const sh = box ? Math.min(canvas.height - sy, box.h * (1 + pad * 4) * canvas.height) : canvas.height;

  // Labels: scale so the sticker is ~120 px thick (good text size for OCR)
  const labelPx = box?.thickness ? box.thickness * canvas.height : sh;
  const scale = box ? Math.min(6, Math.max(0.5, 120 / labelPx), 1800 / sw) : Math.min(2, 2000 / sw);
  const rad = (angle * Math.PI) / 180;
  const cw = sw * scale;
  const ch = sh * scale;
  const outW = Math.ceil(Math.abs(cw * Math.cos(rad)) + Math.abs(ch * Math.sin(rad)));
  const outH = Math.ceil(Math.abs(cw * Math.sin(rad)) + Math.abs(ch * Math.cos(rad)));

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, sx, sy, sw, sh, -cw / 2, -ch / 2, cw, ch);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Grayscale + contrast stretch (2 % cut-off on both ends)
  const img = ctx.getImageData(0, 0, outW, outH);
  const d = img.data;
  const gray = new Uint8Array(outW * outH);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000;
  }
  const lo = percentile(gray, 0.02);
  const hi = Math.max(lo + 1, percentile(gray, 0.98));
  for (let i = 0; i < gray.length; i++) {
    const v = Math.max(0, Math.min(255, ((gray[i] - lo) * 255) / (hi - lo)));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

async function readRegion(
  worker: Worker,
  canvas: HTMLCanvasElement,
  box: Box | null,
  angle: number,
): Promise<string> {
  const region = prepareRegion(canvas, box, angle);
  await worker.setParameters({
    tessedit_pageseg_mode: (box ? '6' : '11') as never,
  });
  const { data } = await worker.recognize(region);
  return data.text;
}

/**
 * Reads the asset number from a photo: first on the detected stickers (with
 * a few rotations), then on the whole photo. `region` forces a user-drawn area.
 */
export async function scanPhoto(
  canvas: HTMLCanvasElement,
  options: { region?: Box | null; onStep?: (step: string) => void } = {},
): Promise<ScanResult> {
  const worker = await getOcrWorker();
  const boxes = options.region ? [options.region] : detectLabelBoxes(canvas);
  const texts: string[] = [];

  // Each sticker: first straightened by its measured tilt, then a few fixed angles.
  const attempts: { box: Box; angle: number }[] = [];
  for (const box of boxes) {
    const tilt = Math.round(-(box.angle ?? 0));
    for (const angle of [tilt, tilt - 4, tilt + 4]) attempts.push({ box, angle });
  }
  for (const angle of [0, -10, 10, -20, 20]) {
    for (const box of boxes) {
      if (!attempts.some((a) => a.box === box && Math.abs(a.angle - angle) < 3)) attempts.push({ box, angle });
    }
  }

  {
    for (const { box, angle } of attempts) {
      options.onStep?.('Lecture de l’étiquette…');
      const text = await readRegion(worker, canvas, box, angle);
      texts.push(text);
      const code = parseAssetCode(text);
      if (code) return { code, box, text };
    }
  }

  if (!options.region) {
    options.onStep?.('Recherche dans toute la photo…');
    const text = await readRegion(worker, canvas, null, 0);
    texts.push(text);
    const code = parseAssetCode(text);
    if (code) return { code, box: null, text };
  }

  return { code: null, box: boxes[0] ?? null, text: texts.join('\n') };
}
