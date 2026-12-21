import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAssetCode, typeFromAssetNumber } from './assetCodes.ts';

test('reads PC labels, including common OCR slips', () => {
  assert.deepEqual(parseAssetCode('KM-145'), { assetNumber: 'KM-145', type: 'PC' });
  assert.deepEqual(parseAssetCode('RT ES KH-1456 I'), { assetNumber: 'KM-145', type: 'PC' });
  assert.deepEqual(parseAssetCode('KM27O'), { assetNumber: 'KM-270', type: 'PC' });
});

test('reads screen labels and normalises the middle code', () => {
  assert.deepEqual(parseAssetCode('KPI-ECRN-046'), { assetNumber: 'KPI-ECRN-046', type: 'ECRAN' });
  assert.deepEqual(parseAssetCode('KPI-ECRK-227'), { assetNumber: 'KPI-ECRN-227', type: 'ECRAN' });
  assert.deepEqual(parseAssetCode('KP1 ECRN 22'), { assetNumber: 'KPI-ECRN-022', type: 'ECRAN' });
});

test('returns null when nothing looks like a label', () => {
  assert.equal(parseAssetCode('HP EliteBook'), null);
  assert.equal(parseAssetCode(''), null);
});

test('guesses the type of a typed asset number', () => {
  assert.equal(typeFromAssetNumber('KM-012'), 'PC');
  assert.equal(typeFromAssetNumber('KPI-ECRN-100'), 'ECRAN');
  assert.equal(typeFromAssetNumber('ABC'), null);
});
