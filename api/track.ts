import fs from 'fs';
import path from 'path';

function getStorageFilePath(): string {
  try {
    const localDir = path.resolve(process.cwd(), '.data');
    if (fs.existsSync(path.join(localDir, 'tibra_orders.json'))) {
      return path.join(localDir, 'tibra_orders.json');
    }
    return path.join('/tmp', 'tibra_orders.json');
  } catch {
    return path.join('/tmp', 'tibra_orders.json');
  }
}

function loadOrders(): any[] {
  try {
    const p = getStorageFilePath();
    if (fs.existsSync(p)) {
      const data = fs.readFileSync(p, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function maskPhoneNumber(phone: string): string {
  if (!phone) return '—';
  const clean = phone.trim();
  if (clean.length < 6) return '****';
  const prefix = clean.substring(0, 4);
  const suffix = clean.slice(-2);
  return `${prefix} *****${suffix}`;
}

function maskStreetAddress(address: string, city: string): string {
  if (!address) return city || '—';
  const parts = address.split(',').map(p => p.trim()).filter(Boolean);
  if (parts.length > 1) {
    return `*****, ${parts.slice(1).join(', ')}`;
  }
  return `*****, ${city || ''}`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  let orderNumber: string = '';
  let phone: string = '';

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    orderNumber = (body.orderNumber || body.order || '').toString().trim();
    phone = (body.phone || body.mobile || '').toString().trim();
  } else {
    orderNumber = (req.query?.orderNumber || req.query?.order || '').toString().trim();
    phone = (req.query?.phone || req.query?.mobile || '').toString().trim();
  }

  if (!orderNumber) {
    return res.status(400).json({
      success: false,
      error: 'Please provide your Order Number (e.g. TN-2026-8941).'
    });
  }

  try {
    const orders = loadOrders();
    const cleanNum = orderNumber.toUpperCase();
    const order = orders.find(o => o.orderNumber && o.orderNumber.toUpperCase() === cleanNum);

    if (!order) {
      return res.status(404).json({
        success: false,
        error: `Order ${orderNumber} not found. Please verify your order number.`
      });
    }

    const nowPkt = new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' });

    return res.status(200).json({
      success: true,
      orderNumber: order.orderNumber,
      orderDate: order.date,
      status: order.status,
      customerName: order.customerName,
      maskedPhone: maskPhoneNumber(order.customerPhone),
      maskedAddress: maskStreetAddress(order.shippingAddress, order.city),
      city: order.city,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      total: order.total,
      items: order.items || [],
      deliveryCourier: order.deliveryCourier || 'TCS Express COD',
      trackingNumber: order.trackingNumber || 'Pending Courier Pickup',
      lastUpdatedPkt: nowPkt
    });
  } catch (err: any) {
    console.error('[API /api/track] Error:', err);
    return res.status(500).json({
      success: false,
      error: 'An unexpected error occurred while looking up your order.'
    });
  }
}
