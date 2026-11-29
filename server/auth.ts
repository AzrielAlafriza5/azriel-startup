import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getStore } from './store/index.js';
import type { UserSession } from '../src/types/company.js';

function resolveEphemeralSigningKey(): string {
  const configuredSecret = process.env.SESSION_SECRET?.trim();
  if (configuredSecret && configuredSecret.length >= 16) {
    return configuredSecret;
  }
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    return crypto
      .createHmac('sha256', 'azriel-ephemeral-session-kdf')
      .update(geminiKey)
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SIGNING_KEY = resolveEphemeralSigningKey();
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: 'guest';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function signPayload<T>(data: T): string {
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedPayload<T>(token: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expected = crypto
      .createHmac('sha256', SESSION_SIGNING_KEY)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function signSessionToken(user: AuthenticatedUser): string {
  return signPayload({
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  });
}

export async function verifySessionToken(token: string): Promise<AuthenticatedUser | null> {
  try {
    const payload = verifySignedPayload<{
      sub: string;
      email: string;
      name: string;
      role: 'guest';
      exp: number;
    }>(token);
    if (!payload || !payload.sub || Date.now() > payload.exp) return null;

    // Ensure workspace record exists in current ephemeral instance if it rotated
    const store = await getStore();
    const existing = await store.findUserById(payload.sub);
    if (!existing) {
      await store.createUser({
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: 'guest',
        created_at: new Date().toISOString(),
      });
    }

    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: 'guest',
    };
  } catch {
    return null;
  }
}

export async function createGuestWorkspace(): Promise<UserSession> {
  const store = await getStore();
  const id = `ws_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const email = `${id}@temp.azriel.local`;
  const name = `Workspace ${id.slice(-4).toUpperCase()}`;
  const created_at = new Date().toISOString();

  await store.createUser({
    id,
    email,
    name,
    role: 'guest',
    created_at,
  });

  const user: AuthenticatedUser = { id, email, name, role: 'guest' };
  return { ...user, token: signSessionToken(user) };
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : null;
  return queryToken || null;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }
  const user = await verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired temporary workspace token.' });
    return;
  }
  req.user = user;
  next();
}
