import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

function getOrdersStoragePath(): string {
  try {
    const localDir = path.resolve(process.cwd(), '.data');
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    return path.join(localDir, 'tibra_orders.json');
  } catch {
    return path.join('/tmp', 'tibra_orders.json');
  }
}

function loadDiskOrders(): any[] {
  const filePath = getOrdersStoragePath();
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[WhatsApp Webhook] Error reading tibra_orders.json:', err);
  }
  return [];
}

function saveDiskOrders(orders: any[]): void {
  const filePath = getOrdersStoragePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(orders, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WhatsApp Webhook] Error saving tibra_orders.json:', err);
  }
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
  const expectedSig = generateConfirmationSignature(order.id, order.customerPhone, order.orderNumber);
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
    const mode = req.query?.['hub.mode'];
    const verifyToken = req.query?.['hub.verify_token'];
    const challenge = req.query?.['hub.challenge'];
    const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'tibra_whatsapp_verify_secret_2026';

    if (mode === 'subscribe' && verifyToken === expectedToken) {
      console.log('[WhatsApp Webhook] Verification successful');
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: 'Forbidden. Verification token mismatch.' });
  }

  // 2. Incoming Event / Interactive Button Notification (POST)
  if (req.method === 'POST') {
    const { parsed: body } = await parseRequestBody(req);
    const now = new Date();
    const nowIso = now.toISOString();

    try {
      const orders = loadDiskOrders();
      const entries = body?.entry || [];
      const results: any[] = [];

      for (const entry of entries) {
        const changes = entry?.changes || [];
        for (const change of changes) {
          const value = change?.value;
          if (!value) continue;

          // Process Delivery Status Updates (sent, delivered, read, failed)
          const statuses = value.statuses || [];
          for (const statusObj of statuses) {
            const wamid = statusObj.id;
            const metaStatus = statusObj.status; // 'sent' | 'delivered' | 'read' | 'failed'
            const targetOrder = orders.find(o => o.whatsappMessageId === wamid);

            if (targetOrder) {
              targetOrder.whatsappDeliveryStatus = metaStatus;
              if (metaStatus === 'failed') {
                const errDetail = statusObj.errors?.[0]?.message || 'WhatsApp delivery failed';
                targetOrder.whatsappLastError = errDetail;
                targetOrder.whatsappConfirmationStatus = 'message_failed';
              }
              targetOrder.updatedAt = nowIso;
              saveDiskOrders(orders);
              results.push({ type: 'delivery_update', orderNumber: targetOrder.orderNumber, status: metaStatus });
            }
          }

          // Process Inbound Customer Messages & Quick Reply Button Clicks
          const messages = value.messages || [];
          for (const msg of messages) {
            const senderPhone = msg.from; // e.g. "923001234567"
            let payload: string | null = null;
            let buttonTitle: string = '';

            if (msg.type === 'interactive' && msg.interactive?.type === 'button_reply') {
              payload = msg.interactive.button_reply?.id || null;
              buttonTitle = msg.interactive.button_reply?.title || '';
            } else if (msg.type === 'button') {
              payload = msg.button?.payload || null;
              buttonTitle = msg.button?.text || '';
            }

            if (!payload) continue;

            const parts = payload.split(':');
            const [action, orderId] = parts;
            const targetOrder = orders.find(o => o.id === orderId);

            if (!targetOrder) {
              console.warn('[WhatsApp Webhook] Order not found for payload:', payload);
              continue;
            }

            if (!phonesMatch(senderPhone, targetOrder.customerPhone)) {
              console.warn('[WhatsApp Webhook] Sender phone mismatch:', senderPhone, targetOrder.customerPhone);
              return res.status(403).json({ error: `Sender phone (${senderPhone}) does not match order phone (${targetOrder.customerPhone})` });
            }

            const verification = verifyButtonPayload(payload, targetOrder);
            if (!verification.valid) {
              console.warn('[WhatsApp Webhook] Payload invalid:', verification.error);
              return res.status(400).json({ error: verification.error });
            }

            // Idempotent guard: if order is already confirmed or cancelled, acknowledge without re-running transitions
            if (action === 'CONFIRM_ORDER' && targetOrder.whatsappConfirmationStatus === 'confirmed') {
              results.push({ orderNumber: targetOrder.orderNumber, note: 'Already confirmed. Idempotent pass.' });
              continue;
            }

            targetOrder.whatsappCustomerResponse = buttonTitle || (action === 'CONFIRM_ORDER' ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER');
            targetOrder.whatsappResponseReceivedAt = nowIso;

            const history: any[] = Array.isArray(targetOrder.statusHistory) ? targetOrder.statusHistory : [];

            if (action === 'CONFIRM_ORDER') {
              targetOrder.whatsappConfirmationStatus = 'confirmed';
              targetOrder.status = 'approved';
              targetOrder.dispatchBlocked = false;
              history.push({
                id: `hist-${Date.now()}-wa-yes`,
                status: 'approved',
                timestamp: nowIso,
                note: `Order CONFIRMED by customer via WhatsApp interactive button click (${targetOrder.whatsappCustomerResponse})`,
                updatedBy: 'Customer (WhatsApp Quick Reply)'
              });
            } else if (action === 'CANCEL_ORDER') {
              targetOrder.whatsappConfirmationStatus = 'cancellation_requested';
              targetOrder.status = 'cancelled';
              targetOrder.dispatchBlocked = true;
              targetOrder.dispatchBlockReason = 'Customer tapped NO — CANCEL ORDER on WhatsApp. Dispatch permanently blocked.';
              history.push({
                id: `hist-${Date.now()}-wa-no`,
                status: 'cancelled',
                timestamp: nowIso,
                note: `Cancellation requested by customer via WhatsApp interactive button click. Dispatch locked.`,
                updatedBy: 'Customer (WhatsApp Quick Reply)'
              });
            }

            targetOrder.statusHistory = history;
            targetOrder.updatedAt = nowIso;
            saveDiskOrders(orders);

            results.push({
              orderNumber: targetOrder.orderNumber,
              action: verification.action,
              confirmationStatus: targetOrder.whatsappConfirmationStatus,
              status: targetOrder.status
            });
          }
        }
      }

      return res.status(200).json({ success: true, processed: results });
    } catch (err: any) {
      console.error('[WhatsApp Webhook] Error:', err);
      return res.status(500).json({ success: false, error: err?.message || 'Webhook processing error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
