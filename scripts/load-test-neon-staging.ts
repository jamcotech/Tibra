import assert from 'node:assert/strict';
import { neon } from '@neondatabase/serverless';
import { createOrdersHandler } from '../api/orders.ts';

/**
 * Real Neon PostgreSQL Staging Load Test
 * Usage: STAGING_DATABASE_URL="postgres://..." node scripts/load-test-neon-staging.ts
 * NEVER run against the production database.
 */
async function main() {
  const stagingUrl = process.env.STAGING_DATABASE_URL;
  if (!stagingUrl) {
    console.error('BLOCKED: STAGING_DATABASE_URL environment variable is not set.');
    console.error('To run real Neon PostgreSQL concurrency tests (10, 25, 50, 100 simultaneous requests),');
    console.error('create an isolated Neon staging branch and run:');
    console.error('  $env:STAGING_DATABASE_URL="postgresql://..."; node scripts/load-test-neon-staging.ts');
    process.exit(2);
  }
  if (process.env.DATABASE_URL && stagingUrl === process.env.DATABASE_URL) {
    console.error('ABORTED: STAGING_DATABASE_URL must not match production DATABASE_URL.');
    process.exit(1);
  }

  const sql = neon(stagingUrl);
  const handler = createOrdersHandler({
    getSql: async () => sql,
    disableRateLimit: true,
    adminSessionSecret: 'staging_load_test_secret_2026',
    sendWhatsApp: async (order) => ({
      dispatched: true,
      status: 'sent',
      confirmationStatus: 'pending_confirmation',
      messageId: `staging_mock_${order.orderNumber}`
    })
  });

  const invoke = (method: string, body?: any, url = '/api/orders', headers: Record<string, string> = {}) =>
    new Promise<{ statusCode: number; body: any; durationMs: number }>((resolve) => {
      const start = performance.now();
      let statusCode = 200;
      const res: any = {
        setHeader: () => {},
        status: (code: number) => { statusCode = code; return res; },
        json: (data: any) => resolve({ statusCode, body: data, durationMs: performance.now() - start }),
        end: () => resolve({ statusCode, body: null, durationMs: performance.now() - start })
      };
      handler({ method, url, headers: { host: 'staging.local', ...headers }, body }, res);
    });

  const percentile = (sorted: number[], p: number) =>
    sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))].toFixed(2)) : 0;

  for (const concurrency of [10, 25, 50, 100]) {
    const startBatch = performance.now();
    const results = await Promise.all(
      Array.from({ length: concurrency }, (_, i) =>
        invoke('POST', {
          customerName: `[TEST] Staging Load ${concurrency}-${i}`,
          customerPhone: `0300${String(2000000 + i).slice(0, 7)}`,
          shippingAddress: `Plot ${i + 1}, Staging Test Street, Lahore`,
          city: 'Lahore',
          items: [{ productId: 'tibra-natural-joint-oil-30ml', quantity: 1 }],
          idempotencyKey: `staging-${concurrency}-${i}-${Date.now()}`,
          isTestData: true
        })
      )
    );
    const totalBatchMs = Number((performance.now() - startBatch).toFixed(2));
    const durations = results.map(r => r.durationMs).sort((a, b) => a - b);
    const ok = results.filter(r => r.statusCode === 201 && r.body?.success);
    const uniqueNums = new Set(ok.map(r => r.body.order.orderNumber));
    const errors = results.filter(r => r.statusCode >= 500).length;

    assert.equal(ok.length, concurrency, `Expected ${concurrency} successes, got ${ok.length}`);
    assert.equal(uniqueNums.size, concurrency, 'Duplicate order numbers detected');

    console.log(
      `Neon Staging Concurrency=${concurrency} | Success=${ok.length}/${concurrency} | Duplicates=${ok.length - uniqueNums.size} | ` +
      `DB_Errors=${errors} | p50=${percentile(durations, 50)}ms | p95=${percentile(durations, 95)}ms | ` +
      `p99=${percentile(durations, 99)}ms | Total=${totalBatchMs}ms`
    );
  }
}

main().catch((err) => {
  console.error('Staging load test failed:', err);
  process.exit(1);
});
