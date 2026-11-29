import type { Product, Order, StoreInventory } from '../types/ecommerce';

export const TIBRA_PRODUCTS: Product[] = [
  {
    id: 'tibra-natural-joint-oil-30ml',
    name: 'TIBRA NATURALS Pain Relief Joint Oil (30 ML)',
    subtitle: 'Natural Relief for Active Living',
    size: '30 ML',
    price: 1500,
    originalPrice: 1990,
    stock: 48,
    image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp',
    description: '100% Natural Herbal Blend formulated with 16 time-tested botanical oils and active roots including Turmeric, Ginger, Wintergreen, Eucalyptus and Boswellia.',
    badge: 'Best Seller',
    bundleOffer: 'Save 25% (Flat Rs. 490 OFF)'
  },
  {
    id: 'tibra-natural-joint-oil-bundle-2',
    name: 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
    subtitle: 'Complete 60-Day Mobility Ritual',
    size: '2 x 30 ML',
    price: 2600,
    originalPrice: 3980,
    stock: 35,
    image: '/assets/tibra-naturals-pain-relief-oil-duo-pack.webp',
    description: 'Double pack for continuous daily morning & evening joint care. Best value for chronic knee, lumbar back and joint wellness.',
    badge: 'Best Value Duo',
    bundleOffer: 'Buy 2 for Rs. 2,600 — Save 35% (Flat Rs. 1,380 OFF)'
  },
  {
    id: 'tibra-natural-joint-oil-family-pack',
    name: 'TIBRA NATURALS Complete Family Care (Pack of 3)',
    subtitle: 'Triple Protection Bundle',
    size: '3 x 30 ML',
    price: 3600,
    originalPrice: 5970,
    stock: 22,
    image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp',
    description: 'Comprehensive family bundle. Keep one at home, one at the office, or gift to parents for pain-free mobility.',
    badge: 'Maximum Savings',
    bundleOffer: 'Buy 3 for Rs. 3,600 — Save 40% (Flat Rs. 2,370 OFF)'
  }
];

// Alias for backwards compatibility
export const PUREFIX_PRODUCTS = TIBRA_PRODUCTS;

export const INITIAL_INVENTORY: StoreInventory[] = [
  {
    productId: 'tibra-natural-joint-oil-30ml',
    productName: 'TIBRA NATURALS Joint Oil (30 ML Single)',
    sku: 'TN-JO-030',
    stock: 48,
    threshold: 15,
    lastRestocked: '2026-10-20'
  },
  {
    productId: 'tibra-natural-joint-oil-bundle-2',
    productName: 'TIBRA NATURALS Joint Oil (Pack of 2)',
    sku: 'TN-JO-060-DUO',
    stock: 35,
    threshold: 10,
    lastRestocked: '2026-10-20'
  },
  {
    productId: 'tibra-natural-joint-oil-family-pack',
    productName: 'TIBRA NATURALS Joint Oil (Family Pack of 3)',
    sku: 'TN-JO-090-TRIO',
    stock: 22,
    threshold: 8,
    lastRestocked: '2026-10-18'
  }
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: 'ord-1001',
    orderNumber: 'TN-2026-8941',
    date: '2026-10-24 18:24',
    customerName: 'Muhammad Tariq',
    customerPhone: '+92 300 4821950',
    customerEmail: 'tariq.m@gmail.com',
    shippingAddress: 'House 42-B, Street 7, Phase 5, DHA',
    city: 'Karachi',
    paymentMethod: 'COD',
    paymentStatus: 'paid',
    items: [
      {
        productId: 'tibra-natural-joint-oil-bundle-2',
        productName: 'TIBRA NATURALS Joint Oil (Pack of 2)',
        quantity: 1,
        price: 2600,
        image: '/assets/tibra-naturals-pain-relief-oil-duo-pack.webp'
      }
    ],
    subtotal: 2600,
    shippingFee: 0,
    total: 2600,
    amountPaid: 2600,
    outstandingBalance: 0,
    codCollection: 0,
    status: 'delivered',
    deliveryCourier: 'TCS',
    trackingNumber: 'TCS784910284',
    notes: 'Please call before delivery in evening.',
    selfReportedSource: 'Instagram',
    marketingAttribution: {
      firstTouch: {
        source: 'instagram',
        medium: 'bio',
        campaign: 'brand_awareness_pk',
        landingPage: '/?utm_source=instagram&utm_medium=bio&utm_campaign=brand_awareness_pk',
        referrer: 'https://l.instagram.com/',
        timestamp: '2026-10-24T18:10:00Z'
      },
      lastNonDirectTouch: {
        source: 'instagram',
        medium: 'bio',
        campaign: 'brand_awareness_pk',
        landingPage: '/?utm_source=instagram&utm_medium=bio&utm_campaign=brand_awareness_pk',
        referrer: 'https://l.instagram.com/',
        timestamp: '2026-10-24T18:10:00Z'
      },
      sourceGroup: 'Instagram',
      sourceSubgroup: 'Instagram Bio',
      isPaid: false,
      campaignName: 'brand_awareness_pk',
      utmSource: 'instagram',
      utmMedium: 'bio',
      utmCampaign: 'brand_awareness_pk',
      landingPage: '/?utm_source=instagram&utm_medium=bio&utm_campaign=brand_awareness_pk',
      referrer: 'https://l.instagram.com/',
      captureMethod: 'utm_parameters',
      confidence: 'high',
      capturedAt: '2026-10-24T18:10:00Z'
    }
  },
  {
    id: 'ord-1002',
    orderNumber: 'TN-2026-8942',
    date: '2026-10-24 19:40',
    customerName: 'Dr. Ayesha Siddiqui',
    customerPhone: '+92 333 5192847',
    customerEmail: 'ayesha.doc@yahoo.com',
    shippingAddress: 'Apartment 402, Royal Residency, Clifton Block 4',
    city: 'Karachi',
    paymentMethod: 'Direct Transfer',
    paymentStatus: 'paid',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
        quantity: 2,
        price: 1300,
        image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
      }
    ],
    subtotal: 2600,
    shippingFee: 0,
    total: 2600,
    amountPaid: 2600,
    outstandingBalance: 0,
    codCollection: 0,
    status: 'confirmed',
    deliveryCourier: 'TCS Express',
    trackingNumber: 'TCS-8391023',
    notes: 'Gift pack for elderly parents.',
    selfReportedSource: 'Facebook',
    marketingAttribution: {
      firstTouch: {
        source: 'facebook',
        medium: 'cpc',
        campaign: 'joint_pain_karachi_leads',
        landingPage: '/?utm_source=facebook&utm_medium=cpc&utm_campaign=joint_pain_karachi_leads&fbclid=fb_482910384',
        referrer: 'https://m.facebook.com/',
        timestamp: '2026-10-24T19:20:00Z'
      },
      lastNonDirectTouch: {
        source: 'facebook',
        medium: 'cpc',
        campaign: 'joint_pain_karachi_leads',
        landingPage: '/?utm_source=facebook&utm_medium=cpc&utm_campaign=joint_pain_karachi_leads&fbclid=fb_482910384',
        referrer: 'https://m.facebook.com/',
        timestamp: '2026-10-24T19:20:00Z'
      },
      sourceGroup: 'Facebook',
      sourceSubgroup: 'Facebook Ads',
      isPaid: true,
      fbclid: 'fb_482910384',
      campaignName: 'joint_pain_karachi_leads',
      utmSource: 'facebook',
      utmMedium: 'cpc',
      utmCampaign: 'joint_pain_karachi_leads',
      landingPage: '/?utm_source=facebook&utm_medium=cpc&utm_campaign=joint_pain_karachi_leads&fbclid=fb_482910384',
      referrer: 'https://m.facebook.com/',
      captureMethod: 'click_id',
      confidence: 'high',
      capturedAt: '2026-10-24T19:20:00Z'
    }
  },
  {
    id: 'ord-1003',
    orderNumber: 'TN-2026-8943',
    date: '2026-10-24 20:15',
    customerName: 'Kamran Ali Khan',
    customerPhone: '+92 321 8294711',
    customerEmail: 'kamran.ali@hotmail.com',
    shippingAddress: 'Villa 18, Street 12, Sector F-7/2',
    city: 'Islamabad',
    paymentMethod: 'COD',
    paymentStatus: 'pending',
    items: [
      {
        productId: 'tibra-natural-joint-oil-30ml',
        productName: 'TIBRA NATURALS Pain Relief Oil (30 ML)',
        quantity: 1,
        price: 1500,
        image: '/assets/tibra-naturals-pain-relief-oil-bottle-30ml.webp'
      }
    ],
    subtotal: 1500,
    shippingFee: 200,
    total: 1700,
    amountPaid: 0,
    outstandingBalance: 1700,
    codCollection: 1700,
    status: 'pending',
    notes: 'Urgent delivery needed for knee pain.',
    selfReportedSource: 'Google Search',
    marketingAttribution: {
      firstTouch: {
        source: 'google',
        medium: 'organic',
        landingPage: '/products/pain-relief-oil-30ml',
        referrer: 'https://www.google.com/',
        timestamp: '2026-10-24T20:05:00Z'
      },
      lastNonDirectTouch: {
        source: 'google',
        medium: 'organic',
        landingPage: '/products/pain-relief-oil-30ml',
        referrer: 'https://www.google.com/',
        timestamp: '2026-10-24T20:05:00Z'
      },
      sourceGroup: 'Google',
      sourceSubgroup: 'Google Organic',
      isPaid: false,
      utmSource: 'google',
      utmMedium: 'organic',
      landingPage: '/products/pain-relief-oil-30ml',
      referrer: 'https://www.google.com/',
      captureMethod: 'referrer',
      confidence: 'high',
      capturedAt: '2026-10-24T20:05:00Z'
    }
  },
  {
    id: 'ord-1004',
    orderNumber: 'TN-2026-8944',
    date: '2026-10-23 14:10',
    customerName: 'Haji Ghulam Rasool',
    customerPhone: '+92 345 7183920',
    shippingAddress: 'Chak 214-RB, Near Main Bazar',
    city: 'Faisalabad',
    paymentMethod: 'COD',
    paymentStatus: 'paid',
    items: [
      {
        productId: 'tibra-natural-joint-oil-family-pack',
        productName: 'TIBRA NATURALS Complete Family Care (Pack of 3)',
        quantity: 1,
        price: 3600,
        image: '/assets/tibra-naturals-pain-relief-oil-box-packaging.webp'
      }
    ],
    subtotal: 3600,
    shippingFee: 0,
    total: 3600,
    amountPaid: 3600,
    outstandingBalance: 0,
    codCollection: 0,
    status: 'delivered',
    deliveryCourier: 'Leopards Courier',
    trackingNumber: 'LEO-7482910',
    notes: 'Customer confirmed fast pain relief.',
    selfReportedSource: 'WhatsApp',
    marketingAttribution: {
      firstTouch: {
        source: 'whatsapp',
        landingPage: '/?utm_source=whatsapp',
        referrer: 'https://api.whatsapp.com/',
        timestamp: '2026-10-23T14:00:00Z'
      },
      lastNonDirectTouch: {
        source: 'whatsapp',
        landingPage: '/?utm_source=whatsapp',
        referrer: 'https://api.whatsapp.com/',
        timestamp: '2026-10-23T14:00:00Z'
      },
      sourceGroup: 'WhatsApp',
      sourceSubgroup: 'WhatsApp',
      isPaid: false,
      utmSource: 'whatsapp',
      landingPage: '/?utm_source=whatsapp',
      referrer: 'https://api.whatsapp.com/',
      captureMethod: 'utm_parameters',
      confidence: 'high',
      capturedAt: '2026-10-23T14:00:00Z'
    }
  }
];
