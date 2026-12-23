import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { NextFunction, Request, Response } from 'express';
import { appConfig, isSupabaseConfigured } from '../config.ts';
import { getStore } from '../db/store.ts';

const ADMIN_CREDENTIAL_KEY = 'admin_credential_hash';

interface StoredCredential {
  salt: string;
  hash: string;
  email: string;
  claimedAt: string;
}

interface SessionPayload {
  actor: string;
  role: 'admin';
  exp: number;
}

export interface AuthedRequest extends Request {
  adminActor?: string;
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyHash(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', appConfig.sessionSecret)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', appConfig.sessionSecret)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (parsed.role !== 'admin' || !parsed.actor || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAuthStatus(): Promise<{
  requiresSetup: boolean;
  envPasscodeConfigured: boolean;
  supabaseAuthEnabled: boolean;
  storageMode: 'supabase' | 'local_preview';
}> {
  const envPasscodeConfigured = Boolean(appConfig.adminPasscode);
  const stored = await getStore().getSetting<StoredCredential>(ADMIN_CREDENTIAL_KEY);
  const requiresSetup = !envPasscodeConfigured && !stored;
  return {
    requiresSetup,
    envPasscodeConfigured,
    supabaseAuthEnabled: Boolean(appConfig.supabaseUrl && appConfig.supabaseAnonKey && appConfig.adminEmails.length > 0),
    storageMode: getStore().mode,
  };
}

export async function claimInitialAdmin(
  password: string,
  email: string
): Promise<{ token: string; actor: string }> {
  if (appConfig.adminPasscode) {
    throw new Error('Admin access is already configured via environment passcode.');
  }
  const store = getStore();
  const existing = await store.getSetting<StoredCredential>(ADMIN_CREDENTIAL_KEY);
  if (existing) {
    throw new Error('Admin account has already been claimed. Please sign in.');
  }

  const { salt, hash } = hashPassword(password);
  const actor = email.trim().toLowerCase() || 'admin@vexplay.org';
  const record: StoredCredential = {
    salt,
    hash,
    email: actor,
    claimedAt: new Date().toISOString(),
  };
  await store.setSetting(ADMIN_CREDENTIAL_KEY, record);
  await store.addAuditLog({
    actor,
    action: 'admin_initial_setup_claimed',
    target_type: 'auth',
    target_id: actor,
    details: { method: 'scrypt_hash' },
  });

  const token = signToken({ actor, role: 'admin', exp: Date.now() + appConfig.sessionTtlMs });
  return { token, actor };
}

export async function loginAdmin(password: string): Promise<{ token: string; actor: string } | null> {
  // Configured process.env.ADMIN_PASSCODE always overrides any claimed fallback hash
  if (appConfig.adminPasscode) {
    if (!constantTimeStringEqual(password, appConfig.adminPasscode)) {
      return null;
    }
    const actor = appConfig.adminEmails[0] || 'env-admin@vexplay.org';
    return {
      token: signToken({ actor, role: 'admin', exp: Date.now() + appConfig.sessionTtlMs }),
      actor,
    };
  }

  const stored = await getStore().getSetting<StoredCredential>(ADMIN_CREDENTIAL_KEY);
  if (!stored) return null;
  if (!verifyHash(password, stored.salt, stored.hash)) return null;

  return {
    token: signToken({
      actor: stored.email || 'admin@vexplay.org',
      role: 'admin',
      exp: Date.now() + appConfig.sessionTtlMs,
    }),
    actor: stored.email || 'admin@vexplay.org',
  };
}

async function verifyBearerToken(token: string): Promise<string | null> {
  const localPayload = verifySignedToken(token);
  if (localPayload) return localPayload.actor;

  // Optional Supabase Auth JWT verification for production admin accounts
  if (isSupabaseConfigured() && appConfig.adminEmails.length > 0) {
    try {
      const sb = createClient(appConfig.supabaseUrl, appConfig.supabaseServiceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await sb.auth.getUser(token);
      if (!error && data.user?.email) {
        const email = data.user.email.toLowerCase();
        if (appConfig.adminEmails.includes(email)) {
          return email;
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

export async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  const actor = await verifyBearerToken(token);
  if (!actor) {
    res.status(401).json({ error: 'Invalid or expired administrator session.' });
    return;
  }
  req.adminActor = actor;
  next();
}
