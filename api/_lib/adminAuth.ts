import crypto from 'crypto';

export const ADMIN_SESSION_COOKIE_NAME = 'tibra_admin_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface AdminSessionPayload {
  email: string;
  iat: number;
  exp: number;
}

export function getAdminSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_API_TOKEN;
  if (!secret || typeof secret !== 'string' || secret.trim().length < 16) {
    return null;
  }
  return secret.trim();
}

export function signAdminSessionToken(email: string, secret: string): { token: string; expiresAt: number } {
  const iat = Date.now();
  const exp = iat + SESSION_TTL_MS;
  const payload: AdminSessionPayload = { email, iat, exp };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return { token: `${payloadB64}.${sig}`, expiresAt: exp };
}

export function verifySignedAdminToken(token: string, secret: string): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export interface AdminAuthResult {
  ok: boolean;
  email?: string;
  status?: number;
  error?: string;
}

export function verifyAdminRequest(
  req: any,
  overrideSecret?: string | null
): AdminAuthResult {
  const secret = overrideSecret !== undefined ? overrideSecret : getAdminSessionSecret();
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: 'Server authentication secret is not configured. Please set ADMIN_SESSION_SECRET in environment variables.'
    };
  }

  const cookies = parseCookieHeader(req.headers?.cookie || req.headers?.Cookie);
  const cookieToken = cookies[ADMIN_SESSION_COOKIE_NAME];
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

  const tokenToVerify = cookieToken || bearerToken;
  if (!tokenToVerify) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Valid admin session required.'
    };
  }

  const session = verifySignedAdminToken(tokenToVerify, secret);
  if (!session) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Invalid or expired admin session.'
    };
  }

  return { ok: true, email: session.email };
}
