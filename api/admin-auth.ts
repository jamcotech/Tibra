import bcrypt from 'bcryptjs';
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_CSRF_COOKIE_NAME,
  createServerSession,
  getAdminCredentialsFromEnv,
  getAdminSessionSecret,
  getAuthSql,
  invalidateServerSession,
  logSecurityEvent,
  parseCookieHeader,
  verifyAdminRequest
} from './_lib/adminAuth.js';

const loginAttemptsMap = new Map<string, number[]>();

function checkLoginRateLimit(key: string, maxAttempts = 5, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const list = (loginAttemptsMap.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= maxAttempts) {
    return false;
  }
  list.push(now);
  loginAttemptsMap.set(key, list);
  if (loginAttemptsMap.size > 500) {
    for (const [k, v] of loginAttemptsMap.entries()) {
      if (v.every(t => now - t >= windowMs)) loginAttemptsMap.delete(k);
    }
  }
  return true;
}

async function parseRequestBody(req: any): Promise<any> {
  if (req.body) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
    return req.body;
  }
  return new Promise((resolve) => {
    let data = '';
    if (typeof req.on !== 'function') return resolve({});
    req.on('data', (chunk: any) => { data += chunk; });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function buildSessionCookies(rawSessionId: string, csrfToken: string, maxAgeSec: number, isProd: boolean): string[] {
  const secFlag = isProd ? '; Secure' : '';
  return [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(rawSessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secFlag}`,
    `${ADMIN_CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secFlag}`
  ];
}

export interface AdminAuthHandlerDeps {
  getSql?: () => Promise<any>;
  getCreds?: () => { email: string; passwordHash: string; secret: string } | null;
  disableRateLimit?: boolean;
}

export function createAdminAuthHandler(deps: AdminAuthHandlerDeps = {}) {
  const resolveSql = deps.getSql || getAuthSql;
  const resolveCreds = deps.getCreds || getAdminCredentialsFromEnv;

  return async function handler(req: any, res: any) {
    if (req.headers?.origin) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');

    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }

    const sql = await resolveSql();
    if (!sql) {
      return res.status(503).json({
        success: false,
        error: 'Database unavailable for admin session management.'
      });
    }

    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

    // GET /api/admin-auth -> verify current session cookie
    if (req.method === 'GET') {
      const creds = resolveCreds();
      const auth = await verifyAdminRequest(req, {
        sql,
        overrideSecret: creds?.secret ?? getAdminSessionSecret(),
        requireCsrf: false
      });
      if (!auth.ok) {
        return res.status(auth.status || 401).json({
          success: false,
          authenticated: false,
          error: auth.error
        });
      }
      return res.status(200).json({
        success: true,
        authenticated: true,
        email: auth.email,
        csrfToken: auth.csrfToken
      });
    }

    // DELETE /api/admin-auth -> logout & invalidate server-side session
    if (req.method === 'DELETE') {
      const creds = resolveCreds();
      const secret = creds?.secret ?? getAdminSessionSecret();
      const cookies = parseCookieHeader(req.headers?.cookie || req.headers?.Cookie);
      const rawSessionId = cookies[ADMIN_SESSION_COOKIE_NAME];
      if (rawSessionId && secret) {
        await invalidateServerSession(sql, rawSessionId, secret).catch(() => {});
        logSecurityEvent('auth_logout', {});
      }
      res.setHeader('Set-Cookie', buildSessionCookies('', '', 0, isProd));
      return res.status(200).json({ success: true, authenticated: false });
    }

    // POST /api/admin-auth -> login with bcrypt + session rotation
    if (req.method === 'POST') {
      const creds = resolveCreds();
      if (!creds) {
        return res.status(503).json({
          success: false,
          error: 'Admin authentication is not configured. Required environment variables: ADMIN_EMAIL, ADMIN_PASSWORD_HASH, ADMIN_SESSION_SECRET.'
        });
      }

      const body = (await parseRequestBody(req)) || {};
      const cleanEmail = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!cleanEmail || !password) {
        return res.status(400).json({ success: false, error: 'Email and password are required.' });
      }

      if (!deps.disableRateLimit) {
        const ip = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
        if (!checkLoginRateLimit(`ip:${ip}`) || !checkLoginRateLimit(`email:${cleanEmail}`)) {
          logSecurityEvent('auth_login_rate_limited', { email: cleanEmail });
          return res.status(429).json({
            success: false,
            error: 'Too many failed login attempts. Please wait 15 minutes and try again.'
          });
        }
      }

      const emailMatches = cleanEmail === creds.email;
      let passwordMatches = false;
      try {
        passwordMatches = await bcrypt.compare(password, creds.passwordHash);
      } catch {
        passwordMatches = false;
      }

      if (!emailMatches || !passwordMatches) {
        logSecurityEvent('auth_login_failed', { email: cleanEmail });
        return res.status(401).json({
          success: false,
          error: 'Invalid email or password.'
        });
      }

      // Session rotation (anti-fixation): invalidate any prior session cookie
      const cookies = parseCookieHeader(req.headers?.cookie || req.headers?.Cookie);
      const priorSession = cookies[ADMIN_SESSION_COOKIE_NAME];
      if (priorSession) {
        await invalidateServerSession(sql, priorSession, creds.secret).catch(() => {});
      }

      const { rawSessionId, csrfToken, expiresAt } = await createServerSession(sql, cleanEmail, creds.secret);
      res.setHeader('Set-Cookie', buildSessionCookies(rawSessionId, csrfToken, 86400, isProd));
      logSecurityEvent('auth_login_success', { email: cleanEmail });

      return res.status(200).json({
        success: true,
        authenticated: true,
        email: cleanEmail,
        csrfToken,
        expiresAt
      });
    }

    return res.status(405).json({ success: false, error: `Method ${req.method} not allowed` });
  };
}

export default createAdminAuthHandler();
