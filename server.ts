import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createAgentRecord,
  createEquipmentRecord,
  createWorkstationRecord,
  deleteAgentRecord,
  deleteEquipmentRecord,
  deleteWorkstationRecord,
  ensureInitialSeed,
  getFullInventory,
  getOrCreateOperator,
  updateAgentRecord,
  updateEquipmentRecord,
  updateWorkstationRecord,
} from './src/db/queries.ts';
import {
  validateAgentInput,
  validateEquipmentInput,
  validateWorkstationInput,
} from './src/utils/inventoryStats.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Protected API routes (Firebase Auth + Cloud SQL PostgreSQL)
  app.get('/api/inventory', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = req.user!.name ?? '';
      await getOrCreateOperator(uid, email, displayName);
      await ensureInitialSeed();
      const snapshot = await getFullInventory();
      res.json(snapshot);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors du chargement.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/equipment', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const floorNumber = Number(body.floorNumber);
      const validation = validateEquipmentInput({
        assetNumber: String(body.assetNumber ?? ''),
        brandModel: String(body.brandModel ?? ''),
        type: String(body.type ?? ''),
        status: String(body.status ?? ''),
        floorNumber,
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const item = await createEquipmentRecord({
        assetNumber: String(body.assetNumber),
        serialNumber: String(body.serialNumber ?? ''),
        type: body.type,
        status: body.status,
        brandModel: String(body.brandModel),
        floorNumber,
        workstationId:
          body.workstationId !== null && body.workstationId !== undefined && body.workstationId !== ''
            ? Number(body.workstationId)
            : null,
        agentId:
          body.agentId !== null && body.agentId !== undefined && body.agentId !== ''
            ? Number(body.agentId)
            : null,
        notes: String(body.notes ?? ''),
      });
      res.status(201).json(item);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la création.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/equipment/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant matériel invalide.' });
        return;
      }
      const body = req.body ?? {};
      const floorNumber = Number(body.floorNumber);
      const validation = validateEquipmentInput({
        assetNumber: String(body.assetNumber ?? ''),
        brandModel: String(body.brandModel ?? ''),
        type: String(body.type ?? ''),
        status: String(body.status ?? ''),
        floorNumber,
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const item = await updateEquipmentRecord(id, {
        assetNumber: String(body.assetNumber),
        serialNumber: String(body.serialNumber ?? ''),
        type: body.type,
        status: body.status,
        brandModel: String(body.brandModel),
        floorNumber,
        workstationId:
          body.workstationId !== null && body.workstationId !== undefined && body.workstationId !== ''
            ? Number(body.workstationId)
            : null,
        agentId:
          body.agentId !== null && body.agentId !== undefined && body.agentId !== ''
            ? Number(body.agentId)
            : null,
        notes: String(body.notes ?? ''),
      });
      if (!item) {
        res.status(404).json({ error: 'Matériel introuvable.' });
        return;
      }
      res.json(item);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la mise à jour.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/equipment/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant matériel invalide.' });
        return;
      }
      const deleted = await deleteEquipmentRecord(id);
      if (!deleted) {
        res.status(404).json({ error: 'Matériel introuvable.' });
        return;
      }
      res.status(204).send();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la suppression.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/workstations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const floorNumber = Number(body.floorNumber);
      const validation = validateWorkstationInput({
        code: String(body.code ?? ''),
        zone: String(body.zone ?? ''),
        floorNumber,
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const ws = await createWorkstationRecord({
        floorNumber,
        code: String(body.code),
        zone: String(body.zone),
        isOccupied: Boolean(body.isOccupied),
        agentId:
          body.agentId !== null && body.agentId !== undefined && body.agentId !== ''
            ? Number(body.agentId)
            : null,
        notes: String(body.notes ?? ''),
      });
      res.status(201).json(ws);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la création du poste.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/workstations/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant poste invalide.' });
        return;
      }
      const body = req.body ?? {};
      const floorNumber = Number(body.floorNumber);
      const validation = validateWorkstationInput({
        code: String(body.code ?? ''),
        zone: String(body.zone ?? ''),
        floorNumber,
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const ws = await updateWorkstationRecord(id, {
        floorNumber,
        code: String(body.code),
        zone: String(body.zone),
        isOccupied: Boolean(body.isOccupied),
        agentId:
          body.agentId !== null && body.agentId !== undefined && body.agentId !== ''
            ? Number(body.agentId)
            : null,
        notes: String(body.notes ?? ''),
      });
      if (!ws) {
        res.status(404).json({ error: 'Poste introuvable.' });
        return;
      }
      res.json(ws);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la mise à jour du poste.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/workstations/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant poste invalide.' });
        return;
      }
      const deleted = await deleteWorkstationRecord(id);
      if (!deleted) {
        res.status(404).json({ error: 'Poste introuvable.' });
        return;
      }
      res.status(204).send();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la suppression du poste.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/agents', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const floorNumber = Number(body.floorNumber);
      const validation = validateAgentInput({
        matricule: String(body.matricule ?? ''),
        fullName: String(body.fullName ?? ''),
        department: String(body.department ?? ''),
        floorNumber,
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const agent = await createAgentRecord({
        matricule: String(body.matricule),
        fullName: String(body.fullName),
        department: String(body.department),
        email: String(body.email ?? ''),
        phone: String(body.phone ?? ''),
        floorNumber,
      });
      res.status(201).json(agent);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la création de l’agent.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/agents/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant agent invalide.' });
        return;
      }
      const body = req.body ?? {};
      const floorNumber = Number(body.floorNumber);
      const validation = validateAgentInput({
        matricule: String(body.matricule ?? ''),
        fullName: String(body.fullName ?? ''),
        department: String(body.department ?? ''),
        floorNumber,
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const agent = await updateAgentRecord(id, {
        matricule: String(body.matricule),
        fullName: String(body.fullName),
        department: String(body.department),
        email: String(body.email ?? ''),
        phone: String(body.phone ?? ''),
        floorNumber,
      });
      if (!agent) {
        res.status(404).json({ error: 'Agent introuvable.' });
        return;
      }
      res.json(agent);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la mise à jour de l’agent.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/agents/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Identifiant agent invalide.' });
        return;
      }
      const deleted = await deleteAgentRecord(id);
      if (!deleted) {
        res.status(404).json({ error: 'Agent introuvable.' });
        return;
      }
      res.status(204).send();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erreur lors de la suppression de l’agent.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ParcIT server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
