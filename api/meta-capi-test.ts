import crypto from 'crypto';
import { sendMetaCapiPurchase } from './_lib/metaCapi.js';
import type { OrderRecord } from './_lib/types.js';

function getHeader(headers: Record<string, string | string[] | undefined> | undefined, name: string): string {
  if (!headers) return '';
  const val = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  return typeof val === 'string' ? val.trim() : '';
}

function timingSafeMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Temporary protected diagnostic endpoint for Meta CAPI Preview verification.
 * Strictly no database access, no order creation, and disabled in Production.
 */
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (process.env.VERCEL_ENV === 'production') {
    return res.status(403).json({
      ok: false,
      error: 'Diagnostic endpoint is disabled in production',
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const expectedSecret = (
    process.env.CAPI_DIAGNOSTIC_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    ''
  ).trim();

  if (expectedSecret.length < 16) {
    return res.status(503).json({
      ok: false,
      error: 'Diagnostic secret not configured',
    });
  }

  const providedSecret = getHeader(req.headers, 'x-diagnostic-secret');
  if (!timingSafeMatch(providedSecret, expectedSecret)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  const testEventCode = (process.env.META_TEST_EVENT_CODE || '').trim();
  if (!testEventCode) {
    return res.status(400).json({
      ok: false,
      error: 'META_TEST_EVENT_CODE is not configured',
    });
  }

  const syntheticOrderNumber = `TN-DIAG-${Date.now()}`;
  const syntheticOrder = {
    orderNumber: syntheticOrderNumber,
    total: 1700,
    subtotal: 1500,
    shippingFee: 200,
    customerName: 'Diagnostic Test',
    customerPhone: '03001234567',
    customerEmail: 'diagnostic@tibranaturals.com',
    address: 'Diagnostic Test Address',
    city: 'Lahore',
    paymentMethod: 'cod',
    status: 'pending',
    createdAt: new Date().toISOString(),
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
        price: 1500,
        quantity: 1,
      },
    ],
  } as unknown as OrderRecord;

  const result = await sendMetaCapiPurchase(
    syntheticOrder,
    req,
    {
      marketingConsent: true,
      eventSourceUrl: 'https://www.tibranaturals.com/checkout/',
    },
    {
      testEventCode,
    }
  );

  return res.status(result.sent ? 200 : 502).json({
    ok: result.sent,
    sent: result.sent,
    skipped: result.skipped,
    reason: result.reason,
    eventId: result.eventId,
    statusCode: result.statusCode,
    eventsReceived: result.eventsReceived,
    error: result.error,
    vercelEnv: process.env.VERCEL_ENV || 'unknown',
  });
}
