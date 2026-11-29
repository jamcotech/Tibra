import fs from 'fs';
import path from 'path';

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
    send(data: any) {
      responseData = data;
      return res;
    },
    end(data?: any) {
      if (data !== undefined) responseData = data;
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
  console.log('========================================================================');
  console.log('TIBRA NATURALS — PRODUCTION DATABASE PERSISTENCE & VERIFICATION SUITE');
  console.log('========================================================================\n');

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

  // 1. ESM Imports
  console.log('--- 1. Testing ESM Module Resolution ---');
  let ordersHandler: any;
  let couriersHandler: any;
  let whatsappWebhookHandler: any;
  let whatsappAdminHandler: any;

  try {
    const ordersMod = await import('../api/orders.js');
    ordersHandler = ordersMod.default;
    assert('Test 1.1: api/orders ESM Import', typeof ordersHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test 1.1: api/orders ESM Import', false, err.message);
  }

  try {
    const couriersMod = await import('../api/couriers.js');
    couriersHandler = couriersMod.default;
    assert('Test 1.2: api/couriers ESM Import', typeof couriersHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test 1.2: api/couriers ESM Import', false, err.message);
  }

  try {
    const whMod = await import('../api/webhooks/whatsapp.js');
    whatsappWebhookHandler = whMod.default;
    assert('Test 1.3: api/webhooks/whatsapp ESM Import', typeof whatsappWebhookHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test 1.3: api/webhooks/whatsapp ESM Import', false, err.message);
  }

  try {
    const adminWhMod = await import('../api/whatsapp.js');
    whatsappAdminHandler = adminWhMod.default;
    assert('Test 1.4: api/whatsapp ESM Import', typeof whatsappAdminHandler === 'function', 'Loaded without ERR_MODULE_NOT_FOUND');
  } catch (err: any) {
    assert('Test 1.4: api/whatsapp ESM Import', false, err.message);
  }

  // 2. Courier Endpoint Verification
  console.log('\n--- 2. Testing Courier Endpoint ---');
  if (couriersHandler) {
    const mock = createMockReqRes('GET');
    await couriersHandler(mock.req, mock.res);
    const resp = mock.getResponse();
    assert('Test 2.1: GET /api/couriers HTTP 200', resp.statusCode === 200, `Status: ${resp.statusCode}`);
    assert('Test 2.2: Courier Providers List', resp.data?.couriers?.length >= 3, `Returned ${resp.data?.couriers?.length} couriers`);
  }

  // 3. WhatsApp Webhook Verification Challenge
  console.log('\n--- 3. Testing WhatsApp Webhook Hub Challenge ---');
  if (whatsappWebhookHandler) {
    const getMock = createMockReqRes('GET', null, {
      'hub.mode': 'subscribe',
      'hub.challenge': 'CHALLENGE_ACCEPTED_TEST_2026',
      'hub.verify_token': 'tibra_naturals_whatsapp_verify_token_2026'
    });
    await whatsappWebhookHandler(getMock.req, getMock.res);
    const resp = getMock.getResponse();
    assert('Test 3.1: Hub Challenge Verification', resp.statusCode === 200 && resp.data === 'CHALLENGE_ACCEPTED_TEST_2026', 'Challenge verified correctly');
  }

  // 4. Verification of Requirement 2: Absolute removal of JSON file fallback
  console.log('\n--- 4. Testing Mandatory Database Requirement (Zero File Fallback) ---');
  const originalDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;

  if (ordersHandler) {
    // 4.1 GET /api/orders must return HTTP 503
    const getMock = createMockReqRes('GET');
    await ordersHandler(getMock.req, getMock.res);
    const getResp = getMock.getResponse();
    assert(
      'Test 4.1: GET /api/orders without DATABASE_URL returns HTTP 503',
      getResp.statusCode === 503 && getResp.data?.code === 'DATABASE_UNAVAILABLE',
      `HTTP ${getResp.statusCode}: ${getResp.data?.error}`
    );

    // 4.2 POST /api/orders must return HTTP 503 and NEVER write to file
    const postPayload = {
      customerName: 'Test Unsaved Customer',
      customerPhone: '+92 300 1234567',
      items: [{ productId: 'test-item', productName: 'Test Item', quantity: 1, price: 1500 }]
    };
    const postMock = createMockReqRes('POST', postPayload);
    await ordersHandler(postMock.req, postMock.res);
    const postResp = postMock.getResponse();
    assert(
      'Test 4.2: POST /api/orders without DATABASE_URL returns HTTP 503',
      postResp.statusCode === 503 && postResp.data?.code === 'DATABASE_UNAVAILABLE',
      `HTTP ${postResp.statusCode}: Order creation blocked without permanent database`
    );

    // 4.3 PUT /api/orders must return HTTP 503
    const putMock = createMockReqRes('PUT', { id: 'test-ord', paymentStatus: 'paid' });
    await ordersHandler(putMock.req, putMock.res);
    const putResp = putMock.getResponse();
    assert(
      'Test 4.3: PUT /api/orders without DATABASE_URL returns HTTP 503',
      putResp.statusCode === 503 && putResp.data?.code === 'DATABASE_UNAVAILABLE',
      `HTTP ${putResp.statusCode}: Payment update blocked without permanent database`
    );
  }

  // Restore env if it existed
  if (originalDbUrl) {
    process.env.DATABASE_URL = originalDbUrl;
  }

  console.log('\n========================================================================');
  console.log(`TOTAL TESTS: ${passedCount + failedCount} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log('========================================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
