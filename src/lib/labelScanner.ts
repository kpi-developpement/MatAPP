import type { Worker } from 'tesseract.js';
import { guessAssetCode, parseAssetCode, type DetectedCode } from './assetCodes.ts';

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
  /** Text lines only: centre of the line and its length (fraction of the photo width). */
  center?: { x: number; y: number };
  length?: number;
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

/* ---------- Text-line detection (dark characters on any light background) ---------- */

const TEXT_WORK_WIDTH = 1000;

/**
 * Finds lines of printed characters, whatever the background (white sticker,
 * silver laptop lid…) and whatever the tilt. Characters are dark blobs that
 * stand out from their surroundings; blobs of the same size lined up next to
 * each other form a text line, whose angle is measured.
 */
export function detectTextLines(canvas: HTMLCanvasElement, region: Box | null = null, max = 6): Box[] {
  const rx = region ? region.x * canvas.width : 0;
  const ry = region ? region.y * canvas.height : 0;
  const rw = region ? region.w * canvas.width : canvas.width;
  const rh = region ? region.h * canvas.height : canvas.height;
  const k = Math.min(3, TEXT_WORK_WIDTH / Math.max(rw, rh * 0.75));
  const w = Math.max(1, Math.round(rw * k));
  const h = Math.max(1, Math.round(rh * k));

  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(canvas, rx, ry, rw, rh, 0, 0, w, h);
  const { data } = sctx.getImageData(0, 0, w, h);
  const n = w * h;
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = (data[i * 4] * 299 + data[i * 4 + 1] * 587 + data[i * 4 + 2] * 114) / 1000;

  // Local mean (integral image) → adaptive threshold.
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
    }
  }
  const r = 14;
  const dark = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1] - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      const v = gray[y * w + x];
      if (v < mean - Math.max(18, mean * 0.16) && mean > 70) dark[y * w + x] = 1;
    }
  }

  // Connected dark blobs that have the size and shape of a character.
  interface Blob { cx: number; cy: number; size: number }
  const blobs: Blob[] = [];
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if (!dark[start] || seen[start]) continue;
    let top = 0, count = 0;
    let minX = w, maxX = 0, minY = h, maxY = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top > 0) {
      const idx = stack[--top];
      count++;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nb = ny * w + nx;
          if (dark[nb] && !seen[nb]) {
            seen[nb] = 1;
            stack[top++] = nb;
          }
        }
      }
    }
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const size = Math.max(bw, bh);
    if (size < 7 || size > 90 || count < 10) continue;
    const fill = count / (bw * bh);
    if (fill < 0.08 || fill > 0.9) continue;
    if (Math.min(bw, bh) < size * 0.12 && size > 12) continue; // long thin lines: cables, edges
    blobs.push({ cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, size });
  }
  if (blobs.length > 2500) blobs.length = 2500;

  // Link neighbouring blobs of similar size (union-find).
  const parent = blobs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < blobs.length; i++) {
    for (let j = i + 1; j < blobs.length; j++) {
      const a = blobs[i], b = blobs[j];
      const ratio = a.size > b.size ? a.size / b.size : b.size / a.size;
      if (ratio > 1.6) continue;
      const d = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      if (d < 1.9 * Math.max(a.size, b.size)) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, Blob[]>();
  blobs.forEach((b, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(b);
  });

  const lines: (Box & { score: number })[] = [];
  for (const members of groups.values()) {
    if (members.length < 3 || members.length > 30) continue;
    const m = members.length;
    const mx = members.reduce((acc, b) => acc + b.cx, 0) / m;
    const my = members.reduce((acc, b) => acc + b.cy, 0) / m;
    let sxx = 0, syy = 0, sxy = 0;
    for (const b of members) {
      sxx += (b.cx - mx) ** 2;
      syy += (b.cy - my) ** 2;
      sxy += (b.cx - mx) * (b.cy - my);
    }
    const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const cos = Math.cos(theta), sin = Math.sin(theta);
    let minU = Infinity, maxU = -Infinity, spread = 0;
    for (const b of members) {
      const u = (b.cx - mx) * cos + (b.cy - my) * sin;
      const v = -(b.cx - mx) * sin + (b.cy - my) * cos;
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      spread += v * v;
    }
    const sizes = members.map((b) => b.size).sort((a, b) => a - b);
    const charSize = sizes[Math.floor(m / 2)];
    const straight = Math.sqrt(spread / m) < charSize * 0.35;
    if (!straight) continue;
    const length = maxU - minU + charSize;
    if (length < charSize * 2.5) continue;

    // Box (in photo fractions) around the rotated line.
    const halfL = length / 2 + charSize, halfH = charSize * 1.1;
    const cornersX = [-halfL, halfL, halfL, -halfL].map((u, i) => mx + u * cos - [-halfH, -halfH, halfH, halfH][i] * sin);
    const cornersY = [-halfL, halfL, halfL, -halfL].map((u, i) => my + u * sin + [-halfH, -halfH, halfH, halfH][i] * cos);
    const toX = (v: number) => (rx + v / k) / canvas.width;
    const toY = (v: number) => (ry + v / k) / canvas.height;
    const x0 = Math.max(0, toX(Math.min(...cornersX)));
    const y0 = Math.max(0, toY(Math.min(...cornersY)));
    const x1 = Math.min(1, toX(Math.max(...cornersX)));
    const y1 = Math.min(1, toY(Math.max(...cornersY)));
    // Labels have 5–12 characters: prefer such lines.
    const score = (m >= 4 && m <= 14 ? 10 : 0) + Math.min(m, 14);
    lines.push({
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      angle: (theta * 180) / Math.PI,
      thickness: (charSize * 2.4) / k / canvas.height,
      center: { x: toX(mx), y: toY(my) },
      length: (length + charSize * 2) / k / canvas.width,
      score,
    });
  }
  lines.sort((a, b) => b.score - a.score);
  return lines.slice(0, max).map(({ score: _score, ...box }) => box);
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

  stretchContrast(out);
  return out;
}

/** Grayscale + contrast stretch (2 % cut-off on both ends). */
function stretchContrast(out: HTMLCanvasElement): void {
  const outW = out.width;
  const outH = out.height;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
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
}

/** Cuts a detected text line out of the photo, straightened (or turned upside down). */
function prepareLine(canvas: HTMLCanvasElement, line: Box, flip: boolean): HTMLCanvasElement {
  const thickness = (line.thickness ?? 0.05) * canvas.height;
  const charSize = thickness / 2.4;
  const scale = Math.min(6, Math.max(0.4, 42 / charSize));
  const outW = Math.max(40, Math.round((line.length ?? line.w) * canvas.width * scale));
  const outH = Math.max(30, Math.round(thickness * 1.25 * scale));
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((-(line.angle ?? 0) * Math.PI) / 180 + (flip ? Math.PI : 0));
  ctx.scale(scale, scale);
  const c = line.center ?? { x: line.x + line.w / 2, y: line.y + line.h / 2 };
  ctx.translate(-c.x * canvas.width, -c.y * canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  stretchContrast(out);
  return out;
}

async function recognize(worker: Worker, image: HTMLCanvasElement, psm: '6' | '7' | '11'): Promise<string> {
  await worker.setParameters({ tessedit_pageseg_mode: psm as never });
  const { data } = await worker.recognize(image);
  return data.text;
}

/**
 * Reads the asset number from a photo:
 *  1. lines of characters found anywhere (any background, any tilt),
 *  2. white stickers, at a few rotations,
 *  3. the whole photo.
 * `region` limits the search to a user-drawn area.
 */
export async function scanPhoto(
  canvas: HTMLCanvasElement,
  options: { region?: Box | null; onStep?: (step: string) => void } = {},
): Promise<ScanResult> {
  const worker = await getOcrWorker();
  const region = options.region ?? null;
  const texts: string[] = [];
  const lineReads: { text: string; box: Box }[] = [];
  const attempt = async (text: string, box: Box | null): Promise<ScanResult | null> => {
    texts.push(text);
    const code = parseAssetCode(text);
    return code ? { code, box, text } : null;
  };

  // 1. Text lines, straightened by their measured angle (then upside down).
  options.onStep?.('Recherche du numéro…');
  const lines = detectTextLines(canvas, region);
  for (const flip of [false, true]) {
    for (const line of lines) {
      options.onStep?.('Lecture de l’étiquette…');
      const crop = prepareLine(canvas, line, flip);
      for (const psm of ['7', '6'] as const) {
        const text = await recognize(worker, crop, psm);
        lineReads.push({ text, box: line });
        const found = await attempt(text, line);
        if (found) return found;
      }
    }
  }

  // 2. White stickers (or the drawn area) at a few angles.
  const boxes = region ? [region] : detectLabelBoxes(canvas);
  const attempts: { box: Box; angle: number }[] = [];
  for (const box of boxes) {
    const tilt = Math.round(-(box.angle ?? 0));
    for (const angle of [tilt, tilt - 4, tilt + 4]) attempts.push({ box, angle });
  }
  const extraAngles = region ? [0, -15, 15, -30, 30, -45, 45, -60, 60, 90, -90] : [0, -10, 10, -20, 20];
  for (const angle of extraAngles) {
    for (const box of boxes) {
      if (!attempts.some((a) => a.box === box && Math.abs(a.angle - angle) < 3)) attempts.push({ box, angle });
    }
  }
  for (const { box, angle } of attempts) {
    const found = await attempt(await recognize(worker, prepareRegion(canvas, box, angle), '6'), box);
    if (found) return found;
  }

  // 3. Whole photo.
  if (!region) {
    options.onStep?.('Recherche dans toute la photo…');
    const found = await attempt(await recognize(worker, prepareRegion(canvas, null, 0), '11'), null);
    if (found) return found;
  }

  // 4. A line whose prefix was misread but whose number is clear.
  for (const read of lineReads) {
    const code = guessAssetCode(read.text);
    if (code) return { code, box: read.box, text: read.text };
  }

  return { code: null, box: lines[0] ?? boxes[0] ?? null, text: texts.join('\n') };
}
