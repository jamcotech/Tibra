import { neon } from '@neondatabase/serverless';
import type { ApiRequest, ApiResponse, OrderRecord } from './_lib/types';
import { db } from './_lib/db.js';
import { getCourierAdapter } from './_lib/couriers/index.js';
import { formatPKTDateTime } from './_lib/security.js';
import type { ShipmentRecord, TrackingStatus } from './_lib/types';
import { verifyAdminRequest } from './_lib/adminAuth.js';

function mapNeonRowToOrderRecord(row: any): OrderRecord {
  const items = Array.isArray(row.items)
    ? row.items
    : typeof row.items === 'string'
      ? JSON.parse(row.items || '[]')
      : [];
  const total = Number(row.total) || 0;
  const amountPaid = row.amount_paid != null ? Number(row.amount_paid) : 0;
  const paymentPlan = row.payment_plan === 'half' ? 'half' : row.payment_plan === 'full' ? 'full' : undefined;
  const codCollection =
    row.payment_method === 'COD'
      ? total
      : row.payment_method === 'Direct Transfer'
        ? (amountPaid > 0
            ? Math.max(0, total - amountPaid)
            : paymentPlan === 'half'
              ? Math.max(0, total - Math.round(total / 2))
              : 0)
        : 0;

  return {
    id: row.id,
    orderNumber: row.order_number,
    trackingAccessToken: row.tracking_access_token || '',
    date: row.date || '',
    customerName: row.customer_name || '',
    customerPhone: row.customer_phone || '',
    alternatePhone: row.alternate_phone || undefined,
    customerEmail: row.customer_email || undefined,
    shippingAddress: row.shipping_address || '',
    city: row.city || '',
    paymentMethod: row.payment_method || 'COD',
    paymentChannel: row.payment_channel || undefined,
    paymentPlan,
    paymentStatus: row.payment_status || 'pending',
    items,
    subtotal: Number(row.subtotal) || 0,
    shippingFee: Number(row.shipping_fee) || 0,
    discount: row.discount != null ? Number(row.discount) : 0,
    total,
    amountPaid,
    outstandingBalance: codCollection,
    codCollection,
    status: row.status || 'pending',
    deliveryCourier: row.delivery_courier || undefined,
    trackingNumber: row.tracking_number || undefined,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Access-Control-Allow-Origin', (req as any).headers?.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-CSRF-Token');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      const { orderId, trackingNumber, sync } = req.query;

      if (orderId && typeof orderId === 'string') {
        const shipment = await db.getShipmentByOrderId(orderId);
        if (!shipment) return res.status(404).json({ success: false, error: 'Shipment not found' });

        if (sync === 'true' && shipment.courier && shipment.trackingNumber) {
          const adapter = getCourierAdapter(shipment.courier);
          const live = await adapter.getTrackingStatus(shipment.trackingNumber, orderId);
          if (live.success) {
            await db.updateShipment(shipment.id, {
              status: live.status,
              courierStatusText: live.courierStatusText,
              lastSyncAt: live.lastSyncAt
            });
            await db.updateOrder(orderId, { status: live.status });
          }
        }

        const events = await db.getEventsForOrder(orderId);
        return res.status(200).json({ success: true, shipment, events });
      }

      const auth = await verifyAdminRequest(req);
      if (!auth.ok) {
        return res.status(auth.status || 401).json({ success: false, error: auth.error });
      }
      const shipments = await db.getShipments();
      return res.status(200).json({ success: true, count: shipments.length, shipments });
    }

    if (req.method === 'POST') {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) {
        return res.status(auth.status || 401).json({ success: false, error: auth.error });
      }
      // Create or book shipment
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const { orderId, courier, trackingNumber: manualTracking, notes, adminUser } = body;

      if (!orderId || !courier) {
        return res.status(400).json({ success: false, error: 'orderId and courier are required' });
      }

      const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
      const sql = dbUrl ? neon(dbUrl) : null;

      let order: OrderRecord | undefined;
      if (sql) {
        const rows = await sql`SELECT * FROM tibra_orders WHERE id = ${orderId} LIMIT 1`;
        if (rows.length > 0) {
          order = mapNeonRowToOrderRecord(rows[0]);
        }
      }
      if (!order) {
        order = await db.getOrderById(orderId);
      }
      if (!order) {
        return res.status(404).json({ success: false, error: 'Order not found' });
      }

      const adapter = getCourierAdapter(courier);
      let trackingNumber = manualTracking;
      let trackingUrl = '';

      if (!trackingNumber) {
        // Book with courier adapter (live PostEx / TCS / Leopards API when configured)
        const booking = await adapter.createShipment(order, { notes });
        if (!booking.success) {
          return res.status(502).json({ success: false, error: booking.error || 'Failed to book with courier' });
        }
        trackingNumber = booking.trackingNumber;
        trackingUrl = booking.trackingUrl;
      } else {
        trackingUrl = adapter.getTrackingUrl(trackingNumber);
      }

      const codAmount =
        order.paymentMethod === 'COD'
          ? order.total
          : order.paymentMethod === 'Direct Transfer'
            ? (order.amountPaid && order.amountPaid > 0
                ? Math.max(0, order.total - order.amountPaid)
                : order.paymentPlan === 'half'
                  ? (order.codCollection ?? order.outstandingBalance ?? Math.max(0, order.total - Math.round(order.total / 2)))
                  : 0)
            : 0;

      const nowPkt = formatPKTDateTime();
      const shipmentId = `shp-${Date.now()}`;

      const shipment: ShipmentRecord = {
        id: shipmentId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        courier: courier as any,
        courierServiceName: `${courier} Express Delivery`,
        trackingNumber,
        bookingDate: nowPkt,
        status: 'shipment_booked',
        courierStatusText: 'Shipment Booked',
        lastSyncAt: nowPkt,
        originCity: 'Karachi',
        destinationCity: order.city,
        weightKg: 0.3 * order.items.reduce((s, i) => s + i.quantity, 0),
        pieces: order.items.reduce((s, i) => s + i.quantity, 0),
        codAmount,
        trackingUrl,
        events: []
      };

      if (sql) {
        await sql`
          UPDATE tibra_orders
          SET status = 'shipment_booked',
              delivery_courier = ${courier},
              tracking_number = ${trackingNumber},
              updated_at = NOW()
          WHERE id = ${order.id}
        `;
      }

      try {
        await db.createShipment(shipment);
        await db.updateOrder(order.id, {
          status: 'shipment_booked',
          deliveryCourier: courier,
          trackingNumber,
          shipmentId
        });
        await db.addTrackingEvent({
          orderId: order.id,
          status: 'shipment_booked',
          title: `Shipment Booked with ${courier}`,
          description: `Consignment #${trackingNumber} generated and assigned to courier.`,
          location: 'Fulfillment Station',
          timestamp: nowPkt,
          source: 'courier_api',
          courierCode: courier
        });
        await db.addAuditLog({
          orderId: order.id,
          orderNumber: order.orderNumber,
          action: 'SHIPMENT_BOOKED',
          previousStatus: order.status,
          newStatus: 'shipment_booked',
          reason: `Assigned courier ${courier} with tracking #${trackingNumber}`,
          adminUser: adminUser || 'Store Administrator',
          timestamp: nowPkt
        });
      } catch {
        // Non-fatal fallback log error when running on Neon PostgreSQL
      }

      return res.status(201).json({
        success: true,
        shipment,
        trackingNumber,
        trackingUrl,
        courier,
        codAmount
      });
    }

    if (req.method === 'PUT') {
      const auth = await verifyAdminRequest(req);
      if (!auth.ok) {
        return res.status(auth.status || 401).json({ success: false, error: auth.error });
      }
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const { shipmentId, status, location, notes, adminUser, reason } = body;

      if (!shipmentId || !status) {
        return res.status(400).json({ success: false, error: 'shipmentId and status required' });
      }

      const shipments = await db.getShipments();
      const shipment = shipments.find(s => s.id === shipmentId);
      if (!shipment) {
        return res.status(404).json({ success: false, error: 'Shipment not found' });
      }

      const prevStatus = shipment.status;
      const nowPkt = formatPKTDateTime();

      await db.updateShipment(shipmentId, {
        status: status as TrackingStatus,
        lastSyncAt: nowPkt,
        courierStatusText: notes || `Status updated to ${status}`
      });

      await db.updateOrder(shipment.orderId, {
        status: status as TrackingStatus
      });

      await db.addTrackingEvent({
        orderId: shipment.orderId,
        status: status as TrackingStatus,
        title: `Status: ${status.replace(/_/g, ' ').toUpperCase()}`,
        description: notes || `Shipment status updated to ${status}.`,
        location: location || `${shipment.destinationCity} Delivery Hub`,
        timestamp: nowPkt,
        source: 'admin'
      });

      await db.addAuditLog({
        orderId: shipment.orderId,
        orderNumber: shipment.orderNumber,
        action: 'SHIPMENT_STATUS_UPDATE',
        previousStatus: prevStatus,
        newStatus: status,
        reason: reason || notes || 'Manual status update',
        adminUser: adminUser || 'Store Administrator',
        timestamp: nowPkt
      });

      return res.status(200).json({ success: true, status });
    }

    return res.status(405).json({ success: false, error: 'Method not allowed' });
  } catch (err: any) {
    console.error('[API /api/shipments] Error:', err);
    return res.status(500).json({ success: false, error: err?.message || 'Server error' });
  }
}
