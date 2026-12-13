import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { createOrdersHandler } from '../api/orders.ts';
import { createAdminAuthHandler } from '../api/admin-auth.ts';
import { ADMIN_SESSION_COOKIE_NAME } from '../api/_lib/adminAuth.ts';

/**
 * Isolated In-Memory SQL Adapter mimicking Neon PostgreSQL tagged template queries
 * for safe local functional & concurrency testing (never touches production DB).
 */
class IsolatedTestSql {
  orders: any[] = [];
  sessions: Map<string, { session_hash: string; email: string; csrf_token: string; expires_at: string }> = new Map();
  counters: Map<number, number> = new Map();
  inventory: Map<string, { sku: string; product_id: string; product_name: string; stock: number; threshold: number; is_reconciled: boolean }> = new Map([
    ['TN-PRO-030', { sku: 'TN-PRO-030', product_id: 'tibra-natural-joint-oil-30ml', product_name: 'TIBRA NATURALS Pain Relief Oil (30 ML)', stock: 1500, threshold: 25, is_reconciled: false }],
    ['TN-PRO-060-DUO', { sku: 'TN-PRO-060-DUO', product_id: 'tibra-natural-joint-oil-bundle-2', product_name: 'TIBRA NATURALS Two-Bottle Combo', stock: 800, threshold: 15, is_reconciled: false }],
    ['TN-PRO-090-TRI', { sku: 'TN-PRO-090-TRI', product_id: 'tibra-natural-joint-oil-family-pack', product_name: 'TIBRA NATURALS Complete Family Care (Pack of 3)', stock: 500, threshold: 10, is_reconciled: false }]
  ]);
  simulateFailure = false;

  // Tagged template executor
  tag = async (strings: TemplateStringsArray, ...values: any[]): Promise<any[]> => {
    // Simulate tiny async I/O latency (1-3ms) to test concurrency interleaving
    await new Promise(r => setTimeout(r, 1));
    if (this.simulateFailure) {
      throw new Error('Simulated temporary database failure');
    }

    const sqlText = strings.join('?').replace(/\s+/g, ' ').trim();

    // 0. Admin Sessions (create, lookup, cleanup, delete)
    if (sqlText.startsWith('INSERT INTO tibra_admin_sessions')) {
      const [session_hash, email, csrf_token, expires_at] = values;
      this.sessions.set(session_hash, { session_hash, email, csrf_token, expires_at });
      return [];
    }
    if (sqlText.startsWith('SELECT email, csrf_token, expires_at FROM tibra_admin_sessions')) {
      const row = this.sessions.get(values[0]);
      return row ? [row] : [];
    }
    if (sqlText.startsWith('DELETE FROM tibra_admin_sessions WHERE expires_at')) {
      const now = Date.now();
      for (const [k, v] of this.sessions.entries()) {
        if (new Date(v.expires_at).getTime() <= now) this.sessions.delete(k);
      }
      return [];
    }
    if (sqlText.startsWith('DELETE FROM tibra_admin_sessions WHERE session_hash = ?')) {
      this.sessions.delete(values[0]);
      return [];
    }

    // 1. Idempotency lookup
    if (sqlText.startsWith('SELECT * FROM tibra_orders WHERE idempotency_key = ?')) {
      const key = values[0];
      return this.orders.filter(o => o.idempotency_key === key).slice(0, 1);
    }

    // 2. Single ID lookup
    if (sqlText.startsWith('SELECT * FROM tibra_orders WHERE id = ?')) {
      const id = values[0];
      return this.orders.filter(o => o.id === id).slice(0, 1);
    }

    // 3. Bulk ID lookup
    if (sqlText.startsWith('SELECT * FROM tibra_orders WHERE id = ANY(?)')) {
      const ids = new Set(values[0] || []);
      return this.orders.filter(o => ids.has(o.id));
    }

    // 4. Atomic stock check & reservation (respects is_reconciled)
    if (sqlText.startsWith('UPDATE tibra_inventory SET stock = CASE WHEN is_reconciled')) {
      const [qty, , sku] = values;
      const item = this.inventory.get(sku);
      if (!item) return [];
      if (item.is_reconciled && item.stock < qty) return [];
      item.stock = item.is_reconciled ? item.stock - qty : Math.max(0, item.stock - qty);
      return [{ stock: item.stock, is_reconciled: item.is_reconciled }];
    }

    // 4b. Admin Inventory Reconciliation
    if (sqlText.startsWith('UPDATE tibra_inventory SET stock = ?, threshold = ?, is_reconciled = true')) {
      const [stock, threshold, sku] = values;
      const item = this.inventory.get(sku);
      if (!item) return [];
      item.stock = stock;
      item.threshold = threshold;
      item.is_reconciled = true;
      return [item];
    }

    // 4c. Admin Inventory GET
    if (sqlText.startsWith('SELECT sku, product_id, product_name, stock, threshold, is_reconciled')) {
      return Array.from(this.inventory.values());
    }

    // 5. Stock rollback
    if (sqlText.startsWith('UPDATE tibra_inventory SET stock = stock + ?')) {
      const [qty, sku] = values;
      const item = this.inventory.get(sku);
      if (item) item.stock += qty;
      return [];
    }

    // 6. Atomic yearly sequence counter
    if (sqlText.startsWith('INSERT INTO tibra_order_counters')) {
      const year = values[0];
      const next = (this.counters.get(year) || 0) + 1;
      this.counters.set(year, next);
      return [{ last_seq: next }];
    }

    // 7. Insert order with ON CONFLICT (idempotency_key) DO NOTHING
    if (sqlText.startsWith('INSERT INTO tibra_orders')) {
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

      if (idempotency_key && this.orders.some(o => o.idempotency_key === idempotency_key)) {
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
        whatsapp_consent_timestamp: whatsapp_consent_timestamp || null,
        whatsapp_consent_wording: 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
        whatsapp_confirmation_token,
        dispatch_blocked: false,
        idempotency_key,
        status_history: typeof status_history === 'string' ? JSON.parse(status_history) : status_history,
        pricing_snapshot: typeof pricing_snapshot === 'string' ? JSON.parse(pricing_snapshot) : pricing_snapshot,
        recovered_from_local_storage: false,
        is_test_data: Boolean(is_test_data),
        whatsapp_retry_count: 0,
        created_at: nowIso,
        updated_at: nowIso
      };

      this.orders.unshift(row);
      return [row];
    }

    // 8. Paginated COUNT(*)
    if (sqlText.startsWith('SELECT COUNT(*)::int as total FROM tibra_orders')) {
      const [showTest, cutoffIso, , toIso, , statusVal, , searchPattern] = values;
      const filtered = this.filterRows(showTest, cutoffIso, toIso, statusVal, searchPattern);
      return [{ total: filtered.length }];
    }

    // 9. Paginated SELECT *
    if (sqlText.includes('LIMIT ? OFFSET ?')) {
      const showTest = values[0];
      const cutoffIso = values[1];
      const toIso = values[3];
      const statusVal = values[5];
      const searchPattern = values[7];
      const limit = Number(values[values.length - 2]);
      const offset = Number(values[values.length - 1]);
      const filtered = this.filterRows(showTest, cutoffIso, toIso, statusVal, searchPattern);
      return filtered.slice(offset, offset + limit);
    }

    // 10. Status counts GROUP BY
    if (sqlText.startsWith('SELECT status, COUNT(*)::int as count FROM tibra_orders')) {
      const [showTest, cutoffIso, , toIso] = values;
      const filtered = this.filterRows(showTest, cutoffIso, toIso, null, null);
      const map = new Map<string, number>();
      for (const r of filtered) {
        map.set(r.status, (map.get(r.status) || 0) + 1);
      }
      return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
    }

    // 11. Incremental polling (?since=)
    if (sqlText.includes('updated_at > ?')) {
      const sinceIso = values[0];
      return this.orders.filter(o => !o.is_test_data && o.updated_at > sinceIso);
    }

    // 12. Bulk status UPDATE
    if (sqlText.startsWith('UPDATE tibra_orders SET status = ?')) {
      const [targetStatus, historyJson, id, prevStatusCheck] = values;
      const ord = this.orders.find(o => o.id === id && o.status !== prevStatusCheck);
      if (ord) {
        ord.status = targetStatus;
        ord.status_history = historyJson;
        ord.updated_at = new Date().toISOString();
      }
      return [];
    }

    // 13. WhatsApp retry / status UPDATE
    if (sqlText.startsWith('UPDATE tibra_orders SET whatsapp_delivery_status = ?')) {
      const [delivStatus, confStatus, sentAt, msgId, errMsg, id] = values;
      const ord = this.orders.find(o => o.id === id);
      if (ord) {
        ord.whatsapp_delivery_status = delivStatus;
        ord.whatsapp_confirmation_status = confStatus;
        ord.whatsapp_sent_at = sentAt;
        ord.whatsapp_message_id = msgId;
        ord.whatsapp_last_error = errMsg;
        ord.whatsapp_retry_count = (ord.whatsapp_retry_count || 0) + 1;
        ord.updated_at = new Date().toISOString();
        return [ord];
      }
      return [];
    }

    return [];
  };

  private filterRows(showTest: boolean, cutoffIso: string | null, toIso: string | null, statusVal: string | null, searchPattern: string | null) {
    return this.orders.filter(o => {
      if (!showTest && o.is_test_data) return false;
      if (cutoffIso && o.created_at < cutoffIso) return false;
      if (toIso && o.created_at > toIso) return false;
      if (statusVal && o.status !== statusVal) return false;
      if (searchPattern) {
        const q = searchPattern.replace(/%/g, '').toLowerCase();
        const hay = `${o.order_number} ${o.customer_phone} ${o.customer_name} ${o.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
}

function invokeHandler(handler: any, { method = 'GET', url = '/api/orders', headers = {}, body = undefined }: any) {
  return new Promise<{ statusCode: number; body: any; durationMs: number }>((resolve) => {
    const start = performance.now();
    let statusCode = 200;
    const resHeaders: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => { resHeaders[k] = v; },
      status: (code: number) => {
        statusCode = code;
        return res;
      },
      json: (data: any) => {
        resolve({ statusCode, body: data, durationMs: performance.now() - start });
      },
      end: () => {
        resolve({ statusCode, body: null, durationMs: performance.now() - start });
      }
    };
    const req = {
      method,
      url,
      headers: { host: 'localhost', ...headers },
      body
    };
    handler(req, res);
  });
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runTests() {
  const db = new IsolatedTestSql();
  let whatsappShouldFail = false;

  const TEST_SESSION_SECRET = 'isolated_test_admin_session_secret_2026_secure';
  const TEST_ADMIN_EMAIL = 'admin@tibranaturals.com';
  const TEST_ADMIN_HASH = bcrypt.hashSync('SuperSecureTestPass123!', 4);

  const authHandler = createAdminAuthHandler({
    getSql: async () => db.tag,
    getCreds: () => ({ email: TEST_ADMIN_EMAIL, passwordHash: TEST_ADMIN_HASH, secret: TEST_SESSION_SECRET }),
    disableRateLimit: true
  });

  // Invalid login test
  const badLogin = await invokeHandler(authHandler, {
    method: 'POST',
    body: { email: TEST_ADMIN_EMAIL, password: 'WrongPassword' }
  });
  assert.equal(badLogin.statusCode, 401, 'Invalid password must return 401');

  // Valid login -> extract HttpOnly cookie + CSRF token
  let setCookies: string[] = [];
  const loginRes = await new Promise<{ statusCode: number; body: any }>((resolve) => {
    const res: any = {
      setHeader: (k: string, v: any) => {
        if (k.toLowerCase() === 'set-cookie') setCookies = Array.isArray(v) ? v : [String(v)];
      },
      status: (c: number) => { res._code = c; return res; },
      json: (d: any) => resolve({ statusCode: res._code || 200, body: d })
    };
    authHandler({ method: 'POST', headers: { host: 'localhost' }, body: { email: TEST_ADMIN_EMAIL, password: 'SuperSecureTestPass123!' } }, res);
  });
  assert.equal(loginRes.statusCode, 200);
  assert.equal(loginRes.body.authenticated, true);
  assert.ok(loginRes.body.csrfToken, 'Login must return csrfToken');
  const sessionCookiePair = setCookies.find(c => c.startsWith(`${ADMIN_SESSION_COOKIE_NAME}=`))!.split(';')[0];
  const adminAuthHeaders = {
    cookie: sessionCookiePair,
    'x-csrf-token': loginRes.body.csrfToken
  };

  const handler = createOrdersHandler({
    getSql: async () => db.tag,
    disableRateLimit: true,
    adminSessionSecret: TEST_SESSION_SECRET,
    sendWhatsApp: async (order) => {
      if (whatsappShouldFail) {
        return { dispatched: false, status: 'failed', confirmationStatus: 'message_failed', error: 'Mock Meta 503' };
      }
      return { dispatched: true, status: 'sent', confirmationStatus: 'pending_confirmation', messageId: `mock_wamid_${order.orderNumber}` };
    }
  });

  // Handler with missing secret (must return 503 on admin endpoints)
  const unconfiguredHandler = createOrdersHandler({
    getSql: async () => db.tag,
    disableRateLimit: true,
    adminSessionSecret: null
  });

  console.log('--- 1. FUNCTIONAL TESTS ---');

  // Test A: Sequential Order Numbering & Trusted Server-Side Price Calculation
  const tamperedRes = await invokeHandler(handler, {
    method: 'POST',
    body: {
      customerName: 'Test Buyer One',
      customerPhone: '03001234567',
      shippingAddress: 'House 10, Gulberg, Lahore',
      city: 'Lahore',
      orderNumber: 'TN-FAKE-9999', // Should be ignored!
      items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 1, price: 1 }], // Price tampered to Rs. 1!
      total: 1,
      idempotencyKey: 'idem-func-1'
    }
  });
  assert.equal(tamperedRes.statusCode, 201);
  assert.equal(tamperedRes.body.order.orderNumber, `TN-${new Date().getFullYear()}-000001`);
  assert.equal(tamperedRes.body.order.subtotal, 1500, 'Server must enforce canonical price 1500');
  assert.equal(tamperedRes.body.order.shippingFee, 200, 'Server must add 200 shipping below 2600');
  assert.equal(tamperedRes.body.order.total, 1700, 'Server must compute total 1700');
  console.log('✓ Sequential TN-YYYY-000001 & server-side pricing validation passed');

  // Test B: Double-Click / Simultaneous Same Idempotency Key (5 concurrent requests)
  const stockBeforeIdem = db.inventory.get('TN-PRO-060-DUO')!.stock;
  const doubleClicks = await Promise.all(
    Array.from({ length: 5 }, () =>
      invokeHandler(handler, {
        method: 'POST',
        body: {
          customerName: 'Double Click User',
          customerPhone: '03219876543',
          shippingAddress: 'Street 5, Clifton, Karachi',
          city: 'Karachi',
          items: [{ productId: 'tibra-natural-joint-oil-bundle-2', quantity: 1 }],
          idempotencyKey: 'idem-double-click-xyz'
        }
      })
    )
  );
  const uniqueOrderNums = new Set(doubleClicks.map(r => r.body.order.orderNumber));
  assert.equal(uniqueOrderNums.size, 1, 'All 5 simultaneous retries with same idempotencyKey must return the exact same order');
  assert.equal(db.inventory.get('TN-PRO-060-DUO')!.stock, stockBeforeIdem - 1, 'Stock must only be deducted once');
  console.log('✓ Simultaneous idempotency deduplication & single stock deduction passed');

  // Test C: WhatsApp Failure Isolation + Retry
  whatsappShouldFail = true;
  const waFailRes = await invokeHandler(handler, {
    method: 'POST',
    body: {
      customerName: 'WA Failure Isolation',
      customerPhone: '03331112233',
      shippingAddress: 'Sector F-8, Islamabad',
      city: 'Islamabad',
      items: [{ productId: 'tibra-natural-joint-oil-family-pack', quantity: 1 }],
      idempotencyKey: 'idem-wa-fail-1'
    }
  });
  assert.equal(waFailRes.statusCode, 201, 'Order must succeed even when WhatsApp fails');
  await new Promise(r => setTimeout(r, 20)); // wait for async post-commit WA attempt
  const storedOrder = db.orders.find(o => o.id === waFailRes.body.order.id);
  assert.equal(storedOrder.whatsapp_delivery_status, 'failed');

  // Now recover WhatsApp and retry
  whatsappShouldFail = false;
  const retryRes = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/orders?action=retry_whatsapp',
    headers: adminAuthHeaders,
    body: { action: 'retry_whatsapp', id: storedOrder.id }
  });
  assert.equal(retryRes.statusCode, 200);
  assert.equal(retryRes.body.success, true);
  assert.equal(retryRes.body.order.whatsappDeliveryStatus, 'sent');
  console.log('✓ WhatsApp failure isolation & safe retry passed');

  // Test D: Temporary DB Failure Handling
  db.simulateFailure = true;
  const dbFailRes = await invokeHandler(handler, {
    method: 'POST',
    body: {
      customerName: 'DB Fail User',
      customerPhone: '03005556677',
      shippingAddress: 'Model Town, Lahore',
      city: 'Lahore',
      items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 1 }],
      idempotencyKey: 'idem-db-fail'
    }
  });
  assert.equal(dbFailRes.statusCode, 500);
  assert.equal(dbFailRes.body.success, false);
  db.simulateFailure = false;
  console.log('✓ Temporary DB failure returns safe 500 error without crashing');

  // Test E: Admin Security Check (503 if unconfigured, 401 on missing/legacy cookie, 403 on missing CSRF, 200 on valid cookie + CSRF)
  const unconfiguredRes = await invokeHandler(unconfiguredHandler, {
    method: 'PATCH',
    headers: adminAuthHeaders,
    body: { action: 'bulk_status', orderIds: [storedOrder.id], status: 'approved' }
  });
  assert.equal(unconfiguredRes.statusCode, 503, 'Missing ADMIN_SESSION_SECRET must return 503');

  const legacyTokenRes = await invokeHandler(handler, {
    method: 'PATCH',
    headers: { 'x-admin-token': 'purefix_admin_2026' },
    body: { action: 'bulk_status', orderIds: [storedOrder.id], status: 'approved' }
  });
  assert.equal(legacyTokenRes.statusCode, 401, 'Legacy hardcoded token must be rejected with 401');

  const unauthBulk = await invokeHandler(handler, {
    method: 'PATCH',
    body: { action: 'bulk_status', orderIds: [storedOrder.id], status: 'approved' }
  });
  assert.equal(unauthBulk.statusCode, 401, 'Unauthorized bulk update must return 401');

  const missingCsrfBulk = await invokeHandler(handler, {
    method: 'PATCH',
    headers: { cookie: sessionCookiePair },
    body: { action: 'bulk_status', orderIds: [storedOrder.id], status: 'approved' }
  });
  assert.equal(missingCsrfBulk.statusCode, 403, 'Missing CSRF token on state-changing admin request must return 403');

  const authBulk = await invokeHandler(handler, {
    method: 'PATCH',
    headers: adminAuthHeaders,
    body: { action: 'bulk_status', orderIds: [storedOrder.id], status: 'approved', adminUser: 'QA Admin' }
  });
  assert.equal(authBulk.statusCode, 200);
  assert.equal(authBulk.body.updatedCount, 1);

  // Repeat same bulk update -> must skip duplicate processing
  const repeatBulk = await invokeHandler(handler, {
    method: 'PATCH',
    headers: adminAuthHeaders,
    body: { action: 'bulk_status', orderIds: [storedOrder.id], status: 'approved' }
  });
  assert.equal(repeatBulk.body.updatedCount, 0);
  assert.equal(repeatBulk.body.skippedAlreadyInStatus.length, 1);
  console.log('✓ Admin HMAC session security (503 unconfigured / 401 unauthorized / 200 signed) & idempotent bulk update passed');

  // Test E2: Unreconciled vs Reconciled Inventory Protection
  // While unreconciled (is_reconciled=false), even 0 stock does NOT cause false order rejections
  db.inventory.get('TN-PRO-030')!.stock = 0;
  const unreconciledOrder = await invokeHandler(handler, {
    method: 'POST',
    body: {
      customerName: 'Unreconciled Safe Buyer',
      customerPhone: '03009998877',
      shippingAddress: 'Gulshan, Karachi',
      city: 'Karachi',
      items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 1 }],
      idempotencyKey: 'idem-unreconciled-1'
    }
  });
  assert.equal(unreconciledOrder.statusCode, 201, 'Unreconciled placeholder stock must never reject valid orders');

  // Reconcile TN-PRO-030 to exact physical stock = 2, then test oversell rejection (qty 3 -> 409)
  const reconcileRes = await invokeHandler(handler, {
    method: 'PATCH',
    headers: adminAuthHeaders,
    body: { action: 'reconcile_inventory', sku: 'TN-PRO-030', stock: 2, threshold: 5 }
  });
  assert.equal(reconcileRes.statusCode, 200);
  assert.equal(reconcileRes.body.inventoryItem.isReconciled, true);

  const oversellRes = await invokeHandler(handler, {
    method: 'POST',
    body: {
      customerName: 'Oversell Test',
      customerPhone: '03009998876',
      shippingAddress: 'Gulshan, Karachi',
      city: 'Karachi',
      items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 3 }],
      idempotencyKey: 'idem-oversell-1'
    }
  });
  assert.equal(oversellRes.statusCode, 409, 'Reconciled stock must enforce strict oversell protection');
  // Restore sufficient reconciled stock for 10..100 concurrent load test
  await invokeHandler(handler, {
    method: 'PATCH',
    headers: adminAuthHeaders,
    body: { action: 'reconcile_inventory', sku: 'TN-PRO-030', stock: 5000, threshold: 25 }
  });
  console.log('✓ Inventory reconciliation & oversell protection passed');

  console.log('\n--- 2. CONCURRENT LOAD TESTS (10, 25, 50, 100 SIMULTANEOUS CHECKOUTS) ---');
  for (const concurrency of [10, 25, 50, 100]) {
    const startBatch = performance.now();
    const results = await Promise.all(
      Array.from({ length: concurrency }, (_, idx) =>
        invokeHandler(handler, {
          method: 'POST',
          body: {
            customerName: `Synthetic Customer ${concurrency}-${idx}`,
            customerPhone: `0300${String(1000000 + idx).slice(0, 7)}`,
            shippingAddress: `House ${idx + 1}, DHA Phase 6, Lahore`,
            city: 'Lahore',
            items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 1 }],
            idempotencyKey: `load-${concurrency}-${idx}-${Date.now()}`
          }
        })
      )
    );
    const totalBatchMs = Number((performance.now() - startBatch).toFixed(2));
    const durations = results.map(r => r.durationMs).sort((a, b) => a - b);
    const successes = results.filter(r => r.statusCode === 201 && r.body.success);
    const orderNumbers = new Set(successes.map(r => r.body.order.orderNumber));
    const duplicates = successes.length - orderNumbers.size;

    assert.equal(successes.length, concurrency, `All ${concurrency} concurrent requests must succeed`);
    assert.equal(duplicates, 0, 'Zero duplicate order numbers allowed');

    console.log(
      `Concurrency=${concurrency} | Success=${((successes.length / concurrency) * 100).toFixed(0)}% | ` +
      `Duplicates=${duplicates} | p50=${percentile(durations, 50)}ms | p95=${percentile(durations, 95)}ms | ` +
      `p99=${percentile(durations, 99)}ms | BatchTotal=${totalBatchMs}ms`
    );
  }

  // Test F: Admin Server-Side Pagination at 188+ orders
  const page1 = await invokeHandler(handler, {
    method: 'GET',
    url: '/api/orders?paginated=true&page=1&limit=50&days=30',
    headers: adminAuthHeaders
  });
  assert.equal(page1.statusCode, 200);
  assert.equal(page1.body.orders.length, 50);
  assert.equal(page1.body.pagination.totalCount, db.orders.length);
  console.log(`\n✓ Admin Server-Side Pagination verified: 50/page returned out of ${db.orders.length} total orders in ${page1.durationMs.toFixed(2)}ms`);
  console.log('\nALL TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST SUITE FAILED:', err);
  process.exit(1);
});
