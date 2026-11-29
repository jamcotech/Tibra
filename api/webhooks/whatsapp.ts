import fs from 'fs';
import path from 'path';
import type { OrderRecord } from '../_lib/types';
import { db } from '../_lib/db';
import {
  verifyButtonPayload,
  verifyMetaWebhookSignature,
  getWhatsAppConfigStatus,
  generateConfirmationSignature
} from '../_lib/whatsapp';
import { formatPKTDateTime, phonesMatch } from '../_lib/security';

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
    console.warn('[WhatsApp Webhook] Error reading tibra_orders.json:', err);
  }
  return [];
}

function saveDiskOrders(orders: OrderRecord[]): void {
  const filePath = getOrdersStoragePath();
  try {
    fs.writeFileSync(filePath, JSON.stringify(orders, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WhatsApp Webhook] Error saving tibra_orders.json:', err);
  }
}

async function parseRequestBody(req: any): Promise<{ raw: string; parsed: any }> {
  if (req.body) {
    if (typeof req.body === 'string') {
      try {
        return { raw: req.body, parsed: JSON.parse(req.body) };
      } catch {
        return { raw: req.body, parsed: {} };
      }
    }
    return { raw: JSON.stringify(req.body), parsed: req.body };
  }

  return new Promise((resolve) => {
    let data = '';
    if (typeof req.on !== 'function') return resolve({ raw: '', parsed: {} });
    req.on('data', (chunk: any) => { data += chunk; });
    req.on('end', () => {
      try {
        resolve({ raw: data, parsed: data ? JSON.parse(data) : {} });
      } catch {
        resolve({ raw: data, parsed: {} });
      }
    });
    req.on('error', () => resolve({ raw: '', parsed: {} }));
  });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Hub-Signature-256, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 1. Meta Webhook Verification (GET request from Meta Developer Portal)
  if (req.method === 'GET') {
    const query = req.query || {};
    const mode = query['hub.mode'];
    const token = query['hub.verify_token'];
    const challenge = query['hub.challenge'];

    const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'tibra_whatsapp_verify_secret_2026';

    if (mode === 'subscribe' && token === expectedToken) {
      console.log('[WhatsApp Webhook] Meta challenge verification succeeded.');
      res.setHeader('Content-Type', 'text/plain');
      return res.status(200).send(challenge);
    }

    // Also support status inspection via query parameter ?info=status
    if (query.info === 'status') {
      return res.status(200).json({
        success: true,
        webhook: 'WhatsApp Interactive Webhook Endpoint',
        status: getWhatsAppConfigStatus()
      });
    }

    console.warn('[WhatsApp Webhook] Meta verification token mismatch:', { received: token, expected: expectedToken });
    return res.status(403).json({ error: 'Verification token mismatch' });
  }

  // 2. Incoming Meta Webhook Events (POST)
  if (req.method === 'POST') {
    const { raw, parsed: body } = await parseRequestBody(req);

    // Validate Meta Webhook Signature (if WHATSAPP_APP_SECRET is configured)
    const signature = (req.headers['x-hub-signature-256'] || req.headers['X-Hub-Signature-256']) as string;
    if (process.env.WHATSAPP_APP_SECRET && signature) {
      const isValid = verifyMetaWebhookSignature(raw, signature);
      if (!isValid) {
        console.error('[WhatsApp Webhook] Invalid x-hub-signature-256 signature.');
        return res.status(401).json({ error: 'Invalid webhook signature' });
      }
    }

    const diskOrders = loadDiskOrders();
    const dbOrders = await db.getOrders();
    const nowPkt = formatPKTDateTime(new Date());

    let processedCount = 0;
    const actionsTaken: any[] = [];

    // DIRECT TEST MODE / SIMULATION INVOCATION:
    // Allows automated tests or admin testing to pass simulated customer actions directly
    if (body.testMode && body.action && body.orderId) {
      const targetOrder = diskOrders.find(o => o.id === body.orderId) || dbOrders.find(o => o.id === body.orderId);
      if (!targetOrder) {
        return res.status(404).json({ success: false, error: `Order ${body.orderId} not found` });
      }

      const senderPhone = body.senderPhone || targetOrder.customerPhone;
      const signature = generateConfirmationSignature(targetOrder.id, targetOrder.customerPhone, targetOrder.orderNumber);
      const payload = `${body.action === 'cancel' ? 'CANCEL_ORDER' : 'CONFIRM_ORDER'}:${targetOrder.id}:${signature}`;

      const validation = verifyButtonPayload(payload, targetOrder, senderPhone);
      if (!validation.valid) {
        return res.status(400).json({ success: false, error: validation.error });
      }

      const isConfirm = validation.action === 'confirm';
      const newStatus = isConfirm ? 'approved' : targetOrder.status;

      // Update in memory and persist
      const updates: Partial<OrderRecord> = {
        whatsappConfirmationStatus: isConfirm ? 'confirmed' : 'cancellation_requested',
        whatsappCustomerResponse: isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER',
        whatsappResponseReceivedAt: nowPkt,
        status: newStatus as any,
        dispatchBlocked: !isConfirm,
        dispatchBlockReason: !isConfirm ? 'Customer requested cancellation via WhatsApp Quick Reply. Dispatch locked.' : undefined,
        statusHistory: [
          ...(targetOrder.statusHistory || []),
          {
            id: `hist-${Date.now()}`,
            status: newStatus as any,
            timestamp: new Date().toISOString(),
            note: isConfirm
              ? 'Customer confirmed order via WhatsApp Quick Reply [YES]'
              : 'Customer requested order cancellation via WhatsApp Quick Reply [NO]',
            updatedBy: 'WhatsApp Interactive Webhook'
          }
        ]
      };

      // Update diskOrders
      const diskIdx = diskOrders.findIndex(o => o.id === targetOrder.id);
      if (diskIdx !== -1) {
        diskOrders[diskIdx] = { ...diskOrders[diskIdx], ...updates };
        saveDiskOrders(diskOrders);
      }

      // Update db
      await db.updateOrder(targetOrder.id, updates);

      // Audit log
      await db.addAuditLog({
        orderId: targetOrder.id,
        orderNumber: targetOrder.orderNumber,
        action: isConfirm ? 'WHATSAPP_CONFIRMATION_ACCEPTED' : 'WHATSAPP_CANCELLATION_REQUESTED',
        previousStatus: targetOrder.status,
        newStatus: updates.status || targetOrder.status,
        reason: isConfirm ? 'Customer clicked YES Quick Reply' : 'Customer clicked NO Quick Reply',
        adminUser: 'WhatsApp Webhook (Customer)',
        timestamp: nowPkt
      });

      return res.status(200).json({
        success: true,
        testMode: true,
        orderNumber: targetOrder.orderNumber,
        action: validation.action,
        updatedOrder: { ...targetOrder, ...updates }
      });
    }

    // META CLOUD API WEBHOOK PAYLOAD PARSING
    const entries = body.entry || [];
    for (const entry of entries) {
      const changes = entry.changes || [];
      for (const change of changes) {
        const val = change.value;
        if (!val) continue;

        // A. Handle Status Updates (sent, delivered, read, failed)
        if (Array.isArray(val.statuses)) {
          for (const statusItem of val.statuses) {
            const wamid = statusItem.id;
            const newDeliveryStatus = statusItem.status; // 'sent' | 'delivered' | 'read' | 'failed'
            const recipientPhone = statusItem.recipient_id;

            // Find matching order by message ID or recipient phone
            const orderToUpdate =
              diskOrders.find(o => o.whatsappMessageId === wamid) ||
              diskOrders.find(o => o.whatsappConfirmationStatus === 'pending_confirmation' && phonesMatch(o.customerPhone, recipientPhone));

            if (orderToUpdate) {
              const deliveryUpdates: Partial<OrderRecord> = {
                whatsappDeliveryStatus: newDeliveryStatus
              };

              if (newDeliveryStatus === 'failed') {
                deliveryUpdates.whatsappConfirmationStatus = 'message_failed';
                deliveryUpdates.whatsappLastError = statusItem.errors
                  ? JSON.stringify(statusItem.errors)
                  : 'Meta delivery failed';
              }

              // Update disk
              const dIdx = diskOrders.findIndex(o => o.id === orderToUpdate.id);
              if (dIdx !== -1) {
                diskOrders[dIdx] = { ...diskOrders[dIdx], ...deliveryUpdates };
              }

              // Update unified DB
              await db.updateOrder(orderToUpdate.id, deliveryUpdates);

              processedCount++;
              actionsTaken.push({
                type: 'status_update',
                orderNumber: orderToUpdate.orderNumber,
                deliveryStatus: newDeliveryStatus
              });
            }
          }
          saveDiskOrders(diskOrders);
        }

        // B. Handle Inbound Messages & Quick Reply Button Clicks
        if (Array.isArray(val.messages)) {
          for (const msg of val.messages) {
            const senderPhone = msg.from;
            const wamid = msg.id;

            let buttonPayload = '';
            let buttonTitle = '';

            // 1. Interactive Button Reply
            if (msg.type === 'interactive' && msg.interactive?.type === 'button_reply') {
              buttonPayload = msg.interactive.button_reply.id || '';
              buttonTitle = msg.interactive.button_reply.title || '';
            }
            // 2. Quick Reply Button
            else if (msg.type === 'button') {
              buttonPayload = msg.button.payload || '';
              buttonTitle = msg.button.text || '';
            }
            // 3. Fallback text response (e.g. customer types "YES" or "CANCEL")
            else if (msg.type === 'text') {
              const text = (msg.text.body || '').trim().toUpperCase();
              // Find matching pending order for this customer
              const pendingOrder = diskOrders.find(
                o => phonesMatch(o.customerPhone, senderPhone) && o.whatsappConfirmationStatus === 'pending_confirmation'
              );

              if (pendingOrder) {
                const sig = generateConfirmationSignature(pendingOrder.id, pendingOrder.customerPhone, pendingOrder.orderNumber);
                if (text === 'YES' || text === 'CONFIRM' || text === 'CONFIRMED' || text.includes('YES')) {
                  buttonPayload = `CONFIRM_ORDER:${pendingOrder.id}:${sig}`;
                  buttonTitle = 'YES — CONFIRM ORDER';
                } else if (text === 'NO' || text === 'CANCEL' || text === 'CANCELLED' || text.includes('NO')) {
                  buttonPayload = `CANCEL_ORDER:${pendingOrder.id}:${sig}`;
                  buttonTitle = 'NO — CANCEL ORDER';
                }
              }
            }

            if (!buttonPayload) {
              console.log('[WhatsApp Webhook] Non-button or unmapped message received from', senderPhone);
              continue;
            }

            // Extract orderId from payload: ACTION:orderId:sig
            const parts = buttonPayload.split(':');
            const targetOrderId = parts[1];

            const order = diskOrders.find(o => o.id === targetOrderId) || (await db.getOrderById(targetOrderId));
            if (!order) {
              console.warn('[WhatsApp Webhook] Order not found for payload:', buttonPayload);
              continue;
            }

            // Verify payload integrity, signature, and phone match
            const verification = verifyButtonPayload(buttonPayload, order, senderPhone);
            if (!verification.valid) {
              console.error('[WhatsApp Webhook] Button payload validation failed:', verification.error);
              continue;
            }

            // Idempotency: If already in target confirmation state, do not repeat status transitions
            const isConfirm = verification.action === 'confirm';
            const targetConfirmState = isConfirm ? 'confirmed' : 'cancellation_requested';

            if (order.whatsappConfirmationStatus === targetConfirmState) {
              console.log(`[WhatsApp Webhook] Order ${order.orderNumber} already marked as ${targetConfirmState}. Idempotent pass.`);
              continue;
            }

            const newOrderStatus = isConfirm
              ? ((order.status as string) === 'pending' || order.status === 'order_placed' ? 'approved' : order.status)
              : order.status;

            const orderUpdates: Partial<OrderRecord> = {
              whatsappConfirmationStatus: targetConfirmState,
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
                  id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                  status: newOrderStatus as any,
                  timestamp: new Date().toISOString(),
                  note: isConfirm
                    ? `Order confirmed by customer via WhatsApp Quick Reply [${buttonTitle || 'YES'}]`
                    : `Customer requested order cancellation via WhatsApp Quick Reply [${buttonTitle || 'NO'}]. Dispatch blocked.`,
                  updatedBy: 'WhatsApp Interactive Webhook'
                }
              ]
            };

            // Save to disk
            const idx = diskOrders.findIndex(o => o.id === order.id);
            if (idx !== -1) {
              diskOrders[idx] = { ...diskOrders[idx], ...orderUpdates };
            }

            // Save to unified db
            await db.updateOrder(order.id, orderUpdates);

            // Audit Log
            await db.addAuditLog({
              orderId: order.id,
              orderNumber: order.orderNumber,
              action: isConfirm ? 'WHATSAPP_CONFIRMED' : 'WHATSAPP_CANCELLATION_REQUESTED',
              previousStatus: order.status,
              newStatus: orderUpdates.status || order.status,
              reason: isConfirm ? 'Customer confirmed via WhatsApp button' : 'Customer requested cancellation via WhatsApp button',
              adminUser: `Customer (${senderPhone})`,
              timestamp: nowPkt
            });

            // If confirmed, add tracking event
            if (isConfirm) {
              await db.addTrackingEvent({
                orderId: order.id,
                status: 'order_confirmed',
                title: 'Order Verified & Confirmed',
                description: 'Customer confirmed order delivery details via WhatsApp Quick Reply.',
                timestamp: nowPkt,
                source: 'webhook'
              });
            }

            processedCount++;
            actionsTaken.push({
              type: 'customer_response',
              orderNumber: order.orderNumber,
              action: verification.action,
              response: buttonTitle || (isConfirm ? 'YES' : 'NO')
            });
          }
          saveDiskOrders(diskOrders);
        }
      }
    }

    return res.status(200).json({
      success: true,
      processed: processedCount,
      actions: actionsTaken
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
