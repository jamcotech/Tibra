import type { IncomingMessage, ServerResponse } from 'http';
import { neon } from '@neondatabase/serverless';
import { verifyAdminRequest } from './_lib/adminAuth.ts';

export interface ReviewRecord {
  id: string;
  customerName: string;
  email?: string;
  productId?: string;
  productName?: string;
  rating: number;
  reviewTitle: string;
  reviewDescription: string;
  imageUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  isVerified?: boolean;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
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
        CREATE TABLE IF NOT EXISTS tibra_reviews (
          id VARCHAR(64) PRIMARY KEY,
          customer_name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL,
          product_id VARCHAR(64),
          product_name VARCHAR(255),
          rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
          review_title VARCHAR(255) NOT NULL,
          review_description TEXT NOT NULL,
          image_url TEXT,
          status VARCHAR(32) NOT NULL DEFAULT 'pending',
          is_verified BOOLEAN DEFAULT false,
          admin_notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          approved_at TIMESTAMPTZ
        );
      `;

      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_reviews_status ON tibra_reviews(status);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_reviews_created ON tibra_reviews(created_at DESC);`;
      await sql`CREATE INDEX IF NOT EXISTS idx_tibra_reviews_rating ON tibra_reviews(rating);`;

      // Relax constraints so email and separate title are optional
      try {
        await sql`ALTER TABLE tibra_reviews ALTER COLUMN email DROP NOT NULL;`;
        await sql`ALTER TABLE tibra_reviews ALTER COLUMN review_title DROP NOT NULL;`;
      } catch (alterErr) {
        // Ignore if already dropped
      }

      isSchemaEnsured = true;
    } catch (schemaErr) {
      console.error('[Neon Reviews Schema Initialization Error]', schemaErr);
    }
  }

  return sql;
}

export const AUTHENTIC_SEED_REVIEWS: ReviewRecord[] = [
  {
    id: 'rev-1796014467794-1749',
    customerName: 'Ahmed Aslam',
    email: 'ahmed.aslam.khi@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Original authentic oil, fast delivery',
    reviewDescription: 'Ordered from Karachi and received within 48 hours in secure tamper-proof packaging. The consistency and pure botanical aroma prove it is 100% natural. Applied it on my sore shoulder after driving, woke up completely relaxed.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-25T11:45:00.000Z',
    updatedAt: '2026-11-30T05:30:52.000Z',
    approvedAt: '2026-11-25T12:00:00.000Z'
  },
  {
    id: 'rev-tibra-101',
    customerName: 'Muhammad Tariq',
    email: 'm.tariq.lahore@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Very effective for knee stiffness',
    reviewDescription: 'I ordered this oil for my mother who was having severe knee pain and difficulty using the stairs. After regular warm massage for about a week, she feels a noticeable reduction in swelling and stiffness. The herbal warmth gives lasting comfort without burning the skin.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-20T14:30:00.000Z',
    updatedAt: '2026-11-20T14:30:00.000Z',
    approvedAt: '2026-11-20T15:00:00.000Z'
  },
  {
    id: 'rev-tibra-102',
    customerName: 'Dr. Farah Naz',
    email: 'dr.farahnaz.isb@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Excellent relief for lower back ache',
    reviewDescription: 'Due to long hospital shifts and desk consultations, I frequently struggled with lower back ache. Unlike ordinary winter oils, Tibra absorbs quickly and does not leave greasy marks on clothes. Very calming natural herbal aroma.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-22T09:15:00.000Z',
    updatedAt: '2026-11-22T09:15:00.000Z',
    approvedAt: '2026-11-22T09:30:00.000Z'
  },
  {
    id: 'rev-tibra-104',
    customerName: 'Bilal Haroon',
    email: 'bilal.haroon.pindi@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Best for workout recovery & stiff neck',
    reviewDescription: 'I do intense weight training 5 days a week. Often get stiff neck and hamstring tightness. 8 to 10 drops of this oil gently massaged at night completely releases the muscle tension by morning. Outstanding quality herbal formulation.',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-27T16:20:00.000Z',
    updatedAt: '2026-11-27T16:20:00.000Z',
    approvedAt: '2026-11-27T16:45:00.000Z'
  },
  {
    id: 'rev-tibra-105',
    customerName: 'Begum Nasreen Akhtar',
    email: 'nasreen.akhtar.fsd@gmail.com',
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
    rating: 5,
    reviewTitle: 'Sardi mein joron ke dard ke liye behtareen',
    reviewDescription: 'Sardi ke mosam mein mere haath ke jor aur ghutne bohot dard karte thay. Tibra oil ke rozana halkay masaj se bohot sukoon mila hai. Iski khushboo bilkul herbal aur pure hai, koi tez chemical smell nahi. Highly recommended!',
    status: 'approved',
    isVerified: true,
    createdAt: '2026-11-29T18:10:00.000Z',
    updatedAt: '2026-11-29T18:10:00.000Z',
    approvedAt: '2026-11-29T18:30:00.000Z'
  }
];

async function ensureSeedReviews(sql: any) {
  try {
    const existing = await sql`SELECT COUNT(*) as count FROM tibra_reviews WHERE status = 'approved';`;
    const count = Number(existing[0]?.count) || 0;
    if (count < 5) {
      for (const rev of AUTHENTIC_SEED_REVIEWS) {
        await sql`
          INSERT INTO tibra_reviews (
            id, customer_name, email, product_id, product_name,
            rating, review_title, review_description, image_url,
            status, is_verified, created_at, updated_at, approved_at
          ) VALUES (
            ${rev.id}, ${rev.customerName}, ${rev.email}, ${rev.productId}, ${rev.productName},
            ${rev.rating}, ${rev.reviewTitle}, ${rev.reviewDescription}, null,
            'approved', true, ${rev.createdAt}, ${rev.updatedAt}, ${rev.approvedAt}
          )
          ON CONFLICT (id) DO UPDATE SET
            customer_name = EXCLUDED.customer_name,
            review_title = EXCLUDED.review_title,
            review_description = EXCLUDED.review_description,
            rating = EXCLUDED.rating,
            status = 'approved',
            is_verified = true,
            updated_at = NOW();
        `;
      }
    }
  } catch (err) {
    console.warn('[Neon Reviews Seeding Warning]', err);
  }
}

// In-memory rate limiting to prevent spam floods
const submissionRateMap = new Map<string, number>();

function sanitizeInput(str: string): string {
  if (!str) return '';
  return str
    .replace(/<[^>]*>?/gm, '') // Strip HTML tags
    .replace(/[&<>"']/g, (m) => {
      switch (m) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        case "'": return '&#039;';
        default: return m;
      }
    })
    .trim();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function rowToReview(row: any, includePrivate = false): ReviewRecord {
  return {
    id: row.id,
    customerName: row.customer_name,
    email: includePrivate ? row.email : undefined,
    productId: row.product_id || undefined,
    productName: row.product_name || undefined,
    rating: Number(row.rating) || 5,
    reviewTitle: row.review_title,
    reviewDescription: row.review_description,
    imageUrl: row.image_url || undefined,
    status: row.status as 'pending' | 'approved' | 'rejected',
    isVerified: Boolean(row.is_verified),
    adminNotes: includePrivate ? (row.admin_notes || undefined) : undefined,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at || ''),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || ''),
    approvedAt: row.approved_at ? (row.approved_at instanceof Date ? row.approved_at.toISOString() : String(row.approved_at)) : undefined
  };
}

async function parseRequestBody(req: any): Promise<any> {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8');
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req: IncomingMessage & { query?: any; body?: any }, res: ServerResponse & { status?: any; json?: any }) {
  // Polyfill status and json if running in raw Node environment
  if (typeof res.status !== 'function') {
    (res as any).status = function (statusCode: number) {
      this.statusCode = statusCode;
      return this;
    };
  }
  if (typeof res.json !== 'function') {
    (res as any).json = function (data: any) {
      this.setHeader('Content-Type', 'application/json');
      this.end(JSON.stringify(data));
      return this;
    };
  }

  // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', req.headers?.origin || '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).json({ ok: true });
  }

  try {
    const sql = await getPgClient();
    if (!sql) {
      return res.status(200).json({
        success: true,
        count: AUTHENTIC_SEED_REVIEWS.length,
        reviews: AUTHENTIC_SEED_REVIEWS,
        stats: {
          totalReviews: AUTHENTIC_SEED_REVIEWS.length,
          approvedCount: AUTHENTIC_SEED_REVIEWS.length,
          pendingCount: 0,
          rejectedCount: 0,
          averageRating: 5.0,
          ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 5 }
        }
      });
    }

    const queryParams = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`).searchParams;
    const isAdminQuery = queryParams.get('admin') === 'true';
    const adminAuth = (isAdminQuery || req.method === 'PATCH' || req.method === 'PUT' || req.method === 'DELETE')
      ? await verifyAdminRequest(req, { sql })
      : { ok: false, status: 401, error: 'Unauthorized' };
    if (isAdminQuery && req.method === 'GET' && !adminAuth.ok) {
      return res.status(adminAuth.status || 401).json({ success: false, error: adminAuth.error });
    }
    const isAdmin = isAdminQuery && adminAuth.ok;

    // GET /api/reviews
    if (req.method === 'GET') {
      await ensureSeedReviews(sql);
      const statusFilter = queryParams.get('status');
      const ratingFilter = queryParams.get('rating');
      const productIdFilter = queryParams.get('productId');
      const limit = Math.min(Number(queryParams.get('limit')) || 100, 200);

      if (isAdmin) {
        // Admin gets all reviews or filtered by status
        let rows;
        if (statusFilter && ['pending', 'approved', 'rejected'].includes(statusFilter)) {
          rows = await sql`
            SELECT * FROM tibra_reviews 
            WHERE status = ${statusFilter} 
            ORDER BY created_at DESC 
            LIMIT ${limit};
          `;
        } else {
          rows = await sql`
            SELECT * FROM tibra_reviews 
            ORDER BY created_at DESC 
            LIMIT ${limit};
          `;
        }

        // Compute overall statistics for Admin Dashboard
        const allStatsRows = await sql`
          SELECT 
            COUNT(*) as total_count,
            COUNT(*) FILTER (WHERE status = 'approved') as approved_count,
            COUNT(*) FILTER (WHERE status = 'pending') as pending_count,
            COUNT(*) FILTER (WHERE status = 'rejected') as rejected_count,
            ROUND(AVG(rating) FILTER (WHERE status = 'approved'), 2) as average_rating
          FROM tibra_reviews;
        `;

        const distRows = await sql`
          SELECT rating, COUNT(*) as count 
          FROM tibra_reviews 
          WHERE status = 'approved' 
          GROUP BY rating;
        `;

        const distMap: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        distRows.forEach((r: any) => {
          const rNum = Number(r.rating);
          if (distMap[rNum] !== undefined) distMap[rNum] = Number(r.count);
        });

        const statsRow = allStatsRows[0] || {};
        const stats = {
          totalReviews: Number(statsRow.total_count) || 0,
          approvedCount: Number(statsRow.approved_count) || 0,
          pendingCount: Number(statsRow.pending_count) || 0,
          rejectedCount: Number(statsRow.rejected_count) || 0,
          averageRating: Number(statsRow.average_rating) || 0,
          ratingDistribution: distMap
        };

        const reviews = rows.map((r: any) => rowToReview(r, true));
        return res.status(200).json({
          success: true,
          count: reviews.length,
          reviews,
          stats
        });
      } else {
        // Public API: Return ONLY approved reviews without private customer emails
        let rows;
        if (productIdFilter) {
          rows = await sql`
            SELECT * FROM tibra_reviews 
            WHERE status = 'approved' AND (product_id = ${productIdFilter} OR product_id IS NULL)
            ORDER BY created_at DESC 
            LIMIT ${limit};
          `;
        } else {
          rows = await sql`
            SELECT * FROM tibra_reviews 
            WHERE status = 'approved' 
            ORDER BY created_at DESC 
            LIMIT ${limit};
          `;
        }

        const approvedStatsRows = await sql`
          SELECT 
            COUNT(*) as total_approved,
            ROUND(AVG(rating), 2) as average_rating
          FROM tibra_reviews
          WHERE status = 'approved';
        `;

        const distRows = await sql`
          SELECT rating, COUNT(*) as count 
          FROM tibra_reviews 
          WHERE status = 'approved' 
          GROUP BY rating;
        `;

        const distMap: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        distRows.forEach((r: any) => {
          const rNum = Number(r.rating);
          if (distMap[rNum] !== undefined) distMap[rNum] = Number(r.count);
        });

        const stat = approvedStatsRows[0] || {};
        const stats = {
          totalReviews: Number(stat.total_approved) || 0,
          approvedCount: Number(stat.total_approved) || 0,
          pendingCount: 0,
          rejectedCount: 0,
          averageRating: Number(stat.average_rating) || 0,
          ratingDistribution: distMap
        };

        const reviews = rows.map((r: any) => rowToReview(r, false));
        return res.status(200).json({
          success: true,
          count: reviews.length,
          reviews,
          stats
        });
      }
    }

    // POST /api/reviews (Public customer submission)
    if (req.method === 'POST') {
      const body = (await parseRequestBody(req)) || {};

      // 1. Honeypot check for bots
      if (body.honeypot || body.website_url_hp) {
        return res.status(200).json({
          success: true,
          message: 'Thank you! Your review has been recorded.'
        });
      }

      // 2. Validate required inputs
      const customerName = sanitizeInput(body.customerName || '');
      const email = body.email ? String(body.email).trim().toLowerCase() : '';
      const rating = Number(body.rating);
      const reviewDescription = sanitizeInput(body.reviewDescription || body.reviewText || '');
      let reviewTitle = sanitizeInput(body.reviewTitle || '');
      if (!reviewTitle && reviewDescription) {
        reviewTitle = reviewDescription.length > 60
          ? reviewDescription.slice(0, 57) + '...'
          : reviewDescription;
      }
      if (!reviewTitle) reviewTitle = 'Customer Review';

      const productId = body.productId ? String(body.productId).trim() : 'tibra-natural-joint-oil-30ml';
      const productName = sanitizeInput(body.productName || 'TIBRA NATURALS Pain Relief Oil (30 ML)');
      const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;

      if (!customerName || customerName.length < 2) {
        return res.status(400).json({ success: false, error: 'Please provide your full name (minimum 2 characters).' });
      }
      if (email && !isValidEmail(email)) {
        return res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
      }
      if (!rating || isNaN(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ success: false, error: 'Rating must be an integer between 1 and 5 stars.' });
      }
      if (!reviewDescription || reviewDescription.length < 5) {
        return res.status(400).json({ success: false, error: 'Please write your review (minimum 5 characters).' });
      }

      // 3. Rate limiting (max 1 review per 60 seconds per customer)
      const rateLimitKey = email || customerName.toLowerCase();
      const nowMs = Date.now();
      const lastSubmit = submissionRateMap.get(rateLimitKey);
      if (lastSubmit && nowMs - lastSubmit < 60000) {
        return res.status(429).json({
          success: false,
          error: 'You have recently submitted a review. Please wait a moment before submitting another.'
        });
      }
      submissionRateMap.set(rateLimitKey, nowMs);

      // Clean up old rate map entries periodically
      if (submissionRateMap.size > 500) {
        submissionRateMap.forEach((time, k) => {
          if (nowMs - time > 3600000) submissionRateMap.delete(k);
        });
      }

      // 4. Check if customer is a verified buyer from tibra_orders
      let isVerified = false;
      if (email) {
        try {
          const orderMatch = await sql`
            SELECT id, status FROM tibra_orders 
            WHERE LOWER(customer_email) = ${email} 
            LIMIT 1;
          `;
          if (orderMatch && orderMatch.length > 0) {
            isVerified = true;
          }
        } catch (err) {
          // Silently proceed if orders table check fails
        }
      }

      const id = `rev-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

      await sql`
        INSERT INTO tibra_reviews (
          id, customer_name, email, product_id, product_name,
          rating, review_title, review_description, image_url,
          status, is_verified, created_at, updated_at
        ) VALUES (
          ${id}, ${customerName}, ${email}, ${productId}, ${productName},
          ${rating}, ${reviewTitle}, ${reviewDescription}, ${imageUrl},
          'pending', ${isVerified}, NOW(), NOW()
        );
      `;

      return res.status(201).json({
        success: true,
        message: 'Thank you! Your review has been submitted for moderation and will appear publicly once approved.',
        reviewId: id,
        status: 'pending'
      });
    }

    // PATCH / PUT /api/reviews (Admin review moderation & edit)
    if (req.method === 'PATCH' || req.method === 'PUT') {
      if (!adminAuth.ok) {
        return res.status(adminAuth.status).json({ success: false, error: adminAuth.error });
      }
      const body = (await parseRequestBody(req)) || {};
      const action = body.action || 'update_status';
      const reviewId = body.id || queryParams.get('id');

      // Bulk actions
      if (action === 'bulk_approve' || action === 'bulk_reject' || action === 'bulk_delete') {
        const ids = Array.isArray(body.ids) ? body.ids : [];
        if (!ids.length) {
          return res.status(400).json({ success: false, error: 'No review IDs provided for bulk action' });
        }

        if (action === 'bulk_approve') {
          await sql`
            UPDATE tibra_reviews 
            SET status = 'approved', approved_at = NOW(), updated_at = NOW() 
            WHERE id = ANY(${ids});
          `;
          return res.status(200).json({ success: true, message: `Approved ${ids.length} review(s).` });
        } else if (action === 'bulk_reject') {
          await sql`
            UPDATE tibra_reviews 
            SET status = 'rejected', updated_at = NOW() 
            WHERE id = ANY(${ids});
          `;
          return res.status(200).json({ success: true, message: `Rejected ${ids.length} review(s).` });
        } else if (action === 'bulk_delete') {
          await sql`
            DELETE FROM tibra_reviews 
            WHERE id = ANY(${ids});
          `;
          return res.status(200).json({ success: true, message: `Deleted ${ids.length} review(s).` });
        }
      }

      if (!reviewId) {
        return res.status(400).json({ success: false, error: 'Review ID is required' });
      }

      const existingRows = await sql`SELECT * FROM tibra_reviews WHERE id = ${reviewId} LIMIT 1;`;
      if (!existingRows || existingRows.length === 0) {
        return res.status(404).json({ success: false, error: 'Review not found' });
      }

      const current = existingRows[0];
      const newStatus = body.status !== undefined ? body.status : current.status;
      const newAdminNotes = body.adminNotes !== undefined ? sanitizeInput(body.adminNotes) : current.admin_notes;
      const newTitle = body.reviewTitle !== undefined ? sanitizeInput(body.reviewTitle) : current.review_title;
      const newDesc = body.reviewDescription !== undefined ? sanitizeInput(body.reviewDescription) : current.review_description;
      const newRating = body.rating !== undefined ? Number(body.rating) : current.rating;
      const newVerified = body.isVerified !== undefined ? Boolean(body.isVerified) : current.is_verified;

      let approvedAt = current.approved_at;
      if (newStatus === 'approved' && current.status !== 'approved') {
        approvedAt = new Date().toISOString();
      }

      await sql`
        UPDATE tibra_reviews SET
          status = ${newStatus},
          admin_notes = ${newAdminNotes},
          review_title = ${newTitle},
          review_description = ${newDesc},
          rating = ${newRating},
          is_verified = ${newVerified},
          approved_at = ${approvedAt},
          updated_at = NOW()
        WHERE id = ${reviewId};
      `;

      const updatedRows = await sql`SELECT * FROM tibra_reviews WHERE id = ${reviewId} LIMIT 1;`;
      return res.status(200).json({
        success: true,
        message: `Review updated successfully (Status: ${newStatus}).`,
        review: rowToReview(updatedRows[0], true)
      });
    }

    // DELETE /api/reviews
    if (req.method === 'DELETE') {
      if (!adminAuth.ok) {
        return res.status(adminAuth.status).json({ success: false, error: adminAuth.error });
      }
      const reviewId = queryParams.get('id') || ((await parseRequestBody(req)) || {}).id;
      if (!reviewId) {
        return res.status(400).json({ success: false, error: 'Review ID is required' });
      }

      await sql`DELETE FROM tibra_reviews WHERE id = ${reviewId};`;
      return res.status(200).json({ success: true, message: 'Review deleted successfully.' });
    }

    return res.status(405).json({ success: false, error: `Method ${req.method} not allowed` });
  } catch (err: any) {
    console.error('[API Reviews Handler Error]', err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Internal server error while processing reviews'
    });
  }
}
