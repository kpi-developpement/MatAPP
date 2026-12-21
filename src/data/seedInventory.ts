import type {
  Agent,
  EquipmentItem,
  EquipmentStatus,
  InventorySnapshot,
  Workstation,
} from '../types/inventory.ts';

interface FloorSeedSpec {
  floor: number;
  department: string;
  postesTotal: number;
  postesOccupied: number;
  extraStockPc: number;
  pannePc: number;
  newPc: number;
  extraStockEcran: number;
  panneEcran: number;
  newEcran: number;
  extraStockCasque: number;
  panneCasque: number;
  newCasque: number;
  agentNames: string[];
}

const FLOOR_SPECS: FloorSeedSpec[] = [
  {
    floor: 1,
    department: 'Support Client FR',
    postesTotal: 10,
    postesOccupied: 8,
    extraStockPc: 2,
    pannePc: 1,
    newPc: 2,
    extraStockEcran: 3,
    panneEcran: 1,
    newEcran: 2,
    extraStockCasque: 4,
    panneCasque: 2,
    newCasque: 3,
    agentNames: [
      'Youssef El Amrani',
      'Salma Bennani',
      'Hamza Chraibi',
      'Imane Tazi',
      'Mehdi Alaoui',
      'Kenza Idrissi',
      'Omar Berrada',
      'Nadia Fassi',
    ],
  },
  {
    floor: 2,
    department: 'Relation Client B2B',
    postesTotal: 8,
    postesOccupied: 6,
    extraStockPc: 2,
    pannePc: 1,
    newPc: 1,
    extraStockEcran: 2,
    panneEcran: 1,
    newEcran: 1,
    extraStockCasque: 2,
    panneCasque: 1,
    newCasque: 2,
    agentNames: [
      'Amine Kettani',
      'Sara Lahlou',
      'Rachid Ouazzani',
      'Hajar Ziani',
      'Karim Filali',
      'Meryem Mansouri',
    ],
  },
  {
    floor: 3,
    department: 'Assistance Technique',
    postesTotal: 8,
    postesOccupied: 7,
    extraStockPc: 1,
    pannePc: 2,
    newPc: 1,
    extraStockEcran: 2,
    panneEcran: 1,
    newEcran: 2,
    extraStockCasque: 3,
    panneCasque: 1,
    newCasque: 1,
    agentNames: [
      'Tarik Belkacem',
      'Zineb Squalli',
      'Othmane El Fassi',
      'Fatima Zahra Sabri',
      'Reda Benjelloun',
      'Sanaa El Mansouri',
      'Anas Radi',
    ],
  },
  {
    floor: 4,
    department: 'Back-Office & Qualité',
    postesTotal: 6,
    postesOccupied: 4,
    extraStockPc: 3,
    pannePc: 1,
    newPc: 2,
    extraStockEcran: 2,
    panneEcran: 0,
    newEcran: 2,
    extraStockCasque: 2,
    panneCasque: 1,
    newCasque: 2,
    agentNames: [
      'Ayoub Haddad',
      'Ghita El Yousfi',
      'Soufiane Naciri',
      'Lina Bouzidi',
    ],
  },
  {
    floor: 5,
    department: 'Supervision & Formation',
    postesTotal: 6,
    postesOccupied: 5,
    extraStockPc: 1,
    pannePc: 0,
    newPc: 2,
    extraStockEcran: 1,
    panneEcran: 1,
    newEcran: 1,
    extraStockCasque: 2,
    panneCasque: 0,
    newCasque: 2,
    agentNames: [
      'Nabil Tahiri',
      'Wissal Khadiri',
      'Driss Bennis',
      'Chaimae Mouline',
      'Badr Ouali',
    ],
  },
  {
    floor: 6,
    department: 'Direction & IT Ops',
    postesTotal: 6,
    postesOccupied: 4,
    extraStockPc: 4,
    pannePc: 1,
    newPc: 3,
    extraStockEcran: 3,
    panneEcran: 1,
    newEcran: 3,
    extraStockCasque: 3,
    panneCasque: 1,
    newCasque: 4,
    agentNames: [
      'Ouail El Abdi',
      'Samira Lazrak',
      'Hicham Benali',
      'Houda Senhaji',
    ],
  },
];

const PC_MODELS = ['Dell OptiPlex 7010', 'HP ProDesk 400 G9', 'Lenovo ThinkCentre M70q'];
const ECRAN_MODELS = ['Dell P2422H 24"', 'HP E24 G5 24"', 'Lenovo ThinkVision T24i'];
const CASQUE_MODELS = ['Jabra Evolve2 40 USB', 'Plantronics Blackwire 3320', 'Logitech Zone Wired'];

export function buildSeedInventory(): InventorySnapshot {
  const agents: Agent[] = [];
  const workstations: Workstation[] = [];
  const equipment: EquipmentItem[] = [];

  let agentId = 1;
  let wsId = 1;
  let eqId = 1;

  const baseDate = '2026-12-18T09:30:00.000Z';

  for (const spec of FLOOR_SPECS) {
    const floorAgents: Agent[] = [];

    spec.agentNames.forEach((fullName, idx) => {
      const slug = fullName
        .toLowerCase()
        .replace(/[^a-z]+/g, '.')
        .replace(/(^\.|\.$)/g, '');
      const agent: Agent = {
        id: agentId++,
        matricule: `AGT-${spec.floor}${String(idx + 1).padStart(2, '0')}`,
        fullName,
        department: spec.department,
        email: `${slug}@parcit.local`,
        phone: `+212 6 ${String(10 + spec.floor * 11)} ${String(20 + idx * 3).padStart(2, '0')} ${String(40 + idx * 5).padStart(2, '0')}`,
        floorNumber: spec.floor,
      };
      agents.push(agent);
      floorAgents.push(agent);
    });

    let pcSeq = 1;
    let ecranSeq = 1;
    let casqueSeq = 1;

    const addEquipment = (
      type: 'PC' | 'ECRAN' | 'CASQUE',
      status: EquipmentStatus,
      assignedWsId: number | null,
      assignedAgentId: number | null,
      notes: string,
    ) => {
      const seq = type === 'PC' ? pcSeq++ : type === 'ECRAN' ? ecranSeq++ : casqueSeq++;
      const prefix = type === 'PC' ? 'PC' : type === 'ECRAN' ? 'ECR' : 'CSK';
      const models = type === 'PC' ? PC_MODELS : type === 'ECRAN' ? ECRAN_MODELS : CASQUE_MODELS;
      const model = models[(seq + spec.floor) % models.length];
      equipment.push({
        id: eqId++,
        assetNumber: `${prefix}-E${spec.floor}-${String(seq).padStart(3, '0')}`,
        serialNumber: `SN${spec.floor}${prefix}${String(1000 + eqId)}`,
        type,
        status,
        brandModel: model,
        floorNumber: spec.floor,
        workstationId: assignedWsId,
        agentId: assignedAgentId,
        notes,
        updatedAt: baseDate,
      });
    };

    for (let p = 1; p <= spec.postesTotal; p++) {
      const isOccupied = p <= spec.postesOccupied;
      const assignedAgent = isOccupied ? floorAgents[p - 1] ?? null : null;
      const zone = p <= Math.ceil(spec.postesTotal / 2) ? 'Zone A' : 'Zone B';
      const ws: Workstation = {
        id: wsId++,
        floorNumber: spec.floor,
        code: `E${spec.floor}-P${String(p).padStart(2, '0')}`,
        zone,
        isOccupied,
        agentId: assignedAgent ? assignedAgent.id : null,
        notes: isOccupied ? 'Poste actif en production' : 'Poste prêt pour intégration',
      };
      workstations.push(ws);

      if (isOccupied && assignedAgent) {
        addEquipment('PC', 'PRODUCTION', ws.id, assignedAgent.id, `Affecté au poste ${ws.code}`);
        addEquipment('ECRAN', 'PRODUCTION', ws.id, assignedAgent.id, `Écran principal ${ws.code}`);
        addEquipment('CASQUE', 'PRODUCTION', ws.id, assignedAgent.id, `Casque agent ${ws.code}`);
      }
    }

    for (let i = 0; i < spec.extraStockPc; i++) {
      addEquipment('PC', 'STOCK', null, null, `Réserve étage ${spec.floor}`);
    }
    for (let i = 0; i < spec.pannePc; i++) {
      addEquipment('PC', 'PANNE', null, null, 'Diagnostic matériel en cours');
    }
    for (let i = 0; i < spec.newPc; i++) {
      addEquipment('PC', 'NOUVEAU', null, null, 'Livraison récente à préparer');
    }

    for (let i = 0; i < spec.extraStockEcran; i++) {
      addEquipment('ECRAN', 'STOCK', null, null, `Stock écrans étage ${spec.floor}`);
    }
    for (let i = 0; i < spec.panneEcran; i++) {
      addEquipment('ECRAN', 'PANNE', null, null, 'Alimentation / dalle à vérifier');
    }
    for (let i = 0; i < spec.newEcran; i++) {
      addEquipment('ECRAN', 'NOUVEAU', null, null, 'Neuf sous carton');
    }

    for (let i = 0; i < spec.extraStockCasque; i++) {
      addEquipment('CASQUE', 'STOCK', null, null, `Armoire IT étage ${spec.floor}`);
    }
    for (let i = 0; i < spec.panneCasque; i++) {
      addEquipment('CASQUE', 'PANNE', null, null, 'Micro défectueux');
    }
    for (let i = 0; i < spec.newCasque; i++) {
      addEquipment('CASQUE', 'NOUVEAU', null, null, 'Lot neuf réceptionné');
    }
  }

  return { agents, workstations, equipment };
}
