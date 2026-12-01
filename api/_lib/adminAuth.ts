import crypto from 'crypto';
import { neon } from '@neondatabase/serverless';

export const ADMIN_SESSION_COOKIE_NAME = 'tibra_admin_session';
export const ADMIN_CSRF_COOKIE_NAME = 'tibra_csrf_token';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface AdminAuthResult {
  ok: boolean;
  email?: string;
  csrfToken?: string;
  status?: number;
  error?: string;
}

export function logSecurityEvent(event: string, meta: Record<string, any> = {}) {
  console.info(JSON.stringify({
    level: 'security',
    event,
    timestamp: new Date().toISOString(),
    ...meta
  }));
}

export function getAdminSessionSecret(): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || typeof secret !== 'string' || secret.trim().length < 16) {
    return null;
  }
  return secret.trim();
}

export function getAdminCredentialsFromEnv(): { email: string; passwordHash: string; secret: string } | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const secret = getAdminSessionSecret();
  if (!email || !passwordHash || !secret) {
    return null;
  }
  return { email, passwordHash, secret };
}

export function hashSessionId(rawSessionId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawSessionId).digest('hex');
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

let sessionSchemaEnsured = false;

export async function getAuthSql(): Promise<any | null> {
  const dbUrl = (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
  if (!dbUrl) return null;
  const sql = neon(dbUrl);
  if (!sessionSchemaEnsured) {
    await ensureAdminSessionSchema(sql);
    sessionSchemaEnsured = true;
  }
  return sql;
}

export async function ensureAdminSessionSchema(sql: any): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS tibra_admin_sessions (
      session_hash VARCHAR(64) PRIMARY KEY,
      email VARCHAR(255) NOT NULL,
      csrf_token VARCHAR(64) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_tibra_admin_sessions_exp ON tibra_admin_sessions(expires_at);`;
}

export async function createServerSession(
  sql: any,
  email: string,
  secret: string
): Promise<{ rawSessionId: string; csrfToken: string; expiresAt: string }> {
  const rawSessionId = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const sessionHash = hashSessionId(rawSessionId, secret);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await sql`
    INSERT INTO tibra_admin_sessions (session_hash, email, csrf_token, expires_at, created_at)
    VALUES (${sessionHash}, ${email}, ${csrfToken}, ${expiresAt}, NOW());
  `;

  // Opportunistic cleanup of expired sessions
  await sql`DELETE FROM tibra_admin_sessions WHERE expires_at <= NOW();`.catch(() => {});

  return { rawSessionId, csrfToken, expiresAt };
}

export async function invalidateServerSession(sql: any, rawSessionId: string, secret: string): Promise<void> {
  if (!rawSessionId || !secret) return;
  const sessionHash = hashSessionId(rawSessionId, secret);
  await sql`DELETE FROM tibra_admin_sessions WHERE session_hash = ${sessionHash};`;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function verifyAdminRequest(
  req: any,
  opts: { sql?: any; overrideSecret?: string | null; requireCsrf?: boolean } = {}
): Promise<AdminAuthResult> {
  const secret = opts.overrideSecret !== undefined ? opts.overrideSecret : getAdminSessionSecret();
  if (!secret) {
    return {
      ok: false,
      status: 503,
      error: 'Server authentication is not configured. ADMIN_SESSION_SECRET must be set.'
    };
  }

  const sql = opts.sql || (await getAuthSql());
  if (!sql) {
    return {
      ok: false,
      status: 503,
      error: 'Database connection unavailable for session verification.'
    };
  }

  const cookies = parseCookieHeader(req.headers?.cookie || req.headers?.Cookie);
  const rawSessionId = cookies[ADMIN_SESSION_COOKIE_NAME];
  if (!rawSessionId) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Valid admin session required.'
    };
  }

  const sessionHash = hashSessionId(rawSessionId, secret);
  const rows = await sql`
    SELECT email, csrf_token, expires_at
    FROM tibra_admin_sessions
    WHERE session_hash = ${sessionHash}
    LIMIT 1;
  `;

  if (!rows || rows.length === 0) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Session not found or invalidated.'
    };
  }

  const row = rows[0];
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await sql`DELETE FROM tibra_admin_sessions WHERE session_hash = ${sessionHash};`.catch(() => {});
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: Admin session has expired. Please sign in again.'
    };
  }

  const shouldCheckCsrf = opts.requireCsrf !== undefined
    ? opts.requireCsrf
    : STATE_CHANGING_METHODS.has(String(req.method || 'GET').toUpperCase());

  if (shouldCheckCsrf) {
    const csrfHeader = String(req.headers?.['x-csrf-token'] || req.headers?.['X-CSRF-Token'] || '');
    if (!csrfHeader || !timingSafeStringEqual(csrfHeader, String(row.csrf_token || ''))) {
      logSecurityEvent('auth_csrf_rejected', { method: req.method, email: row.email });
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: Invalid or missing CSRF token.'
      };
    }
  }

  return {
    ok: true,
    email: row.email,
    csrfToken: row.csrf_token
  };
}
