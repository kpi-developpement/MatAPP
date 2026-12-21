import type { EquipmentType } from '../types/inventory.ts';

/**
 * Asset label formats seen on the stickers:
 *   PC     : KM-145, KM-270
 *   Écran  : KPI-ECRN-046, KPI-ECRN-227
 *   Casque : KPI-<code casque>-123 (the middle code is matched below)
 * Adjust these rules if a new label format appears.
 */
const TYPE_BY_MIDDLE_CODE: { pattern: RegExp; type: EquipmentType }[] = [
  { pattern: /^EC/, type: 'ECRAN' }, // ECRN, ECR, ECRAN
  { pattern: /^(CS|CA|HE|CH|HS|HD)/, type: 'CASQUE' }, // CSQ, CASQ, HEST, CHST, HS…
  { pattern: /^(PC|UC|LP|KM)/, type: 'PC' },
];

export interface DetectedCode {
  assetNumber: string;
  type: EquipmentType | null;
  /** True when the number was rebuilt from a partial reading: ask the user to check it. */
  guessed?: boolean;
}

// OCR often confuses letters and digits in the numeric part.
const DIGIT_FIXES: Record<string, string> = {
  O: '0', Q: '0', D: '0', U: '0',
  I: '1', L: '1', T: '1', J: '1',
  Z: '2', S: '5', B: '8', G: '6',
};

function fixDigits(raw: string): string {
  return raw
    .split('')
    .map((c) => DIGIT_FIXES[c] ?? c)
    .join('');
}

function padNumber(digits: string): string {
  return digits.length < 3 ? digits.padStart(3, '0') : digits;
}

/**
 * Finds an asset number in OCR output and guesses the equipment type from
 * its prefix. Returns null when nothing looks like an asset label.
 */
export function parseAssetCode(text: string): DetectedCode | null {
  const clean = text
    .toUpperCase()
    .replace(/[–—_=~]/g, '-')
    .replace(/[^A-Z0-9-\s]/g, ' ')
    .replace(/\s*-\s*/g, '-');

  // KPI-ECRN-046 style (3 parts). "KP1", "KPL", "XPI"… are tolerated.
  // Numbers have 3 digits: extra characters read after them are noise.
  const threePart = clean.match(/[A-Z]?[PR][I1L][-\s]?([A-Z]{2,5})[-\s]?([0-9OQDILTJZSBGU]{2,3})/);
  if (threePart) {
    // Écran stickers all read ECRN: "ECRK", "ECRM"… are OCR slips.
    const middle = /^EC/.test(threePart[1]) ? 'ECRN' : threePart[1];
    const digits = fixDigits(threePart[2]);
    if (/^\d+$/.test(digits)) {
      const rule = TYPE_BY_MIDDLE_CODE.find((r) => r.pattern.test(middle));
      return { assetNumber: `KPI-${middle}-${padNumber(digits)}`, type: rule?.type ?? null };
    }
  }

  // KM-145 style (PC). OCR may read M as H, N or W.
  const pc = clean.match(/\bK[MHNW][-\s]?([0-9OQDILTJZSBGU]{2,3})/);
  if (pc) {
    const digits = fixDigits(pc[1]);
    if (/^\d+$/.test(digits)) {
      return { assetNumber: `KM-${padNumber(digits)}`, type: 'PC' };
    }
  }

  return null;
}

/**
 * Last resort on a line that is known to be a label: the prefix was misread
 * ("-220", "K-220", "J-220"…) but the 3-digit number is clear.
 */
export function guessAssetCode(text: string): DetectedCode | null {
  const clean = text.toUpperCase().replace(/[–—_=~]/g, '-').replace(/[^A-Z0-9-\s]/g, ' ');
  const screen = clean.match(/(?:E[CG]R|CRN|ECR)[A-Z]?[-\s]*([0-9OQDILTJZSBGU]{3})(?![0-9])/);
  if (screen) {
    const digits = fixDigits(screen[1]);
    if (/^\d{3}$/.test(digits)) return { assetNumber: `KPI-ECRN-${digits}`, type: 'ECRAN', guessed: true };
  }
  const pc = clean.match(/(?:^|[\s-])([A-Z]{0,2})-+([0-9]{3})(?![0-9])/);
  if (pc) return { assetNumber: `KM-${pc[2]}`, type: 'PC', guessed: true };
  return null;
}

/** Guesses the type of an asset number typed or corrected by hand. */
export function typeFromAssetNumber(assetNumber: string): EquipmentType | null {
  return parseAssetCode(assetNumber)?.type ?? null;
}

/** HP models offered after a scan (and as suggestions in the form). */
export const HP_MODELS: Record<EquipmentType, string[]> = {
  PC: [
    'HP EliteBook 840 G3',
    'HP EliteBook 840 G4',
    'HP EliteBook 840 G5',
    'HP EliteBook 840 G6',
    'HP EliteBook 840 G7',
    'HP EliteBook 840 G8',
    'HP EliteBook 830 G6',
    'HP EliteBook 850 G5',
    'HP ProBook 440 G8',
    'HP ProBook 450 G7',
    'HP ProBook 450 G8',
    'HP ZBook Firefly 14',
    'HP EliteDesk 800 G4',
    'HP ProDesk 400 G6',
  ],
  ECRAN: [
    'HP E24 G4',
    'HP E24 G5',
    'HP E24i G4',
    'HP E27 G4',
    'HP P24 G4',
    'HP P24v G5',
    'HP V24i',
    'HP Z24n G2',
    'HP M24f',
    'HP 24mh',
  ],
  CASQUE: [
    'HP Poly Blackwire 3320',
    'HP Poly Blackwire 5220',
    'HP Poly Voyager 4320',
    'HP UC Wired Headset',
    'HyperX Cloud Stinger',
  ],
};
