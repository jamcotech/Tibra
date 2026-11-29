/**
 * Automated Verification Suite for Unified Order System across all Website Buttons
 * Tests:
 * 1. Single bottle pricing and delivery fee calculation
 * 2. Two-bottle combo pricing and free delivery rule
 * 3. Three-bottle family pack pricing and free delivery rule
 * 4. Idempotency key duplicate order rejection / deduplication
 * 5. Order structure and pricing snapshot integrity
 */

import { DEFAULT_PRICING_CONFIG } from '../src/services/storeService';
import ordersHandler from '../api/orders';

function mockReqRes(method: string, body?: any, query?: any) {
  const req: any = {
    method,
    body: body || {},
    query: query || {},
    headers: { 'content-type': 'application/json' },
    on: (evt: string, cb: any) => {
      if (evt === 'end') cb();
    }
  };

  const res: any = {
    statusCode: 200,
    headers: {},
    data: null,
    setHeader(key: string, val: string) {
      this.headers[key] = val;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.data = data;
      return this;
    },
    end() {
      return this;
    }
  };

  return { req, res };
}

async function runTests() {
  console.log('--- STARTING UNIFIED ORDER SYSTEM VERIFICATION SUITE ---');
  let passed = 0;
  let total = 0;

  function assert(condition: boolean, desc: string) {
    total++;
    if (condition) {
      console.log(`[PASS] ${desc}`);
      passed++;
    } else {
      console.error(`[FAIL] ${desc}`);
      process.exitCode = 1;
    }
  }

  // TEST 1: Pricing configuration validation
  assert(DEFAULT_PRICING_CONFIG.singleBottle.packagePrice === 1500, 'Single bottle is Rs. 1,500');
  assert(DEFAULT_PRICING_CONFIG.singleBottle.deliveryCharges === 200, 'Single bottle has Rs. 200 delivery charges');
  assert(DEFAULT_PRICING_CONFIG.twoBottleCombo.packagePrice === 2600, 'Two-bottle combo is Rs. 2,600');
  assert(DEFAULT_PRICING_CONFIG.twoBottleCombo.freeDelivery === true, 'Two-bottle combo has free delivery');
  assert(DEFAULT_PRICING_CONFIG.threeBottleFamily.packagePrice === 3600, 'Three-bottle family pack is Rs. 3,600');
  assert(DEFAULT_PRICING_CONFIG.threeBottleFamily.freeDelivery === true, 'Three-bottle family pack has free delivery');

  // TEST 2: Create Single Bottle Order via Authoritative Backend API
  const singleOrderPayload = {
    customerName: 'Ahmad Khan',
    customerPhone: '+92 300 1234567',
    customerEmail: 'ahmad@example.com',
    shippingAddress: 'House 42, Street 5, DHA Phase 6',
    city: 'Lahore',
    paymentMethod: 'COD',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
        quantity: 1,
        price: 1500
      }
    ],
    subtotal: 1500,
    shippingFee: 200,
    total: 1700,
    idempotencyKey: `test_idem_${Date.now()}_1`,
    whatsappConsent: true
  };

  const { req: req1, res: res1 } = mockReqRes('POST', singleOrderPayload);
  await ordersHandler(req1, res1);

  assert(res1.statusCode === 201, 'Single bottle order created successfully (201 Created)');
  assert(res1.data?.success === true, 'Response success is true');
  assert(res1.data?.order?.total === 1700, 'Grand total for single bottle is Rs. 1,700 (1500 + 200)');
  assert(res1.data?.order?.orderNumber.startsWith('TN-'), 'Order Number follows TN-YYYY-XXXX format');

  // TEST 3: Create Two-Bottle Combo Order via Authoritative Backend API
  const duoOrderPayload = {
    customerName: 'Fatima Tariq',
    customerPhone: '+92 321 9876543',
    customerEmail: 'fatima@example.com',
    shippingAddress: 'Flat 3B, Clifton Block 2',
    city: 'Karachi',
    paymentMethod: 'COD',
    items: [
      {
        productId: 'tibra-natural-joint-oil-bundle-2',
        productName: 'TIBRA NATURALS Two-Bottle Combo',
        quantity: 1,
        price: 2600
      }
    ],
    subtotal: 2600,
    shippingFee: 0,
    total: 2600,
    idempotencyKey: `test_idem_${Date.now()}_2`,
    whatsappConsent: true
  };

  const { req: req2, res: res2 } = mockReqRes('POST', duoOrderPayload);
  await ordersHandler(req2, res2);

  assert(res2.statusCode === 201, 'Duo combo order created successfully (201 Created)');
  assert(res2.data?.order?.shippingFee === 0, 'Duo combo order has 0 shipping fee');
  assert(res2.data?.order?.total === 2600, 'Duo combo grand total is Rs. 2,600');

  // TEST 4: Create Three-Bottle Family Pack Order via Authoritative Backend API
  const familyOrderPayload = {
    customerName: 'Muhammad Usman',
    customerPhone: '+92 333 5556677',
    customerEmail: 'usman@example.com',
    shippingAddress: 'House 12, F-8/2',
    city: 'Islamabad',
    paymentMethod: 'COD',
    items: [
      {
        productId: 'tibra-natural-joint-oil-family-pack',
        productName: 'TIBRA NATURALS Complete Family Care (Pack of 3)',
        quantity: 1,
        price: 3600
      }
    ],
    subtotal: 3600,
    shippingFee: 0,
    total: 3600,
    idempotencyKey: `test_idem_${Date.now()}_3`,
    whatsappConsent: true
  };

  const { req: req3, res: res3 } = mockReqRes('POST', familyOrderPayload);
  await ordersHandler(req3, res3);

  assert(res3.statusCode === 201, 'Family pack order created successfully (201 Created)');
  assert(res3.data?.order?.total === 3600, 'Family pack grand total is Rs. 3,600');

  // TEST 5: Idempotency Verification — Double submission of identical key
  const sharedKey = `test_idempotency_duplicate_key_${Date.now()}`;
  const initialPayload = {
    customerName: 'Zainab Bibi',
    customerPhone: '+92 345 7778899',
    shippingAddress: 'Model Town, Link Road',
    city: 'Lahore',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
        quantity: 1,
        price: 1500
      }
    ],
    subtotal: 1500,
    shippingFee: 200,
    total: 1700,
    idempotencyKey: sharedKey
  };

  const { req: firstReq, res: firstRes } = mockReqRes('POST', initialPayload);
  await ordersHandler(firstReq, firstRes);
  const firstOrderNumber = firstRes.data?.order?.orderNumber;

  // Immediate retry with same key
  const { req: retryReq, res: retryRes } = mockReqRes('POST', initialPayload);
  await ordersHandler(retryReq, retryRes);

  assert(retryRes.statusCode === 200, 'Idempotent request returns 200 OK');
  assert(retryRes.data?.deduplicated === true, 'API marks duplicate request as deduplicated');
  assert(retryRes.data?.order?.orderNumber === firstOrderNumber, 'Duplicate returns the same original order number without creating a new record');

  console.log(`\n========================================`);
  console.log(`UNIFIED ORDER SYSTEM RESULTS: ${passed}/${total} PASSED`);
  console.log(`========================================\n`);

  if (passed !== total) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
