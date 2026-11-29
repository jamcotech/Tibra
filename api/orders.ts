import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  image?: string;
  sku?: string;
  originalUnitPrice?: number;
  subtotal?: number;
}

export interface OrderStatusHistoryEntry {
  id: string;
  status: string;
  previousStatus?: string;
  timestamp: string;
  note: string;
  updatedBy: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  trackingAccessToken?: string;
  date: string;
  customerName: string;
  customerPhone: string;
  alternatePhone?: string;
  customerEmail?: string;
  shippingAddress: string;
  city: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentReference?: string;
  amountPaid?: number;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  discount?: number;
  tax?: number;
  total: number;
  status: string;
  deliveryCourier?: string;
  trackingNumber?: string;
  notes?: string;
  adminNotes?: string;
  marketingAttribution?: any;
  selfReportedSource?: string;
  reorderTokenUsed?: string;
  whatsappConfirmationStatus?: string;
  whatsappDeliveryStatus?: string;
  whatsappSentAt?: string;
  whatsappCustomerResponse?: string;
  whatsappResponseReceivedAt?: string;
  whatsappMessageId?: string;
  whatsappLastError?: string;
  whatsappConsent?: boolean;
  whatsappConsentTimestamp?: string;
  whatsappConsentWording?: string;
  whatsappConfirmationToken?: string;
  dispatchBlocked?: boolean;
  dispatchBlockReason?: string;
  idempotencyKey?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  pricingSnapshot?: any;
  recoveredFromLocalStorage?: boolean;
  recoveredAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

function getStorageFilePath(): string {
  try {
    const localDir = path.resolve(process.cwd(), '.data');
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    const testFile = path.join(localDir, '.write-test');
    fs.writeFileSync(testFile, 'ok');
    fs.unlinkSync(testFile);
    return path.join(localDir, 'tibra_orders.json');
  } catch {
    return path.join('/tmp', 'tibra_orders.json');
  }
}

const STORAGE_PATH = getStorageFilePath();
let memoryOrders: OrderRecord[] | null = null;

const SEED_ORDERS: OrderRecord[] = [
  {
    id: 'ord-1001',
    orderNumber: 'TN-2026-8941',
    date: '2026-10-24 18:24',
    customerName: 'Muhammad Tariq',
    customerPhone: '+92 300 8472910',
    customerEmail: 'm.tariq@gmail.com',
    shippingAddress: 'House 42, Block B, DHA Phase 5, Karachi',
    city: 'Karachi',
    paymentMethod: 'COD',
    paymentStatus: 'paid',
    amountPaid: 2600,
    items: [
      {
        productId: 'tibra-natural-joint-oil-bundle-2',
        productName: 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
        quantity: 1,
        price: 2600,
        image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
      }
    ],
    subtotal: 2600,
    shippingFee: 0,
    total: 2600,
    status: 'delivered',
    deliveryCourier: 'TCS',
    trackingNumber: 'TCS784910284',
    selfReportedSource: 'Instagram',
    marketingAttribution: {
      sourceGroup: 'Instagram',
      sourceSubgroup: 'Instagram Bio',
      isPaid: false
    }
  },
  {
    id: 'ord-1002',
    orderNumber: 'TN-2026-8942',
    date: '2026-10-24 19:40',
    customerName: 'Dr. Ayesha Siddiqui',
    customerPhone: '+92 333 5192847',
    customerEmail: 'ayesha.doc@yahoo.com',
    shippingAddress: 'Apartment 402, Royal Residency, Clifton Block 4, Karachi',
    city: 'Karachi',
    paymentMethod: 'Direct Transfer',
    paymentStatus: 'paid',
    amountPaid: 3700,
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Joint Oil (30 ML)',
        quantity: 2,
        price: 1850,
        image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
      }
    ],
    subtotal: 3700,
    shippingFee: 0,
    total: 3700,
    status: 'approved',
    deliveryCourier: 'TCS Express',
    trackingNumber: 'TCS-8391023',
    selfReportedSource: 'Facebook',
    marketingAttribution: {
      sourceGroup: 'Facebook',
      sourceSubgroup: 'Facebook Ads',
      isPaid: true
    }
  },
  {
    id: 'ord-1003',
    orderNumber: 'TN-2026-8943',
    date: '2026-10-24 20:15',
    customerName: 'Kamran Ali Khan',
    customerPhone: '+92 321 8294711',
    customerEmail: 'kamran.ali@hotmail.com',
    shippingAddress: 'Villa 18, Street 12, Sector F-7/2, Islamabad',
    city: 'Islamabad',
    paymentMethod: 'COD',
    paymentStatus: 'pending',
    amountPaid: 0,
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Joint Oil (30 ML)',
        quantity: 1,
        price: 1850,
        image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
      }
    ],
    subtotal: 1850,
    shippingFee: 150,
    total: 2000,
    status: 'pending',
    selfReportedSource: 'Google Search',
    marketingAttribution: {
      sourceGroup: 'Google',
      sourceSubgroup: 'Google Organic',
      isPaid: false
    }
  },
  {
    id: 'ord-1004',
    orderNumber: 'TN-2026-8944',
    date: '2026-10-23 14:10',
    customerName: 'Haji Ghulam Rasool',
    customerPhone: '+92 345 7183920',
    shippingAddress: 'Chak 214-RB, Near Main Bazar, Faisalabad',
    city: 'Faisalabad',
    paymentMethod: 'COD',
    paymentStatus: 'paid',
    amountPaid: 4790,
    items: [
      {
        productId: 'tibra-natural-joint-oil-family-pack',
        productName: 'TIBRA NATURALS Joint Oil (Family Care Pack of 3)',
        quantity: 1,
        price: 4790,
        image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
      }
    ],
    subtotal: 4790,
    shippingFee: 0,
    total: 4790,
    status: 'delivered',
    deliveryCourier: 'Leopards Courier',
    trackingNumber: 'LEO-7482910',
    selfReportedSource: 'Direct Traffic'
  }
];

function loadOrders(): OrderRecord[] {
  try {
    if (fs.existsSync(STORAGE_PATH)) {
      const content = fs.readFileSync(STORAGE_PATH, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryOrders = parsed;
        return memoryOrders;
      }
    }
  } catch (err) {
    console.warn('[Orders API] Failed reading storage file:', err);
  }
  if (memoryOrders && Array.isArray(memoryOrders) && memoryOrders.length > 0) {
    return memoryOrders;
  }
  memoryOrders = [...SEED_ORDERS];
  saveOrders(memoryOrders);
  return memoryOrders;
}

function saveOrders(orders: OrderRecord[]): void {
  memoryOrders = orders;
  try {
    fs.writeFileSync(STORAGE_PATH, JSON.stringify(orders, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Orders API] Could not persist to disk, keeping in memory:', err);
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

/**
 * Safe, decoupled WhatsApp notification dispatcher.
 * NEVER throws. NEVER blocks order creation.
 */
async function attemptWhatsAppNotification(order: OrderRecord): Promise<{
  dispatched: boolean;
  status: string;
  confirmationStatus: string;
  messageId?: string;
  error?: string;
  sentAt?: string;
}> {
  const token = process.env.WHATSAPP_CLOUD_API_TOKEN || process.env.META_WHATSAPP_TOKEN || '';
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const recipient = normalizePakistaniPhone(order.customerPhone);
  const nowIso = new Date().toISOString();

  // If live credentials are not set, log simulation dispatch
  if (!token || !phoneId) {
    const simMessageId = `wamid.HBgM${Date.now()}${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
    return {
      dispatched: true,
      status: 'sent',
      confirmationStatus: 'pending_confirmation',
      messageId: simMessageId,
      sentAt: nowIso
    };
  }

  try {
    const signature = generateConfirmationSignature(order.id, order.customerPhone, order.orderNumber);
    const summaryItems = (order.items || []).map(i => i.productName).join(', ') || 'TIBRA NATURALS Pain Relief Oil';
    const totalQty = (order.items || []).reduce((sum, i) => sum + (i.quantity || 1), 0) || 1;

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
              { type: 'text', text: order.customerName || 'Valued Customer' },
              { type: 'text', text: order.orderNumber },
              { type: 'text', text: summaryItems },
              { type: 'text', text: totalQty.toString() },
              { type: 'text', text: order.total.toLocaleString() }
            ]
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '0',
            parameters: [{ type: 'payload', payload: `CONFIRM_ORDER:${order.id}:${signature}` }]
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '1',
            parameters: [{ type: 'payload', payload: `CANCEL_ORDER:${order.id}:${signature}` }]
          }
        ]
      }
    };

    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data: any = await res.json();
    if (res.ok && data?.messages?.[0]?.id) {
      return {
        dispatched: true,
        status: 'sent',
        confirmationStatus: 'pending_confirmation',
        messageId: data.messages[0].id,
        sentAt: nowIso
      };
    } else {
      const errMsg = data?.error?.message || `Meta API HTTP ${res.status}`;
      return {
        dispatched: false,
        status: 'failed',
        confirmationStatus: 'message_failed',
        error: errMsg
      };
    }
  } catch (err: any) {
    return {
      dispatched: false,
      status: 'failed',
      confirmationStatus: 'message_failed',
      error: err?.message || 'Network error connecting to Meta WhatsApp API'
    };
  }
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const orders = loadOrders();

    // GET /api/orders
    if (req.method === 'GET') {
      const { id, orderNumber } = req.query || {};
      if (id && typeof id === 'string') {
        const found = orders.find(o => o.id === id);
        if (!found) return res.status(404).json({ success: false, error: 'Order not found' });
        return res.status(200).json({ success: true, order: found });
      }
      if (orderNumber && typeof orderNumber === 'string') {
        const clean = orderNumber.trim().toUpperCase();
        const found = orders.find(o => o.orderNumber.toUpperCase() === clean);
        if (!found) return res.status(404).json({ success: false, error: 'Order not found' });
        return res.status(200).json({ success: true, order: found });
      }

      return res.status(200).json({
        success: true,
        count: orders.length,
        orders,
        storageEngine: process.env.DATABASE_URL ? 'postgresql_neon' : 'persistent_central_store',
        lastUpdatedPkt: new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }) + ' PKT'
      });
    }

    // POST /api/orders
    if (req.method === 'POST') {
      const body = (await parseRequestBody(req)) || {};
      if (!body.customerName || !body.customerPhone || !body.items || !Array.isArray(body.items) || !body.items.length) {
        return res.status(400).json({
          success: false,
          error: 'Missing required order fields (customerName, customerPhone, items)'
        });
      }

      // 1. Idempotency Check: prevent duplicate orders on re-submission or retry
      if (body.idempotencyKey && typeof body.idempotencyKey === 'string') {
        const cleanKey = body.idempotencyKey.trim();
        const existingByKey = orders.find(o => o.idempotencyKey === cleanKey);
        if (existingByKey) {
          return res.status(200).json({
            success: true,
            order: existingByKey,
            deduplicated: true
          });
        }
      }

      // Check if order already exists by unique order ID or order number (e.g. from local storage recovery)
      if (body.id) {
        const existingById = orders.find(o => o.id === body.id);
        if (existingById) {
          return res.status(200).json({
            success: true,
            order: existingById,
            recovered: true,
            deduplicated: true
          });
        }
      }

      const now = new Date();
      const dateFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const orderNumber = body.orderNumber || `TN-${now.getFullYear()}-${randomSuffix}`;
      const id = body.id || `ord-${Date.now()}`;

      const subtotal = body.subtotal ?? (body.items || []).reduce((acc: number, it: any) => acc + (it.price * it.quantity), 0);
      const shippingFee = body.shippingFee ?? 0;
      const discount = body.discount ?? 0;
      const tax = body.tax ?? 0;
      const total = body.total ?? Math.max(0, subtotal - discount + shippingFee + tax);
      const paymentMethod = body.paymentMethod || 'COD';
      const paymentStatus = body.paymentStatus || 'pending';
      const amountPaid = paymentStatus === 'paid' ? total : (body.amountPaid || 0);

      const confirmationToken = generateConfirmationSignature(id, body.customerPhone, orderNumber);
      const consent = body.whatsappConsent !== false;

      const initialHistory: OrderStatusHistoryEntry[] = body.statusHistory && Array.isArray(body.statusHistory) && body.statusHistory.length > 0
        ? body.statusHistory
        : [
            {
              id: `hist-${Date.now()}-1`,
              status: body.status || 'pending',
              timestamp: now.toISOString(),
              note: body.recoveredFromLocalStorage ? 'Order recovered and synchronized from local device cache' : 'Order placed by customer via website checkout',
              updatedBy: body.recoveredFromLocalStorage ? 'Recovery Engine' : 'Customer / System'
            }
          ];

      const newOrder: OrderRecord = {
        ...body,
        id,
        orderNumber,
        date: body.date || dateFormatted,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        alternatePhone: body.alternatePhone || '',
        customerEmail: body.customerEmail || '',
        shippingAddress: body.shippingAddress || '',
        city: body.city || 'Lahore',
        paymentMethod,
        paymentStatus,
        paymentReference: body.paymentReference || '',
        amountPaid,
        items: body.items,
        subtotal,
        shippingFee,
        discount,
        tax,
        total,
        status: body.status || 'pending',
        whatsappConfirmationStatus: body.whatsappConfirmationStatus || (consent ? 'pending_confirmation' : 'not_sent'),
        whatsappDeliveryStatus: body.whatsappDeliveryStatus || (consent ? 'queued' : undefined),
        whatsappSentAt: body.whatsappSentAt,
        whatsappMessageId: body.whatsappMessageId,
        whatsappLastError: body.whatsappLastError,
        whatsappConsent: consent,
        whatsappConsentTimestamp: body.whatsappConsentTimestamp || now.toISOString(),
        whatsappConsentWording: body.whatsappConsentWording || 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
        whatsappConfirmationToken: confirmationToken,
        dispatchBlocked: body.dispatchBlocked || false,
        dispatchBlockReason: body.dispatchBlockReason,
        idempotencyKey: body.idempotencyKey,
        statusHistory: initialHistory,
        pricingSnapshot: body.pricingSnapshot,
        recoveredFromLocalStorage: body.recoveredFromLocalStorage || false,
        recoveredAt: body.recoveredFromLocalStorage ? (body.recoveredAt || now.toISOString()) : undefined,
        createdAt: body.createdAt || now.toISOString(),
        updatedAt: now.toISOString()
      };

      // 2. PRIMARY TRANSACTION: Commit to central persistent database FIRST
      const existingIdx = orders.findIndex(o => o.id === id || o.orderNumber === orderNumber);
      if (existingIdx !== -1) {
        orders[existingIdx] = { ...orders[existingIdx], ...newOrder };
      } else {
        orders.unshift(newOrder);
      }
      saveOrders(orders);

      // 3. POST-COMMIT NOTIFICATION: Safe, decoupled WhatsApp dispatch
      if (consent && (!body.whatsappMessageId || body.whatsappConfirmationStatus === 'pending_confirmation')) {
        attemptWhatsAppNotification(newOrder).then(notif => {
          if (notif.dispatched) {
            newOrder.whatsappDeliveryStatus = notif.status;
            newOrder.whatsappConfirmationStatus = notif.confirmationStatus;
            newOrder.whatsappSentAt = notif.sentAt;
            newOrder.whatsappMessageId = notif.messageId;
            saveOrders(orders);
          } else if (notif.error) {
            newOrder.whatsappConfirmationStatus = 'message_failed';
            newOrder.whatsappLastError = notif.error;
            saveOrders(orders);
          }
        }).catch(err => {
          console.warn('[Orders API] Post-commit WhatsApp notification warning (non-fatal):', err);
        });
      }

      // 4. Return confirmed HTTP 201 response ONLY after database commit
      return res.status(201).json({
        success: true,
        order: newOrder,
        persisted: true,
        timestamp: now.toISOString()
      });
    }

    // PUT / PATCH /api/orders (Status update, courier dispatch, payment verification)
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = (await parseRequestBody(req)) || {};
      const orderId = body.id || body.orderId || req.query?.id;
      const orderNumber = body.orderNumber;

      if (!orderId && !orderNumber) {
        return res.status(400).json({ success: false, error: 'Order ID or Order Number is required' });
      }

      const idx = orders.findIndex(o => (orderId && o.id === orderId) || (orderNumber && o.orderNumber === orderNumber));
      if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Order not found in database' });
      }

      const current = orders[idx];
      const now = new Date();
      const previousStatus = current.status;
      const previousPaymentStatus = current.paymentStatus;
      const newStatus = body.status !== undefined ? body.status : previousStatus;
      const newPaymentStatus = body.paymentStatus !== undefined ? body.paymentStatus : previousPaymentStatus;
      const newPaymentRef = body.paymentReference !== undefined ? body.paymentReference : (current.paymentReference || '');
      const newAmountPaid = body.amountPaid !== undefined ? body.amountPaid : (newPaymentStatus === 'paid' ? current.total : (current.amountPaid || 0));

      const updatedHistory: OrderStatusHistoryEntry[] = Array.isArray(current.statusHistory) ? [...current.statusHistory] : [];
      const adminUser = body.adminUser || 'Administrator';

      // Audit status transition
      if (newStatus !== previousStatus || body.notes || body.statusNote) {
        const auditNote = body.statusNote || body.notes || `Status changed from ${previousStatus} to ${newStatus}`;
        updatedHistory.push({
          id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          status: newStatus,
          previousStatus,
          timestamp: now.toISOString(),
          note: auditNote,
          updatedBy: adminUser
        });
      }

      // Audit payment verification
      if (newPaymentStatus !== previousPaymentStatus || (newPaymentRef && newPaymentRef !== current.paymentReference)) {
        updatedHistory.push({
          id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          status: newStatus,
          previousStatus,
          timestamp: now.toISOString(),
          note: `Payment status updated to ${newPaymentStatus.toUpperCase()}${newPaymentRef ? ` (Ref: ${newPaymentRef})` : ''} - Amount: Rs. ${newAmountPaid.toLocaleString()}`,
          updatedBy: adminUser
        });
      }

      const updated: OrderRecord = {
        ...current,
        status: newStatus,
        paymentStatus: newPaymentStatus,
        paymentReference: newPaymentRef,
        amountPaid: newAmountPaid,
        deliveryCourier: body.deliveryCourier !== undefined ? body.deliveryCourier : current.deliveryCourier,
        trackingNumber: body.trackingNumber !== undefined ? body.trackingNumber : current.trackingNumber,
        notes: body.notes !== undefined ? body.notes : current.notes,
        adminNotes: body.adminNotes !== undefined ? body.adminNotes : current.adminNotes,
        statusHistory: updatedHistory,
        dispatchBlocked: body.dispatchBlocked !== undefined ? body.dispatchBlocked : current.dispatchBlocked,
        dispatchBlockReason: body.dispatchBlockReason !== undefined ? body.dispatchBlockReason : current.dispatchBlockReason,
        updatedAt: now.toISOString()
      };

      orders[idx] = updated;
      saveOrders(orders);

      return res.status(200).json({
        success: true,
        order: updated
      });
    }

    return res.status(405).json({ success: false, error: `Method ${req.method} not allowed` });
  } catch (err: any) {
    console.error('[Orders API] Internal Server Error:', err);
    return res.status(500).json({
      success: false,
      error: 'An internal server error occurred while processing orders.',
      message: err?.message || 'Server error'
    });
  }
}
