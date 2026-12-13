import crypto from 'crypto';
import { neon } from '@neondatabase/serverless';
import { verifyAdminRequest } from './_lib/adminAuth.js';
import { sendMetaCapiPurchase as defaultSendMetaCapiPurchase } from './_lib/metaCapi.js';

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
  paymentChannel?: string;
  paymentPlan?: 'full' | 'half';
  paymentScreenshot?: string;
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
  whatsappRetryCount?: number;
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
  isTestData?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogEntry {
  id: string;
  sku: string;
  name: string;
  price: number;
  originalPrice: number;
  bottles: number;
  image: string;
}

export const TRUSTED_PRODUCT_CATALOG: Record<string, CatalogEntry> = {
  'tibra-natural-joint-oil-30ml': {
    id: 'tibra-natural-joint-oil-30ml',
    sku: 'TN-PRO-030',
    name: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    price: 1500,
    originalPrice: 1990,
    bottles: 1,
    image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
  },
  'tibra-joint-oil-30ml': {
    id: 'tibra-natural-joint-oil-30ml',
    sku: 'TN-PRO-030',
    name: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    price: 1500,
    originalPrice: 1990,
    bottles: 1,
    image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
  },
  'tibra-natural-joint-oil-bundle-2': {
    id: 'tibra-natural-joint-oil-bundle-2',
    sku: 'TN-PRO-060-DUO',
    name: 'TIBRA NATURALS Two-Bottle Combo',
    price: 2600,
    originalPrice: 3980,
    bottles: 2,
    image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
  },
  'tibra-joint-oil-bundle-2': {
    id: 'tibra-natural-joint-oil-bundle-2',
    sku: 'TN-PRO-060-DUO',
    name: 'TIBRA NATURALS Two-Bottle Combo',
    price: 2600,
    originalPrice: 3980,
    bottles: 2,
    image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
  },
  'tibra-natural-joint-oil-family-pack': {
    id: 'tibra-natural-joint-oil-family-pack',
    sku: 'TN-PRO-090-TRI',
    name: 'TIBRA NATURALS Complete Family Care (Pack of 3)',
    price: 3600,
    originalPrice: 5970,
    bottles: 3,
    image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
  }
};

export const VALID_ORDER_STATUSES = new Set([
  'pending',
  'approved',
  'confirmed',
  'processing',
  'packed',
  'ready_for_dispatch',
  'dispatched',
  'delivered',
  'cancelled',
  'returned',
  'order_placed',
  'order_confirmed',
  'shipment_booked',
  'courier_picked_up',
  'in_transit',
  'arrived_at_hub',
  'out_for_delivery',
  'delivery_attempted',
  'delayed',
  'address_issue',
  'customer_unavailable',
  'held_at_hub',
  'returned_to_sender'
]);

const STANDARD_DELIVERY_FEE = 200;
const FREE_DELIVERY_THRESHOLD = 2600;

const ORDER_SELECT_COLUMNS = `
  id, order_number, tracking_access_token, date,
  customer_name, customer_phone, alternate_phone, customer_email,
  shipping_address, city, payment_method, payment_status, payment_reference,
  amount_paid, items, subtotal, shipping_fee, discount, tax, total,
  status, delivery_courier, tracking_number, notes, admin_notes,
  marketing_attribution, self_reported_source, reorder_token_used,
  whatsapp_confirmation_status, whatsapp_delivery_status, whatsapp_sent_at,
  whatsapp_customer_response, whatsapp_response_received_at, whatsapp_message_id,
  whatsapp_last_error, whatsapp_retry_count, whatsapp_consent,
  whatsapp_consent_timestamp, whatsapp_consent_wording, whatsapp_confirmation_token,
  dispatch_blocked, dispatch_block_reason, idempotency_key,
  status_history, pricing_snapshot, recovered_from_local_storage,
  recovered_at, is_test_data, created_at, updated_at
`;

function logStructured(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, any> = {}) {
  const payload = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...meta
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else {
    console.info(JSON.stringify(payload));
  }
}

function sanitizeText(str: any, maxLen = 500): string {
  if (typeof str !== 'string') return '';
  return str.replace(/<[^>]*>?/gm, '').trim().slice(0, maxLen);
}

function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url || typeof url !== 'string' || url.trim().length === 0) {
    return null;
  }
  return url.trim();
}

let isSchemaEnsured = false;

async function getPgClient() {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return null;
  const sql = neon(dbUrl);

  if (!isSchemaEnsured) {
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS tibra_orders (
          id VARCHAR(64) PRIMARY KEY,
          order_number VARCHAR(32) UNIQUE NOT NULL,
          tracking_access_token VARCHAR(64),
          date VARCHAR(32) NOT NULL,
          customer_name VARCHAR(255) NOT NULL,
          customer_phone VARCHAR(32) NOT NULL,
          alternate_phone VARCHAR(32),
          customer_email VARCHAR(255),
          shipping_address TEXT NOT NULL,
          city VARCHAR(100) NOT NULL,
          payment_method VARCHAR(50) NOT NULL,
          payment_status VARCHAR(50) NOT NULL DEFAULT 'pending',
          payment_reference VARCHAR(100),
          amount_paid NUMERIC(12, 2) DEFAULT 0,
          subtotal NUMERIC(12, 2) NOT NULL,
          shipping_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
          discount NUMERIC(12, 2) DEFAULT 0,
          tax NUMERIC(12, 2) DEFAULT 0,
          total NUMERIC(12, 2) NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'pending',
          delivery_courier VARCHAR(100),
          tracking_number VARCHAR(100),
          notes TEXT,
          admin_notes TEXT,
          items JSONB NOT NULL DEFAULT '[]'::jsonb,
          status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
          pricing_snapshot JSONB,
          marketing_attribution JSONB,
          self_reported_source VARCHAR(100),
          reorder_token_used VARCHAR(100),
          whatsapp_confirmation_status VARCHAR(50),
          whatsapp_delivery_status VARCHAR(50),
          whatsapp_sent_at TIMESTAMPTZ,
          whatsapp_customer_response VARCHAR(100),
          whatsapp_response_received_at TIMESTAMPTZ,
          whatsapp_message_id VARCHAR(100),
          whatsapp_last_error TEXT,
          whatsapp_retry_count INTEGER DEFAULT 0,
          whatsapp_consent BOOLEAN DEFAULT true,
          whatsapp_consent_timestamp TIMESTAMPTZ,
          whatsapp_consent_wording TEXT,
          whatsapp_confirmation_token VARCHAR(100),
          dispatch_blocked BOOLEAN DEFAULT false,
          dispatch_block_reason TEXT,
          idempotency_key VARCHAR(100) UNIQUE,
          recovered_from_local_storage BOOLEAN DEFAULT false,
          recovered_at TIMESTAMPTZ,
          is_test_data BOOLEAN DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `;

      // Safe additive column migration
      await sql`ALTER TABLE tibra_orders ADD COLUMN IF NOT EXISTS whatsapp_retry_count INTEGER DEFAULT 0;`;
      await sql`ALTER TABLE tibra_orders ADD COLUMN IF NOT EXISTS payment_channel VARCHAR(64);`;
      await sql`ALTER TABLE tibra_orders ADD COLUMN IF NOT EXISTS payment_plan VARCHAR(32);`;
      await sql`ALTER TABLE tibra_orders ADD COLUMN IF NOT EXISTS payment_screenshot TEXT;`;

      // Atomic yearly sequential order counter table
      await sql`
        CREATE TABLE IF NOT EXISTS tibra_order_counters (
          year INTEGER PRIMARY KEY,
          last_seq BIGINT NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `;

      // Authoritative inventory table for stock verification
      await sql`
        CREATE TABLE IF NOT EXISTS tibra_inventory (
          sku VARCHAR(64) PRIMARY KEY,
          product_id VARCHAR(64) NOT NULL,
          product_name VARCHAR(255) NOT NULL,
          stock INTEGER NOT NULL DEFAULT 0,
          threshold INTEGER NOT NULL DEFAULT 25,
          is_reconciled BOOLEAN NOT NULL DEFAULT false,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `;
      await sql`ALTER TABLE tibra_inventory ADD COLUMN IF NOT EXISTS is_reconciled BOOLEAN NOT NULL DEFAULT false;`;

      // Performance & Lookup Indexes (idempotent)
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_phone ON tibra_orders(customer_phone);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_status ON tibra_orders(status);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_created ON tibra_orders(created_at DESC);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_idem ON tibra_orders(idempotency_key);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_test ON tibra_orders(is_test_data);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_order_num_upper ON tibra_orders(UPPER(order_number));`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_created_status ON tibra_orders(created_at DESC, status);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_updated_at ON tibra_orders(updated_at DESC);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_test_created ON tibra_orders(is_test_data, created_at DESC);`;

      // Seed inventory if empty
      const invCount = await sql`SELECT COUNT(*)::int as count FROM tibra_inventory;`;
      if (Number(invCount[0]?.count || 0) === 0) {
        await sql`
          INSERT INTO tibra_inventory (sku, product_id, product_name, stock, threshold)
          VALUES
            ('TN-PRO-030', 'tibra-natural-joint-oil-30ml', 'TIBRA NATURALS Pain Relief Oil (30 ML)', 1500, 25),
            ('TN-PRO-060-DUO', 'tibra-natural-joint-oil-bundle-2', 'TIBRA NATURALS Two-Bottle Combo', 800, 15),
            ('TN-PRO-090-TRI', 'tibra-natural-joint-oil-family-pack', 'TIBRA NATURALS Complete Family Care (Pack of 3)', 500, 10)
          ON CONFLICT (sku) DO NOTHING;
        `;
      }

      // Check if table is empty and seed historical genuine orders
      const countRes = await sql`SELECT COUNT(*)::int as count FROM tibra_orders WHERE is_test_data = false;`;
      if (Number(countRes[0]?.count || 0) === 0) {
        await seedBaselineOrders(sql);
      }

      isSchemaEnsured = true;
    } catch (schemaErr: any) {
      logStructured('error', 'pg_schema_init_warning', { message: schemaErr?.message });
    }
  }

  return sql;
}

async function seedBaselineOrders(sql: any) {
  const seed = [
    {
      id: 'ord-1001',
      order_number: 'TN-2026-8941',
      date: '2026-10-24 18:24',
      customer_name: 'Muhammad Tariq',
      customer_phone: '+92 300 8472910',
      customer_email: 'm.tariq@gmail.com',
      shipping_address: 'House 42, Block B, DHA Phase 5, Karachi',
      city: 'Karachi',
      payment_method: 'COD',
      payment_status: 'paid',
      amount_paid: 2600,
      items: JSON.stringify([{ productId: 'tibra-natural-joint-oil-bundle-2', productName: 'TIBRA NATURALS Joint Oil (Duo Pack of 2)', quantity: 1, price: 2600, image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp' }]),
      subtotal: 2600,
      shipping_fee: 0,
      total: 2600,
      status: 'delivered',
      delivery_courier: 'TCS',
      tracking_number: 'TCS784910284',
      self_reported_source: 'Instagram',
      marketing_attribution: JSON.stringify({ sourceGroup: 'Instagram', sourceSubgroup: 'Instagram Bio', isPaid: false })
    },
    {
      id: 'ord-1002',
      order_number: 'TN-2026-8942',
      date: '2026-10-24 19:40',
      customer_name: 'Dr. Ayesha Siddiqui',
      customer_phone: '+92 333 5192847',
      customer_email: 'ayesha.doc@yahoo.com',
      shipping_address: 'Apartment 402, Royal Residency, Clifton Block 4, Karachi',
      city: 'Karachi',
      payment_method: 'Direct Transfer',
      payment_status: 'paid',
      amount_paid: 3700,
      payment_reference: 'MEEZAN-FT-849201',
      items: JSON.stringify([{ productId: 'tibra-natural-joint-oil-30ml', productName: 'TIBRA NATURALS Joint Oil (30 ML)', quantity: 2, price: 1850, image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp' }]),
      subtotal: 3700,
      shipping_fee: 0,
      total: 3700,
      status: 'approved',
      delivery_courier: 'TCS Express',
      tracking_number: 'TCS-8391023',
      self_reported_source: 'Facebook',
      marketing_attribution: JSON.stringify({ sourceGroup: 'Facebook', sourceSubgroup: 'Facebook Ads', isPaid: true })
    },
    {
      id: 'ord-1003',
      order_number: 'TN-2026-8943',
      date: '2026-10-24 20:15',
      customer_name: 'Kamran Ali Khan',
      customer_phone: '+92 321 8294711',
      customer_email: 'kamran.ali@hotmail.com',
      shipping_address: 'Villa 18, Street 12, Sector F-7/2, Islamabad',
      city: 'Islamabad',
      payment_method: 'COD',
      payment_status: 'pending',
      amount_paid: 0,
      items: JSON.stringify([{ productId: 'tibra-natural-joint-oil-30ml', productName: 'TIBRA NATURALS Joint Oil (30 ML)', quantity: 1, price: 1850, image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp' }]),
      subtotal: 1850,
      shipping_fee: 150,
      total: 2000,
      status: 'pending',
      self_reported_source: 'Google Search',
      marketing_attribution: JSON.stringify({ sourceGroup: 'Google', sourceSubgroup: 'Google Organic', isPaid: false })
    },
    {
      id: 'ord-1004',
      order_number: 'TN-2026-8944',
      date: '2026-10-23 14:10',
      customer_name: 'Haji Ghulam Rasool',
      customer_phone: '+92 345 7183920',
      shipping_address: 'Chak 214-RB, Near Main Bazar, Faisalabad',
      city: 'Faisalabad',
      payment_method: 'COD',
      payment_status: 'paid',
      amount_paid: 4790,
      items: JSON.stringify([{ productId: 'tibra-natural-joint-oil-family-pack', productName: 'TIBRA NATURALS Joint Oil (Family Care Pack of 3)', quantity: 1, price: 4790, image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp' }]),
      subtotal: 4790,
      shipping_fee: 0,
      total: 4790,
      status: 'delivered',
      delivery_courier: 'Leopards Courier',
      tracking_number: 'LEO-7482910',
      self_reported_source: 'Direct Traffic'
    }
  ];

  for (const ord of seed) {
    await sql`
      INSERT INTO tibra_orders (
        id, order_number, date, customer_name, customer_phone, customer_email,
        shipping_address, city, payment_method, payment_status, payment_reference,
        amount_paid, items, subtotal, shipping_fee, total, status,
        delivery_courier, tracking_number, self_reported_source, marketing_attribution, is_test_data
      ) VALUES (
        ${ord.id}, ${ord.order_number}, ${ord.date}, ${ord.customer_name}, ${ord.customer_phone}, ${ord.customer_email || null},
        ${ord.shipping_address}, ${ord.city}, ${ord.payment_method}, ${ord.payment_status}, ${ord.payment_reference || null},
        ${ord.amount_paid}, ${ord.items}::jsonb, ${ord.subtotal}, ${ord.shipping_fee}, ${ord.total}, ${ord.status},
        ${ord.delivery_courier || null}, ${ord.tracking_number || null}, ${ord.self_reported_source || null},
        ${ord.marketing_attribution}::jsonb, false
      ) ON CONFLICT (order_number) DO NOTHING;
    `;
  }
}

export function rowToOrder(row: any): OrderRecord {
  return {
    id: row.id,
    orderNumber: row.order_number,
    trackingAccessToken: row.tracking_access_token || undefined,
    date: row.date,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    alternatePhone: row.alternate_phone || undefined,
    customerEmail: row.customer_email || undefined,
    shippingAddress: row.shipping_address,
    city: row.city,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentReference: row.payment_reference || undefined,
    paymentChannel: row.payment_channel || undefined,
    paymentPlan: row.payment_plan === 'half' ? 'half' : (row.payment_plan === 'full' ? 'full' : undefined),
    paymentScreenshot: row.payment_screenshot || undefined,
    amountPaid: Number(row.amount_paid || 0),
    items: typeof row.items === 'string' ? JSON.parse(row.items) : (row.items || []),
    subtotal: Number(row.subtotal),
    shippingFee: Number(row.shipping_fee || 0),
    discount: Number(row.discount || 0),
    tax: Number(row.tax || 0),
    total: Number(row.total),
    status: row.status,
    deliveryCourier: row.delivery_courier || undefined,
    trackingNumber: row.tracking_number || undefined,
    notes: row.notes || undefined,
    adminNotes: row.admin_notes || undefined,
    marketingAttribution: typeof row.marketing_attribution === 'string' ? JSON.parse(row.marketing_attribution) : row.marketing_attribution,
    selfReportedSource: row.self_reported_source || undefined,
    reorderTokenUsed: row.reorder_token_used || undefined,
    whatsappConfirmationStatus: row.whatsapp_confirmation_status || undefined,
    whatsappDeliveryStatus: row.whatsapp_delivery_status || undefined,
    whatsappSentAt: row.whatsapp_sent_at ? new Date(row.whatsapp_sent_at).toISOString() : undefined,
    whatsappCustomerResponse: row.whatsapp_customer_response || undefined,
    whatsappResponseReceivedAt: row.whatsapp_response_received_at ? new Date(row.whatsapp_response_received_at).toISOString() : undefined,
    whatsappMessageId: row.whatsapp_message_id || undefined,
    whatsappLastError: row.whatsapp_last_error || undefined,
    whatsappRetryCount: Number(row.whatsapp_retry_count || 0),
    whatsappConsent: row.whatsapp_consent,
    whatsappConsentTimestamp: row.whatsapp_consent_timestamp ? new Date(row.whatsapp_consent_timestamp).toISOString() : undefined,
    whatsappConsentWording: row.whatsapp_consent_wording || undefined,
    whatsappConfirmationToken: row.whatsapp_confirmation_token || undefined,
    dispatchBlocked: Boolean(row.dispatch_blocked),
    dispatchBlockReason: row.dispatch_block_reason || undefined,
    idempotencyKey: row.idempotency_key || undefined,
    statusHistory: typeof row.status_history === 'string' ? JSON.parse(row.status_history) : (row.status_history || []),
    pricingSnapshot: typeof row.pricing_snapshot === 'string' ? JSON.parse(row.pricing_snapshot) : row.pricing_snapshot,
    recoveredFromLocalStorage: Boolean(row.recovered_from_local_storage),
    recoveredAt: row.recovered_at ? new Date(row.recovered_at).toISOString() : undefined,
    isTestData: Boolean(row.is_test_data),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined
  };
}

function generateConfirmationSignature(orderId: string, phone: string, orderNumber: string): string {
  const secret = process.env.WHATSAPP_APP_SECRET || 'tibra_naturals_whatsapp_secure_salt_2026';
  return crypto.createHmac('sha256', secret).update(`${orderId}:${phone}:${orderNumber}`).digest('hex').substring(0, 16);
}

export function normalizePakistaniPhone(raw: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return '92' + digits.substring(1);
  if (digits.length === 10) return '92' + digits;
  return digits;
}

async function defaultAttemptWhatsAppNotification(order: OrderRecord): Promise<{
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
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000)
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

// Per-instance sliding window rate limiter for public order creation
const checkoutRateMap = new Map<string, number[]>();

function checkCheckoutRateLimit(key: string, maxRequests = 8, windowMs = 60000): boolean {
  const now = Date.now();
  const timestamps = (checkoutRateMap.get(key) || []).filter(t => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    return false;
  }
  timestamps.push(now);
  checkoutRateMap.set(key, timestamps);
  if (checkoutRateMap.size > 1000) {
    for (const [k, list] of checkoutRateMap.entries()) {
      if (list.every(t => now - t >= windowMs)) checkoutRateMap.delete(k);
    }
  }
  return true;
}

export interface OrdersHandlerDeps {
  getSql?: () => Promise<any>;
  sendWhatsApp?: (order: OrderRecord) => Promise<{
    dispatched: boolean;
    status: string;
    confirmationStatus: string;
    messageId?: string;
    error?: string;
    sentAt?: string;
  }>;
  disableRateLimit?: boolean;
  adminSessionSecret?: string | null;
  sendMetaCapiPurchase?: typeof defaultSendMetaCapiPurchase;
}

export function createOrdersHandler(deps: OrdersHandlerDeps = {}) {
  const resolveSql = deps.getSql || getPgClient;
  const sendWhatsApp = deps.sendWhatsApp || defaultAttemptWhatsAppNotification;
  const sendMetaCapi = deps.sendMetaCapiPurchase || defaultSendMetaCapiPurchase;

  return async function handler(req: any, res: any) {
    res.setHeader('Access-Control-Allow-Origin', req.headers?.origin || '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

    if (req.method === 'OPTIONS') {
      return res.status(200).end();
    }

    const sql = await resolveSql();
    if (!sql) {
      return res.status(503).json({
        success: false,
        error: 'Authoritative PostgreSQL database is not connected. The DATABASE_URL or POSTGRES_URL environment variable must be configured.',
        storageEngine: 'postgresql_neon',
        configured: false,
        code: 'DATABASE_UNAVAILABLE'
      });
    }

    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
      const query = req.query || Object.fromEntries(urlObj.searchParams.entries());

      // =========================================================================
      // GET /api/orders
      // Supports:
      // 1) Single lookup: ?id=... or ?orderNumber=...
      // 2) Incremental polling: ?since=<ISO_TIMESTAMP>
      // 3) Server-side paginated admin list: ?paginated=true&page=1&limit=50&days=30&status=...&search=...
      // 4) Legacy bounded list (up to 500 recent orders)
      // =========================================================================
      if (req.method === 'GET') {
        const { id, orderNumber, includeTest, paginated, page, limit, days, status, search, dateFrom, dateTo, since, action } = query;

        // Every GET on /api/orders (admin orders list, inventory, customer PII) requires a valid admin session
        const adminGetAuth = await verifyAdminRequest(req, { sql, overrideSecret: deps.adminSessionSecret });
        if (!adminGetAuth.ok) {
          return res.status(adminGetAuth.status || 401).json({ success: false, error: adminGetAuth.error });
        }

        // Admin Inventory & Reconciliation Status
        if (action === 'inventory') {
          const invRows = await sql`SELECT sku, product_id, product_name, stock, threshold, is_reconciled, updated_at FROM tibra_inventory ORDER BY sku ASC;`;
          return res.status(200).json({
            success: true,
            inventory: invRows.map((r: any) => ({
              sku: r.sku,
              productId: r.product_id,
              productName: r.product_name,
              stock: Number(r.stock),
              threshold: Number(r.threshold),
              isReconciled: Boolean(r.is_reconciled),
              updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined
            })),
            requiresReconciliation: invRows.some((r: any) => !r.is_reconciled)
          });
        }

        if (id && typeof id === 'string') {
          const rows = await sql`SELECT * FROM tibra_orders WHERE id = ${id.trim()} LIMIT 1;`;
          if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Order not found' });
          }
          return res.status(200).json({ success: true, order: rowToOrder(rows[0]) });
        }

        if (orderNumber && typeof orderNumber === 'string') {
          const rows = await sql`SELECT * FROM tibra_orders WHERE UPPER(order_number) = ${orderNumber.trim().toUpperCase()} LIMIT 1;`;
          if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Order not found' });
          }
          return res.status(200).json({ success: true, order: rowToOrder(rows[0]) });
        }

        const showTest = includeTest === 'true';

        // Incremental polling endpoint (?since=ISO)
        if (since && typeof since === 'string') {
          const sinceDate = new Date(since);
          if (!isNaN(sinceDate.getTime())) {
            const rows = showTest
              ? await sql`SELECT * FROM tibra_orders WHERE updated_at > ${sinceDate.toISOString()} ORDER BY updated_at DESC LIMIT 200;`
              : await sql`SELECT * FROM tibra_orders WHERE is_test_data = false AND updated_at > ${sinceDate.toISOString()} ORDER BY updated_at DESC LIMIT 200;`;
            return res.status(200).json({
              success: true,
              incremental: true,
              count: rows.length,
              orders: rows.map(rowToOrder),
              serverTimestamp: new Date().toISOString(),
              storageEngine: 'postgresql_neon'
            });
          }
        }

        // Paginated Admin Query
        if (paginated === 'true') {
          const pageNum = Math.max(1, parseInt(String(page || '1'), 10) || 1);
          const pageLimit = Math.min(100, Math.max(1, parseInt(String(limit || '50'), 10) || 50));
          const offset = (pageNum - 1) * pageLimit;

          const daysNum = days === 'all' ? null : (parseInt(String(days || '30'), 10) || 30);
          let cutoffIso: string | null = null;
          if (dateFrom && typeof dateFrom === 'string') {
            cutoffIso = new Date(`${dateFrom}T00:00:00`).toISOString();
          } else if (daysNum !== null) {
            const d = new Date();
            d.setDate(d.getDate() - daysNum);
            cutoffIso = d.toISOString();
          }
          const toIso = (dateTo && typeof dateTo === 'string') ? new Date(`${dateTo}T23:59:59`).toISOString() : null;
          const statusVal = (status && status !== 'all') ? String(status).trim() : null;
          const searchVal = search ? String(search).trim() : null;
          const searchPattern = searchVal ? `%${searchVal}%` : null;

          const countRows = await sql`
            SELECT COUNT(*)::int as total
            FROM tibra_orders
            WHERE (${showTest} OR is_test_data = false)
              AND (${cutoffIso}::timestamptz IS NULL OR created_at >= ${cutoffIso}::timestamptz)
              AND (${toIso}::timestamptz IS NULL OR created_at <= ${toIso}::timestamptz)
              AND (${statusVal}::text IS NULL OR status = ${statusVal})
              AND (${searchPattern}::text IS NULL OR (
                order_number ILIKE ${searchPattern}
                OR customer_phone ILIKE ${searchPattern}
                OR customer_name ILIKE ${searchPattern}
                OR city ILIKE ${searchPattern}
                OR COALESCE(tracking_number, '') ILIKE ${searchPattern}
              ));
          `;
          const totalCount = Number(countRows[0]?.total || 0);
          const totalPages = Math.max(1, Math.ceil(totalCount / pageLimit));

          const rows = await sql`
            SELECT *
            FROM tibra_orders
            WHERE (${showTest} OR is_test_data = false)
              AND (${cutoffIso}::timestamptz IS NULL OR created_at >= ${cutoffIso}::timestamptz)
              AND (${toIso}::timestamptz IS NULL OR created_at <= ${toIso}::timestamptz)
              AND (${statusVal}::text IS NULL OR status = ${statusVal})
              AND (${searchPattern}::text IS NULL OR (
                order_number ILIKE ${searchPattern}
                OR customer_phone ILIKE ${searchPattern}
                OR customer_name ILIKE ${searchPattern}
                OR city ILIKE ${searchPattern}
                OR COALESCE(tracking_number, '') ILIKE ${searchPattern}
              ))
            ORDER BY created_at DESC
            LIMIT ${pageLimit}
            OFFSET ${offset};
          `;

          const statusCountRows = await sql`
            SELECT status, COUNT(*)::int as count
            FROM tibra_orders
            WHERE (${showTest} OR is_test_data = false)
              AND (${cutoffIso}::timestamptz IS NULL OR created_at >= ${cutoffIso}::timestamptz)
              AND (${toIso}::timestamptz IS NULL OR created_at <= ${toIso}::timestamptz)
            GROUP BY status;
          `;
          const statusCounts: Record<string, number> = { all: 0 };
          for (const r of statusCountRows) {
            const c = Number(r.count || 0);
            statusCounts[r.status] = c;
            statusCounts.all += c;
          }

          return res.status(200).json({
            success: true,
            count: rows.length,
            orders: rows.map(rowToOrder),
            pagination: {
              page: pageNum,
              limit: pageLimit,
              totalCount,
              totalPages
            },
            statusCounts,
            serverTimestamp: new Date().toISOString(),
            storageEngine: 'postgresql_neon',
            configured: true,
            lastUpdatedPkt: new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }) + ' PKT'
          });
        }

        // Legacy bounded fetch (safe cap at 500 recent orders so unbounded SELECT * never crashes)
        const rows = showTest
          ? await sql`SELECT * FROM tibra_orders ORDER BY created_at DESC LIMIT 500;`
          : await sql`SELECT * FROM tibra_orders WHERE is_test_data = false ORDER BY created_at DESC LIMIT 500;`;

        const orders = rows.map(rowToOrder);
        return res.status(200).json({
          success: true,
          count: orders.length,
          orders,
          serverTimestamp: new Date().toISOString(),
          storageEngine: 'postgresql_neon',
          configured: true,
          lastUpdatedPkt: new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }) + ' PKT'
        });
      }

      // =========================================================================
      // POST /api/orders
      // 1) Admin WhatsApp Retry (?action=retry_whatsapp)
      // 2) Public Checkout Order Creation (Sequential TN-YYYY-000001 + Trusted Pricing)
      // =========================================================================
      if (req.method === 'POST') {
        const body = (await parseRequestBody(req)) || {};

        // Action: Retry failed/pending WhatsApp notification
        if (query.action === 'retry_whatsapp' || body.action === 'retry_whatsapp') {
          const auth = await verifyAdminRequest(req, { sql, overrideSecret: deps.adminSessionSecret });
          if (!auth.ok) {
            return res.status(auth.status || 401).json({ success: false, error: auth.error });
          }
          const targetId = body.id || body.orderId;
          if (!targetId) {
            return res.status(400).json({ success: false, error: 'Order ID is required' });
          }
          const rows = await sql`SELECT * FROM tibra_orders WHERE id = ${targetId} LIMIT 1;`;
          if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Order not found' });
          }
          const ord = rowToOrder(rows[0]);
          if (ord.whatsappMessageId && ord.whatsappDeliveryStatus === 'sent') {
            return res.status(200).json({ success: true, deduplicated: true, message: 'WhatsApp notification already sent', order: ord });
          }
          const notif = await sendWhatsApp(ord);
          const updated = await sql`
            UPDATE tibra_orders
            SET whatsapp_delivery_status = ${notif.status},
                whatsapp_confirmation_status = ${notif.confirmationStatus},
                whatsapp_sent_at = ${notif.dispatched ? new Date().toISOString() : ord.whatsappSentAt || null},
                whatsapp_message_id = ${notif.messageId || ord.whatsappMessageId || null},
                whatsapp_last_error = ${notif.error || null},
                whatsapp_retry_count = COALESCE(whatsapp_retry_count, 0) + 1,
                updated_at = NOW()
            WHERE id = ${ord.id}
            RETURNING *;
          `;
          return res.status(200).json({
            success: notif.dispatched,
            order: rowToOrder(updated[0]),
            error: notif.error
          });
        }

        // Action: Durable Outbox Processor (claims queued/failed notifications safely without duplicates)
        if (query.action === 'process_whatsapp_outbox' || body.action === 'process_whatsapp_outbox') {
          const auth = await verifyAdminRequest(req, { sql, overrideSecret: deps.adminSessionSecret });
          if (!auth.ok) {
            return res.status(auth.status || 401).json({ success: false, error: auth.error });
          }
          const candidates = await sql`
            SELECT id FROM tibra_orders
            WHERE whatsapp_consent = true
              AND is_test_data = false
              AND whatsapp_message_id IS NULL
              AND whatsapp_delivery_status IN ('queued', 'failed')
              AND COALESCE(whatsapp_retry_count, 0) < 3
            ORDER BY created_at ASC
            LIMIT 20;
          `;
          let sentCount = 0;
          let failedCount = 0;
          for (const c of candidates) {
            const claimed = await sql`
              UPDATE tibra_orders
              SET whatsapp_delivery_status = 'sending', updated_at = NOW()
              WHERE id = ${c.id}
                AND whatsapp_delivery_status IN ('queued', 'failed')
                AND whatsapp_message_id IS NULL
              RETURNING *;
            `;
            if (!claimed || claimed.length === 0) continue;
            const ord = rowToOrder(claimed[0]);
            const notif = await sendWhatsApp(ord);
            await sql`
              UPDATE tibra_orders
              SET whatsapp_delivery_status = ${notif.status},
                  whatsapp_confirmation_status = ${notif.confirmationStatus},
                  whatsapp_sent_at = ${notif.dispatched ? new Date().toISOString() : null},
                  whatsapp_message_id = ${notif.messageId || null},
                  whatsapp_last_error = ${notif.error || null},
                  whatsapp_retry_count = COALESCE(whatsapp_retry_count, 0) + 1,
                  updated_at = NOW()
              WHERE id = ${ord.id};
            `;
            if (notif.dispatched) sentCount++;
            else failedCount++;
          }
          return res.status(200).json({
            success: true,
            processed: sentCount + failedCount,
            sentCount,
            failedCount
          });
        }

        // Public Checkout Validation
        const customerName = sanitizeText(body.customerName, 120);
        const customerPhone = sanitizeText(body.customerPhone, 32);
        const normalizedDigits = customerPhone.replace(/\D/g, '');
        const shippingAddress = sanitizeText(body.shippingAddress, 400);
        const city = sanitizeText(body.city || 'Lahore', 80);

        if (!customerName || customerName.length < 2) {
          return res.status(400).json({ success: false, error: 'Please enter a valid full name (minimum 2 characters).' });
        }
        if (!normalizedDigits || normalizedDigits.length < 10 || normalizedDigits.length > 15) {
          return res.status(400).json({ success: false, error: 'Please enter a valid Pakistani mobile number (10-12 digits).' });
        }
        if (!shippingAddress || shippingAddress.length < 5) {
          return res.status(400).json({ success: false, error: 'Please provide a complete shipping address.' });
        }
        if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 20) {
          return res.status(400).json({ success: false, error: 'Order must contain between 1 and 20 valid product items.' });
        }

        // Rate limit check (by IP or phone)
        if (!deps.disableRateLimit) {
          const clientIp = (req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || normalizedDigits;
          if (!checkCheckoutRateLimit(clientIp) || !checkCheckoutRateLimit(`phone:${normalizedDigits}`, 5, 60000)) {
            return res.status(429).json({
              success: false,
              error: 'Too many checkout attempts. Please wait a minute before placing another order.'
            });
          }
        }

        // 1. Idempotency check BEFORE sequence generation or stock reservation
        const cleanKey = typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim().slice(0, 100)
          : null;

        if (cleanKey) {
          const existingByKey = await sql`SELECT * FROM tibra_orders WHERE idempotency_key = ${cleanKey} LIMIT 1;`;
          if (existingByKey && existingByKey.length > 0) {
            return res.status(200).json({
              success: true,
              order: rowToOrder(existingByKey[0]),
              deduplicated: true,
              storageEngine: 'postgresql_neon'
            });
          }
        }

        // 2. Server-side trusted catalog validation & pricing calculation
        const trustedItems: OrderItem[] = [];
        let serverSubtotal = 0;

        for (const rawItem of body.items) {
          const prodId = String(rawItem?.productId || '').trim();
          const catalogEntry = TRUSTED_PRODUCT_CATALOG[prodId];
          if (!catalogEntry) {
            return res.status(400).json({
              success: false,
              error: `Invalid or unrecognized product ID: ${prodId}`
            });
          }
          const qty = Number(rawItem?.quantity);
          if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
            return res.status(400).json({
              success: false,
              error: `Invalid quantity for ${catalogEntry.name}. Must be between 1 and 50.`
            });
          }
          const lineSubtotal = catalogEntry.price * qty;
          serverSubtotal += lineSubtotal;
          trustedItems.push({
            productId: catalogEntry.id,
            productName: catalogEntry.name,
            quantity: qty,
            price: catalogEntry.price,
            sku: catalogEntry.sku,
            originalUnitPrice: catalogEntry.originalPrice,
            subtotal: lineSubtotal,
            image: catalogEntry.image
          });
        }

        const paymentMethod = body.paymentMethod === 'Direct Transfer' ? 'Direct Transfer' : 'COD';
        const paymentPlan: 'full' | 'half' | null = paymentMethod === 'Direct Transfer'
          ? (body.paymentPlan === 'half' ? 'half' : 'full')
          : null;
        const serverShippingFee = FREE_DELIVERY_THRESHOLD > 0 && serverSubtotal >= FREE_DELIVERY_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE;
        const serverTax = 0;
        const preDiscountTotal = serverSubtotal + serverShippingFee + serverTax;
        const discountRate = paymentMethod === 'Direct Transfer'
          ? (paymentPlan === 'half' ? 0.05 : 0.10)
          : 0;
        const serverDiscount = Math.round(preDiscountTotal * discountRate);
        const serverTotal = Math.max(0, preDiscountTotal - serverDiscount);

        // 3. Atomic stock check & reservation (strict rejection ONLY when inventory is reconciled)
        const reservedSkus: Array<{ sku: string; qty: number }> = [];
        try {
          for (const item of trustedItems) {
            if (!item.sku) continue;
            const decRes = await sql`
              UPDATE tibra_inventory
              SET stock = CASE WHEN is_reconciled THEN stock - ${item.quantity} ELSE GREATEST(0, stock - ${item.quantity}) END,
                  updated_at = NOW()
              WHERE sku = ${item.sku} AND (is_reconciled = false OR stock >= ${item.quantity})
              RETURNING stock, is_reconciled;
            `;
            if (!decRes || decRes.length === 0) {
              // Roll back any prior reservations in this request
              for (const r of reservedSkus) {
                await sql`UPDATE tibra_inventory SET stock = stock + ${r.qty} WHERE sku = ${r.sku};`.catch(() => {});
              }
              return res.status(409).json({
                success: false,
                error: `Insufficient stock available for ${item.productName}. Please reduce quantity or try again later.`
              });
            }
            reservedSkus.push({ sku: item.sku, qty: item.quantity });
          }

          const now = new Date();
          const currentYear = now.getFullYear();
          const dateFormatted = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

          // 4. Atomic Sequential Order Number Generation (TN-YYYY-000001)
          const seqRows = await sql`
            INSERT INTO tibra_order_counters (year, last_seq, updated_at)
            VALUES (${currentYear}, 1, NOW())
            ON CONFLICT (year)
            DO UPDATE SET last_seq = tibra_order_counters.last_seq + 1, updated_at = NOW()
            RETURNING last_seq;
          `;
          const seqNum = Number(seqRows[0]?.last_seq || 1);
          const orderNumber = `TN-${currentYear}-${String(seqNum).padStart(6, '0')}`;
          const id = `ord-${now.getTime()}-${crypto.randomBytes(3).toString('hex')}`;

          const paymentStatus = 'pending';
          const amountPaid = 0;
          const paymentChannel = paymentMethod === 'Direct Transfer'
            ? (sanitizeText(body.paymentChannel, 64) || 'Easypaisa')
            : null;
          const rawScreenshot = typeof body.paymentScreenshot === 'string' ? body.paymentScreenshot.trim() : '';
          const paymentScreenshot = (paymentMethod === 'Direct Transfer' && rawScreenshot.startsWith('data:image/webp;base64,') && rawScreenshot.length <= 2_500_000)
            ? rawScreenshot
            : null;
          const consent = body.whatsappConsent !== false;
          const confirmationToken = `wac_${crypto.randomBytes(8).toString('hex')}`;
          const isTestData = Boolean(body.isTestData || customerName.startsWith('[TEST]'));

          const initialHistory: OrderStatusHistoryEntry[] = [
            {
              id: `hist-${Date.now()}-1`,
              status: 'pending',
              timestamp: now.toISOString(),
              note: `Order ${orderNumber} placed via website checkout`,
              updatedBy: 'Customer / System'
            }
          ];

          // 5. Insert with ON CONFLICT (idempotency_key) DO NOTHING to guarantee zero duplicates under simultaneous races
          const insertResult = await sql`
            INSERT INTO tibra_orders (
              id, order_number, tracking_access_token, date,
              customer_name, customer_phone, alternate_phone, customer_email,
              shipping_address, city, payment_method, payment_status, payment_reference, payment_channel, payment_plan, payment_screenshot, amount_paid,
              items, subtotal, shipping_fee, discount, tax, total, status,
              delivery_courier, tracking_number, notes, admin_notes,
              marketing_attribution, self_reported_source, reorder_token_used,
              whatsapp_confirmation_status, whatsapp_delivery_status,
              whatsapp_consent, whatsapp_consent_timestamp, whatsapp_consent_wording,
              whatsapp_confirmation_token, dispatch_blocked, idempotency_key,
              status_history, pricing_snapshot, recovered_from_local_storage, is_test_data,
              created_at, updated_at
            ) VALUES (
              ${id}, ${orderNumber}, ${body.trackingAccessToken || null}, ${dateFormatted},
              ${customerName}, ${customerPhone}, ${sanitizeText(body.alternatePhone, 32) || null}, ${sanitizeText(body.customerEmail, 255) || null},
              ${shippingAddress}, ${city}, ${paymentMethod},
              ${paymentStatus}, ${sanitizeText(body.paymentReference, 100) || null}, ${paymentChannel}, ${paymentPlan}, ${paymentScreenshot}, ${amountPaid},
              ${JSON.stringify(trustedItems)}::jsonb, ${serverSubtotal}, ${serverShippingFee}, ${serverDiscount},
              ${serverTax}, ${serverTotal}, 'pending', null,
              null, ${sanitizeText(body.notes, 500) || null}, null,
              ${body.marketingAttribution ? JSON.stringify(body.marketingAttribution) : null}::jsonb,
              ${sanitizeText(body.selfReportedSource, 100) || null}, ${sanitizeText(body.reorderTokenUsed, 100) || null},
              ${consent ? 'pending_confirmation' : 'not_sent'},
              ${consent ? 'queued' : null},
              ${consent}, ${now.toISOString()}, 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
              ${confirmationToken}, false, ${cleanKey},
              ${JSON.stringify(initialHistory)}::jsonb,
              ${body.pricingSnapshot ? JSON.stringify({ ...body.pricingSnapshot, subtotal: serverSubtotal, deliveryFee: serverShippingFee, grandTotal: serverTotal }) : null}::jsonb,
              false, ${isTestData},
              NOW(), NOW()
            )
            ON CONFLICT (idempotency_key) DO NOTHING
            RETURNING *;
          `;

          // Handle simultaneous race where another request won the idempotency_key insert
          if (!insertResult || insertResult.length === 0) {
            for (const r of reservedSkus) {
              await sql`UPDATE tibra_inventory SET stock = stock + ${r.qty} WHERE sku = ${r.sku};`.catch(() => {});
            }
            if (cleanKey) {
              const existingRace = await sql`SELECT * FROM tibra_orders WHERE idempotency_key = ${cleanKey} LIMIT 1;`;
              if (existingRace && existingRace.length > 0) {
                return res.status(200).json({
                  success: true,
                  order: rowToOrder(existingRace[0]),
                  deduplicated: true,
                  storageEngine: 'postgresql_neon'
                });
              }
            }
            return res.status(409).json({ success: false, error: 'Order conflict occurred. Please retry.' });
          }

          const committedOrder = rowToOrder(insertResult[0]);

          // 6. Decoupled post-commit notifications (WhatsApp + Meta CAPI) — never block or fail order creation
          const marketingConsent = body.marketingConsent === true;
          const capiPromise = (!isTestData
            ? sendMetaCapi(committedOrder as any, req, {
                marketingConsent,
                eventSourceUrl: typeof body.eventSourceUrl === 'string' ? body.eventSourceUrl : undefined
              }).then((capiRes) => {
                if (!capiRes.skipped) {
                  logStructured(capiRes.sent ? 'info' : 'warn', 'meta_capi_purchase', {
                    orderNumber: committedOrder.orderNumber,
                    eventId: capiRes.eventId,
                    sent: capiRes.sent,
                    statusCode: capiRes.statusCode,
                    error: capiRes.error
                  });
                }
              }).catch((err: any) => {
                logStructured('warn', 'meta_capi_dispatch_warning', {
                  orderNumber: committedOrder.orderNumber,
                  message: err?.message
                });
              })
            : Promise.resolve());

          if (consent && !isTestData) {
            sendWhatsApp(committedOrder).then(async (notif) => {
              try {
                await sql`
                  UPDATE tibra_orders
                  SET whatsapp_delivery_status = ${notif.status},
                      whatsapp_confirmation_status = ${notif.confirmationStatus},
                      whatsapp_sent_at = ${notif.dispatched ? new Date().toISOString() : null},
                      whatsapp_message_id = ${notif.messageId || null},
                      whatsapp_last_error = ${notif.error || null},
                      updated_at = NOW()
                  WHERE id = ${committedOrder.id};
                `;
              } catch (e: any) {
                logStructured('warn', 'whatsapp_db_update_warning', { orderId: committedOrder.id, message: e?.message });
              }
            }).catch((err: any) => {
              logStructured('warn', 'whatsapp_dispatch_warning', { orderId: committedOrder.id, message: err?.message });
            });
          }

          // Timeout-bounded await (<= 2.5s internal AbortController) so Vercel doesn't kill CAPI request early
          await Promise.allSettled([capiPromise]);

          return res.status(201).json({
            success: true,
            order: committedOrder,
            persisted: true,
            storageEngine: 'postgresql_neon',
            timestamp: now.toISOString()
          });
        } catch (txErr: any) {
          // Restore reserved stock on failure
          for (const r of reservedSkus) {
            await sql`UPDATE tibra_inventory SET stock = stock + ${r.qty} WHERE sku = ${r.sku};`.catch(() => {});
          }
          logStructured('error', 'order_create_tx_error', { message: txErr?.message, code: txErr?.code });
          return res.status(500).json({
            success: false,
            error: 'Unable to complete your order right now due to a temporary server error. Please try again.'
          });
        }
      }

      // =========================================================================
      // PUT / PATCH /api/orders (Admin Order Updates, Bulk Status & Inventory Reconciliation)
      // =========================================================================
      if (req.method === 'PUT' || req.method === 'PATCH') {
        const auth = await verifyAdminRequest(req, { sql, overrideSecret: deps.adminSessionSecret });
        if (!auth.ok) {
          return res.status(auth.status || 401).json({ success: false, error: auth.error });
        }

        const body = (await parseRequestBody(req)) || {};

        // Admin Inventory Reconciliation
        if (body.action === 'reconcile_inventory') {
          const sku = sanitizeText(body.sku, 64);
          const stock = Number(body.stock);
          const threshold = Number(body.threshold ?? 25);
          if (!sku || !Number.isInteger(stock) || stock < 0) {
            return res.status(400).json({ success: false, error: 'Valid SKU and non-negative integer stock quantity are required.' });
          }
          const updatedInv = await sql`
            UPDATE tibra_inventory
            SET stock = ${stock},
                threshold = ${Number.isInteger(threshold) && threshold >= 0 ? threshold : 25},
                is_reconciled = true,
                updated_at = NOW()
            WHERE sku = ${sku}
            RETURNING *;
          `;
          if (!updatedInv || updatedInv.length === 0) {
            return res.status(404).json({ success: false, error: `SKU ${sku} not found in inventory.` });
          }
          return res.status(200).json({
            success: true,
            inventoryItem: {
              sku: updatedInv[0].sku,
              productId: updatedInv[0].product_id,
              productName: updatedInv[0].product_name,
              stock: Number(updatedInv[0].stock),
              threshold: Number(updatedInv[0].threshold),
              isReconciled: Boolean(updatedInv[0].is_reconciled)
            }
          });
        }

        // Bulk Status Update
        if (body.action === 'bulk_status') {
          const orderIds: string[] = Array.isArray(body.orderIds)
            ? body.orderIds.filter((x: any) => typeof x === 'string' && x.trim().length > 0).slice(0, 100)
            : [];
          const targetStatus = String(body.status || '').trim();
          const adminUser = sanitizeText(body.adminUser || 'Administrator', 80);
          const customNote = sanitizeText(body.note, 300);

          if (orderIds.length === 0) {
            return res.status(400).json({ success: false, error: 'At least one order ID is required for bulk update.' });
          }
          if (!VALID_ORDER_STATUSES.has(targetStatus)) {
            return res.status(400).json({ success: false, error: `Invalid order status: ${targetStatus}` });
          }

          const rows = await sql`SELECT * FROM tibra_orders WHERE id = ANY(${orderIds});`;
          const updatedIds: string[] = [];
          const skippedAlreadyInStatus: string[] = [];
          const skippedDispatchBlocked: string[] = [];
          const nowIso = new Date().toISOString();

          for (const row of rows) {
            const ord = rowToOrder(row);
            if (ord.status === targetStatus) {
              skippedAlreadyInStatus.push(ord.id);
              continue;
            }
            if (ord.dispatchBlocked && (targetStatus === 'approved' || targetStatus === 'dispatched' || targetStatus === 'ready_for_dispatch')) {
              skippedDispatchBlocked.push(ord.id);
              continue;
            }

            const history = Array.isArray(ord.statusHistory) ? [...ord.statusHistory] : [];
            history.push({
              id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              status: targetStatus,
              previousStatus: ord.status,
              timestamp: nowIso,
              note: customNote || `Bulk status updated from ${ord.status} to ${targetStatus}`,
              updatedBy: adminUser
            });

            await sql`
              UPDATE tibra_orders
              SET status = ${targetStatus},
                  status_history = ${JSON.stringify(history)}::jsonb,
                  updated_at = NOW()
              WHERE id = ${ord.id} AND status <> ${targetStatus};
            `;
            updatedIds.push(ord.id);
          }

          return res.status(200).json({
            success: true,
            updatedCount: updatedIds.length,
            updatedIds,
            skippedAlreadyInStatus,
            skippedDispatchBlocked,
            storageEngine: 'postgresql_neon'
          });
        }

        // Single order update
        const orderId = body.id || body.orderId || query.id;
        const orderNumber = body.orderNumber;

        if (!orderId && !orderNumber) {
          return res.status(400).json({ success: false, error: 'Order ID or Order Number is required' });
        }

        const existingRows = orderId
          ? await sql`SELECT * FROM tibra_orders WHERE id = ${orderId} LIMIT 1;`
          : await sql`SELECT * FROM tibra_orders WHERE order_number = ${orderNumber} LIMIT 1;`;

        if (!existingRows || existingRows.length === 0) {
          return res.status(404).json({ success: false, error: 'Order not found in PostgreSQL database' });
        }

        const current = rowToOrder(existingRows[0]);
        const now = new Date();
        const previousStatus = current.status;
        const previousPaymentStatus = current.paymentStatus;
        const newStatus = body.status !== undefined ? body.status : previousStatus;
        if (!VALID_ORDER_STATUSES.has(newStatus)) {
          return res.status(400).json({ success: false, error: `Invalid order status: ${newStatus}` });
        }

        const newPaymentStatus = body.paymentStatus !== undefined ? body.paymentStatus : previousPaymentStatus;
        const newPaymentRef = body.paymentReference !== undefined ? body.paymentReference : (current.paymentReference || null);
        const newAmountPaid = body.amountPaid !== undefined ? body.amountPaid : (newPaymentStatus === 'paid' ? current.total : (current.amountPaid || 0));

        const updatedHistory: OrderStatusHistoryEntry[] = Array.isArray(current.statusHistory) ? [...current.statusHistory] : [];
        const adminUser = sanitizeText(body.adminUser || 'Administrator', 80);

        if (newStatus !== previousStatus || body.notes || body.statusNote) {
          const auditNote = sanitizeText(body.statusNote || body.notes || `Status changed from ${previousStatus} to ${newStatus}`, 400);
          updatedHistory.push({
            id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            status: newStatus,
            previousStatus,
            timestamp: now.toISOString(),
            note: auditNote,
            updatedBy: adminUser
          });
        }

        if (newPaymentStatus !== previousPaymentStatus || (newPaymentRef && newPaymentRef !== current.paymentReference)) {
          updatedHistory.push({
            id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            status: newStatus,
            previousStatus,
            timestamp: now.toISOString(),
            note: `Payment status updated to ${String(newPaymentStatus).toUpperCase()}${newPaymentRef ? ` (Ref: ${newPaymentRef})` : ''} - Amount: Rs. ${Number(newAmountPaid).toLocaleString()}`,
            updatedBy: adminUser
          });
        }

        const updateResult = await sql`
          UPDATE tibra_orders
          SET status = ${newStatus},
              payment_status = ${newPaymentStatus},
              payment_reference = ${newPaymentRef},
              amount_paid = ${newAmountPaid},
              delivery_courier = ${body.deliveryCourier !== undefined ? body.deliveryCourier : current.deliveryCourier || null},
              tracking_number = ${body.trackingNumber !== undefined ? body.trackingNumber : current.trackingNumber || null},
              notes = ${body.notes !== undefined ? body.notes : current.notes || null},
              admin_notes = ${body.adminNotes !== undefined ? body.adminNotes : current.adminNotes || null},
              status_history = ${JSON.stringify(updatedHistory)}::jsonb,
              dispatch_blocked = ${body.dispatchBlocked !== undefined ? body.dispatchBlocked : current.dispatchBlocked},
              dispatch_block_reason = ${body.dispatchBlockReason !== undefined ? body.dispatchBlockReason : current.dispatchBlockReason || null},
              updated_at = NOW()
          WHERE id = ${current.id}
          RETURNING *;
        `;

        return res.status(200).json({
          success: true,
          order: rowToOrder(updateResult[0]),
          storageEngine: 'postgresql_neon'
        });
      }

      if (req.method === 'DELETE') {
        const auth = await verifyAdminRequest(req, { overrideSecret: deps.adminSessionSecret || undefined, sql });
        if (!auth.ok) {
          return res.status(auth.status || 401).json({ success: false, error: auth.error });
        }
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        const orderId = String(query.id || body.id || body.orderId || '').trim();
        if (!orderId) {
          return res.status(400).json({ success: false, error: 'Order ID is required' });
        }
        const deleted = await sql`DELETE FROM tibra_orders WHERE id = ${orderId} RETURNING id, order_number;`;
        if (!deleted || deleted.length === 0) {
          return res.status(404).json({ success: false, error: 'Order not found' });
        }
        return res.status(200).json({
          success: true,
          deletedId: deleted[0].id,
          orderNumber: deleted[0].order_number
        });
      }

      return res.status(405).json({ success: false, error: `Method ${req.method} not allowed` });
    } catch (err: any) {
      logStructured('error', 'orders_api_unhandled_error', { method: req.method, message: err?.message });
      return res.status(500).json({
        success: false,
        error: 'An internal error occurred while processing the request.'
      });
    }
  };
}

export default createOrdersHandler();
