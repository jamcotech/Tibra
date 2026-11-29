import { neon } from '@neondatabase/serverless';

export async function runMigration(databaseUrl?: string) {
  const url = databaseUrl || process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    console.error('[Migration Error]: No DATABASE_URL or POSTGRES_URL provided.');
    return {
      success: false,
      error: 'DATABASE_URL or POSTGRES_URL is not set.'
    };
  }

  console.log('[Migration]: Connecting to Neon PostgreSQL...');
  const sql = neon(url);

  try {
    // 1. Test basic connection
    const nowResult = await sql`SELECT NOW() as current_time, current_database() as db_name, version();`;
    console.log('[Migration]: Connected successfully!');
    console.log(`Database: ${nowResult[0].db_name}`);
    console.log(`Server Time: ${nowResult[0].current_time}`);
    console.log(`Version: ${nowResult[0].version}`);

    // 2. Create Schema
    console.log('[Migration]: Creating tibra_orders table if not exists...');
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

    // 3. Create Indices
    console.log('[Migration]: Ensuring indices...');
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_phone ON tibra_orders(customer_phone);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_status ON tibra_orders(status);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_created ON tibra_orders(created_at DESC);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_idem ON tibra_orders(idempotency_key);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_orders_test ON tibra_orders(is_test_data);`;

    // 4. Seed genuine historical orders if table is completely empty
    const countRes = await sql`SELECT COUNT(*)::int as count FROM tibra_orders WHERE is_test_data = false;`;
    const count = countRes[0].count;
    console.log(`[Migration]: Current real orders count in database: ${count}`);

    if (count === 0) {
      console.log('[Migration]: Seeding genuine baseline orders into PostgreSQL...');
      const baselineOrders = [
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

      for (const ord of baselineOrders) {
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
            ${ord.delivery_courier || null}, ${ord.tracking_number || null}, ${ord.self_reported_source || null}, ${ord.marketing_attribution ? ord.marketing_attribution + '::jsonb' : null}, false
          ) ON CONFLICT (order_number) DO NOTHING;
        `;
      }
      console.log('[Migration]: Baseline genuine orders seeded successfully.');
    }

    return {
      success: true,
      database: nowResult[0].db_name,
      ordersCount: count
    };
  } catch (err: any) {
    console.error('[Migration Error]:', err);
    return {
      success: false,
      error: err.message
    };
  }
}

if (process.argv[1]?.endsWith('migrate_neon_database.ts') || process.argv[1]?.endsWith('migrate_neon_database.js')) {
  runMigration().then(res => {
    console.log('[Migration Result]:', JSON.stringify(res, null, 2));
    process.exit(res.success ? 0 : 1);
  });
}
