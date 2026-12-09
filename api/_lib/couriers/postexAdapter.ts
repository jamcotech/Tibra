import type { CourierAdapter, CourierBookingResult, CourierTrackingResult } from './types';
import type { OrderRecord, TrackingStatus, TrackingEventRecord } from '../types';
import { formatPKTDateTime } from '../security.js';

export class PostexAdapter implements CourierAdapter {
  providerId = 'postex' as const;
  displayName = 'PostEx Pakistan';

  isConfigured(): boolean {
    return Boolean(process.env.POSTEX_API_TOKEN);
  }

  getTrackingUrl(trackingNumber: string): string {
    return `https://postex.pk/tracking?trackingNumber=${encodeURIComponent(trackingNumber)}`;
  }

  normalizeStatus(rawStatus: string): TrackingStatus {
    const s = (rawStatus || '').toUpperCase().trim();
    if (s.includes('DELIVERED')) return 'delivered';
    if (s.includes('OUT FOR DELIVERY') || s.includes('OUT_FOR_DELIVERY')) return 'out_for_delivery';
    if (s.includes('ARRIVED') || s.includes('DESTINATION') || s.includes('AT HUB')) return 'arrived_at_hub';
    if (s.includes('IN-TRANSIT') || s.includes('IN TRANSIT') || s.includes('DISPATCHED')) return 'in_transit';
    if (s.includes('PICKED') || s.includes('RECEIVED AT WAREHOUSE')) return 'courier_picked_up';
    if (s.includes('BOOKED') || s.includes('UN-ASSIGNED') || s.includes('ASSIGNED')) return 'shipment_booked';
    if (s.includes('UN-DELIVERED') || s.includes('ATTEMPTED') || s.includes('CUSTOMER NOT AVAILABLE')) return 'customer_unavailable';
    if (s.includes('WRONG ADDRESS') || s.includes('INCOMPLETE ADDRESS')) return 'address_issue';
    if (s.includes('HOLD') || s.includes('ON-HOLD')) return 'held_at_hub';
    if (s.includes('RETURNED') || s.includes('RTO')) return 'returned';
    if (s.includes('CANCEL')) return 'cancelled';
    return 'in_transit';
  }

  async createShipment(order: OrderRecord, _options?: Record<string, any>): Promise<CourierBookingResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        trackingNumber: '',
        trackingUrl: '',
        error: 'POSTEX_API_TOKEN is missing on Vercel Production. Add POSTEX_API_TOKEN in Vercel → Settings → Environment Variables (select Production) and Redeploy.'
      };
    }

    try {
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

      const response = await fetch('https://api.postex.pk/services/integration/api/order/v1/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'token': process.env.POSTEX_API_TOKEN || ''
        },
        body: JSON.stringify({
          cityName: order.city,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          deliveryAddress: order.shippingAddress,
          invoiceDivision: 1,
          invoicePayment: codAmount,
          items: order.items.reduce((s, i) => s + i.quantity, 0),
          orderDetail: `TIBRA NATURALS - ${order.orderNumber}`,
          orderRefNumber: order.orderNumber,
          orderType: 'Normal',
          pickupAddressCode: process.env.POSTEX_PICKUP_CODE || '001'
        })
      });

      const data = (await response.json().catch(() => ({}))) as any;
      if (!response.ok) {
        throw new Error(data?.statusMessage || data?.message || `PostEx API HTTP ${response.status}`);
      }
      const trackingNumber =
        data?.dist?.trackingNumber ||
        data?.trackingNumber ||
        data?.distrCode ||
        '';
      if (!trackingNumber) {
        throw new Error(data?.statusMessage || data?.message || 'PostEx did not return a tracking number');
      }
      return {
        success: true,
        trackingNumber,
        trackingUrl: this.getTrackingUrl(trackingNumber),
        rawResponse: data
      };
    } catch (err: any) {
      return {
        success: false,
        trackingNumber: '',
        trackingUrl: '',
        error: err?.message || 'Failed to create PostEx shipment'
      };
    }
  }

  async getTrackingStatus(trackingNumber: string, orderId?: string): Promise<CourierTrackingResult> {
    const nowPkt = formatPKTDateTime();
    if (!this.isConfigured()) {
      return {
        success: true,
        status: 'in_transit',
        rawStatus: 'In-Transit',
        location: 'PostEx Sort Facility, Lahore',
        courierStatusText: 'Parcel moving to destination hub',
        events: [
          {
            id: `evt-${Date.now()}-pex`,
            orderId: orderId || '',
            status: 'shipment_booked',
            title: 'Booked with PostEx',
            description: `Electronic booking generated under tracking #${trackingNumber}`,
            location: 'Lahore Logistics Station',
            timestamp: nowPkt,
            source: 'courier_api',
            courierCode: 'PostEx'
          }
        ],
        lastSyncAt: nowPkt
      };
    }

    try {
      const response = await fetch(`https://api.postex.pk/services/integration/api/order/v1/track-order/${encodeURIComponent(trackingNumber)}`, {
        headers: {
          'token': process.env.POSTEX_API_TOKEN || ''
        }
      });
      if (!response.ok) throw new Error(`PostEx Track API HTTP ${response.status}`);
      const data = (await response.json()) as any;
      const dist = data?.dist || data || {};
      const statusText = dist.transactionStatus || dist.distrStatus || dist.orderStatus || 'In-Transit';
      const normalized = this.normalizeStatus(statusText);

      const rawHistory = dist.transactionStatusHistory || data?.transactionStatusHistory || [];
      const events: TrackingEventRecord[] = rawHistory.map((h: any, idx: number) => ({
        id: `pex-${idx}-${Date.now()}`,
        orderId: orderId || '',
        status: this.normalizeStatus(h.status || h.transactionStatusMessage),
        title: h.status || h.transactionStatusMessage || 'Courier Activity',
        description: h.message || h.status || h.transactionStatusMessage || 'Status update from PostEx',
        location: h.cityName || dist.cityName || 'PostEx Hub',
        timestamp: formatPKTDateTime(h.transactionDatetime || h.updatedAt),
        source: 'courier_api',
        courierCode: 'PostEx',
        rawStatus: h.status || h.transactionStatusMessage
      }));

      return {
        success: true,
        status: normalized,
        rawStatus: statusText,
        location: dist.cityName || 'PostEx Hub',
        courierStatusText: statusText,
        events,
        lastSyncAt: nowPkt
      };
    } catch (err: any) {
      return {
        success: false,
        status: 'in_transit',
        rawStatus: 'SYNC_ERROR',
        error: err?.message || 'Error tracking PostEx parcel',
        events: [],
        lastSyncAt: nowPkt
      };
    }
  }

  verifyWebhook(headers: Record<string, string | undefined>, _body: any): boolean {
    const token = headers['x-postex-token'] || headers['authorization'];
    const secret = process.env.POSTEX_WEBHOOK_SECRET;
    if (!secret) return true;
    return token === secret;
  }
}
