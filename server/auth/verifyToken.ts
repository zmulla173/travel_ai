import fs from 'fs';
import path from 'path';
import type { Request } from 'express';
import type { AuthTier } from '../rateLimits/usageLimiter.ts';

interface FirebasePublicConfig {
  apiKey: string;
  projectId: string;
}

let cachedConfig: FirebasePublicConfig | null = null;

function loadFirebaseConfig(): FirebasePublicConfig | null {
  if (cachedConfig) return cachedConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Partial<FirebasePublicConfig>;
    if (!raw.apiKey || !raw.projectId) return null;
    cachedConfig = { apiKey: raw.apiKey, projectId: raw.projectId };
    return cachedConfig;
  } catch {
    return null;
  }
}

export interface VerifiedCaller {
  tier: AuthTier;
  key: string;
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
}

interface IdentityToolkitLookupResponse {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
    providerUserInfo?: Array<{ providerId?: string }>;
  }>;
}

export function getClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw).trim().slice(0, 64) || 'unknown';
}

/**
 * Verifies a Firebase Auth ID token via the Identity Toolkit lookup endpoint
 * (no IAM service-account role required — works on Starter Tier projects).
 * Falls back strictly to the limited IP-keyed guest tier if missing, anonymous, or unverified.
 */
export async function resolveCallerIdentity(
  req: Request,
  _guestSessionId?: string,
): Promise<VerifiedCaller> {
  const authHeader = req.headers.authorization;
  const fallbackGuestKey = `guest:${getClientIp(req)}`;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { tier: 'guest', key: fallbackGuestKey, uid: null, email: null, emailVerified: false };
  }

  const idToken = authHeader.slice(7).trim();
  const config = loadFirebaseConfig();
  if (!idToken || !config) {
    return { tier: 'guest', key: fallbackGuestKey, uid: null, email: null, emailVerified: false };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!resp.ok) {
      return { tier: 'guest', key: fallbackGuestKey, uid: null, email: null, emailVerified: false };
    }

    const data = (await resp.json()) as IdentityToolkitLookupResponse;
    const user = data.users?.[0];
    if (!user?.localId) {
      return { tier: 'guest', key: fallbackGuestKey, uid: null, email: null, emailVerified: false };
    }

    const hasNonAnonymousProvider = Array.isArray(user.providerUserInfo) && user.providerUserInfo.length > 0;
    const isVerifiedRegistered = hasNonAnonymousProvider && user.emailVerified === true;

    if (isVerifiedRegistered) {
      return {
        tier: 'registered',
        key: `user:${user.localId}`,
        uid: user.localId,
        email: typeof user.email === 'string' ? user.email : null,
        emailVerified: true,
      };
    }

    return {
      tier: 'guest',
      key: fallbackGuestKey,
      uid: user.localId,
      email: null,
      emailVerified: false,
    };
  } catch {
    return { tier: 'guest', key: fallbackGuestKey, uid: null, email: null, emailVerified: false };
  }
}

const BOOTSTRAP_ADMIN_EMAIL = 'zm301556@gmail.com';

/**
 * Checks whether the incoming request belongs to a verified Taverse AI admin,
 * matching the same rules as firestore.rules (verified bootstrap email or admins/{uid} doc).
 */
export async function isAdminCaller(req: Request): Promise<{ ok: boolean; caller: VerifiedCaller }> {
  const caller = await resolveCallerIdentity(req);
  if (caller.tier !== 'registered' || !caller.uid || !caller.emailVerified) {
    return { ok: false, caller };
  }
  if (caller.email === BOOTSTRAP_ADMIN_EMAIL) {
    return { ok: true, caller };
  }

  const authHeader = req.headers.authorization;
  const idToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return { ok: false, caller };

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return { ok: false, caller };
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (!raw.projectId || !raw.firestoreDatabaseId) return { ok: false, caller };
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(raw.projectId)}/databases/${encodeURIComponent(raw.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(caller.uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(4000),
    });
    return { ok: resp.ok, caller };
  } catch {
    return { ok: false, caller };
  }
}
