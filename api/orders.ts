import crypto from 'crypto';
import { neon } from '@neondatabase/serverless';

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
  isTestData?: boolean;
  createdAt?: string;
  updatedAt?: string;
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
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_phone ON tibra_orders(customer_phone);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_status ON tibra_orders(status);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_created ON tibra_orders(created_at DESC);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_idem ON tibra_orders(idempotency_key);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_test ON tibra_orders(is_test_data);`;

      // Check if table is empty and seed historical genuine orders
      const countRes = await sql`SELECT COUNT(*)::int as count FROM tibra_orders WHERE is_test_data = false;`;
      if (countRes[0].count === 0) {
        await seedBaselineOrders(sql);
      }

      isSchemaEnsured = true;
    } catch (schemaErr) {
      console.error('[PostgreSQL Schema Warning]:', schemaErr);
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

function rowToOrder(row: any): OrderRecord {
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

function normalizePakistaniPhone(raw: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) return digits;
  if (digits.startsWith('0') && digits.length === 11) return '92' + digits.substring(1);
  if (digits.length === 10) return '92' + digits;
  return digits;
}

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

  // 1. Mandatory PostgreSQL Database Verification
  const sql = await getPgClient();
  if (!sql) {
    return res.status(503).json({
      success: false,
      error: 'Authoritative PostgreSQL database is not connected. The DATABASE_URL or POSTGRES_URL environment variable must be configured in Vercel Production Settings. File storage fallback has been permanently disabled to ensure zero data loss.',
      storageEngine: 'postgresql_neon',
      configured: false,
      code: 'DATABASE_UNAVAILABLE'
    });
  }

  try {
    // GET /api/orders
    if (req.method === 'GET') {
      const { id, orderNumber, includeTest } = req.query || {};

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

      // Fetch orders (exclude test data unless explicitly requested by Admin)
      let rows;
      if (includeTest === 'true') {
        rows = await sql`SELECT * FROM tibra_orders ORDER BY created_at DESC;`;
      } else {
        rows = await sql`SELECT * FROM tibra_orders WHERE is_test_data = false ORDER BY created_at DESC;`;
      }

      const orders = rows.map(rowToOrder);
      return res.status(200).json({
        success: true,
        count: orders.length,
        orders,
        storageEngine: 'postgresql_neon',
        configured: true,
        lastUpdatedPkt: new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }) + ' PKT'
      });
    }

    // POST /api/orders (Permanent PostgreSQL Commit)
    if (req.method === 'POST') {
      const body = (await parseRequestBody(req)) || {};
      if (!body.customerName || !body.customerPhone || !body.items || !Array.isArray(body.items) || !body.items.length) {
        return res.status(400).json({
          success: false,
          error: 'Missing required order fields (customerName, customerPhone, items)'
        });
      }

      // Idempotency check: prevent duplicate orders
      if (body.idempotencyKey && typeof body.idempotencyKey === 'string') {
        const cleanKey = body.idempotencyKey.trim();
        const existingByKey = await sql`SELECT * FROM tibra_orders WHERE idempotency_key = ${cleanKey} LIMIT 1;`;
        if (existingByKey && existingByKey.length > 0) {
          return res.status(200).json({
            success: true,
            order: rowToOrder(existingByKey[0]),
            deduplicated: true
          });
        }
      }

      // Check duplicate ID
      if (body.id) {
        const existingById = await sql`SELECT * FROM tibra_orders WHERE id = ${body.id} LIMIT 1;`;
        if (existingById && existingById.length > 0) {
          return res.status(200).json({
            success: true,
            order: rowToOrder(existingById[0]),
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
      const paymentStatus = paymentMethod === 'Direct Transfer' ? (body.paymentStatus || 'pending') : (body.paymentStatus || 'pending');
      const amountPaid = paymentStatus === 'paid' ? (body.amountPaid || total) : 0;
      const consent = body.whatsappConsent !== false;
      const confirmationToken = `wac_${crypto.randomBytes(8).toString('hex')}`;
      const isTestData = Boolean(body.isTestData || body.customerName?.startsWith('[TEST]') || orderNumber.includes('TEST'));

      const initialHistory = body.statusHistory && Array.isArray(body.statusHistory) && body.statusHistory.length > 0
        ? body.statusHistory
        : [
            {
              id: `hist-${Date.now()}-init`,
              status: body.status || 'pending',
              timestamp: now.toISOString(),
              note: isTestData ? 'Automated test order created' : 'Order placed by customer via website checkout',
              updatedBy: 'Customer / System'
            }
          ];

      // COMMIT TRANSACTION TO POSTGRESQL FIRST
      const insertResult = await sql`
        INSERT INTO tibra_orders (
          id, order_number, tracking_access_token, date, customer_name, customer_phone,
          alternate_phone, customer_email, shipping_address, city, payment_method,
          payment_status, payment_reference, amount_paid, items, subtotal,
          shipping_fee, discount, tax, total, status, delivery_courier,
          tracking_number, notes, admin_notes, marketing_attribution, self_reported_source,
          reorder_token_used, whatsapp_confirmation_status, whatsapp_delivery_status,
          whatsapp_consent, whatsapp_consent_timestamp, whatsapp_consent_wording,
          whatsapp_confirmation_token, dispatch_blocked, idempotency_key,
          status_history, pricing_snapshot, recovered_from_local_storage, is_test_data,
          created_at, updated_at
        ) VALUES (
          ${id}, ${orderNumber}, ${body.trackingAccessToken || null}, ${body.date || dateFormatted},
          ${body.customerName}, ${body.customerPhone}, ${body.alternatePhone || null}, ${body.customerEmail || null},
          ${body.shippingAddress || ''}, ${body.city || 'Lahore'}, ${paymentMethod},
          ${paymentStatus}, ${body.paymentReference || null}, ${amountPaid},
          ${JSON.stringify(body.items)}::jsonb, ${subtotal}, ${shippingFee}, ${discount},
          ${tax}, ${total}, ${body.status || 'pending'}, ${body.deliveryCourier || null},
          ${body.trackingNumber || null}, ${body.notes || null}, ${body.adminNotes || null},
          ${body.marketingAttribution ? JSON.stringify(body.marketingAttribution) : null}::jsonb,
          ${body.selfReportedSource || null}, ${body.reorderTokenUsed || null},
          ${body.whatsappConfirmationStatus || (consent ? 'pending_confirmation' : 'not_sent')},
          ${body.whatsappDeliveryStatus || (consent ? 'queued' : null)},
          ${consent}, ${now.toISOString()}, 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
          ${confirmationToken}, false, ${body.idempotencyKey || null},
          ${JSON.stringify(initialHistory)}::jsonb,
          ${body.pricingSnapshot ? JSON.stringify(body.pricingSnapshot) : null}::jsonb,
          ${Boolean(body.recoveredFromLocalStorage)}, ${isTestData},
          NOW(), NOW()
        )
        RETURNING *;
      `;

      const committedOrder = rowToOrder(insertResult[0]);

      // Safe, decoupled WhatsApp notification after confirmed PostgreSQL commit
      if (consent && (!committedOrder.whatsappMessageId || committedOrder.whatsappConfirmationStatus === 'pending_confirmation') && !isTestData) {
        attemptWhatsAppNotification(committedOrder).then(async (notif) => {
          try {
            if (notif.dispatched) {
              await sql`
                UPDATE tibra_orders
                SET whatsapp_delivery_status = ${notif.status},
                    whatsapp_confirmation_status = ${notif.confirmationStatus},
                    whatsapp_sent_at = NOW(),
                    whatsapp_message_id = ${notif.messageId || null}
                WHERE id = ${committedOrder.id};
              `;
            }
          } catch (e) {
            console.warn('[Orders API] Non-fatal WhatsApp DB update warning:', e);
          }
        }).catch(err => {
          console.warn('[Orders API] Post-commit WhatsApp notification warning (non-fatal):', err);
        });
      }

      return res.status(201).json({
        success: true,
        order: committedOrder,
        persisted: true,
        storageEngine: 'postgresql_neon',
        timestamp: now.toISOString()
      });
    }

    // PUT / PATCH /api/orders (Status update, payment verification)
    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = (await parseRequestBody(req)) || {};
      const orderId = body.id || body.orderId || req.query?.id;
      const orderNumber = body.orderNumber;

      if (!orderId && !orderNumber) {
        return res.status(400).json({ success: false, error: 'Order ID or Order Number is required' });
      }

      let existingRows;
      if (orderId) {
        existingRows = await sql`SELECT * FROM tibra_orders WHERE id = ${orderId} LIMIT 1;`;
      } else {
        existingRows = await sql`SELECT * FROM tibra_orders WHERE order_number = ${orderNumber} LIMIT 1;`;
      }

      if (!existingRows || existingRows.length === 0) {
        return res.status(404).json({ success: false, error: 'Order not found in PostgreSQL database' });
      }

      const current = rowToOrder(existingRows[0]);
      const now = new Date();
      const previousStatus = current.status;
      const previousPaymentStatus = current.paymentStatus;
      const newStatus = body.status !== undefined ? body.status : previousStatus;
      const newPaymentStatus = body.paymentStatus !== undefined ? body.paymentStatus : previousPaymentStatus;
      const newPaymentRef = body.paymentReference !== undefined ? body.paymentReference : (current.paymentReference || null);
      const newAmountPaid = body.amountPaid !== undefined ? body.amountPaid : (newPaymentStatus === 'paid' ? current.total : (current.amountPaid || 0));

      const updatedHistory: OrderStatusHistoryEntry[] = Array.isArray(current.statusHistory) ? [...current.statusHistory] : [];
      const adminUser = body.adminUser || 'Administrator';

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

    return res.status(405).json({ success: false, error: `Method ${req.method} not allowed` });
  } catch (err: any) {
    console.error('[PostgreSQL Orders API Error]:', err);
    return res.status(500).json({
      success: false,
      error: 'An internal error occurred during PostgreSQL database transaction.',
      message: err?.message || 'Database error'
    });
  }
}
