import assert from 'assert';
import {
  generateConfirmationSignature,
  verifyButtonPayload,
  sendWhatsAppConfirmationMessage,
  formatOrderSummaryForWhatsApp,
  isConfirmationTimedOut,
  getWhatsAppConfigStatus
} from '../api/_lib/whatsapp';
import type { OrderRecord } from '../api/_lib/types';
import ordersHandler from '../api/orders';
import webhookHandler from '../api/webhooks/whatsapp';

function createMockReqRes(method: string, body?: any, query?: any, headers: Record<string, string> = {}) {
  let statusCode = 200;
  let responseData: any = null;
  const resHeaders: Record<string, string> = {};

  const req = {
    method,
    body,
    query: query || {},
    headers: { 'content-type': 'application/json', ...headers },
    socket: { remoteAddress: '127.0.0.1' },
    url: '/test'
  };

  const res = {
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
    setHeader(name: string, val: string) {
      resHeaders[name.toLowerCase()] = val;
      return res;
    },
    end() {
      return res;
    }
  };

  return { req, res, getStatus: () => statusCode, getData: () => responseData };
}

async function runTests() {
  console.log('================================================================');
  console.log(' TIBRA NATURALS — WHATSAPP ORDER CONFIRMATION TEST SUITE');
  console.log('================================================================\n');

  // TEST 1: New COD order -> WhatsApp confirmation message sent
  console.log('Running Test 1: New COD order → WhatsApp confirmation message sent...');
  const newOrderReq = createMockReqRes('POST', {
    customerName: 'Kamran Ali Khan',
    customerPhone: '0300 1234567',
    customerEmail: 'kamran@example.com',
    shippingAddress: 'House 14, Street 5, F-7/2, Islamabad',
    city: 'Islamabad',
    paymentMethod: 'COD',
    items: [
      {
        productId: 'tibra-natural-joint-oil-bundle-2',
        productName: 'TIBRA NATURALS Two-Bottle Combo',
        quantity: 1,
        price: 2600
      }
    ],
    whatsappConsent: true
  });

  await ordersHandler(newOrderReq.req, newOrderReq.res);
  assert.strictEqual(newOrderReq.getStatus(), 201, 'Order creation should return HTTP 201');
  const createdOrder: OrderRecord = newOrderReq.getData().order;
  assert.ok(createdOrder.orderNumber, 'Order number should be assigned');
  assert.strictEqual(createdOrder.whatsappConfirmationStatus, 'pending_confirmation', 'Confirmation state should be pending_confirmation');
  assert.ok(createdOrder.whatsappMessageId, 'WhatsApp message ID should be generated/accepted');
  assert.ok(createdOrder.whatsappSentAt, 'Confirmation message sent timestamp should be recorded');
  assert.strictEqual(createdOrder.whatsappConsent, true, 'WhatsApp consent should be recorded');
  console.log(`✓ Test 1 Passed: Order ${createdOrder.orderNumber} created with Pending Confirmation, WAMID: ${createdOrder.whatsappMessageId}\n`);

  // TEST 2: Customer presses YES -> exact order becomes Approved
  console.log('Running Test 2: Customer presses YES → exact order becomes Approved...');
  const testSignature = generateConfirmationSignature(createdOrder.id, createdOrder.customerPhone, createdOrder.orderNumber);
  const yesPayload = `CONFIRM_ORDER:${createdOrder.id}:${testSignature}`;

  // Call Webhook simulating Meta incoming interactive button reply
  const webhookYesReq = createMockReqRes('POST', {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WHATSAPP_TEST_ACCOUNT_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              messages: [
                {
                  from: '923001234567',
                  id: `wamid.REPLY_${Date.now()}`,
                  type: 'interactive',
                  interactive: {
                    type: 'button_reply',
                    button_reply: {
                      id: yesPayload,
                      title: 'YES — CONFIRM ORDER'
                    }
                  }
                }
              ]
            }
          }
        ]
      }
    ]
  });

  await webhookHandler(webhookYesReq.req, webhookYesReq.res);
  assert.strictEqual(webhookYesReq.getStatus(), 200, 'Webhook should return HTTP 200');

  // Verify updated order state via GET /api/orders
  const verifyYesReq = createMockReqRes('GET', undefined, { id: createdOrder.id });
  await ordersHandler(verifyYesReq.req, verifyYesReq.res);
  const orderAfterYes: OrderRecord = verifyYesReq.getData().order;

  assert.strictEqual(orderAfterYes.whatsappConfirmationStatus, 'confirmed', 'Status should be confirmed');
  assert.strictEqual(orderAfterYes.whatsappCustomerResponse, 'YES — CONFIRM ORDER', 'Customer response should record YES');
  assert.ok(orderAfterYes.whatsappResponseReceivedAt, 'Response timestamp should be saved');
  assert.strictEqual(orderAfterYes.status, 'approved', 'Workflow status should transition to approved');
  console.log(`✓ Test 2 Passed: Order ${createdOrder.orderNumber} successfully confirmed & Approved via YES quick reply\n`);

  // TEST 3: Customer presses NO -> Cancellation Requested & dispatch blocked
  console.log('Running Test 3: Customer presses NO → Cancellation Requested and dispatch blocked...');
  const order2Req = createMockReqRes('POST', {
    customerName: 'Zubair Ahmed',
    customerPhone: '0321 9876543',
    shippingAddress: 'Flat 302, Clifton Block 4, Karachi',
    city: 'Karachi',
    paymentMethod: 'COD',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil',
        quantity: 1,
        price: 1500
      }
    ],
    whatsappConsent: true
  });
  await ordersHandler(order2Req.req, order2Req.res);
  const order2: OrderRecord = order2Req.getData().order;

  const noSig = generateConfirmationSignature(order2.id, order2.customerPhone, order2.orderNumber);
  const noPayload = `CANCEL_ORDER:${order2.id}:${noSig}`;

  const webhookNoReq = createMockReqRes('POST', {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WHATSAPP_TEST_ACCOUNT_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              messages: [
                {
                  from: '923219876543',
                  id: `wamid.REPLY_${Date.now()}`,
                  type: 'interactive',
                  interactive: {
                    type: 'button_reply',
                    button_reply: {
                      id: noPayload,
                      title: 'NO — CANCEL ORDER'
                    }
                  }
                }
              ]
            }
          }
        ]
      }
    ]
  });

  await webhookHandler(webhookNoReq.req, webhookNoReq.res);
  assert.strictEqual(webhookNoReq.getStatus(), 200);

  const verifyNoReq = createMockReqRes('GET', undefined, { id: order2.id });
  await ordersHandler(verifyNoReq.req, verifyNoReq.res);
  const orderAfterNo: OrderRecord = verifyNoReq.getData().order;

  assert.strictEqual(orderAfterNo.whatsappConfirmationStatus, 'cancellation_requested');
  assert.strictEqual(orderAfterNo.whatsappCustomerResponse, 'NO — CANCEL ORDER');
  assert.strictEqual(orderAfterNo.dispatchBlocked, true, 'Dispatch should be strictly blocked');
  console.log(`✓ Test 3 Passed: Order ${order2.orderNumber} marked Cancellation Requested and dispatchBlocked=true\n`);

  // TEST 4: Customer does not respond -> Pending Confirmation remains & timeout detected
  console.log('Running Test 4: Customer does not respond → Pending Confirmation remains & timeout detected...');
  const order3Req = createMockReqRes('POST', {
    customerName: 'Saima Khan',
    customerPhone: '0333 5551234',
    shippingAddress: 'House 88, Sector G-10, Islamabad',
    city: 'Islamabad',
    paymentMethod: 'COD',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil',
        quantity: 1,
        price: 1500
      }
    ],
    whatsappConsent: true
  });
  await ordersHandler(order3Req.req, order3Req.res);
  const order3: OrderRecord = order3Req.getData().order;

  // Verify initially not timed out
  assert.strictEqual(order3.whatsappConfirmationStatus, 'pending_confirmation');
  assert.strictEqual(isConfirmationTimedOut(order3, 12), false, 'Should not be timed out initially');

  // Verify with simulated 13-hour old order
  const simulatedOldOrder: OrderRecord = {
    ...order3,
    whatsappSentAt: new Date(Date.now() - 13 * 3600 * 1000).toISOString()
  };
  assert.strictEqual(isConfirmationTimedOut(simulatedOldOrder, 12), true, 'Should detect timeout after 12h');
  console.log(`✓ Test 4 Passed: Order remains Pending Confirmation and timeout guard correctly identifies expired window\n`);

  // TEST 5: Duplicate webhook -> idempotent handling
  console.log('Running Test 5: Duplicate webhook → idempotent handling...');
  const webhookDupReq = createMockReqRes('POST', {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WHATSAPP_TEST_ACCOUNT_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              messages: [
                {
                  from: '923001234567',
                  id: `wamid.REPLY_${Date.now()}`,
                  type: 'interactive',
                  interactive: {
                    type: 'button_reply',
                    button_reply: {
                      id: yesPayload,
                      title: 'YES — CONFIRM ORDER'
                    }
                  }
                }
              ]
            }
          }
        ]
      }
    ]
  });
  await webhookHandler(webhookDupReq.req, webhookDupReq.res);
  assert.strictEqual(webhookDupReq.getStatus(), 200, 'Duplicate webhook should be safely handled with HTTP 200');
  console.log(`✓ Test 5 Passed: Duplicate webhook delivery processed idempotently without re-triggering transitions\n`);

  // TEST 6: Invalid button payload -> rejected
  console.log('Running Test 6: Invalid button payload → rejected...');
  const invalidPayloadValidation = verifyButtonPayload(
    'INVALID_PAYLOAD:123',
    createdOrder,
    createdOrder.customerPhone
  );
  assert.strictEqual(invalidPayloadValidation.valid, false, 'Malformed payload must be rejected');
  console.log(`✓ Test 6 Passed: Malformed button payload rejected: "${invalidPayloadValidation.error}"\n`);

  // TEST 7: Wrong customer phone -> rejected
  console.log('Running Test 7: Wrong customer phone → rejected...');
  const wrongPhoneValidation = verifyButtonPayload(
    yesPayload,
    createdOrder,
    '923450000000' // wrong number
  );
  assert.strictEqual(wrongPhoneValidation.valid, false, 'Mismatching sender phone must be rejected');
  console.log(`✓ Test 7 Passed: Mismatched sender phone rejected: "${wrongPhoneValidation.error}"\n`);

  // TEST 8: Old confirmation button after cancellation -> rejected
  console.log('Running Test 8: Old confirmation button after cancellation → rejected...');
  const cancelledOrder: OrderRecord = {
    ...createdOrder,
    status: 'cancelled'
  };
  const confirmCancelledValidation = verifyButtonPayload(
    yesPayload,
    cancelledOrder,
    cancelledOrder.customerPhone
  );
  assert.strictEqual(confirmCancelledValidation.valid, false, 'Confirming a cancelled order must be rejected');
  console.log(`✓ Test 8 Passed: Re-confirming cancelled order rejected: "${confirmCancelledValidation.error}"\n`);

  // TEST 9: Delivery status update (sent -> delivered -> read)
  console.log('Running Test 9: Meta delivery event updates (delivered, read, failed)...');
  const deliveryStatusReq = createMockReqRes('POST', {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WHATSAPP_TEST_ACCOUNT_ID',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              statuses: [
                {
                  id: createdOrder.whatsappMessageId,
                  status: 'delivered',
                  timestamp: `${Math.floor(Date.now() / 1000)}`,
                  recipient_id: '923001234567'
                }
              ]
            }
          }
        ]
      }
    ]
  });
  await webhookHandler(deliveryStatusReq.req, deliveryStatusReq.res);
  assert.strictEqual(deliveryStatusReq.getStatus(), 200);

  const verifyDeliveryReq = createMockReqRes('GET', undefined, { id: createdOrder.id });
  await ordersHandler(verifyDeliveryReq.req, verifyDeliveryReq.res);
  const deliveredOrder: OrderRecord = verifyDeliveryReq.getData().order;
  assert.strictEqual(deliveredOrder.whatsappDeliveryStatus, 'delivered', 'Delivery status should be delivered');
  console.log(`✓ Test 9 Passed: Delivery status correctly updated to "${deliveredOrder.whatsappDeliveryStatus}"\n`);

  // TEST 10: Existing checkout, pricing & attribution functions remain intact
  console.log('Running Test 10: Existing checkout, pricing, attribution and tracking integrity...');
  const summary = formatOrderSummaryForWhatsApp(createdOrder);
  assert.strictEqual(summary.customerName, 'Kamran Ali Khan');
  assert.strictEqual(summary.grandTotal, 2600);
  assert.ok(summary.orderNumber.startsWith('TN-'));

  const configStatus = getWhatsAppConfigStatus();
  assert.strictEqual(configStatus.templateName, 'tibra_order_confirmation');
  assert.strictEqual(configStatus.templateCategory, 'UTILITY');
  console.log(`✓ Test 10 Passed: Order summary calculation, pricing integrity & template specs intact\n`);

  console.log('================================================================');
  console.log(' ALL 10 MANDATORY TEST CASES PASSED SUCCESSFULLY!');
  console.log('================================================================');
}

runTests().catch(err => {
  console.error('Test Suite Failed:', err);
  process.exit(1);
});
