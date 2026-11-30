import crypto from 'crypto';
import {
  ADMIN_SESSION_COOKIE_NAME,
  getAdminSessionSecret,
  signAdminSessionToken,
  verifyAdminRequest
} from './_lib/adminAuth.ts';

const ALLOWED_ADMIN_EMAILS = new Set([
  'tibranaturals@gmail.com',
  'admin@tibranaturals.com',
  'admin@tibranatural.com',
  'admin@purefix.com'
]);

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', req.headers?.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // GET /api/admin-auth -> check active session
  if (req.method === 'GET') {
    const auth = verifyAdminRequest(req);
    if (!auth.ok) {
      return res.status(auth.status).json({ success: false, authenticated: false, error: auth.error });
    }
    return res.status(200).json({ success: true, authenticated: true, email: auth.email });
  }

  // DELETE /api/admin-auth -> logout
  if (req.method === 'DELETE') {
    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    res.setHeader(
      'Set-Cookie',
      `${ADMIN_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isProd ? '; Secure' : ''}`
    );
    return res.status(200).json({ success: true, authenticated: false });
  }

  // POST /api/admin-auth -> login
  if (req.method === 'POST') {
    const secret = getAdminSessionSecret();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!secret || !adminPassword || adminPassword.trim().length === 0) {
      return res.status(503).json({
        success: false,
        error: 'Server admin authentication is not configured. Please set ADMIN_SESSION_SECRET and ADMIN_PASSWORD in Vercel Environment Variables.'
      });
    }

    const body = (await parseRequestBody(req)) || {};
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    const pass = String(body.password || '');

    if (!ALLOWED_ADMIN_EMAILS.has(cleanEmail) || !timingSafeEquals(pass, adminPassword.trim())) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.'
      });
    }

    const { token, expiresAt } = signAdminSessionToken(cleanEmail, secret);
    const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
    res.setHeader(
      'Set-Cookie',
      `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400${isProd ? '; Secure' : ''}`
    );

    return res.status(200).json({
      success: true,
      authenticated: true,
      email: cleanEmail,
      token,
      expiresAt
    });
  }

  return res.status(405).json({ success: false, error: `Method ${req.method} not allowed` });
}
