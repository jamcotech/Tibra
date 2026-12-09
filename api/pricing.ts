import { verifyAdminRequest } from './_lib/adminAuth.js';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', req.headers?.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const DEFAULT_PRICING = {
    singleBottle: {
      id: 'tibra-natural-joint-oil-30ml',
      name: 'TIBRA NATURALS Pain Relief Oil (Buy 1 Get 1 Free)',
      sku: 'TN-PRO-030',
      bottleQuantity: 1,
      unitPrice: 2600,
      packagePrice: 2600,
      originalPrice: 3980,
      deliveryCharges: 200,
      isDeliveryIncluded: false,
      freeDelivery: false,
      deliveryFee: 200,
      enabled: true
    },
    twoBottleCombo: {
      id: 'tibra-natural-joint-oil-bundle-2',
      name: 'TIBRA NATURALS Two-Bottle Combo',
      sku: 'TN-PRO-060-DUO',
      bottleQuantity: 2,
      packagePrice: 2600,
      originalPrice: 3980,
      deliveryCharges: 0,
      isDeliveryIncluded: true,
      freeDelivery: true,
      deliveryFee: 0,
      enabled: false
    },
    threeBottleFamily: {
      id: 'tibra-natural-joint-oil-family-pack',
      name: 'TIBRA NATURALS Complete Family Care (Pack of 3)',
      sku: 'TN-PRO-090-TRI',
      bottleQuantity: 3,
      packagePrice: 3600,
      originalPrice: 5970,
      deliveryCharges: 200,
      isDeliveryIncluded: false,
      freeDelivery: false,
      deliveryFee: 200,
      enabled: true
    },
    standardDeliveryFee: 200,
    freeDeliveryThreshold: 0,
    updatedAt: new Date().toISOString()
  };

  try {
    if (req.method === 'GET') {
      return res.status(200).json({ success: true, pricing: DEFAULT_PRICING });
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) {
        return res.status(auth.status || 401).json({ success: false, error: auth.error });
      }
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      return res.status(200).json({ success: true, pricing: { ...DEFAULT_PRICING, ...body } });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || 'Server error' });
  }
}
