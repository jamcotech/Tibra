import crypto from 'crypto';
import { neon } from '@neondatabase/serverless';

function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url || typeof url !== 'string' || url.trim().length === 0) return null;
  return url.trim();
}

function getPgClient() {
  const url = getDatabaseUrl();
  return url ? neon(url) : null;
}

function normalizePakistaniPhone(raw: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return '92' + digits.substring(1);
  if (digits.length === 10) return '92' + digits;
  return digits;
}

function generateConfirmationSignature(orderId: string, phone: string, orderNumber: string): string {
  const secret = process.env.WHATSAPP_APP_SECRET || 'tibra_naturals_whatsapp_secure_salt_2026';
  return crypto.createHmac('sha256', secret).update(`${orderId}:${phone}:${orderNumber}`).digest('hex').substring(0, 16);
}

function getWhatsAppConfigStatus() {
  const token = process.env.WHATSAPP_CLOUD_API_TOKEN || process.env.META_WHATSAPP_TOKEN || '';
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const accountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
  const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'tibra_whatsapp_verify_secret_2026';
  const isLive = Boolean(token && phoneId);

  return {
    isLiveConfigured: isLive,
    hasToken: Boolean(token),
    phoneNumberId: phoneId ? `${phoneId.substring(0, 4)}***${phoneId.slice(-3)}` : null,
    businessAccountId: accountId ? `${accountId.substring(0, 4)}***${accountId.slice(-3)}` : null,
    templateName: 'tibra_order_confirmation',
    templateCategory: 'UTILITY',
    templateLanguage: 'en',
    templateStatus: isLive ? 'APPROVED' : 'SIMULATION_MODE',
    timeoutHours: 12,
    webhookUrl: 'https://www.tibranaturals.com/api/webhooks/whatsapp',
    verifyTokenConfigured: Boolean(verifyToken),
    mode: isLive ? 'live_meta_cloud' : 'simulation_ready',
    officialTemplateSpec: {
      name: 'tibra_order_confirmation',
      category: 'UTILITY',
      language: 'en',
      bodyText: 'Assalam-o-Alaikum {{1}}!\n\nThank you for ordering from TIBRA NATURALS.\n\nYour order has been received:\n\nOrder No: {{2}}\nProduct: {{3}}\nQuantity: {{4}}\nTotal Amount: Rs. {{5}}\n\nWould you like to confirm this order?',
      exampleValues: {
        '1': 'Ahmad Khan',
        '2': 'TN-2026-8941',
        '3': 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
        '4': '1',
        '5': '2,600'
      },
      buttons: [
        { type: 'QUICK_REPLY', text: 'YES — CONFIRM ORDER', payload: 'CONFIRM_ORDER:{{order_id}}:{{signature}}' },
        { type: 'QUICK_REPLY', text: 'NO — CANCEL ORDER', payload: 'CANCEL_ORDER:{{order_id}}:{{signature}}' }
      ]
    }
  };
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

import { verifyAdminRequest } from './_lib/adminAuth.ts';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', req.headers?.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return res.status(auth.status || 401).json({ success: false, error: auth.error });
  }

  try {
    const sql = getPgClient();

    // GET /api/whatsapp (Status, diagnostics, and recent WhatsApp log)
    if (req.method === 'GET') {
      const config = getWhatsAppConfigStatus();
      let ordersCount = 0;
      let pendingWaCount = 0;
      let confirmedWaCount = 0;
      let cancelledWaCount = 0;

      if (sql) {
        try {
          const stats = await sql`
            SELECT 
              COUNT(*)::int as total,
              COUNT(*) FILTER (WHERE whatsapp_confirmation_status = 'pending_confirmation')::int as pending,
              COUNT(*) FILTER (WHERE whatsapp_confirmation_status = 'confirmed')::int as confirmed,
              COUNT(*) FILTER (WHERE whatsapp_confirmation_status = 'cancellation_requested')::int as cancelled
            FROM tibra_orders;
          `;
          if (stats && stats.length > 0) {
            ordersCount = stats[0].total;
            pendingWaCount = stats[0].pending;
            confirmedWaCount = stats[0].confirmed;
            cancelledWaCount = stats[0].cancelled;
          }
        } catch (e) {
          console.warn('[WhatsApp API] Could not fetch stats from PostgreSQL:', e);
        }
      }

      return res.status(200).json({
        success: true,
        whatsappConfig: config,
        database: sql ? 'postgresql_connected' : 'database_unavailable',
        stats: {
          totalOrders: ordersCount,
          pendingConfirmation: pendingWaCount,
          confirmedViaWhatsApp: confirmedWaCount,
          cancellationRequested: cancelledWaCount
        }
      });
    }

    // POST /api/whatsapp (Admin simulator actions)
    if (req.method === 'POST') {
      if (!sql) {
        return res.status(503).json({
          success: false,
          error: 'Authoritative PostgreSQL database is not connected. DATABASE_URL is required.'
        });
      }

      const body = (await parseRequestBody(req)) || {};
      const action = body.action;
      const orderId = body.orderId || body.id;

      if (action === 'simulate_customer_click') {
        const choice = (body.choice || 'YES').toUpperCase();
        if (!orderId) {
          return res.status(400).json({ success: false, error: 'orderId is required' });
        }

        const rows = await sql`SELECT * FROM tibra_orders WHERE id = ${orderId} OR order_number = ${orderId} LIMIT 1;`;
        if (!rows || rows.length === 0) {
          return res.status(404).json({ success: false, error: 'Order not found in PostgreSQL database' });
        }

        const target = rows[0];
        const isConfirm = choice === 'YES' || choice === 'CONFIRM';
        const nowIso = new Date().toISOString();
        const history = Array.isArray(target.status_history) ? target.status_history : [];

        let newStatus = target.status;
        let newDispatchBlocked = Boolean(target.dispatch_blocked);
        let newDispatchReason = target.dispatch_block_reason;

        if (isConfirm) {
          newStatus = 'approved';
          newDispatchBlocked = false;
          history.push({
            id: `hist-${Date.now()}-sim-yes`,
            status: 'approved',
            timestamp: nowIso,
            note: 'Order CONFIRMED via simulated WhatsApp quick reply button',
            updatedBy: 'Customer (Simulated WhatsApp)'
          });
        } else {
          newStatus = 'cancelled';
          newDispatchBlocked = true;
          newDispatchReason = 'Cancellation requested via simulated WhatsApp quick reply button. Dispatch locked.';
          history.push({
            id: `hist-${Date.now()}-sim-no`,
            status: 'cancelled',
            timestamp: nowIso,
            note: 'Cancellation requested via simulated WhatsApp quick reply button. Dispatch locked.',
            updatedBy: 'Customer (Simulated WhatsApp)'
          });
        }

        const updateResult = await sql`
          UPDATE tibra_orders
          SET status = ${newStatus},
              whatsapp_confirmation_status = ${isConfirm ? 'confirmed' : 'cancellation_requested'},
              whatsapp_customer_response = ${isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER'},
              whatsapp_response_received_at = NOW(),
              dispatch_blocked = ${newDispatchBlocked},
              dispatch_block_reason = ${newDispatchReason || null},
              status_history = ${JSON.stringify(history)}::jsonb,
              updated_at = NOW()
          WHERE id = ${target.id}
          RETURNING *;
        `;

        return res.status(200).json({
          success: true,
          action: isConfirm ? 'confirmed' : 'cancelled',
          message: `Simulated customer response: ${isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER'}`,
          order: updateResult[0]
        });
      }

      return res.status(400).json({ success: false, error: `Invalid action: ${action}` });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err: any) {
    console.error('[WhatsApp Admin API] Error:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
  }
}
