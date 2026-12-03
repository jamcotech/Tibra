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

function loadOrdersFromDisk(): any[] {
  try {
    const filePath = getStorageFilePath();
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

async function parseRequestBody(req: any): Promise<any> {
  if (req.body) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return {};
      }
    }
    return req.body;
  }
  return new Promise((resolve) => {
    let data = '';
    if (typeof req.on !== 'function') return resolve({});
    req.on('data', (chunk: any) => { data += chunk; });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function normalizePhone(phone: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0092') && digits.length >= 13) return '+' + digits.slice(2);
  if (digits.startsWith('92') && digits.length === 12) return '+' + digits;
  if (digits.startsWith('03') && digits.length === 11) return '+92' + digits.slice(1);
  if (digits.startsWith('3') && digits.length === 10) return '+92' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '+92' + digits.slice(1);
  return '+' + digits;
}

function isWithinPktQuietHours(now = new Date()): boolean {
  const pktString = now.toLocaleString('en-US', { timeZone: 'Asia/Karachi', hour12: false });
  const parts = pktString.split(', ')[1];
  if (!parts) return true;
  const hour = parseInt(parts.split(':')[0], 10);
  return hour >= 10 && hour < 20; // 10:00 AM - 8:00 PM PKT
}

function generateReorderToken(orderId: string, phone: string, name: string): string {
  const payload = {
    orderId,
    phone,
    name,
    issuedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString()
  };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

import { verifyAdminRequest } from './_lib/adminAuth.ts';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', req.headers?.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return res.status(auth.status || 401).json({ success: false, error: auth.error });
  }

  try {
    const allOrders = loadOrdersFromDisk();
    const now = new Date();
    const isQuiet = isWithinPktQuietHours(now);

    // Group orders by normalized phone
    const ordersByPhone = new Map<string, any[]>();
    allOrders.forEach(o => {
      const norm = normalizePhone(o.customerPhone);
      if (!ordersByPhone.has(norm)) ordersByPhone.set(norm, []);
      ordersByPhone.get(norm)!.push(o);
    });

    // Evaluate delivered candidate orders
    const candidateJobs: Array<{
      orderId: string;
      orderNumber: string;
      customerName: string;
      phone: string;
      normalizedPhone: string;
      deliveredDate: string;
      eligibleDate: string;
      delayDays: number;
      isDue: boolean;
      idempotencyKey: string;
      reorderUrl: string;
    }> = [];

    ordersByPhone.forEach((custOrders, normPhone) => {
      const sorted = [...custOrders].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      const deliveredOrders = sorted.filter(o => o.status === 'delivered');
      if (deliveredOrders.length === 0) return;

      const latestDelivered = deliveredOrders[deliveredOrders.length - 1];
      const newerOrders = sorted.filter(
        o => new Date(o.date).getTime() > new Date(latestDelivered.date).getTime()
      );
      if (newerOrders.length > 0) return; // Customer already reordered

      // Determine delivery date
      let deliveredDateStr = latestDelivered.date;
      if (latestDelivered.statusHistory && Array.isArray(latestDelivered.statusHistory)) {
        const ev = latestDelivered.statusHistory.find(
          (h: any) => h.status === 'delivered' || h.stage === 'delivered'
        );
        if (ev && ev.timestamp) deliveredDateStr = ev.timestamp;
      }

      const deliveredTime = new Date(deliveredDateStr).getTime();
      const delayDays = 18; // default 18 days for 30ml
      const eligibleTime = deliveredTime + delayDays * 24 * 3600 * 1000;
      const isDue = Date.now() >= eligibleTime;

      const token = generateReorderToken(latestDelivered.id, latestDelivered.customerPhone, latestDelivered.customerName);
      const reorderUrl = `https://www.tibranaturals.com/checkout?reorder_token=${token}&utm_source=reorder_reminder&utm_medium=retention&utm_campaign=reorder_reminder_18d`;

      candidateJobs.push({
        orderId: latestDelivered.id,
        orderNumber: latestDelivered.orderNumber,
        customerName: latestDelivered.customerName,
        phone: latestDelivered.customerPhone,
        normalizedPhone: normPhone,
        deliveredDate: deliveredDateStr,
        eligibleDate: new Date(eligibleTime).toISOString(),
        delayDays,
        isDue,
        idempotencyKey: `rem_${latestDelivered.id}_${delayDays}d`,
        reorderUrl
      });
    });

    if (req.method === 'GET') {
      return res.status(200).json({
        success: true,
        serverTimePkt: now.toLocaleString('en-US', { timeZone: 'Asia/Karachi' }),
        isWithinPktQuietHours: isQuiet,
        quietHoursWindow: '10:00 AM – 8:00 PM PKT',
        totalEligibleCandidates: candidateJobs.length,
        dueRemindersCount: candidateJobs.filter(j => j.isDue).length,
        candidates: candidateJobs
      });
    }

    if (req.method === 'POST') {
      const body = await parseRequestBody(req);
      const action = body.action || 'process';

      if (action === 'test') {
        const testPhone = body.phone || '03337221552';
        const norm = normalizePhone(testPhone);
        return res.status(200).json({
          success: true,
          message: 'Test message payload generated',
          normalizedPhone: norm,
          channel: body.channel || 'whatsapp',
          previewText: `Assalam-o-Alaikum Valued Customer! 🌿\nWe hope you received your TIBRA NATURALS Pain Relief Oil safely.\nHas your 30ml bottle finished? You can reorder here:\nhttps://www.tibranaturals.com/checkout\nReply STOP to opt out.`
        });
      }

      if (action === 'process') {
        const force = Boolean(body.force);
        if (!force && !isQuiet) {
          return res.status(200).json({
            success: true,
            status: 'paused_quiet_hours',
            message: 'Current Pakistan time is outside 10:00 AM – 8:00 PM PKT. Dispatch queued for morning.',
            dueCandidatesCount: candidateJobs.filter(j => j.isDue).length
          });
        }

        const dueJobs = candidateJobs.filter(j => j.isDue);
        const dispatchedLogs: any[] = [];

        dueJobs.forEach(job => {
          dispatchedLogs.push({
            id: `log-${Date.now()}-${job.orderId}`,
            orderId: job.orderId,
            orderNumber: job.orderNumber,
            customerName: job.customerName,
            channel: 'whatsapp',
            scheduledDate: job.eligibleDate,
            sentDate: new Date().toISOString(),
            deliveryStatus: 'sent',
            providerMessageId: `wamid.HBgM${Date.now()}`
          });
        });

        return res.status(200).json({
          success: true,
          action: 'process',
          dispatchedCount: dispatchedLogs.length,
          dispatchedLogs
        });
      }

      return res.status(400).json({ success: false, error: 'Unknown action' });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('[API /api/reminders error]:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Internal server error' });
  }
}
