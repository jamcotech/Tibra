import fs from 'fs';
import path from 'path';
import { sendWhatsAppConfirmationMessage, generateConfirmationSignature } from './_lib/whatsapp';

// Self-contained types for Vercel Serverless
interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  image?: string;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  date: string;
  customerName: string;
  customerPhone: string;
  alternatePhone?: string;
  customerEmail?: string;
  shippingAddress: string;
  city: string;
  paymentMethod: string;
  paymentStatus: string;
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
  statusHistory?: any[];
  pricingSnapshot?: any;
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
    date: '2026-10-25 11:15',
    customerName: 'Dr. Asim Qureshi',
    customerPhone: '+92 321 4598213',
    customerEmail: 'asim.qureshi@punjab.gov.pk',
    shippingAddress: 'Apartment 4B, Gulberg Heights, Main Boulevard, Gulberg III, Lahore',
    city: 'Lahore',
    paymentMethod: 'COD',
    paymentStatus: 'paid',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Joint Oil (30 ML)',
        quantity: 1,
        price: 1500,
        image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
      }
    ],
    subtotal: 1500,
    shippingFee: 200,
    total: 1700,
    status: 'delivered',
    deliveryCourier: 'PostEx',
    trackingNumber: 'PEX982140518',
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
    date: '2026-10-25 15:40',
    customerName: 'Fatima Zahra',
    customerPhone: '+92 333 5192847',
    customerEmail: 'fatima.zahra@hotmail.com',
    shippingAddress: 'House 19, Street 4, Sector F-8/2, Islamabad',
    city: 'Islamabad',
    paymentMethod: 'COD',
    paymentStatus: 'pending',
    items: [
      {
        productId: 'tibra-natural-joint-oil-family-pack',
        productName: 'TIBRA NATURALS Joint Oil (Family Care Pack of 3)',
        quantity: 1,
        price: 3600,
        image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
      }
    ],
    subtotal: 3600,
    shippingFee: 0,
    total: 3600,
    status: 'approved',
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
    date: '2026-10-26 09:30',
    customerName: 'Bilal Ahmed',
    customerPhone: '+92 345 6789012',
    shippingAddress: 'Office 7, 2nd Floor, ChenOne Tower, Faisalabad',
    city: 'Faisalabad',
    paymentMethod: 'COD',
    paymentStatus: 'pending',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Joint Oil (30 ML)',
        quantity: 1,
        price: 1500,
        image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
      }
    ],
    subtotal: 1500,
    shippingFee: 200,
    total: 1700,
    status: 'pending',
    selfReportedSource: 'Friend / Family'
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
  if (memoryOrders && Array.isArray(memoryOrders)) {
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
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const orders = loadOrders();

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
        orders
      });
    }

    if (req.method === 'POST') {
      const body = (await parseRequestBody(req)) || {};
      if (!body.customerName || !body.customerPhone || !body.items || !body.items.length) {
        return res.status(400).json({
          success: false,
          error: 'Missing required order fields (customerName, customerPhone, items)'
        });
      }

      // Check idempotency key to prevent accidental duplicate orders on re-submission/network retry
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

      const confirmationToken = generateConfirmationSignature(id, body.customerPhone, orderNumber);
      const consent = body.whatsappConsent !== false; // Default true if opted in at checkout

      const newOrder: OrderRecord = {
        ...body,
        id,
        orderNumber,
        date: body.date || dateFormatted,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerEmail: body.customerEmail || '',
        shippingAddress: body.shippingAddress || '',
        city: body.city || 'Lahore',
        paymentMethod: body.paymentMethod || 'COD',
        paymentStatus: body.paymentStatus || 'pending',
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
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
      };

      // If consent was granted and message not yet sent via live Meta API, trigger dispatch
      if (consent && (!body.whatsappMessageId || body.whatsappConfirmationStatus === 'pending_confirmation')) {
        try {
          const sendResult = await sendWhatsAppConfirmationMessage(newOrder as any);
          newOrder.whatsappDeliveryStatus = sendResult.status;
          newOrder.whatsappConfirmationStatus = sendResult.confirmationStatus;
          newOrder.whatsappSentAt = sendResult.sentAt;
          newOrder.whatsappMessageId = sendResult.messageId || newOrder.whatsappMessageId;
          if (sendResult.error) {
            newOrder.whatsappLastError = sendResult.error;
          }
        } catch (err: any) {
          console.warn('[Orders API] Automatic WhatsApp confirmation send error:', err);
          newOrder.whatsappConfirmationStatus = 'message_failed';
          newOrder.whatsappLastError = err?.message || 'Send error';
        }
      }

      // Check if order already exists by id or orderNumber
      const existingIdx = orders.findIndex(o => o.id === id || o.orderNumber === orderNumber);
      if (existingIdx !== -1) {
        orders[existingIdx] = { ...orders[existingIdx], ...newOrder };
      } else {
        orders.unshift(newOrder);
      }

      saveOrders(orders);
      return res.status(201).json({ success: true, order: newOrder });
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = (await parseRequestBody(req)) || {};
      const id = body.id || req.query?.id;
      if (!id || typeof id !== 'string') {
        return res.status(400).json({ success: false, error: 'Order ID is required' });
      }

      const idx = orders.findIndex(o => o.id === id);
      if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Order not found' });
      }

      orders[idx] = {
        ...orders[idx],
        ...body,
        updatedAt: new Date().toISOString()
      };

      saveOrders(orders);
      return res.status(200).json({ success: true, order: orders[idx] });
    }

    if (req.method === 'DELETE') {
      const id = (req.query?.id || req.body?.id) as string;
      if (!id) return res.status(400).json({ success: false, error: 'Order ID required' });
      const filtered = orders.filter(o => o.id !== id);
      saveOrders(filtered);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('[API /api/orders error]:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Server error' });
  }
}
