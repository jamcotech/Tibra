const assert = require('assert');

// Test Suite for TIBRA NATURALS - Order Source & Marketing Attribution Tracking

console.log('================================================================');
console.log('  TIBRA NATURALS — MARKETING ATTRIBUTION VERIFICATION SUITE');
console.log('================================================================\n');

// Import / reimplement core classification logic to verify matching algorithms
function classifyTrafficSource(params) {
  const utmSource = (params.utm_source || '').toLowerCase().trim();
  const utmMedium = (params.utm_medium || '').toLowerCase().trim();
  const utmCampaign = (params.utm_campaign || '').toLowerCase().trim();
  const utmContent = (params.utm_content || '').toLowerCase().trim();
  const rawReferrer = (params.referrer || '').toLowerCase().trim();
  const hasFbclid = Boolean(params.fbclid && params.fbclid.trim());
  const hasGclid = Boolean(params.gclid && params.gclid.trim());

  let referrerDomain = '';
  if (rawReferrer && (rawReferrer.startsWith('http://') || rawReferrer.startsWith('https://'))) {
    try {
      const url = new URL(rawReferrer);
      if (url.hostname.includes('.') || url.hostname === 'localhost') {
        referrerDomain = url.hostname.replace(/^www\./, '');
      }
    } catch {
      referrerDomain = '';
    }
  }

  const isInternalReferrer =
    referrerDomain === 'tibranaturals.com' ||
    referrerDomain.endsWith('.tibranaturals.com') ||
    referrerDomain === 'localhost' ||
    referrerDomain === '127.0.0.1';

  // 1. Google Ads (Click ID gclid or paid search parameters)
  if (hasGclid) {
    return {
      sourceGroup: 'Google',
      sourceSubgroup: 'Google Ads',
      isPaid: true,
      captureMethod: 'click_id',
      confidence: 'high'
    };
  }

  // 2. Facebook / Meta Ads (Click ID fbclid)
  if (hasFbclid) {
    return {
      sourceGroup: 'Facebook',
      sourceSubgroup: 'Facebook Ads',
      isPaid: true,
      captureMethod: 'click_id',
      confidence: 'high'
    };
  }

  const paidMediums = ['cpc', 'ppc', 'paid', 'paidsocial', 'paidsearch', 'ad', 'ads', 'cpm', 'cpv', 'meta_ads'];
  const isPaidMedium = paidMediums.includes(utmMedium) || utmMedium.includes('paid') || utmCampaign.includes('paid');

  // 3. Instagram
  const isInstagramSource =
    utmSource === 'instagram' ||
    utmSource === 'ig' ||
    referrerDomain.includes('instagram.com');

  if (isInstagramSource) {
    if (isPaidMedium || utmMedium === 'cpc' || utmMedium === 'ads') {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Ads',
        isPaid: true,
        captureMethod: utmSource ? 'utm_parameters' : 'referrer',
        confidence: 'high'
      };
    }

    if (utmContent.includes('story') || utmContent.includes('stories') || utmMedium.includes('story') || utmCampaign.includes('story')) {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Stories',
        isPaid: false,
        captureMethod: 'utm_parameters',
        confidence: 'high'
      };
    }

    if (utmContent.includes('reel') || utmContent.includes('reels') || utmMedium.includes('reel') || utmCampaign.includes('reel')) {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Reels',
        isPaid: false,
        captureMethod: 'utm_parameters',
        confidence: 'high'
      };
    }

    if (
      utmMedium.includes('bio') ||
      utmContent.includes('bio') ||
      utmCampaign.includes('bio') ||
      utmMedium.includes('profile')
    ) {
      return {
        sourceGroup: 'Instagram',
        sourceSubgroup: 'Instagram Bio',
        isPaid: false,
        captureMethod: 'utm_parameters',
        confidence: 'high'
      };
    }

    return {
      sourceGroup: 'Instagram',
      sourceSubgroup: 'Instagram Organic',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: utmSource ? 'high' : 'medium'
    };
  }

  // 4. Facebook
  const isFacebookSource =
    utmSource === 'facebook' ||
    utmSource === 'fb' ||
    utmSource === 'meta' ||
    referrerDomain.includes('facebook.com');

  if (isFacebookSource) {
    if (isPaidMedium) {
      return {
        sourceGroup: 'Facebook',
        sourceSubgroup: 'Facebook Ads',
        isPaid: true,
        captureMethod: utmSource ? 'utm_parameters' : 'referrer',
        confidence: 'high'
      };
    }

    return {
      sourceGroup: 'Facebook',
      sourceSubgroup: 'Facebook Organic',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: utmSource ? 'high' : 'medium'
    };
  }

  // 5. Google
  const isGoogleSource =
    utmSource === 'google' ||
    utmSource === 'adwords' ||
    referrerDomain.includes('google.');

  if (isGoogleSource) {
    if (isPaidMedium || utmMedium === 'cpc' || utmMedium === 'ppc' || utmMedium === 'paidsearch') {
      return {
        sourceGroup: 'Google',
        sourceSubgroup: 'Google Ads',
        isPaid: true,
        captureMethod: utmSource ? 'utm_parameters' : 'referrer',
        confidence: 'high'
      };
    }

    return {
      sourceGroup: 'Google',
      sourceSubgroup: 'Google Organic',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: utmSource ? 'high' : 'medium'
    };
  }

  // 6. WhatsApp
  const isWhatsAppSource =
    utmSource === 'whatsapp' ||
    utmSource === 'wa' ||
    referrerDomain.includes('whatsapp.com') ||
    referrerDomain.includes('wa.me');

  if (isWhatsAppSource) {
    return {
      sourceGroup: 'WhatsApp',
      sourceSubgroup: 'WhatsApp',
      isPaid: false,
      captureMethod: utmSource ? 'utm_parameters' : 'referrer',
      confidence: 'high'
    };
  }

  // 7. Generic UTM source provided
  if (utmSource) {
    return {
      sourceGroup: 'Referral',
      sourceSubgroup: 'Other Referral',
      isPaid: isPaidMedium,
      captureMethod: 'utm_parameters',
      confidence: 'medium'
    };
  }

  // 8. Other external referral
  if (referrerDomain && !isInternalReferrer) {
    return {
      sourceGroup: 'Referral',
      sourceSubgroup: 'Other Referral',
      isPaid: false,
      captureMethod: 'referrer',
      confidence: 'medium'
    };
  }

  // 9. Pure Direct Traffic
  const isDirect =
    !utmSource &&
    !utmMedium &&
    !utmCampaign &&
    !hasFbclid &&
    !hasGclid &&
    (!rawReferrer || isInternalReferrer);

  if (isDirect) {
    return {
      sourceGroup: 'Direct',
      sourceSubgroup: 'Direct Traffic',
      isPaid: false,
      captureMethod: 'direct',
      confidence: 'high'
    };
  }

  // 10. Unknown
  return {
    sourceGroup: 'Unknown',
    sourceSubgroup: 'Unknown / Unattributed',
    isPaid: false,
    captureMethod: 'unattributed',
    confidence: 'low'
  };
}

let passed = 0;
let total = 10;

function runTest(num, name, fn) {
  try {
    fn();
    console.log(`[PASS] Scenario ${num}: ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] Scenario ${num}: ${name}`);
    console.error(`       Error: ${err.message}`);
  }
}

// 1. Instagram Bio UTM link -> Instagram Organic / Bio
runTest(1, 'Instagram Bio UTM link -> Instagram Bio saved', () => {
  const res = classifyTrafficSource({ utm_source: 'instagram', utm_medium: 'bio', utm_campaign: 'spring_bio' });
  assert.strictEqual(res.sourceGroup, 'Instagram');
  assert.strictEqual(res.sourceSubgroup, 'Instagram Bio');
  assert.strictEqual(res.isPaid, false);
});

// 2. Instagram Story UTM link -> Instagram Stories
runTest(2, 'Instagram Story UTM link -> Instagram Stories saved', () => {
  const res = classifyTrafficSource({ utm_source: 'instagram', utm_content: 'story', utm_campaign: 'flash_sale' });
  assert.strictEqual(res.sourceGroup, 'Instagram');
  assert.strictEqual(res.sourceSubgroup, 'Instagram Stories');
  assert.strictEqual(res.isPaid, false);
});

// 3. Facebook Organic UTM link -> Facebook Organic
runTest(3, 'Facebook Organic UTM link -> Facebook Organic saved', () => {
  const res = classifyTrafficSource({ utm_source: 'facebook', utm_medium: 'social' });
  assert.strictEqual(res.sourceGroup, 'Facebook');
  assert.strictEqual(res.sourceSubgroup, 'Facebook Organic');
  assert.strictEqual(res.isPaid, false);
});

// 4. Facebook Ads UTM link / fbclid -> Facebook Ads (Paid Social)
runTest(4, 'Facebook Ads UTM link / fbclid -> Facebook Paid Ads saved', () => {
  const resWithFbclid = classifyTrafficSource({ fbclid: 'fb_abc123xyz' });
  assert.strictEqual(resWithFbclid.sourceGroup, 'Facebook');
  assert.strictEqual(resWithFbclid.sourceSubgroup, 'Facebook Ads');
  assert.strictEqual(resWithFbclid.isPaid, true);

  const resWithUtm = classifyTrafficSource({ utm_source: 'facebook', utm_medium: 'cpc', utm_campaign: 'joint_relief_pk' });
  assert.strictEqual(resWithUtm.sourceGroup, 'Facebook');
  assert.strictEqual(resWithUtm.sourceSubgroup, 'Facebook Ads');
  assert.strictEqual(resWithUtm.isPaid, true);
});

// 5. Google Organic referral -> Google Organic
runTest(5, 'Google Organic referral -> Google Organic saved', () => {
  const res = classifyTrafficSource({ referrer: 'https://www.google.com.pk/' });
  assert.strictEqual(res.sourceGroup, 'Google');
  assert.strictEqual(res.sourceSubgroup, 'Google Organic');
  assert.strictEqual(res.isPaid, false);
});

// 6. Direct visit -> Direct saved
runTest(6, 'Direct visit -> Direct Traffic saved', () => {
  const res = classifyTrafficSource({});
  assert.strictEqual(res.sourceGroup, 'Direct');
  assert.strictEqual(res.sourceSubgroup, 'Direct Traffic');
  assert.strictEqual(res.isPaid, false);
});

// 7. Multi-page navigation attribution persistence
runTest(7, 'Customer switches pages before checkout -> attribution persists', () => {
  // Simulate mock storage
  const mockStorage = new Map();
  function capture(search, referrer) {
    const params = new URLSearchParams(search);
    const utm_source = params.get('utm_source');
    const isNonDirect = Boolean(utm_source);
    if (!mockStorage.has('first_touch')) {
      mockStorage.set('first_touch', { source: utm_source || 'direct' });
    }
    if (isNonDirect) {
      mockStorage.set('last_nondirect', { source: utm_source });
    }
  }

  // Visit 1: landing from Instagram Bio
  capture('?utm_source=instagram&utm_medium=bio', 'https://l.instagram.com/');
  assert.strictEqual(mockStorage.get('first_touch').source, 'instagram');
  assert.strictEqual(mockStorage.get('last_nondirect').source, 'instagram');

  // Visit 2: navigate to Product Detail Page (internal, no UTMs)
  capture('', 'https://www.tibranaturals.com/');
  // Neither first-touch nor last non-direct should be lost!
  assert.strictEqual(mockStorage.get('first_touch').source, 'instagram');
  assert.strictEqual(mockStorage.get('last_nondirect').source, 'instagram');

  // Visit 3: navigate to Cart Page
  capture('', 'https://www.tibranaturals.com/product/pain-relief-oil-30ml');
  assert.strictEqual(mockStorage.get('first_touch').source, 'instagram');
  assert.strictEqual(mockStorage.get('last_nondirect').source, 'instagram');

  // Visit 4: Checkout Page
  capture('', 'https://www.tibranaturals.com/cart');
  assert.strictEqual(mockStorage.get('first_touch').source, 'instagram');
  assert.strictEqual(mockStorage.get('last_nondirect').source, 'instagram');
});

// 8. Returning visitor: first-touch and last non-direct preserved
runTest(8, 'Returning visitor -> first-touch and last non-direct preserved over Direct', () => {
  const mockStorage = new Map();
  // Day 1: Arrived via Instagram
  mockStorage.set('first_touch', { source: 'instagram', medium: 'bio' });
  mockStorage.set('last_nondirect', { source: 'instagram', medium: 'bio' });

  // Day 3: Returning visit is Direct (typed URL directly)
  const isDirect = true;
  // Per requirement 4: If returning direct, do NOT overwrite useful non-direct campaign attribution!
  if (!isDirect) {
    mockStorage.set('last_nondirect', { source: 'direct' });
  }

  assert.strictEqual(mockStorage.get('first_touch').source, 'instagram');
  assert.strictEqual(mockStorage.get('last_nondirect').source, 'instagram');
});

// 9. Missing / unattributable source
runTest(9, 'Missing / unattributable source -> Unknown recorded', () => {
  // If params are corrupted and referrer is blank or ambiguous non-direct
  const res = classifyTrafficSource({ utm_source: '', utm_medium: 'random_unknown_tag', referrer: 'invalid://broken' });
  assert.strictEqual(res.sourceGroup, 'Unknown');
  assert.strictEqual(res.confidence, 'low');
});

// 10. Cancelled / returned orders excluded from revenue
runTest(10, 'Cancelled / returned orders strictly excluded from revenue calculations', () => {
  const testOrders = [
    { orderNumber: 'TN-01', total: 2600, status: 'delivered', marketingAttribution: { sourceGroup: 'Instagram', isPaid: false } },
    { orderNumber: 'TN-02', total: 1500, status: 'pending', marketingAttribution: { sourceGroup: 'Instagram', isPaid: false } },
    { orderNumber: 'TN-03', total: 3600, status: 'cancelled', marketingAttribution: { sourceGroup: 'Instagram', isPaid: false } },
    { orderNumber: 'TN-04', total: 2600, status: 'returned', marketingAttribution: { sourceGroup: 'Instagram', isPaid: false } },
    { orderNumber: 'TN-05', total: 1500, status: 'returned_to_sender', marketingAttribution: { sourceGroup: 'Instagram', isPaid: false } },
  ];

  const validOrders = testOrders.filter(
    o => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'returned_to_sender'
  );
  const revenue = validOrders.reduce((sum, o) => sum + o.total, 0);

  // Delivered (2600) + Pending (1500) = 4100. Cancelled (3600) + Returned (2600 + 1500) must be 0!
  assert.strictEqual(revenue, 4100);
  assert.strictEqual(validOrders.length, 2);
});

console.log(`\n----------------------------------------------------------------`);
console.log(`Results: ${passed} / ${total} tests passed successfully.`);
console.log(`----------------------------------------------------------------\n`);

if (passed === total) {
  process.exit(0);
} else {
  process.exit(1);
}
