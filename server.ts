import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import { ensureVisionModel, getVisionStatus, scanWithVision, VisionScanError } from './src/server/visionScan.ts';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  burnPasswordCheck,
  clearLoginFailures,
  clearSessionCookie,
  hashPassword,
  loadAccount,
  loginBlockedFor,
  publicAccount,
  recordLoginFailure,
  requireAuth,
  setSessionCookie,
  setStoredSessionSecret,
  verifyPassword,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  countAccounts,
  createAccount,
  createAgentRecord,
  createEquipmentRecord,
  createWorkstationRecord,
  deleteAgentRecord,
  deleteEquipmentRecord,
  deleteWorkstationRecord,
  ensureInitialSeed,
  ensureSchema,
  findAccountByUsername,
  getFullInventory,
  getOrCreateSetting,
  updateAccountPassword,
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

const MIN_PASSWORD_LENGTH = 8;

// Default first account, used when ADMIN_USERNAME / ADMIN_PASSWORD are not set.
// Change the password from the app (key icon) right after the first login.
const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_PASSWORD = 'Admin@2763';

/**
 * Creates the tables, the session secret, the first admin account
 * (ADMIN_USERNAME / ADMIN_PASSWORD, or the defaults above) and, only when
 * SEED_DEMO_DATA=true, the demo inventory. Retries while the database starts.
 */
async function bootstrapDatabase(): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await ensureSchema();
      break;
    } catch (error) {
      if (attempt >= 30) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      console.log(`[db] Base indisponible (${reason}), nouvel essai (${attempt}/30)…`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  setStoredSessionSecret(
    await getOrCreateSetting('session_secret', () => crypto.randomBytes(32).toString('hex')),
  );

  if ((await countAccounts()) === 0) {
    const username = (process.env.ADMIN_USERNAME || DEFAULT_ADMIN_USERNAME)
      .trim()
      .toLowerCase();
    let password = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
    if (password.length < MIN_PASSWORD_LENGTH) {
      console.warn(
        `[auth] ADMIN_PASSWORD trop court (min ${MIN_PASSWORD_LENGTH}) : mot de passe par défaut utilisé.`,
      );
      password = DEFAULT_ADMIN_PASSWORD;
    }
    await createAccount({
      username,
      displayName: 'Administrateur',
      passwordHash: await hashPassword(password),
    });
    console.log(
      `[auth] Compte "${username}" créé. Changez son mot de passe après la première connexion.`,
    );
  }

  // Demo data is opt-in: the inventory starts empty unless SEED_DEMO_DATA=true.
  if (process.env.SEED_DEMO_DATA === 'true') {
    await ensureInitialSeed();
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 'loopback');
  // AI photo reading with a local Ollama model (optional: needs OLLAMA_URL).
  // Registered before the global JSON parser: photos exceed its 1 MB limit.
  app.get('/api/scan/vision', requireAuth, async (_req, res) => {
    res.json(await getVisionStatus());
  });
  app.post(
    '/api/scan/vision',
    requireAuth,
    express.json({ limit: '8mb' }),
    async (req: AuthRequest, res) => {
      const image = typeof req.body?.image === 'string' ? req.body.image : '';
      if (!image || !/^[A-Za-z0-9+/=]+$/.test(image)) {
        res.status(400).json({ error: 'Photo manquante ou invalide.' });
        return;
      }
      try {
        res.json(await scanWithVision(image));
      } catch (error) {
        if (error instanceof VisionScanError) {
          res.status(error.status).json({ error: error.message });
        } else {
          console.error('[vision]', error);
          res.status(500).json({ error: 'Erreur lors de la lecture IA.' });
        }
      }
    },
  );

  app.use(express.json({ limit: '1mb' }));

  /* ---------- Authentication ---------- */

  app.post('/api/auth/login', async (req, res) => {
    try {
      const blockedMinutes = loginBlockedFor(req);
      if (blockedMinutes > 0) {
        res.status(429).json({
          error: `Trop de tentatives. Réessayez dans ${blockedMinutes} min.`,
        });
        return;
      }
      const username = String(req.body?.username ?? '').trim().toLowerCase();
      const password = String(req.body?.password ?? '');
      if (!username || !password) {
        res.status(400).json({ error: 'Saisissez votre identifiant et votre mot de passe.' });
        return;
      }
      const account = await findAccountByUsername(username);
      const ok = account
        ? await verifyPassword(password, account.passwordHash)
        : await burnPasswordCheck(password);
      if (!account || !ok) {
        recordLoginFailure(req);
        res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
        return;
      }
      clearLoginFailures(req);
      setSessionCookie(req, res, account);
      res.json(publicAccount(account));
    } catch (error) {
      console.error('Login failed:', error);
      res.status(500).json({ error: 'Connexion impossible pour le moment.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.status(204).send();
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const account = await loadAccount(req);
      if (!account) {
        res.status(401).json({ error: 'Non connecté.' });
        return;
      }
      res.json(publicAccount(account));
    } catch (error) {
      console.error('Session lookup failed:', error);
      res.status(500).json({ error: 'Erreur lors de la vérification de la session.' });
    }
  });

  app.post('/api/auth/password', requireAuth, async (req: AuthRequest, res) => {
    try {
      const account = req.account!;
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');
      if (!(await verifyPassword(currentPassword, account.passwordHash))) {
        res.status(400).json({ error: 'Le mot de passe actuel est incorrect.' });
        return;
      }
      if (newPassword.length < MIN_PASSWORD_LENGTH) {
        res.status(400).json({
          error: `Le nouveau mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
        });
        return;
      }
      const passwordHash = await hashPassword(newPassword);
      await updateAccountPassword(account.id, passwordHash);
      setSessionCookie(req, res, { ...account, passwordHash });
      res.status(204).send();
    } catch (error) {
      console.error('Password change failed:', error);
      res.status(500).json({ error: 'Impossible de changer le mot de passe.' });
    }
  });

  /* ---------- Protected inventory API ---------- */

  app.get('/api/inventory', requireAuth, async (_req: AuthRequest, res) => {
    try {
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

  await bootstrapDatabase();

  const port = Number(process.env.PORT) || 2763;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ParcIT server listening on http://0.0.0.0:${port}`);
  });
  void ensureVisionModel();
}

startServer().catch((error) => {
  console.error('Démarrage impossible :', error);
  process.exit(1);
});
