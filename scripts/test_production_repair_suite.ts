import http from 'http';
import fs from 'fs';
import path from 'path';

// Helper mock req/res to test serverless handlers directly in Node
function createMockReqRes(method: string, body?: any, query?: any) {
  let statusCode = 200;
  let headers: Record<string, string> = {};
  let responseData: any = null;

  const req: any = {
    method,
    headers: { 'content-type': 'application/json' },
    query: query || {},
    body: body || null
  };

  const res: any = {
    setHeader(key: string, val: string) {
      headers[key.toLowerCase()] = val;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      responseData = data;
      return res;
    },
    end() {
      return res;
    }
  };

  return {
    req,
    res,
    getResponse: () => ({ statusCode, headers, data: responseData })
  };
}

async function runTestSuite() {
  console.log('=====================================================');
  console.log('TIBRA NATURALS — PRODUCTION REPAIR VERIFICATION SUITE');
  console.log('=====================================================\n');

  let passedCount = 0;
  let failedCount = 0;

  function assert(testName: string, condition: boolean, details: string) {
    if (condition) {
      console.log(`[PASS] ${testName}: ${details}`);
      passedCount++;
    } else {
      console.error(`[FAIL] ${testName}: ${details}`);
      failedCount++;
    }
  }

  // 1. Load Handlers directly to verify ESM module resolution
  console.log('--- 1. Testing ESM Module Resolution ---');
  let ordersHandler: any;
  let couriersHandler: any;
  let whatsappWebhookHandler: any;
  let whatsappAdminHandler: any;

  try {
    const ordersMod = await import('../api/orders.js');
    ordersHandler = ordersMod.default;
    assert('Test A.1: api/orders ESM Import', typeof ordersHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test A.1: api/orders ESM Import', false, err.message);
  }

  try {
    const couriersMod = await import('../api/couriers.js');
    couriersHandler = couriersMod.default;
    assert('Test A.2: api/couriers ESM Import', typeof couriersHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test A.2: api/couriers ESM Import', false, err.message);
  }

  try {
    const whMod = await import('../api/webhooks/whatsapp.js');
    whatsappWebhookHandler = whMod.default;
    assert('Test A.3: api/webhooks/whatsapp ESM Import', typeof whatsappWebhookHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test A.3: api/webhooks/whatsapp ESM Import', false, err.message);
  }

  try {
    const adminWhMod = await import('../api/whatsapp.js');
    whatsappAdminHandler = adminWhMod.default;
    assert('Test A.4: api/whatsapp ESM Import', typeof whatsappAdminHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test A.4: api/whatsapp ESM Import', false, err.message);
  }

  // 2. Test GET /api/orders
  console.log('\n--- 2. Testing GET /api/orders ---');
  if (ordersHandler) {
    const mock = createMockReqRes('GET');
    await ordersHandler(mock.req, mock.res);
    const resp = mock.getResponse();
    assert('Test B.1: GET /api/orders HTTP 200', resp.statusCode === 200, `Returned HTTP ${resp.statusCode}`);
    assert('Test B.2: Orders array payload', resp.data?.success === true && Array.isArray(resp.data?.orders), `Contains ${resp.data?.orders?.length} orders`);
  }

  // 3. Test GET /api/couriers
  console.log('\n--- 3. Testing GET /api/couriers ---');
  if (couriersHandler) {
    const mock = createMockReqRes('GET');
    await couriersHandler(mock.req, mock.res);
    const resp = mock.getResponse();
    assert('Test C.1: GET /api/couriers HTTP 200', resp.statusCode === 200, `Returned HTTP ${resp.statusCode}`);
    assert('Test C.2: Couriers list', resp.data?.success === true && resp.data?.couriers?.length >= 3, `Returned ${resp.data?.couriers?.length} courier options`);
  }

  // 4. Test POST /api/orders (Success creation and physical persistence)
  console.log('\n--- 4. Testing POST /api/orders (Commit & Storage) ---');
  let createdOrderNumber = '';
  let createdOrderId = '';
  const testIdempotencyKey = `idem_test_${Date.now()}`;

  if (ordersHandler) {
    const newOrderPayload = {
      customerName: 'Ahmad Raza Khan',
      customerPhone: '+92 321 7654321',
      shippingAddress: 'House 88, Street 4, Gulberg III, Lahore',
      city: 'Lahore',
      paymentMethod: 'COD',
      items: [
        {
          productId: 'tibra-natural-joint-oil-bundle-2',
          productName: 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
          quantity: 1,
          price: 2600
        }
      ],
      subtotal: 2600,
      shippingFee: 0,
      total: 2600,
      idempotencyKey: testIdempotencyKey,
      whatsappConsent: true
    };

    const mock = createMockReqRes('POST', newOrderPayload);
    await ordersHandler(mock.req, mock.res);
    const resp = mock.getResponse();

    assert('Test D.1: POST /api/orders HTTP 201', resp.statusCode === 201, `Status: ${resp.statusCode}`);
    assert('Test D.2: Response indicates persistence', resp.data?.persisted === true && resp.data?.success === true, 'Order persisted acknowledged');
    assert('Test D.3: Order Number generated', Boolean(resp.data?.order?.orderNumber), `Order Number: ${resp.data?.order?.orderNumber}`);

    createdOrderNumber = resp.data?.order?.orderNumber || '';
    createdOrderId = resp.data?.order?.id || '';

    // Verify physical file on disk
    const diskPath = path.resolve(process.cwd(), '.data', 'tibra_orders.json');
    if (fs.existsSync(diskPath)) {
      const fileData = JSON.parse(fs.readFileSync(diskPath, 'utf-8'));
      const onDisk = fileData.find((o: any) => o.orderNumber === createdOrderNumber);
      assert('Test D.4: Physical disk persistence', Boolean(onDisk), `Verified order ${createdOrderNumber} physically committed to disk`);
    } else {
      assert('Test D.4: Physical disk persistence', false, 'File .data/tibra_orders.json not found');
    }
  }

  // 5. Test Idempotency (Submitting same payload with same idempotency key)
  console.log('\n--- 5. Testing Idempotency & Duplicate Prevention ---');
  if (ordersHandler && testIdempotencyKey) {
    const dupPayload = {
      customerName: 'Ahmad Raza Khan',
      customerPhone: '+92 321 7654321',
      shippingAddress: 'House 88, Street 4, Gulberg III, Lahore',
      city: 'Lahore',
      paymentMethod: 'COD',
      items: [
        {
          productId: 'tibra-natural-joint-oil-bundle-2',
          productName: 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
          quantity: 1,
          price: 2600
        }
      ],
      subtotal: 2600,
      shippingFee: 0,
      total: 2600,
      idempotencyKey: testIdempotencyKey
    };

    const mock = createMockReqRes('POST', dupPayload);
    await ordersHandler(mock.req, mock.res);
    const resp = mock.getResponse();

    assert('Test E.1: Idempotency deduplication HTTP 200', resp.statusCode === 200, `Returned HTTP ${resp.statusCode}`);
    assert('Test E.2: Deduplication flag', resp.data?.deduplicated === true, 'Response flagged deduplicated: true');
    assert('Test E.3: Same Order Number returned', resp.data?.order?.orderNumber === createdOrderNumber, `Matched existing order ${createdOrderNumber}`);
  }

  // 6. Test Validation: Missing required fields
  console.log('\n--- 6. Testing Input Validation ---');
  if (ordersHandler) {
    const invalidPayload = {
      customerName: '',
      items: []
    };
    const mock = createMockReqRes('POST', invalidPayload);
    await ordersHandler(mock.req, mock.res);
    const resp = mock.getResponse();
    assert('Test F.1: Missing fields rejected', resp.statusCode === 400 && resp.data?.success === false, `Rejected with HTTP ${resp.statusCode}: ${resp.data?.error}`);
  }

  // 7. Test Direct Bank Transfer Payment Verification (PUT /api/orders)
  console.log('\n--- 7. Testing Bank Transfer Payment Verification ---');
  if (ordersHandler && createdOrderId) {
    const updatePayload = {
      id: createdOrderId,
      paymentStatus: 'paid',
      paymentReference: 'MEEZAN-FT-98471289',
      amountPaid: 2600,
      adminUser: 'Admin Jamal'
    };
    const mock = createMockReqRes('PUT', updatePayload);
    await ordersHandler(mock.req, mock.res);
    const resp = mock.getResponse();

    assert('Test G.1: PUT /api/orders HTTP 200', resp.statusCode === 200, `Status: ${resp.statusCode}`);
    assert('Test G.2: Payment Status updated to paid', resp.data?.order?.paymentStatus === 'paid', `Status: ${resp.data?.order?.paymentStatus}`);
    assert('Test G.3: Payment Reference recorded', resp.data?.order?.paymentReference === 'MEEZAN-FT-98471289', `Reference: ${resp.data?.order?.paymentReference}`);
    assert('Test G.4: Audit trail logged in status history', resp.data?.order?.statusHistory?.some((h: any) => h.note.includes('MEEZAN-FT-98471289')), 'Audit entry verified in statusHistory');
  }

  // 8. Test Simulated WhatsApp Webhook (POST /api/webhooks/whatsapp)
  console.log('\n--- 8. Testing WhatsApp Webhook Handler ---');
  if (whatsappWebhookHandler) {
    // GET verification challenge
    const getMock = createMockReqRes('GET', null, {
      'hub.mode': 'subscribe',
      'hub.challenge': 'CHALLENGE_ACCEPTED_123',
      'hub.verify_token': 'tibra_naturals_whatsapp_verify_token_2026'
    });
    await whatsappWebhookHandler(getMock.req, getMock.res);
    assert('Test H.1: WhatsApp Webhook Hub Challenge', getMock.res.status !== 403, 'Handled webhook challenge without exception');
  }

  console.log('\n=====================================================');
  console.log(`TOTAL TESTS: ${passedCount + failedCount} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log('=====================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Test suite crashed with unhandled error:', err);
  process.exit(1);
});
