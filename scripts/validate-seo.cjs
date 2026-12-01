const fs = require('fs');
const path = require('path');

const distDir = path.resolve(__dirname, '..', 'dist');

const indexableRoutes = [
  '/',
  '/products/',
  '/products/pain-relief-oil/',
  '/track-order/',
  '/ingredients/',
  '/how-to-use/',
  '/our-quality/',
  '/about-us/',
  '/blog/',
  '/blog/herbal-massage-oil-guide/',
  '/blog/natural-oils-and-personal-care/',
  '/blog/understanding-herbal-ingredients/',
  '/blog/safe-use-of-topical-oils/',
  '/faq/',
  '/contact-us/',
  '/shipping-policy/',
  '/return-policy/',
  '/privacy-policy/',
  '/terms-and-conditions/',
];

const noindexRoutes = ['/cart/', '/checkout/', '/order-success/', '/admin/'];

const seenTitles = new Map();
const seenDescs = new Map();
const errors = [];
const reportRows = [];

for (const route of indexableRoutes) {
  const filePath = route === '/' ? path.join(distDir, 'index.html') : path.join(distDir, route.replace(/^\/|\/$/g, ''), 'index.html');
  if (!fs.existsSync(filePath)) {
    errors.push(`Missing prerendered HTML for ${route} at ${filePath}`);
    continue;
  }
  const html = fs.readFileSync(filePath, 'utf-8');

  const titleMatch = html.match(/<title>(.*?)<\/title>/s);
  const title = titleMatch ? titleMatch[1].trim() : '';
  if (!title) errors.push(`${route}: Missing <title>`);
  if (title.length > 70) errors.push(`${route}: Title too long (${title.length} chars)`);
  if (seenTitles.has(title)) errors.push(`${route}: Duplicate title with ${seenTitles.get(title)}: "${title}"`);
  seenTitles.set(title, route);

  const descMatch = html.match(/<meta name="description" content="(.*?)"/s);
  const desc = descMatch ? descMatch[1].trim() : '';
  if (!desc) errors.push(`${route}: Missing meta description`);
  if (seenDescs.has(desc)) errors.push(`${route}: Duplicate description with ${seenDescs.get(desc)}`);
  seenDescs.set(desc, route);

  const canonicalMatch = html.match(/<link rel="canonical" href="(.*?)"/s);
  const canonical = canonicalMatch ? canonicalMatch[1].trim() : '';
  const expectedCanonical = `https://www.tibranaturals.com${route}`;
  if (canonical !== expectedCanonical) errors.push(`${route}: Canonical mismatch: got "${canonical}", expected "${expectedCanonical}"`);

  const h1Matches = html.match(/<h1[\s>]/g) || [];
  if (h1Matches.length !== 1) errors.push(`${route}: Expected 1 H1 in prerendered HTML, found ${h1Matches.length}`);

  if (/content="[^"]*noindex/i.test(html)) {
    errors.push(`${route}: Unexpected noindex directive on indexable page`);
  }

  const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (ldMatches.length === 0) {
    errors.push(`${route}: Missing JSON-LD structured data`);
  } else {
    for (const m of ldMatches) {
      try {
        JSON.parse(m[1]);
      } catch (e) {
        errors.push(`${route}: Invalid JSON-LD syntax: ${e.message}`);
      }
    }
  }

  reportRows.push({ route, titleLen: title.length, descLen: desc.length, canonical, h1Count: h1Matches.length, schemas: ldMatches.length });
}

for (const route of noindexRoutes) {
  const filePath = path.join(distDir, route.replace(/^\/|\/$/g, ''), 'index.html');
  if (!fs.existsSync(filePath)) {
    errors.push(`Missing noindex HTML for ${route}`);
    continue;
  }
  const html = fs.readFileSync(filePath, 'utf-8');
  if (!/content="[^"]*noindex/i.test(html)) {
    errors.push(`${route}: Missing required noindex directive`);
  }
}

for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt']) {
  const p = path.join(distDir, f);
  if (!fs.existsSync(p)) {
    errors.push(`Missing dist/${f}`);
  }
}

const sitemapPath = path.join(distDir, 'sitemap.xml');
if (fs.existsSync(sitemapPath)) {
  const sm = fs.readFileSync(sitemapPath, 'utf-8');
  const locs = [...sm.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1].trim());
  if (locs.length !== indexableRoutes.length) {
    errors.push(`sitemap.xml has ${locs.length} URLs, expected ${indexableRoutes.length}`);
  }
}

console.log('=== TIBRA NATURALS AUTOMATED SEO AUDIT ===');
console.table(reportRows);

if (errors.length > 0) {
  console.error('\nSEO VALIDATION FAILED:');
  errors.forEach(e => console.error('  ✗ ' + e));
  process.exit(1);
} else {
  console.log(`\n✓ ALL ${indexableRoutes.length} INDEXABLE ROUTES + ${noindexRoutes.length} NOINDEX ROUTES + ROBOTS/SITEMAP/LLMS.TXT PASSED!`);
}
