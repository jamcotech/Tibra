import crypto from 'crypto';
import type { OrderRecord } from './types.js';

export interface MetaCapiConsentContext {
  marketingConsent: boolean;
  eventSourceUrl?: string;
  fbp?: string;
  fbc?: string;
}

export interface MetaCapiDispatchResult {
  sent: boolean;
  skipped?: boolean;
  reason?: string;
  eventId?: string;
  statusCode?: number;
  eventsReceived?: number;
  error?: string;
}

const DEFAULT_GRAPH_API_VERSION = 'v27.0';
const DEFAULT_EVENT_SOURCE_URL = 'https://www.tibranaturals.com/checkout/';
const CAPI_TIMEOUT_MS = 2500;

/**
 * SHA-256 hex digest (lowercase) per Meta Conversions API specification.
 */
export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Normalizes a Pakistani or international phone number into digits-only E.164 format
 * (without leading '+') for Meta CAPI `ph` matching.
 */
export function normalizePhoneForMeta(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = '92' + digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith('3')) {
    digits = '92' + digits;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

/**
 * Normalizes an email address (lowercase, trimmed) for Meta CAPI `em` matching.
 */
export function normalizeEmailForMeta(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || !clean.includes('@')) return null;
  return clean;
}

/**
 * Normalizes a city name (lowercase, alphanumeric only) per Meta CAPI `ct` specification.
 */
export function normalizeCityForMeta(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  return clean || null;
}

/**
 * Parses a specific cookie value from an HTTP `Cookie` header string.
 */
export function parseCookieValue(cookieHeader: string | string[] | undefined, name: string): string | undefined {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader;
  if (!raw || typeof raw !== 'string') return undefined;
  const parts = raw.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return undefined;
}

function getHeaderValue(headers: Record<string, string | string[] | undefined> | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const val = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return typeof val === 'string' ? val : undefined;
}

function extractClientIp(req: any): string | undefined {
  const xff = getHeaderValue(req?.headers, 'x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = getHeaderValue(req?.headers, 'x-real-ip');
  if (realIp) return realIp.trim();
  const remote = req?.socket?.remoteAddress;
  return typeof remote === 'string' && remote.trim() ? remote.trim() : undefined;
}

function resolveGraphApiVersion(): string {
  const raw = (process.env.META_GRAPH_API_VERSION || DEFAULT_GRAPH_API_VERSION).trim();
  return /^v\d{2,3}\.\d$/.test(raw) ? raw : DEFAULT_GRAPH_API_VERSION;
}

function resolvePixelId(): string | undefined {
  const raw = (process.env.META_PIXEL_ID || process.env.VITE_META_PIXEL_ID || '').trim();
  return /^\d{10,20}$/.test(raw) ? raw : undefined;
}

function sanitizeEventSourceUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_EVENT_SOURCE_URL;
  const trimmed = raw.trim();
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return DEFAULT_EVENT_SOURCE_URL;
}

/**
 * Builds a Meta Conversions API `Purchase` payload from a committed OrderRecord.
 */
export function buildMetaCapiPurchasePayload(
  order: Pick<
    OrderRecord,
    'orderNumber' | 'total' | 'items' | 'customerPhone' | 'customerEmail' | 'city'
  >,
  req: any,
  consentContext: MetaCapiConsentContext,
  testEventCode?: string
): { eventId: string; body: Record<string, any> } {
  const eventId = `purchase_${order.orderNumber}`;
  const items = Array.isArray(order.items) ? order.items : [];
  const numItems = items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0);

  const userData: Record<string, any> = {
    country: [sha256Hex('pk')],
  };

  const normalizedPhone = normalizePhoneForMeta(order.customerPhone);
  if (normalizedPhone) {
    userData.ph = [sha256Hex(normalizedPhone)];
  }

  const normalizedEmail = normalizeEmailForMeta(order.customerEmail);
  if (normalizedEmail) {
    userData.em = [sha256Hex(normalizedEmail)];
  }

  const normalizedCity = normalizeCityForMeta(order.city);
  if (normalizedCity) {
    userData.ct = [sha256Hex(normalizedCity)];
  }

  const clientIp = extractClientIp(req);
  if (clientIp) {
    userData.client_ip_address = clientIp;
  }

  const userAgent = getHeaderValue(req?.headers, 'user-agent');
  if (userAgent) {
    userData.client_user_agent = userAgent;
  }

  const fbp = consentContext.fbp || parseCookieValue(req?.headers?.cookie, '_fbp');
  if (fbp) {
    userData.fbp = fbp;
  }

  const fbc = consentContext.fbc || parseCookieValue(req?.headers?.cookie, '_fbc');
  if (fbc) {
    userData.fbc = fbc;
  }

  const eventPayload = {
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: eventId,
    action_source: 'website',
    event_source_url: sanitizeEventSourceUrl(consentContext.eventSourceUrl),
    user_data: userData,
    custom_data: {
      currency: 'PKR',
      value: Math.max(0, Number(order.total) || 0),
      content_type: 'product',
      content_ids: items.map((i) => i.productId),
      contents: items.map((i) => ({
        id: i.productId,
        quantity: Math.max(1, Number(i.quantity) || 1),
        item_price: Math.max(0, Number(i.price) || 0),
      })),
      num_items: numItems,
      order_id: order.orderNumber,
    },
  };

  const body: Record<string, any> = {
    data: [eventPayload],
  };

  if (testEventCode && testEventCode.trim()) {
    body.test_event_code = testEventCode.trim();
  }

  return { eventId, body };
}

/**
 * Dispatches a server-side Purchase event to Meta Conversions API.
 * Strictly gated by marketing consent, never throws, and bounds HTTP latency.
 */
export async function sendMetaCapiPurchase(
  order: OrderRecord & { isTestData?: boolean },
  req: any,
  consentContext: MetaCapiConsentContext,
  deps?: {
    fetchImpl?: typeof fetch;
    pixelId?: string;
    accessToken?: string;
    testEventCode?: string;
    graphApiVersion?: string;
  }
): Promise<MetaCapiDispatchResult> {
  const eventId = `purchase_${order.orderNumber}`;

  if (!consentContext?.marketingConsent) {
    return { sent: false, skipped: true, reason: 'marketing_consent_declined', eventId };
  }

  if ((order as any).isTestData) {
    return { sent: false, skipped: true, reason: 'test_data_excluded', eventId };
  }

  const pixelId = deps?.pixelId ?? resolvePixelId();
  const accessToken = deps?.accessToken ?? (process.env.META_CAPI_ACCESS_TOKEN || '').trim();

  if (!pixelId || !accessToken) {
    return { sent: false, skipped: true, reason: 'meta_capi_not_configured', eventId };
  }

  const graphVersion = deps?.graphApiVersion ?? resolveGraphApiVersion();
  const testCode = deps?.testEventCode ?? process.env.META_TEST_EVENT_CODE;
  const fetchFn = deps?.fetchImpl ?? fetch;

  const { body } = buildMetaCapiPurchasePayload(order, req, consentContext, testCode);
  const endpoint = `https://graph.facebook.com/${graphVersion}/${pixelId}/events`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CAPI_TIMEOUT_MS);

    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const resData = (await response.json().catch(() => ({}))) as any;
      if (!response.ok) {
        return {
          sent: false,
          eventId,
          statusCode: response.status,
          error: resData?.error?.message || `Meta CAPI HTTP ${response.status}`,
        };
      }

      return {
        sent: true,
        eventId,
        statusCode: response.status,
        eventsReceived: Number(resData?.events_received) || 1,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err: any) {
    return {
      sent: false,
      eventId,
      error: err?.name === 'AbortError' ? 'Meta CAPI request timed out' : (err?.message || 'Meta CAPI network error'),
    };
  }
}
