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

function generateConfirmationSignature(orderId: string, phone: string, orderNumber: string): string {
  const secret = process.env.WHATSAPP_APP_SECRET || 'tibra_naturals_whatsapp_secure_salt_2026';
  return crypto.createHmac('sha256', secret).update(`${orderId}:${phone}:${orderNumber}`).digest('hex').substring(0, 16);
}

function normalizePakistaniPhone(raw: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return '92' + digits.substring(1);
  if (digits.length === 10) return '92' + digits;
  return digits;
}

function phonesMatch(p1: string, p2: string): boolean {
  return normalizePakistaniPhone(p1) === normalizePakistaniPhone(p2);
}

function verifyButtonPayload(payload: string, order: any): { valid: boolean; action?: 'confirm' | 'cancel'; error?: string } {
  if (!payload || typeof payload !== 'string') {
    return { valid: false, error: 'Empty payload' };
  }
  const parts = payload.split(':');
  if (parts.length < 3) {
    return { valid: false, error: 'Malformed payload format. Expected ACTION:orderId:signature' };
  }
  const [action, orderId, signature] = parts;
  if (action !== 'CONFIRM_ORDER' && action !== 'CANCEL_ORDER') {
    return { valid: false, error: `Invalid action "${action}". Expected CONFIRM_ORDER or CANCEL_ORDER` };
  }
  if (order.id !== orderId) {
    return { valid: false, error: `Order ID mismatch. Payload order ID (${orderId}) does not match target order (${order.id})` };
  }
  const expectedSig = generateConfirmationSignature(order.id, order.customer_phone || order.customerPhone, order.order_number || order.orderNumber);
  if (signature !== expectedSig) {
    return { valid: false, error: 'Cryptographic signature mismatch. Forged or corrupted payload.' };
  }
  if (order.status === 'cancelled') {
    return { valid: false, error: 'Order has already been cancelled. Cannot confirm a cancelled order.' };
  }
  return { valid: true, action: action === 'CONFIRM_ORDER' ? 'confirm' : 'cancel' };
}

async function parseRequestBody(req: any): Promise<{ raw: string; parsed: any }> {
  if (req.body) {
    if (typeof req.body === 'string') {
      try {
        return { raw: req.body, parsed: JSON.parse(req.body) };
      } catch {
        return { raw: req.body, parsed: {} };
      }
    }
    return { raw: JSON.stringify(req.body), parsed: req.body };
  }
  return new Promise((resolve) => {
    let data = '';
    if (typeof req.on !== 'function') return resolve({ raw: '', parsed: {} });
    req.on('data', (chunk: any) => { data += chunk; });
    req.on('end', () => {
      try {
        resolve({ raw: data, parsed: data ? JSON.parse(data) : {} });
      } catch {
        resolve({ raw: data, parsed: {} });
      }
    });
    req.on('error', () => resolve({ raw: '', parsed: {} }));
  });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Hub-Signature-256');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 1. Meta Webhook Verification Challenge (GET)
  if (req.method === 'GET') {
    const query = req.query || {};
    const mode = query['hub.mode'];
    const token = query['hub.verify_token'];
    const challenge = query['hub.challenge'];

    const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN || 'tibra_naturals_whatsapp_verify_token_2026';

    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[WhatsApp Webhook] Verification successful. Challenge accepted.');
      res.setHeader('Content-Type', 'text/plain');
      if (typeof res.send === 'function') {
        return res.status(200).send(challenge);
      }
      return res.status(200).end(challenge);
    } else {
      console.warn('[WhatsApp Webhook] Verification failed. Token mismatch.');
      return res.status(403).json({ error: 'Verification token mismatch' });
    }
  }

  // 2. Incoming Notification / Interactive Quick Reply Handler (POST)
  if (req.method === 'POST') {
    try {
      const sql = getPgClient();
      if (!sql) {
        console.warn('[WhatsApp Webhook] PostgreSQL is not configured; cannot update order.');
        return res.status(200).json({ status: 'ignored_db_unavailable' });
      }

      const { parsed: body } = await parseRequestBody(req);

      if (body.object !== 'whatsapp_business_account' && !body.entry) {
        return res.status(200).json({ status: 'ignored_not_whatsapp' });
      }

      const entries = body.entry || [];
      for (const entry of entries) {
        const changes = entry.changes || [];
        for (const change of changes) {
          const value = change.value || {};
          const messages = value.messages || [];

          for (const msg of messages) {
            const senderPhone = msg.from;

            // Handle Quick Reply Button Clicks
            if (msg.type === 'button') {
              const buttonText = msg.button?.text;
              const payload = msg.button?.payload;

              if (payload && payload.includes(':')) {
                const parts = payload.split(':');
                const [action, orderId, signature] = parts;

                const rows = await sql`SELECT * FROM tibra_orders WHERE id = ${orderId} LIMIT 1;`;
                if (!rows || rows.length === 0) continue;

                const targetOrder = rows[0];
                const verification = verifyButtonPayload(payload, targetOrder);
                if (!verification.valid) {
                  console.warn('[WhatsApp Webhook] Payload verification failed:', verification.error);
                  continue;
                }

                const isConfirm = verification.action === 'confirm';
                const nowIso = new Date().toISOString();
                const currentHistory = Array.isArray(targetOrder.status_history) ? targetOrder.status_history : [];

                let newStatus = targetOrder.status;
                let newDispatchBlocked = Boolean(targetOrder.dispatch_blocked);
                let newDispatchBlockReason = targetOrder.dispatch_block_reason;

                if (isConfirm) {
                  newStatus = 'approved';
                  newDispatchBlocked = false;
                  currentHistory.push({
                    id: `hist-${Date.now()}-wa-yes`,
                    status: 'approved',
                    timestamp: nowIso,
                    note: 'Customer confirmed order via WhatsApp Quick Reply [YES — CONFIRM ORDER]',
                    updatedBy: 'WhatsApp Interactive Webhook'
                  });
                } else {
                  newStatus = 'cancelled';
                  newDispatchBlocked = true;
                  newDispatchBlockReason = 'Customer requested cancellation via WhatsApp Quick Reply [NO — CANCEL ORDER]. Dispatch locked.';
                  currentHistory.push({
                    id: `hist-${Date.now()}-wa-no`,
                    status: 'cancelled',
                    timestamp: nowIso,
                    note: 'Customer requested order cancellation via WhatsApp Quick Reply [NO — CANCEL ORDER]. Dispatch and courier booking locked.',
                    updatedBy: 'WhatsApp Interactive Webhook'
                  });
                }

                await sql`
                  UPDATE tibra_orders
                  SET status = ${newStatus},
                      whatsapp_confirmation_status = ${isConfirm ? 'confirmed' : 'cancellation_requested'},
                      whatsapp_customer_response = ${buttonText || (isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER')},
                      whatsapp_response_received_at = NOW(),
                      dispatch_blocked = ${newDispatchBlocked},
                      dispatch_block_reason = ${newDispatchBlockReason || null},
                      status_history = ${JSON.stringify(currentHistory)}::jsonb,
                      updated_at = NOW()
                  WHERE id = ${targetOrder.id};
                `;
              }
            }

            // Handle Delivery Status Receipts
            const statuses = value.statuses || [];
            for (const st of statuses) {
              const msgId = st.id;
              const deliveryStatus = st.status; // sent, delivered, read, failed

              if (msgId) {
                await sql`
                  UPDATE tibra_orders
                  SET whatsapp_delivery_status = ${deliveryStatus},
                      updated_at = NOW()
                  WHERE whatsapp_message_id = ${msgId};
                `;
              }
            }
          }
        }
      }

      return res.status(200).json({ status: 'success' });
    } catch (err: any) {
      console.error('[WhatsApp Webhook Handler Error]:', err);
      return res.status(200).json({ status: 'error_handled', error: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
