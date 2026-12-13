import assert from 'node:assert/strict';
import {
  sha256Hex,
  normalizePhoneForMeta,
  normalizeEmailForMeta,
  normalizeCityForMeta,
  buildMetaCapiPurchasePayload,
  sendMetaCapiPurchase,
} from '../api/_lib/metaCapi.ts';
import { createOrdersHandler } from '../api/orders.ts';
import { calculateItemPrice, calculateCartTotal, DEFAULT_PRICING_CONFIG } from '../src/services/storeService.ts';

/**
 * Isolated in-memory SQL adapter for Meta CAPI + Orders API tests (never touches production DB).
 */
class MockOrderSql {
  orders: any[] = [];
  counters: Map<number, number> = new Map();
  inventory: Map<string, { sku: string; stock: number; is_reconciled: boolean }> = new Map([
    ['TN-PRO-030', { sku: 'TN-PRO-030', stock: 100, is_reconciled: true }],
    ['TN-PRO-060-DUO', { sku: 'TN-PRO-060-DUO', stock: 100, is_reconciled: true }],
    ['TN-PRO-090-TRI', { sku: 'TN-PRO-090-TRI', stock: 100, is_reconciled: true }],
  ]);
  failNextInsert = false;

  tag = async (strings: TemplateStringsArray, ...values: any[]): Promise<any[]> => {
    const sqlText = strings.join('?').replace(/\s+/g, ' ').trim();

    if (sqlText.startsWith('SELECT * FROM tibra_orders WHERE idempotency_key = ?')) {
      return this.orders.filter((o) => o.idempotency_key === values[0]).slice(0, 1);
    }

    if (sqlText.startsWith('UPDATE tibra_inventory SET stock = CASE WHEN is_reconciled')) {
      const [qty, , sku] = values;
      const item = this.inventory.get(sku);
      if (!item || (item.is_reconciled && item.stock < qty)) return [];
      item.stock -= qty;
      return [{ stock: item.stock, is_reconciled: item.is_reconciled }];
    }

    if (sqlText.startsWith('UPDATE tibra_inventory SET stock = stock + ?')) {
      const [qty, sku] = values;
      const item = this.inventory.get(sku);
      if (item) item.stock += qty;
      return [];
    }

    if (sqlText.startsWith('INSERT INTO tibra_order_counters')) {
      const year = values[0];
      const nextVal = (this.counters.get(year) || 0) + 1;
      this.counters.set(year, nextVal);
      return [{ last_seq: nextVal }];
    }

    if (sqlText.startsWith('INSERT INTO tibra_orders')) {
      if (this.failNextInsert) {
        this.failNextInsert = false;
        throw new Error('Simulated DB insert failure');
      }
      const [
        id,
        order_number,
        tracking_access_token,
        date,
        customer_name,
        customer_phone,
        alternate_phone,
        customer_email,
        shipping_address,
        city,
        payment_method,
        payment_status,
        payment_reference,
        payment_channel,
        payment_plan,
        payment_screenshot,
        amount_paid,
        itemsJson,
        subtotal,
        shipping_fee,
        discount,
        tax,
        total,
        notes,
        marketing_attribution,
        self_reported_source,
        reorder_token_used,
        whatsapp_confirmation_status,
        whatsapp_delivery_status,
        whatsapp_consent,
        whatsapp_consent_timestamp,
        whatsapp_confirmation_token,
        idempotency_key,
        status_history,
        pricing_snapshot,
        is_test_data,
      ] = values;

      if (idempotency_key && this.orders.some((o) => o.idempotency_key === idempotency_key)) {
        return [];
      }

      const nowIso = new Date().toISOString();
      const row = {
        id,
        order_number,
        tracking_access_token,
        date,
        customer_name,
        customer_phone,
        alternate_phone,
        customer_email,
        shipping_address,
        city,
        payment_method,
        payment_status,
        payment_reference,
        payment_channel,
        payment_plan,
        payment_screenshot,
        amount_paid,
        items: typeof itemsJson === 'string' ? JSON.parse(itemsJson) : itemsJson,
        subtotal,
        shipping_fee,
        discount,
        tax,
        total,
        status: 'pending',
        delivery_courier: null,
        tracking_number: null,
        notes,
        admin_notes: null,
        marketing_attribution: typeof marketing_attribution === 'string' ? JSON.parse(marketing_attribution) : marketing_attribution,
        self_reported_source,
        reorder_token_used,
        whatsapp_confirmation_status,
        whatsapp_delivery_status,
        whatsapp_consent,
        whatsapp_consent_timestamp: whatsapp_consent_timestamp || nowIso,
        whatsapp_consent_wording: 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
        whatsapp_confirmation_token,
        dispatch_blocked: false,
        idempotency_key,
        status_history: typeof status_history === 'string' ? JSON.parse(status_history) : status_history,
        pricing_snapshot: typeof pricing_snapshot === 'string' ? JSON.parse(pricing_snapshot) : pricing_snapshot,
        recovered_from_local_storage: false,
        is_test_data: Boolean(is_test_data),
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.orders.push(row);
      return [row];
    }

    if (sqlText.startsWith('UPDATE tibra_orders SET whatsapp_delivery_status')) {
      return [];
    }

    return [];
  };
}

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(k: string, v: string) {
      this.headers[k] = v;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
    end() {
      return this;
    },
  };
  return res;
}

async function runTests() {
  console.log('Running Meta CAPI & Pixel Parity Test Suite...\n');

  // 1. Normalization & Hashing
  assert.equal(normalizePhoneForMeta('0300-1234567'), '923001234567');
  assert.equal(normalizePhoneForMeta('+92 333 7221552'), '923337221552');
  assert.equal(normalizeEmailForMeta('  User@Example.COM '), 'user@example.com');
  assert.equal(normalizeCityForMeta('Karachi City'), 'karachicity');
  assert.equal(sha256Hex('pk').length, 64);
  console.log('✓ 1. Phone, email, city normalization & SHA-256 hashing');

  // 2. Event ID consistency & payload structure (with optional email/cookies missing)
  const sampleOrder: any = {
    orderNumber: 'TN-2026-000042',
    total: 1530,
    customerPhone: '03001234567',
    customerEmail: undefined,
    city: 'Karachi',
    items: [
      { productId: 'tibra-natural-joint-oil-30ml', productName: 'Pain Relief Oil', quantity: 1, price: 1500 },
    ],
  };
  const mockReq = {
    headers: {
      'x-forwarded-for': '203.0.113.10, 10.0.0.1',
      'user-agent': 'Mozilla/5.0 TestAgent',
      cookie: '_fbp=fb.1.1700000000.12345; _fbc=fb.1.1700000000.AbCdEf',
    },
  };
  const built = buildMetaCapiPurchasePayload(sampleOrder, mockReq, {
    marketingConsent: true,
    eventSourceUrl: 'https://www.tibranaturals.com/checkout/',
  }, 'TEST12345');

  assert.equal(built.eventId, 'purchase_TN-2026-000042');
  assert.equal(built.body.test_event_code, 'TEST12345');
  const evt = built.body.data[0];
  assert.equal(evt.event_name, 'Purchase');
  assert.equal(evt.event_id, 'purchase_TN-2026-000042');
  assert.equal(evt.custom_data.currency, 'PKR');
  assert.equal(evt.custom_data.value, 1530);
  assert.equal(evt.custom_data.order_id, 'TN-2026-000042');
  assert.deepEqual(evt.custom_data.content_ids, ['tibra-natural-joint-oil-30ml']);
  assert.equal(evt.custom_data.num_items, 1);
  assert.equal(evt.user_data.ph[0], sha256Hex('923001234567'));
  assert.equal(evt.user_data.em, undefined);
  assert.equal(evt.user_data.country[0], sha256Hex('pk'));
  assert.equal(evt.user_data.client_ip_address, '203.0.113.10');
  assert.equal(evt.user_data.fbp, 'fb.1.1700000000.12345');
  assert.equal(evt.user_data.fbc, 'fb.1.1700000000.AbCdEf');
  console.log('✓ 2. Deterministic event_id, custom_data & optional user_data handling');

  // 3. Consent declined skips CAPI even with valid token/pixel
  const declinedRes = await sendMetaCapiPurchase(sampleOrder, mockReq, { marketingConsent: false }, {
    pixelId: '1522595603024510',
    accessToken: 'dummy_server_token',
    fetchImpl: (async () => {
      throw new Error('Should not fetch when consent declined');
    }) as any,
  });
  assert.equal(declinedRes.sent, false);
  assert.equal(declinedRes.skipped, true);
  assert.equal(declinedRes.reason, 'marketing_consent_declined');
  console.log('✓ 3. Marketing consent declined skips CAPI');

  // 4. Meta API error & timeout never throw
  const errorRes = await sendMetaCapiPurchase(sampleOrder, mockReq, { marketingConsent: true }, {
    pixelId: '1522595603024510',
    accessToken: 'dummy_server_token',
    fetchImpl: (async () => ({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'Meta server error' } }),
    })) as any,
  });
  assert.equal(errorRes.sent, false);
  assert.equal(errorRes.statusCode, 500);

  const timeoutRes = await sendMetaCapiPurchase(sampleOrder, mockReq, { marketingConsent: true }, {
    pixelId: '1522595603024510',
    accessToken: 'dummy_server_token',
    fetchImpl: (async () => {
      const e: any = new Error('The operation was aborted');
      e.name = 'AbortError';
      throw e;
    }) as any,
  });
  assert.equal(timeoutRes.sent, false);
  assert.match(timeoutRes.error || '', /timed out/i);
  console.log('✓ 4. Meta API error & timeout handled safely without throwing');

  // 5. Duo pricing & AddToCart / InitiateCheckout parity
  const singleProduct: any = {
    id: 'tibra-natural-joint-oil-30ml',
    name: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    price: 1500,
    originalPrice: 1990,
  };
  const twoBottlesCalc = calculateItemPrice(singleProduct, 2, DEFAULT_PRICING_CONFIG);
  assert.equal(twoBottlesCalc.total, 2600);
  assert.equal(twoBottlesCalc.unitPrice, 1300);
  const cartSummary = calculateCartTotal([{ product: singleProduct, quantity: 2 }], DEFAULT_PRICING_CONFIG);
  assert.equal(cartSummary.subtotal, 2600);
  assert.equal(cartSummary.shippingFee, 0);
  assert.equal(cartSummary.grandTotal, 2600);
  console.log('✓ 5. Duo pricing (2 x single = Rs. 2,600) parity verified');

  // 6. Full api/orders.ts integration:
  // - New order with marketingConsent: true -> fires CAPI once + WhatsApp + inventory deduction
  // - Duplicate idempotencyKey -> returns deduplicated: true and does NOT fire CAPI again
  // - Direct Transfer 10% OFF & 5% OFF -> exact discounted total sent to CAPI
  // - Test order (isTestData: true) -> skips CAPI
  // - Failed DB insert -> skips CAPI
  const sqlAdapter = new MockOrderSql();
  const capiCalls: any[] = [];
  let whatsappCalls = 0;

  const handler = createOrdersHandler({
    getSql: async () => sqlAdapter.tag,
    disableRateLimit: true,
    sendWhatsApp: async () => {
      whatsappCalls++;
      return { dispatched: true, status: 'sent', confirmationStatus: 'pending_confirmation', messageId: 'wamid.test' };
    },
    sendMetaCapiPurchase: async (order, _req, consent) => {
      capiCalls.push({ orderNumber: order.orderNumber, total: order.total, marketingConsent: consent.marketingConsent });
      return { sent: consent.marketingConsent, skipped: !consent.marketingConsent, eventId: `purchase_${order.orderNumber}` };
    },
  });

  // 6a. Direct Transfer Full (10% OFF on 1500 + 200 = 1700 => 1530)
  const req1 = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    socket: { remoteAddress: '127.0.0.1' },
    body: {
      customerName: 'Test Buyer',
      customerPhone: '03001234567',
      shippingAddress: 'House 12, Block 8, Gulistan-e-Johar',
      city: 'Karachi',
      paymentMethod: 'Direct Transfer',
      paymentPlan: 'full',
      items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 1 }],
      idempotencyKey: 'idem-capi-1',
      marketingConsent: true,
      whatsappConsent: true,
    },
  };
  const res1 = createMockRes();
  await handler(req1, res1);
  assert.equal(res1.statusCode, 201);
  assert.equal(res1.body.order.total, 1530);
  assert.equal(capiCalls.length, 1);
  assert.equal(capiCalls[0].total, 1530);
  assert.equal(sqlAdapter.inventory.get('TN-PRO-030')?.stock, 99);
  assert.equal(whatsappCalls, 1);

  // 6b. Duplicate idempotency retry -> must NOT trigger CAPI again
  const res1Dup = createMockRes();
  await handler(req1, res1Dup);
  assert.equal(res1Dup.statusCode, 200);
  assert.equal(res1Dup.body.deduplicated, true);
  assert.equal(capiCalls.length, 1);
  assert.equal(sqlAdapter.inventory.get('TN-PRO-030')?.stock, 99);

  // 6c. Direct Transfer Half (5% OFF on 1700 = 1615)
  const reqHalf = {
    ...req1,
    body: {
      ...req1.body,
      paymentPlan: 'half',
      idempotencyKey: 'idem-capi-half',
    },
  };
  const resHalf = createMockRes();
  await handler(reqHalf, resHalf);
  assert.equal(resHalf.statusCode, 201);
  assert.equal(resHalf.body.order.total, 1615);
  assert.equal(capiCalls.length, 2);
  assert.equal(capiCalls[1].total, 1615);

  // 6d. Test order (isTestData: true) -> must NOT trigger CAPI
  const reqTest = {
    ...req1,
    body: {
      ...req1.body,
      idempotencyKey: 'idem-capi-test',
      isTestData: true,
    },
  };
  const resTest = createMockRes();
  await handler(reqTest, resTest);
  assert.equal(resTest.statusCode, 201);
  assert.equal(capiCalls.length, 2);

  // 6e. Failed DB insert -> must NOT trigger CAPI and must restore stock
  sqlAdapter.failNextInsert = true;
  const stockBeforeFail = sqlAdapter.inventory.get('TN-PRO-030')?.stock;
  const reqFail = {
    ...req1,
    body: {
      ...req1.body,
      idempotencyKey: 'idem-capi-fail',
    },
  };
  const resFail = createMockRes();
  await handler(reqFail, resFail);
  assert.equal(resFail.statusCode, 500);
  assert.equal(capiCalls.length, 2);
  assert.equal(sqlAdapter.inventory.get('TN-PRO-030')?.stock, stockBeforeFail);

  console.log('✓ 6. Order creation, idempotency, Direct Transfer 10%/5%, test orders, DB failure & WhatsApp verified');
  console.log('\nALL META CAPI & PIXEL PARITY TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
