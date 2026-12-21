import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { findAccountById, type AccountRow } from '../db/queries.ts';

/* ---------- Password hashing (scrypt, no external dependency) ---------- */

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, derived) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt.toString('hex')}$${derived.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return Promise.resolve(false);
  const expected = Buffer.from(hashHex, 'hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, Buffer.from(saltHex, 'hex'), expected.length, (err, derived) => {
      if (err) return reject(err);
      resolve(derived.length === expected.length && crypto.timingSafeEqual(derived, expected));
    });
  });
}

// Used when the username does not exist, so a failed login takes the same time.
const DUMMY_HASH = `scrypt$${'00'.repeat(16)}$${'00'.repeat(SCRYPT_KEYLEN)}`;
export function burnPasswordCheck(password: string): Promise<boolean> {
  return verifyPassword(password, DUMMY_HASH);
}

/* ---------- Signed session cookie ---------- */

export const SESSION_COOKIE = 'parcit_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 h

// SESSION_SECRET from the environment wins; otherwise the server loads a
// secret generated once and stored in the database (see setStoredSessionSecret).
let storedSecret: string | null = null;
const processSecret = crypto.randomBytes(32).toString('hex');

export function setStoredSessionSecret(secret: string): void {
  storedSecret = secret;
}

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  return storedSecret ?? processSecret;
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
}

// Ties a session to the current password: changing it invalidates old sessions.
function passwordStamp(passwordHash: string): string {
  return sign(`pw:${passwordHash}`).slice(0, 16);
}

export function createSessionToken(account: AccountRow): string {
  const payload = Buffer.from(
    JSON.stringify({
      id: account.id,
      pv: passwordStamp(account.passwordHash),
      exp: Date.now() + SESSION_TTL_MS,
    }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function readSessionToken(token: string): { id: number; pv: string } | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as {
      id?: unknown;
      pv?: unknown;
      exp?: unknown;
    };
    if (
      typeof data.id !== 'number' ||
      typeof data.pv !== 'string' ||
      typeof data.exp !== 'number'
    ) {
      return null;
    }
    if (data.exp < Date.now()) return null;
    return { id: data.id, pv: data.pv };
  } catch {
    return null;
  }
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function cookieAttributes(req: Request): string {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  return `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

export function setSessionCookie(req: Request, res: Response, account: AccountRow): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${createSessionToken(account)}; ${cookieAttributes(req)}; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  );
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieAttributes(req)}; Max-Age=0`);
}

/* ---------- Middleware ---------- */

export interface AuthRequest extends Request {
  account?: AccountRow;
}

export function publicAccount(account: AccountRow) {
  return {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
  };
}

export async function loadAccount(req: Request): Promise<AccountRow | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const session = readSessionToken(token);
  if (!session) return null;
  const account = await findAccountById(session.id);
  if (!account || passwordStamp(account.passwordHash) !== session.pv) return null;
  return account;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const account = await loadAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
      return;
    }
    req.account = account;
    next();
  } catch (error) {
    console.error('Session check failed:', error);
    res.status(500).json({ error: 'Erreur lors de la vérification de la session.' });
  }
};

/* ---------- Login rate limiting (in memory, per IP) ---------- */

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; first: number }>();

function clientKey(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function loginBlockedFor(req: Request): number {
  const entry = failures.get(clientKey(req));
  if (!entry) return 0;
  const elapsed = Date.now() - entry.first;
  if (elapsed > WINDOW_MS) {
    failures.delete(clientKey(req));
    return 0;
  }
  return entry.count >= MAX_FAILURES ? Math.ceil((WINDOW_MS - elapsed) / 60000) : 0;
}

export function recordLoginFailure(req: Request): void {
  const key = clientKey(req);
  const entry = failures.get(key);
  if (!entry || Date.now() - entry.first > WINDOW_MS) {
    failures.set(key, { count: 1, first: Date.now() });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(req: Request): void {
  failures.delete(clientKey(req));
}
