import type { IncomingMessage, ServerResponse } from 'http';
import { neon } from '@neondatabase/serverless';
import { verifyAdminRequest } from './_lib/adminAuth.js';

function getPgClient() {
  const connString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connString) return null;
  return neon(connString);
}

let isSchemaEnsured = false;
async function ensureSchema(sql: any) {
  if (isSchemaEnsured) return;
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS tibra_blogs (
        id SERIAL PRIMARY KEY,
        slug VARCHAR(255) UNIQUE NOT NULL,
        title TEXT NOT NULL,
        seo_title TEXT,
        meta_description TEXT,
        author VARCHAR(255) DEFAULT 'TIBRA NATURALS Botanical Editorial Team',
        reading_time VARCHAR(50) DEFAULT '5 min read',
        category VARCHAR(100) DEFAULT 'Botanical Wellness',
        excerpt TEXT,
        content JSONB DEFAULT '[]'::jsonb,
        key_takeaways JSONB DEFAULT '[]'::jsonb,
        image_url TEXT,
        status VARCHAR(50) DEFAULT 'published',
        publish_date DATE DEFAULT CURRENT_DATE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_blogs_slug ON tibra_blogs(slug);`;
    await sql`CREATE INDEX IF NOT EXISTS idx_tibra_blogs_category ON tibra_blogs(category);`;
    isSchemaEnsured = true;
  } catch (err) {
    console.warn('[Neon Blogs Schema Warning]', err);
  }
}

export default async function handler(req: IncomingMessage & { query?: any; body?: any }, res: ServerResponse & { status: (code: number) => any; json: (data: any) => any }) {
  res.setHeader('Access-Control-Allow-Origin', (req as any).headers?.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).json({ ok: true });
  }

  const sql = getPgClient();
  if (!sql) {
    // If Postgres is not configured, return fallback response
    return res.status(200).json({ success: true, posts: [], note: 'Database URL not configured; using local store.' });
  }

  await ensureSchema(sql);

  // 1. GET /api/blogs
  if (req.method === 'GET') {
    try {
      const rows = await sql`
        SELECT 
          slug, title, seo_title as "seoTitle", meta_description as "metaDescription",
          author, reading_time as "readingTime", category, excerpt,
          content, key_takeaways as "keyTakeaways", image_url as "imageUrl",
          status, to_char(publish_date, 'YYYY-MM-DD') as "publishDate"
        FROM tibra_blogs
        ORDER BY publish_date DESC, created_at DESC;
      `;
      return res.status(200).json({ success: true, posts: rows });
    } catch (err: any) {
      console.error('[Blogs GET error]', err);
      return res.status(500).json({ success: false, error: err?.message || 'Database error' });
    }
  }

  // Admin authentication required for blog mutations (POST, PUT, DELETE)
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE') {
    const auth = await verifyAdminRequest(req, { sql });
    if (!auth.ok) {
      return res.status(auth.status || 401).json({ success: false, error: auth.error });
    }
  }

  // Parse JSON body for mutation requests
  let body: any = req.body;
  if (!body && (req.method === 'POST' || req.method === 'PUT')) {
    body = await new Promise((resolve) => {
      let data = '';
      req.on('data', chunk => { data += chunk; });
      req.on('end', () => {
        try { resolve(JSON.parse(data || '{}')); }
        catch { resolve({}); }
      });
    });
  }

  // 2. POST /api/blogs (Create blog)
  if (req.method === 'POST') {
    try {
      const {
        slug, title, seoTitle, metaDescription, author,
        readingTime, category, excerpt, content, keyTakeaways, imageUrl
      } = body;

      if (!title || !slug) {
        return res.status(400).json({ success: false, error: 'Title and slug are required.' });
      }

      await sql`
        INSERT INTO tibra_blogs (
          slug, title, seo_title, meta_description, author,
          reading_time, category, excerpt, content, key_takeaways, image_url
        ) VALUES (
          ${slug}, ${title}, ${seoTitle || title}, ${metaDescription || excerpt || title},
          ${author || 'TIBRA NATURALS Botanical Editorial Team'}, ${readingTime || '5 min read'},
          ${category || 'Botanical Wellness'}, ${excerpt || ''},
          ${JSON.stringify(content || [])}::jsonb,
          ${JSON.stringify(keyTakeaways || [])}::jsonb,
          ${imageUrl || null}
        )
        ON CONFLICT (slug) DO UPDATE SET
          title = EXCLUDED.title,
          seo_title = EXCLUDED.seo_title,
          meta_description = EXCLUDED.meta_description,
          author = EXCLUDED.author,
          reading_time = EXCLUDED.reading_time,
          category = EXCLUDED.category,
          excerpt = EXCLUDED.excerpt,
          content = EXCLUDED.content,
          key_takeaways = EXCLUDED.key_takeaways,
          image_url = EXCLUDED.image_url,
          updated_at = NOW();
      `;

      return res.status(201).json({ success: true, message: 'Blog post saved successfully.' });
    } catch (err: any) {
      console.error('[Blogs POST error]', err);
      return res.status(500).json({ success: false, error: err?.message || 'Database error' });
    }
  }

  // 3. PUT /api/blogs (Update blog)
  if (req.method === 'PUT') {
    try {
      const {
        slug, title, seoTitle, metaDescription, author,
        readingTime, category, excerpt, content, keyTakeaways, imageUrl
      } = body;

      if (!slug) {
        return res.status(400).json({ success: false, error: 'Slug is required.' });
      }

      await sql`
        UPDATE tibra_blogs SET
          title = COALESCE(${title}, title),
          seo_title = COALESCE(${seoTitle}, seo_title),
          meta_description = COALESCE(${metaDescription}, meta_description),
          author = COALESCE(${author}, author),
          reading_time = COALESCE(${readingTime}, reading_time),
          category = COALESCE(${category}, category),
          excerpt = COALESCE(${excerpt}, excerpt),
          content = COALESCE(${JSON.stringify(content || [])}::jsonb, content),
          key_takeaways = COALESCE(${JSON.stringify(keyTakeaways || [])}::jsonb, key_takeaways),
          image_url = COALESCE(${imageUrl}, image_url),
          updated_at = NOW()
        WHERE slug = ${slug};
      `;

      return res.status(200).json({ success: true, message: 'Blog post updated successfully.' });
    } catch (err: any) {
      console.error('[Blogs PUT error]', err);
      return res.status(500).json({ success: false, error: err?.message || 'Database error' });
    }
  }

  // 4. DELETE /api/blogs (Delete blog)
  if (req.method === 'DELETE') {
    try {
      const url = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
      const slug = url.searchParams.get('slug') || body?.slug;
      if (!slug) {
        return res.status(400).json({ success: false, error: 'Slug parameter is required.' });
      }

      await sql`DELETE FROM tibra_blogs WHERE slug = ${slug};`;
      return res.status(200).json({ success: true, message: 'Blog post deleted.' });
    } catch (err: any) {
      console.error('[Blogs DELETE error]', err);
      return res.status(500).json({ success: false, error: err?.message || 'Database error' });
    }
  }

  return res.status(405).json({ success: false, error: 'Method not allowed' });
}
