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
    console.warn('[WhatsApp Admin API] Error loading disk orders:', err);
  }
  return [];
}

function saveDiskOrders(orders: any[]): void {
  const filePath = getOrdersStoragePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(orders, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WhatsApp Admin API] Error saving disk orders:', err);
  }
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
        '3': 'TIBRA NATURALS Pain Relief Oil (30 ML)',
        '4': '2',
        '5': '2,600'
      },
      buttons: [
        { type: 'QUICK_REPLY', text: 'YES — CONFIRM ORDER', payloadType: 'CONFIRM_ORDER' },
        { type: 'QUICK_REPLY', text: 'NO — CANCEL ORDER', payloadType: 'CANCEL_ORDER' }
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

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const config = getWhatsAppConfigStatus();

    // GET /api/whatsapp: System health, configuration and summary metrics
    if (req.method === 'GET') {
      const orders = loadDiskOrders();
      const confirmed = orders.filter(o => o.whatsappConfirmationStatus === 'confirmed').length;
      const pending = orders.filter(o => o.whatsappConfirmationStatus === 'pending_confirmation').length;
      const cancelled = orders.filter(o => o.whatsappConfirmationStatus === 'cancellation_requested').length;
      const timeout = orders.filter(o => o.whatsappConfirmationStatus === 'timeout_no_response').length;
      const failed = orders.filter(o => o.whatsappConfirmationStatus === 'message_failed').length;

      return res.status(200).json({
        success: true,
        config,
        stats: {
          totalSent: orders.filter(o => Boolean(o.whatsappSentAt)).length,
          confirmed,
          pending,
          cancelled,
          timeout,
          failed
        }
      });
    }

    // POST /api/whatsapp: Admin interactive triggers (resend, simulate)
    if (req.method === 'POST') {
      const body = (await parseRequestBody(req)) || {};
      const { action, orderId, choice } = body;

      if (!orderId) {
        return res.status(400).json({ success: false, error: 'orderId is required' });
      }

      const orders = loadDiskOrders();
      const targetOrder = orders.find(o => o.id === orderId || o.orderNumber === orderId);

      if (!targetOrder) {
        return res.status(404).json({ success: false, error: 'Order not found' });
      }

      const now = new Date();
      const nowIso = now.toISOString();

      // Action 1: Resend Interactive Order Confirmation
      if (action === 'resend') {
        const token = process.env.WHATSAPP_CLOUD_API_TOKEN || process.env.META_WHATSAPP_TOKEN || '';
        const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
        const recipient = normalizePakistaniPhone(targetOrder.customerPhone);

        targetOrder.whatsappConsent = true;
        targetOrder.whatsappSentAt = nowIso;
        targetOrder.whatsappConfirmationStatus = 'pending_confirmation';
        targetOrder.whatsappDeliveryStatus = 'sent';

        if (!token || !phoneId) {
          targetOrder.whatsappMessageId = `wamid.HBgM${Date.now()}${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
          saveDiskOrders(orders);
          return res.status(200).json({
            success: true,
            mode: 'simulation_ready',
            message: `Interactive confirmation message resent in simulation mode to ${recipient}`,
            order: targetOrder
          });
        }

        try {
          const signature = generateConfirmationSignature(targetOrder.id, targetOrder.customerPhone, targetOrder.orderNumber);
          const summaryItems = (targetOrder.items || []).map((i: any) => i.productName).join(', ') || 'TIBRA NATURALS Pain Relief Oil';
          const totalQty = (targetOrder.items || []).reduce((sum: number, i: any) => sum + (i.quantity || 1), 0) || 1;

          const payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: recipient,
            type: 'template',
            template: {
              name: 'tibra_order_confirmation',
              language: { code: 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: targetOrder.customerName || 'Valued Customer' },
                    { type: 'text', text: targetOrder.orderNumber },
                    { type: 'text', text: summaryItems },
                    { type: 'text', text: totalQty.toString() },
                    { type: 'text', text: targetOrder.total.toLocaleString() }
                  ]
                },
                {
                  type: 'button',
                  sub_type: 'quick_reply',
                  index: '0',
                  parameters: [{ type: 'payload', payload: `CONFIRM_ORDER:${targetOrder.id}:${signature}` }]
                },
                {
                  type: 'button',
                  sub_type: 'quick_reply',
                  index: '1',
                  parameters: [{ type: 'payload', payload: `CANCEL_ORDER:${targetOrder.id}:${signature}` }]
                }
              ]
            }
          };

          const metaRes = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
          });

          const metaData: any = await metaRes.json();
          if (metaRes.ok && metaData?.messages?.[0]?.id) {
            targetOrder.whatsappMessageId = metaData.messages[0].id;
            saveDiskOrders(orders);
            return res.status(200).json({
              success: true,
              mode: 'live_meta_cloud',
              message: `Official WhatsApp confirmation message sent to ${recipient}`,
              order: targetOrder
            });
          } else {
            targetOrder.whatsappConfirmationStatus = 'message_failed';
            targetOrder.whatsappLastError = metaData?.error?.message || `Meta API HTTP ${metaRes.status}`;
            saveDiskOrders(orders);
            return res.status(502).json({
              success: false,
              error: targetOrder.whatsappLastError,
              order: targetOrder
            });
          }
        } catch (err: any) {
          targetOrder.whatsappConfirmationStatus = 'message_failed';
          targetOrder.whatsappLastError = err?.message || 'Meta API network error';
          saveDiskOrders(orders);
          return res.status(502).json({
            success: false,
            error: targetOrder.whatsappLastError,
            order: targetOrder
          });
        }
      }

      // Action 2: Simulate Customer Button Reply (Testing & Dev)
      if (action === 'simulate_reply') {
        const isConfirm = choice === 'YES' || choice === 'confirm';
        targetOrder.whatsappCustomerResponse = isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER';
        targetOrder.whatsappResponseReceivedAt = nowIso;

        const history: any[] = Array.isArray(targetOrder.statusHistory) ? targetOrder.statusHistory : [];

        if (isConfirm) {
          targetOrder.whatsappConfirmationStatus = 'confirmed';
          targetOrder.status = 'approved';
          targetOrder.dispatchBlocked = false;
          history.push({
            id: `hist-${Date.now()}-sim-yes`,
            status: 'approved',
            timestamp: nowIso,
            note: 'Order CONFIRMED via simulated WhatsApp quick reply button',
            updatedBy: 'Customer (Simulated WhatsApp)'
          });
        } else {
          targetOrder.whatsappConfirmationStatus = 'cancellation_requested';
          targetOrder.status = 'cancelled';
          targetOrder.dispatchBlocked = true;
          targetOrder.dispatchBlockReason = 'Order cancelled via simulated WhatsApp quick reply button. Dispatch locked.';
          history.push({
            id: `hist-${Date.now()}-sim-no`,
            status: 'cancelled',
            timestamp: nowIso,
            note: 'Cancellation requested via simulated WhatsApp quick reply button. Dispatch locked.',
            updatedBy: 'Customer (Simulated WhatsApp)'
          });
        }

        targetOrder.statusHistory = history;
        targetOrder.updatedAt = nowIso;
        saveDiskOrders(orders);

        return res.status(200).json({
          success: true,
          action: isConfirm ? 'confirmed' : 'cancelled',
          message: `Simulated customer response: ${targetOrder.whatsappCustomerResponse}`,
          order: targetOrder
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
