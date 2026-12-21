import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBuildingSummary,
  computeFloorStats,
  filterEquipment,
  validateAgentInput,
  validateEquipmentInput,
  validateWorkstationInput,
} from './inventoryStats.ts';
import { buildSeedInventory } from '../data/seedInventory.ts';

test('computeFloorStats counts PC, Ecran, Casque by all 4 statuses and Postes occupied vs free', () => {
  const seed = buildSeedInventory();
  const floor1 = computeFloorStats(1, seed.equipment, seed.workstations);

  assert.equal(floor1.floorNumber, 1);
  // Floor 1 has 10 workstations: 8 occupied, 2 free
  assert.equal(floor1.totalPostes, 10);
  assert.equal(floor1.occupiedPostes, 8);
  assert.equal(floor1.freePostes, 2);
  assert.equal(floor1.occupancyRate, 80);

  // Floor 1 PCs: 8 production + 2 stock + 1 panne + 2 nouveau = 13
  assert.equal(floor1.pc.PRODUCTION, 8);
  assert.equal(floor1.pc.STOCK, 2);
  assert.equal(floor1.pc.PANNE, 1);
  assert.equal(floor1.pc.NOUVEAU, 2);
  assert.equal(floor1.pc.total, 13);

  // Floor 1 Ecrans: 8 production + 3 stock + 1 panne + 2 nouveau = 14
  assert.equal(floor1.ecran.PRODUCTION, 8);
  assert.equal(floor1.ecran.STOCK, 3);
  assert.equal(floor1.ecran.PANNE, 1);
  assert.equal(floor1.ecran.NOUVEAU, 2);
  assert.equal(floor1.ecran.total, 14);

  // Floor 1 Casques: 8 production + 4 stock + 2 panne + 3 nouveau = 17
  assert.equal(floor1.casque.PRODUCTION, 8);
  assert.equal(floor1.casque.STOCK, 4);
  assert.equal(floor1.casque.PANNE, 2);
  assert.equal(floor1.casque.NOUVEAU, 3);
  assert.equal(floor1.casque.total, 17);
});

test('computeBuildingSummary aggregates all 6 floors accurately', () => {
  const seed = buildSeedInventory();
  const summary = computeBuildingSummary(seed.equipment, seed.workstations, seed.agents);

  assert.equal(summary.floors.length, 6);
  assert.equal(summary.totalEquipment, seed.equipment.length);
  assert.equal(summary.totalPostes, seed.workstations.length);
  assert.equal(summary.occupiedPostes + summary.freePostes, summary.totalPostes);
  assert.equal(summary.totalAgents, seed.agents.length);
});

test('filterEquipment matches floor, type, status, asset number, and agent name', () => {
  const seed = buildSeedInventory();

  const floor1PannePcs = filterEquipment(seed.equipment, seed.agents, seed.workstations, {
    floorNumber: 1,
    type: 'PC',
    status: 'PANNE',
    query: '',
  });
  assert.equal(floor1PannePcs.length, 1);
  assert.equal(floor1PannePcs[0].floorNumber, 1);
  assert.equal(floor1PannePcs[0].type, 'PC');
  assert.equal(floor1PannePcs[0].status, 'PANNE');

  const byAssetNumber = filterEquipment(seed.equipment, seed.agents, seed.workstations, {
    floorNumber: 'ALL',
    type: 'ALL',
    status: 'ALL',
    query: 'PC-E1-001',
  });
  assert.equal(byAssetNumber.length, 1);
  assert.equal(byAssetNumber[0].assetNumber, 'PC-E1-001');

  const byAgent = filterEquipment(seed.equipment, seed.agents, seed.workstations, {
    floorNumber: 6,
    type: 'PC',
    status: 'ALL',
    query: 'Ouail',
  });
  assert.equal(byAgent.length, 1);
});

test('validators reject empty required fields and out-of-range floors', () => {
  assert.equal(
    validateEquipmentInput({
      assetNumber: '   ',
      brandModel: 'Dell',
      type: 'PC',
      status: 'STOCK',
      floorNumber: 1,
    }).valid,
    false,
  );
  assert.equal(
    validateEquipmentInput({
      assetNumber: 'PC-E7-001',
      brandModel: 'Dell',
      type: 'PC',
      status: 'STOCK',
      floorNumber: 7,
    }).valid,
    false,
  );
  assert.equal(
    validateEquipmentInput({
      assetNumber: 'PC-E1-099',
      brandModel: 'Dell OptiPlex',
      type: 'PC',
      status: 'NOUVEAU',
      floorNumber: 1,
    }).valid,
    true,
  );
  assert.equal(
    validateWorkstationInput({ code: '', zone: 'Zone A', floorNumber: 1 }).valid,
    false,
  );
  assert.equal(
    validateAgentInput({ matricule: 'AGT-901', fullName: '', department: 'IT', floorNumber: 1 })
      .valid,
    false,
  );
});
