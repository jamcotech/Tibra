import fs from 'fs';
import path from 'path';
import type { OrderRecord } from './_lib/types';
import { db } from './_lib/db';
import {
  getWhatsAppConfigStatus,
  sendWhatsAppConfirmationMessage,
  generateConfirmationSignature,
  verifyButtonPayload
} from './_lib/whatsapp';
import { formatPKTDateTime } from './_lib/security';

function getOrdersStoragePath(): string {
  try {
    const localDir = path.resolve(process.cwd(), '.data');
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    return path.join(localDir, 'tibra_orders.json');
  } catch {
    return path.join('/tmp', 'tibra_orders.json');
  }
}

function loadDiskOrders(): OrderRecord[] {
  const filePath = getOrdersStoragePath();
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[WhatsApp Admin API] Error loading disk orders:', err);
  }
  return [];
}

function saveDiskOrders(orders: OrderRecord[]): void {
  const filePath = getOrdersStoragePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(orders, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WhatsApp Admin API] Error saving disk orders:', err);
  }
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

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    const orders = loadDiskOrders();

    // GET /api/whatsapp - System Status & Statistics
    if (req.method === 'GET') {
      const config = getWhatsAppConfigStatus();

      // Aggregate statistics from active orders
      const stats = {
        totalOrders: orders.length,
        pendingConfirmation: orders.filter(o => o.whatsappConfirmationStatus === 'pending_confirmation').length,
        confirmed: orders.filter(o => o.whatsappConfirmationStatus === 'confirmed').length,
        cancellationRequested: orders.filter(o => o.whatsappConfirmationStatus === 'cancellation_requested').length,
        noResponse: orders.filter(o => o.whatsappConfirmationStatus === 'no_response').length,
        messageFailed: orders.filter(o => o.whatsappConfirmationStatus === 'message_failed').length,
        notSent: orders.filter(o => !o.whatsappConfirmationStatus || o.whatsappConfirmationStatus === 'not_sent').length
      };

      return res.status(200).json({
        success: true,
        config,
        stats
      });
    }

    // POST /api/whatsapp - Admin Actions (Resend, Simulate, Update)
    if (req.method === 'POST') {
      const body = (await parseRequestBody(req)) || {};
      const action = body.action || req.query?.action;
      const orderId = body.orderId || req.query?.orderId;
      const nowPkt = formatPKTDateTime(new Date());

      // 1. ACTION: RESEND CONFIRMATION MESSAGE
      if (action === 'resend') {
        if (!orderId) {
          return res.status(400).json({ success: false, error: 'Order ID is required to resend message' });
        }

        const order = orders.find(o => o.id === orderId);
        if (!order) {
          return res.status(404).json({ success: false, error: 'Order not found' });
        }

        // Prevent resending if order was already confirmed or cancelled
        if (order.whatsappConfirmationStatus === 'confirmed') {
          return res.status(400).json({
            success: false,
            error: 'Order is already confirmed by the customer. Duplicate confirmation request prevented.'
          });
        }

        if (order.status === 'cancelled') {
          return res.status(400).json({
            success: false,
            error: 'Cannot resend confirmation to a cancelled order.'
          });
        }

        const sendResult = await sendWhatsAppConfirmationMessage(order, { isResend: true });

        const orderUpdates: Partial<OrderRecord> = {
          whatsappConfirmationStatus: sendResult.confirmationStatus,
          whatsappDeliveryStatus: sendResult.status,
          whatsappSentAt: sendResult.sentAt,
          whatsappMessageId: sendResult.messageId || order.whatsappMessageId,
          whatsappLastError: sendResult.error || undefined,
          statusHistory: [
            ...(order.statusHistory || []),
            {
              id: `hist-${Date.now()}`,
              status: order.status,
              timestamp: new Date().toISOString(),
              note: `Admin resent WhatsApp confirmation message (${sendResult.mode}). Message ID: ${sendResult.messageId || 'N/A'}`,
              updatedBy: 'Admin (Manual Resend)'
            }
          ]
        };

        const idx = orders.findIndex(o => o.id === order.id);
        if (idx !== -1) {
          orders[idx] = { ...orders[idx], ...orderUpdates };
          saveDiskOrders(orders);
        }

        await db.updateOrder(order.id, orderUpdates);

        await db.addAuditLog({
          orderId: order.id,
          orderNumber: order.orderNumber,
          action: 'WHATSAPP_CONFIRMATION_RESENT',
          previousStatus: order.status,
          newStatus: order.status,
          reason: `Admin resent confirmation message (${sendResult.mode})`,
          adminUser: 'Admin Dashboard',
          timestamp: nowPkt
        });

        return res.status(200).json({
          success: sendResult.success,
          message: sendResult.success
            ? 'WhatsApp confirmation message resent successfully'
            : `Failed to resend message: ${sendResult.error}`,
          order: orders[idx] || { ...order, ...orderUpdates },
          sendResult
        });
      }

      // 2. ACTION: SIMULATE CUSTOMER REPLY (YES / NO)
      if (action === 'simulate_reply') {
        const choice = (body.choice || 'YES').toUpperCase();
        const order = orders.find(o => o.id === orderId);
        if (!order) {
          return res.status(404).json({ success: false, error: 'Order not found' });
        }

        const isConfirm = choice === 'YES' || choice === 'CONFIRM';
        const signature = generateConfirmationSignature(order.id, order.customerPhone, order.orderNumber);
        const payload = `${isConfirm ? 'CONFIRM_ORDER' : 'CANCEL_ORDER'}:${order.id}:${signature}`;

        // Verify payload logic
        const verification = verifyButtonPayload(payload, order, order.customerPhone);
        if (!verification.valid) {
          return res.status(400).json({ success: false, error: verification.error });
        }

        const newOrderStatus = isConfirm
          ? ((order.status as string) === 'pending' || order.status === 'order_placed' ? 'approved' : order.status)
          : order.status;

        const orderUpdates: Partial<OrderRecord> = {
          whatsappConfirmationStatus: isConfirm ? 'confirmed' : 'cancellation_requested',
          whatsappCustomerResponse: isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER',
          whatsappResponseReceivedAt: nowPkt,
          status: newOrderStatus as any,
          dispatchBlocked: !isConfirm,
          dispatchBlockReason: !isConfirm
            ? 'Customer requested cancellation via WhatsApp Quick Reply. Dispatch and courier booking blocked.'
            : undefined,
          statusHistory: [
            ...(order.statusHistory || []),
            {
              id: `hist-${Date.now()}`,
              status: newOrderStatus as any,
              timestamp: new Date().toISOString(),
              note: isConfirm
                ? 'Customer confirmed order via WhatsApp Quick Reply [YES]'
                : 'Customer requested order cancellation via WhatsApp Quick Reply [NO]',
              updatedBy: 'WhatsApp Interactive Webhook (Simulated)'
            }
          ]
        };

        const idx = orders.findIndex(o => o.id === order.id);
        if (idx !== -1) {
          orders[idx] = { ...orders[idx], ...orderUpdates };
          saveDiskOrders(orders);
        }

        await db.updateOrder(order.id, orderUpdates);

        await db.addAuditLog({
          orderId: order.id,
          orderNumber: order.orderNumber,
          action: isConfirm ? 'WHATSAPP_CONFIRMED' : 'WHATSAPP_CANCELLATION_REQUESTED',
          previousStatus: order.status,
          newStatus: orderUpdates.status || order.status,
          reason: isConfirm ? 'Simulated customer YES click' : 'Simulated customer NO click',
          adminUser: 'WhatsApp Simulator',
          timestamp: nowPkt
        });

        return res.status(200).json({
          success: true,
          message: isConfirm
            ? 'Order confirmed by customer via WhatsApp'
            : 'Order cancellation requested by customer via WhatsApp (Dispatch blocked)',
          order: orders[idx] || { ...order, ...orderUpdates }
        });
      }

      return res.status(400).json({ success: false, error: `Unrecognized action: ${action}` });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('[API /api/whatsapp Error]:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Server error' });
  }
}
