import crypto from 'crypto';
import type { OrderRecord, WhatsAppConfirmationStatus, WhatsAppDeliveryStatus, WhatsAppCustomerResponse } from './types';
import { normalizePakistaniPhone, phonesMatch, formatPKTDateTime } from './security';

export interface WhatsAppConfigStatus {
  isLiveConfigured: boolean;
  hasToken: boolean;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  templateName: string;
  templateCategory: 'UTILITY';
  templateLanguage: 'en';
  templateStatus: 'APPROVED' | 'PENDING_APPROVAL' | 'SIMULATION_MODE';
  timeoutHours: number;
  webhookUrl: string;
  verifyTokenConfigured: boolean;
  appSecretConfigured: boolean;
  mode: 'live_meta_cloud' | 'simulation_ready';
  officialTemplateSpec: {
    name: string;
    category: string;
    language: string;
    bodyText: string;
    exampleValues: Record<string, string>;
    buttons: Array<{ type: string; text: string; payloadType: string }>;
  };
}

const DEFAULT_SECRET = process.env.WHATSAPP_APP_SECRET || 'tibra_naturals_whatsapp_secure_salt_2026';
const DEFAULT_TIMEOUT_HOURS = 12;

/**
 * Return current configuration and Meta template status
 */
export function getWhatsAppConfigStatus(): WhatsAppConfigStatus {
  const token = process.env.WHATSAPP_CLOUD_API_TOKEN || process.env.META_WHATSAPP_TOKEN || '';
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const accountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
  const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'tibra_whatsapp_verify_secret_2026';
  const appSecret = process.env.WHATSAPP_APP_SECRET || '';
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
    timeoutHours: DEFAULT_TIMEOUT_HOURS,
    webhookUrl: 'https://www.tibranaturals.com/api/webhooks/whatsapp',
    verifyTokenConfigured: Boolean(verifyToken),
    appSecretConfigured: Boolean(appSecret),
    mode: isLive ? 'live_meta_cloud' : 'simulation_ready',
    officialTemplateSpec: {
      name: 'tibra_order_confirmation',
      category: 'UTILITY',
      language: 'en',
      bodyText:
        'Assalam-o-Alaikum {{1}}!\n\nThank you for ordering from TIBRA NATURALS.\n\nYour order has been received:\n\nOrder No: {{2}}\nProduct: {{3}}\nQuantity: {{4}}\nTotal Amount: Rs. {{5}}\n\nWould you like to confirm this order?',
      exampleValues: {
        '{{1}}': 'Muhammad Tariq',
        '{{2}}': 'TN-2026-8941',
        '{{3}}': 'TIBRA NATURALS Pain Relief Oil (Duo Pack)',
        '{{4}}': '1',
        '{{5}}': '2,600'
      },
      buttons: [
        { type: 'QUICK_REPLY', text: 'YES — CONFIRM ORDER', payloadType: 'CONFIRM_ORDER:<orderId>:<signature>' },
        { type: 'QUICK_REPLY', text: 'NO — CANCEL ORDER', payloadType: 'CANCEL_ORDER:<orderId>:<signature>' }
      ]
    }
  };
}

/**
 * Generates an HMAC-SHA256 signature for button payload to prevent forgery
 */
export function generateConfirmationSignature(orderId: string, phone: string, orderNumber: string): string {
  const normPhone = normalizePakistaniPhone(phone);
  const data = `${orderId.trim()}:${normPhone}:${orderNumber.trim()}`;
  return crypto.createHmac('sha256', DEFAULT_SECRET).update(data).digest('hex').substring(0, 16);
}

/**
 * Validates Meta webhook x-hub-signature-256
 */
export function verifyMetaWebhookSignature(rawBody: string, signatureHeader?: string): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret) {
    // In dev or test environments without app secret, allow through
    return true;
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const expectedSignature = crypto
    .createHmac('sha256', appSecret)
    .update(rawBody, 'utf-8')
    .digest('hex');

  const incomingSignature = signatureHeader.substring(7);

  try {
    return crypto.timingSafeEqual(
      Buffer.from(incomingSignature, 'hex'),
      Buffer.from(expectedSignature, 'hex')
    );
  } catch {
    return false;
  }
}

/**
 * Verifies customer button payload against order record and phone
 */
export function verifyButtonPayload(
  payload: string,
  order: OrderRecord,
  senderPhone: string
): { valid: boolean; action?: 'confirm' | 'cancel'; error?: string } {
  if (!payload || typeof payload !== 'string') {
    return { valid: false, error: 'Empty or invalid button payload' };
  }

  const parts = payload.split(':');
  if (parts.length < 3) {
    return { valid: false, error: 'Malformed payload format. Expected ACTION:orderId:signature' };
  }

  const [rawAction, orderId, signature] = parts;
  const action = rawAction.toUpperCase().trim();

  if (action !== 'CONFIRM_ORDER' && action !== 'CANCEL_ORDER') {
    return { valid: false, error: `Unrecognized payload action: ${action}` };
  }

  if (order.id !== orderId) {
    return { valid: false, error: `Payload order ID mismatch: expected ${order.id}, got ${orderId}` };
  }

  // Verify customer phone matches
  if (!phonesMatch(order.customerPhone, senderPhone)) {
    return {
      valid: false,
      error: `Sender phone (${senderPhone}) does not match order phone (${order.customerPhone})`
    };
  }

  // Verify HMAC signature
  const expectedSig = generateConfirmationSignature(order.id, order.customerPhone, order.orderNumber);
  if (signature !== expectedSig) {
    return { valid: false, error: 'Cryptographic signature mismatch. Forged or corrupted payload.' };
  }

  // Prevent re-confirming an already cancelled order
  if (order.status === 'cancelled') {
    return {
      valid: false,
      error: 'Order has already been cancelled. Cannot confirm a cancelled order.'
    };
  }

  return {
    valid: true,
    action: action === 'CONFIRM_ORDER' ? 'confirm' : 'cancel'
  };
}

/**
 * Formats order details into WhatsApp template text
 */
export function formatOrderSummaryForWhatsApp(order: OrderRecord): {
  customerName: string;
  orderNumber: string;
  productNames: string;
  totalQuantity: number;
  grandTotal: number;
} {
  const customerName = order.customerName || 'Valued Customer';
  const orderNumber = order.orderNumber;
  const items = order.items || [];
  const productNames = items.map(i => i.productName).join(', ') || 'TIBRA NATURALS Pain Relief Oil';
  const totalQuantity = items.reduce((sum, i) => sum + (i.quantity || 1), 0) || 1;
  const grandTotal = order.total || 0;

  return {
    customerName,
    orderNumber,
    productNames,
    totalQuantity,
    grandTotal
  };
}

export interface SendWhatsAppResult {
  success: boolean;
  messageId: string;
  status: WhatsAppDeliveryStatus;
  confirmationStatus: WhatsAppConfirmationStatus;
  sentAt: string;
  mode: 'live_meta_cloud' | 'simulation_ready';
  error?: string;
  rawResponse?: any;
}

/**
 * Dispatches the official WhatsApp Interactive Order Confirmation
 */
export async function sendWhatsAppConfirmationMessage(
  order: OrderRecord,
  options?: { isResend?: boolean }
): Promise<SendWhatsAppResult> {
  const now = new Date();
  const nowIso = now.toISOString();
  const summary = formatOrderSummaryForWhatsApp(order);
  const signature = generateConfirmationSignature(order.id, order.customerPhone, order.orderNumber);

  const confirmPayload = `CONFIRM_ORDER:${order.id}:${signature}`;
  const cancelPayload = `CANCEL_ORDER:${order.id}:${signature}`;

  const cleanPhone = normalizePakistaniPhone(order.customerPhone);
  if (!cleanPhone) {
    return {
      success: false,
      messageId: '',
      status: 'failed',
      confirmationStatus: 'message_failed',
      sentAt: nowIso,
      mode: 'simulation_ready',
      error: 'Invalid or missing customer phone number for WhatsApp'
    };
  }

  const token = process.env.WHATSAPP_CLOUD_API_TOKEN || process.env.META_WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  // If live credentials are provided, call Meta WhatsApp Cloud API
  if (token && phoneId) {
    try {
      const endpoint = `https://graph.facebook.com/v21.0/${phoneId}/messages`;

      // Official Template Payload (Meta pre-approved UTILITY category)
      const templatePayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanPhone,
        type: 'template',
        template: {
          name: 'tibra_order_confirmation',
          language: { code: 'en' },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: summary.customerName },
                { type: 'text', text: summary.orderNumber },
                { type: 'text', text: summary.productNames },
                { type: 'text', text: summary.totalQuantity.toString() },
                { type: 'text', text: summary.grandTotal.toLocaleString() }
              ]
            },
            {
              type: 'button',
              sub_type: 'quick_reply',
              index: '0',
              parameters: [{ type: 'payload', payload: confirmPayload }]
            },
            {
              type: 'button',
              sub_type: 'quick_reply',
              index: '1',
              parameters: [{ type: 'payload', payload: cancelPayload }]
            }
          ]
        }
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(templatePayload)
      });

      const data: any = await res.json();

      if (res.ok && data.messages && data.messages.length > 0) {
        const messageId = data.messages[0].id;
        return {
          success: true,
          messageId,
          status: 'sent',
          confirmationStatus: 'pending_confirmation',
          sentAt: nowIso,
          mode: 'live_meta_cloud',
          rawResponse: data
        };
      }

      // If template not approved yet or another Meta error, attempt interactive button fallback for sandbox/test numbers
      if (data?.error?.code === 132000 || data?.error?.code === 100) {
        console.warn('[WhatsApp] Template not ready, attempting interactive buttons fallback:', data.error);
        const interactivePayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: cleanPhone,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: {
              text: `Assalam-o-Alaikum ${summary.customerName}!\n\nThank you for ordering from TIBRA NATURALS.\n\nYour order has been received:\n\nOrder No: ${summary.orderNumber}\nProduct: ${summary.productNames}\nQuantity: ${summary.totalQuantity}\nTotal Amount: Rs. ${summary.grandTotal.toLocaleString()}\n\nWould you like to confirm this order?`
            },
            action: {
              buttons: [
                {
                  type: 'reply',
                  reply: {
                    id: confirmPayload,
                    title: 'YES — CONFIRM ORDER'
                  }
                },
                {
                  type: 'reply',
                  reply: {
                    id: cancelPayload,
                    title: 'NO — CANCEL ORDER'
                  }
                }
              ]
            }
          }
        };

        const fallbackRes = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(interactivePayload)
        });

        const fallbackData: any = await fallbackRes.json();
        if (fallbackRes.ok && fallbackData.messages?.length > 0) {
          return {
            success: true,
            messageId: fallbackData.messages[0].id,
            status: 'sent',
            confirmationStatus: 'pending_confirmation',
            sentAt: nowIso,
            mode: 'live_meta_cloud',
            rawResponse: fallbackData
          };
        }
      }

      const errorMessage = data?.error?.message || 'Meta WhatsApp API request failed';
      console.error('[WhatsApp Cloud API Error]:', data);

      return {
        success: false,
        messageId: '',
        status: 'failed',
        confirmationStatus: 'message_failed',
        sentAt: nowIso,
        mode: 'live_meta_cloud',
        error: errorMessage,
        rawResponse: data
      };
    } catch (err: any) {
      console.error('[WhatsApp Network Error]:', err);
      return {
        success: false,
        messageId: '',
        status: 'failed',
        confirmationStatus: 'message_failed',
        sentAt: nowIso,
        mode: 'live_meta_cloud',
        error: err?.message || 'Network error communicating with WhatsApp Cloud API'
      };
    }
  }

  // SIMULATION / SANDBOX MODE:
  // When running locally, in testing, or before production Meta credentials are linked.
  // Produces an authentic-looking WAMID and records full interactive payload.
  const simulatedWamid = `wamid.HBgM${Date.now()}A${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  console.log(`[WhatsApp Simulation Mode] Interactive Confirmation Message dispatched to ${cleanPhone}:`);
  console.log(`  - Recipient: ${summary.customerName} (${cleanPhone})`);
  console.log(`  - Order: ${summary.orderNumber} (Rs. ${summary.grandTotal})`);
  console.log(`  - Message ID: ${simulatedWamid}`);
  console.log(`  - Quick Reply 1: YES — CONFIRM ORDER (Payload: ${confirmPayload})`);
  console.log(`  - Quick Reply 2: NO — CANCEL ORDER (Payload: ${cancelPayload})`);

  return {
    success: true,
    messageId: simulatedWamid,
    status: 'sent',
    confirmationStatus: 'pending_confirmation',
    sentAt: nowIso,
    mode: 'simulation_ready'
  };
}

/**
 * Checks if an order's WhatsApp confirmation has timed out (default 12 hours)
 */
export function isConfirmationTimedOut(order: OrderRecord, timeoutHours = DEFAULT_TIMEOUT_HOURS): boolean {
  if (order.whatsappConfirmationStatus !== 'pending_confirmation') {
    return false;
  }
  if (!order.whatsappSentAt) {
    return false;
  }
  const sentTime = new Date(order.whatsappSentAt).getTime();
  const now = Date.now();
  return now - sentTime > timeoutHours * 3600 * 1000;
}
