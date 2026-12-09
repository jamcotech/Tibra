import React, { useState, useMemo, useRef } from 'react';
import {
  Search,
  Download,
  Truck,
  MapPin,
  Phone,
  Mail,
  Calendar,
  X,
  Printer,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  PackageCheck,
  PackageOpen,
  Filter,
  ArrowUpDown,
  History,
  AlertCircle,
  MessageSquare,
  Share2,
  Globe,
  Megaphone,
  Smartphone,
  HelpCircle,
  Compass,
  Sparkles,
  CreditCard,
  Trash2
} from 'lucide-react';
import type { Order, OrderStatus } from '../../types/ecommerce';
import { storeService, canTransitionStatus, cleanStatusHistory } from '../../services/storeService';
import { crmService } from '../../services/crmService';
import {
  downloadBulkOrderSlipsPDF,
  printOrderSlip,
  printBulkOrderSlips
} from '../../services/pdfSlipService';
import { ScreenHorizontalScrollbar } from '../components/ScreenHorizontalScrollbar';

interface OrdersPageProps {
  orders: Order[];
  onRefresh: () => void;
  selectedOrderForModal?: Order | null;
  onClearSelectedOrder?: () => void;
}

const ALL_STATUSES: OrderStatus[] = [
  'pending',
  'approved',
  'processing',
  'packed',
  'ready_for_dispatch',
  'dispatched',
  'delivered',
  'cancelled',
  'returned',
];

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  approved: 'Approved',
  confirmed: 'Approved',
  processing: 'Processing',
  packed: 'Packed',
  ready_for_dispatch: 'Ready for Dispatch',
  dispatched: 'Dispatched',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned / RTO',
  returned_to_sender: 'Returned to Sender',
};

export const OrdersPage: React.FC<OrdersPageProps> = ({
  orders,
  onRefresh,
  selectedOrderForModal,
  onClearSelectedOrder
}) => {
  const [activeStatusTab, setActiveStatusTab] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | '30days' | 'month' | 'custom'>('30days');
  const [customFromDate, setCustomFromDate] = useState<string>('');
  const [customToDate, setCustomToDate] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [whatsappFilter, setWhatsappFilter] = useState<string>('all');
  const [whatsappTimeoutHours] = useState<number>(12);
  const [isResendingWA, setIsResendingWA] = useState<boolean>(false);
  const [isSimulatingWA, setIsSimulatingWA] = useState<boolean>(false);
  const [isBookingCourier, setIsBookingCourier] = useState<boolean>(false);
  const [bookingFeedback, setBookingFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [paymentFeedback, setPaymentFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState(() => storeService.getSyncStatus());
  const ordersTableRef = useRef<HTMLDivElement>(null);

  // Server-side pagination state (default: 50 orders per page, latest 30 days)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [serverOrders, setServerOrders] = useState<Order[] | null>(null);
  const [paginationMeta, setPaginationMeta] = useState<{ page: number; limit: number; totalCount: number; totalPages: number }>({
    page: 1,
    limit: 50,
    totalCount: orders.length,
    totalPages: 1
  });
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);

  // Bulk Status Update state
  const [bulkStatusTarget, setBulkStatusTarget] = useState<OrderStatus>('approved');
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState<boolean>(false);
  const [isBulkUpdating, setIsBulkUpdating] = useState<boolean>(false);

  const loadPaginatedFromServer = React.useCallback(async (pageToLoad: number) => {
    setIsLoadingPage(true);
    try {
      const daysParam: number | 'all' =
        dateFilter === 'all' ? 'all' :
        dateFilter === 'today' ? 1 :
        dateFilter === '7days' ? 7 :
        dateFilter === '30days' ? 30 :
        dateFilter === 'month' ? 31 : 'all';

      const res = await storeService.fetchPaginatedOrders({
        page: pageToLoad,
        limit: 50,
        days: daysParam,
        status: activeStatusTab,
        search: searchQuery,
        dateFrom: dateFilter === 'custom' ? customFromDate : undefined,
        dateTo: dateFilter === 'custom' ? customToDate : undefined
      });
      if (res.success) {
        setServerOrders(res.orders);
        setPaginationMeta(res.pagination);
      }
    } catch (e) {
      console.warn('[OrdersPage] Paginated fetch fallback to local state:', e);
    } finally {
      setIsLoadingPage(false);
    }
  }, [dateFilter, activeStatusTab, searchQuery, customFromDate, customToDate]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      loadPaginatedFromServer(currentPage);
    }, searchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [currentPage, loadPaginatedFromServer, searchQuery]);

  // Reset to page 1 when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [activeStatusTab, dateFilter, customFromDate, customToDate, searchQuery]);

  React.useEffect(() => {
    const handleSyncUpdate = () => {
      setSyncStatus(storeService.getSyncStatus());
    };
    window.addEventListener('tibra_sync_updated', handleSyncUpdate);
    return () => window.removeEventListener('tibra_sync_updated', handleSyncUpdate);
  }, []);

  // Modal State
  const [detailOrder, setDetailOrder] = useState<Order | null>(selectedOrderForModal || null);
  const [editingStatus, setEditingStatus] = useState<OrderStatus>('pending');
  const [editingCourier, setEditingCourier] = useState('');
  const [editingTracking, setEditingTracking] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Direct Bank Transfer Verification State
  const [bankTxRef, setBankTxRef] = useState('');
  const [bankAmountReceived, setBankAmountReceived] = useState<number>(0);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);

  // Editable Customer Info in Modal
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editAlternatePhone, setEditAlternatePhone] = useState('');
  const [editShippingAddress, setEditShippingAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const senderSettings = storeService.getSenderSettings();

  // Sync modal when selectedOrderForModal changes
  React.useEffect(() => {
    if (selectedOrderForModal) {
      openModal(selectedOrderForModal);
    }
  }, [selectedOrderForModal]);

  const openModal = (order: Order) => {
    const normalizedStatus: OrderStatus = (order.status as string) === 'confirmed' ? 'approved' : order.status;
    setDetailOrder({ ...order, status: normalizedStatus });
    setEditingStatus(normalizedStatus);
    setEditingCourier(order.deliveryCourier || '');
    setEditingTracking(order.trackingNumber || '');
    setAdminNotes(order.adminNotes || '');
    setStatusNote('');
    setBankTxRef(order.paymentReference || '');
    setBankAmountReceived(
      order.amountPaid && order.amountPaid > 0
        ? order.amountPaid
        : order.paymentPlan === 'half'
          ? Math.round(order.total / 2)
          : order.total
    );
    setIsEditingCustomer(false);
    setEditCustomerName(order.customerName);
    setEditCustomerPhone(order.customerPhone);
    setEditAlternatePhone(order.alternatePhone || '');
    setEditShippingAddress(order.shippingAddress);
    setEditCity(order.city);
    setEditNotes(order.notes || '');
    setActionMessage(null);
    setBookingFeedback(null);
    setPaymentFeedback(null);
  };

  const handleVerifyBankPayment = async () => {
    if (!detailOrder) return;
    const effectiveRef = bankTxRef.trim() || 'Screenshot Verified';
    const receivedAmt = Math.max(0, Math.min(detailOrder.total, Number(bankAmountReceived) || 0));
    if (receivedAmt <= 0) {
      const msg = 'Please enter the actual amount received (e.g. 600).';
      setPaymentFeedback({ text: msg, type: 'error' });
      showFeedback(msg, 'error');
      return;
    }
    setIsVerifyingPayment(true);
    setPaymentFeedback(null);
    try {
      const res = await storeService.verifyBankTransferPayment(
        detailOrder.id,
        effectiveRef,
        receivedAmt,
        'Administrator'
      );
      if (res.success && res.order) {
        setDetailOrder(res.order);
        onRefresh();
        const remainingBalance = Math.max(0, res.order.total - receivedAmt);
        const msg =
          remainingBalance > 0
            ? `Saved Rs. ${receivedAmt.toLocaleString()} received! Remaining Doorstep / PostEx COD Balance: Rs. ${remainingBalance.toLocaleString()}.`
            : `Full payment Rs. ${receivedAmt.toLocaleString()} verified! Ref: ${effectiveRef}`;
        setPaymentFeedback({ text: msg, type: 'success' });
        showFeedback(msg);
      } else {
        const errMsg = res.error || 'Failed to verify payment on server';
        setPaymentFeedback({ text: errMsg, type: 'error' });
        showFeedback(errMsg, 'error');
      }
    } catch (e: any) {
      const errMsg = e.message || 'Error verifying payment';
      setPaymentFeedback({ text: errMsg, type: 'error' });
      showFeedback(errMsg, 'error');
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  const closeModal = () => {
    setDetailOrder(null);
    setActionMessage(null);
    if (onClearSelectedOrder) onClearSelectedOrder();
  };

  const showFeedback = (text: string, type: 'success' | 'error' = 'success') => {
    setActionMessage({ text, type });
    setTimeout(() => setActionMessage(null), 4000);
  };

  // Status Action Handlers
  const handleApprove = () => {
    if (!detailOrder) return;
    try {
      const updated = storeService.approveOrder(detailOrder.id, 'Administrator', 'Order reviewed and approved for fulfillment');
      setDetailOrder(updated);
      setEditingStatus(updated.status);
      onRefresh();
      showFeedback('Order approved successfully!');
    } catch (err: any) {
      showFeedback(err.message || 'Failed to approve order', 'error');
    }
  };

  const handleReject = () => {
    if (!detailOrder) return;
    const reason = window.prompt('Please provide a reason for cancelling this order:', 'Customer requested cancellation');
    if (!reason) return;
    try {
      const updated = storeService.rejectOrder(detailOrder.id, reason, 'Administrator');
      setDetailOrder(updated);
      setEditingStatus(updated.status);
      onRefresh();
      showFeedback('Order marked as Cancelled.', 'success');
    } catch (err: any) {
      showFeedback(err.message || 'Failed to cancel order', 'error');
    }
  };

  const handleRecalculatePricing = () => {
    if (!detailOrder) return;
    if (detailOrder.status !== 'pending') {
      showFeedback('Only Pending orders can be recalculated.', 'error');
      return;
    }
    if (window.confirm(`Recalculate order pricing for ${detailOrder.orderNumber} based on the latest admin product & combo pricing catalog?`)) {
      try {
        const updated = storeService.recalculatePendingOrder(detailOrder.id, 'Administrator');
        setDetailOrder(updated);
        onRefresh();
        showFeedback(`Order recalculated. New Total: Rs. ${updated.total.toLocaleString()}`);
      } catch (err: any) {
        showFeedback(err.message || 'Failed to recalculate', 'error');
      }
    }
  };

  const handleSaveOrderStatus = () => {
    if (!detailOrder) return;

    // Dispatch guard: Prevent dispatch if cancellation requested via WhatsApp
    if (
      (detailOrder.dispatchBlocked || detailOrder.whatsappConfirmationStatus === 'cancellation_requested') &&
      ['approved', 'ready_for_dispatch', 'dispatched', 'delivered'].includes(editingStatus)
    ) {
      showFeedback('Dispatch Blocked: Customer requested cancellation via WhatsApp. Finalize cancellation or resolve before dispatching.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const updated = storeService.updateOrderStatusWithAudit(
        detailOrder.id,
        editingStatus,
        editingCourier,
        editingTracking,
        statusNote || undefined,
        'Administrator'
      );

      // Also persist admin notes if changed
      if (adminNotes !== (detailOrder.adminNotes || '')) {
        storeService.updateCustomerShippingInfo(detailOrder.id, { adminNotes }, 'Administrator');
      }

      setDetailOrder(updated);
      setStatusNote('');
      onRefresh();
      showFeedback('Order updated with audit log entry.');
    } catch (err: any) {
      showFeedback(err.message || 'Failed to update order', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBookCourierShipment = async () => {
    if (!detailOrder) return;
    if (!editingCourier) {
      showFeedback('Please select a Courier Partner first (e.g. PostEx).', 'error');
      return;
    }
    if (detailOrder.dispatchBlocked || detailOrder.whatsappConfirmationStatus === 'cancellation_requested') {
      showFeedback('Dispatch Blocked: Customer requested cancellation via WhatsApp.', 'error');
      return;
    }

    setIsBookingCourier(true);
    setBookingFeedback(null);
    try {
      const result = await storeService.bookCourierShipment(
        detailOrder.id,
        editingCourier,
        statusNote || undefined,
        'Administrator'
      );
      if (!result.success) {
        const errMsg = result.error || `Failed to book shipment with ${editingCourier}`;
        setBookingFeedback({ text: errMsg, type: 'error' });
        showFeedback(errMsg, 'error');
        return;
      }
      if (result.trackingNumber) {
        setEditingTracking(result.trackingNumber);
      }
      setEditingStatus('shipment_booked');
      if (result.order) {
        setDetailOrder(result.order);
      }
      setStatusNote('');
      onRefresh();
      const okMsg = `Booked with ${editingCourier}! Tracking #: ${result.trackingNumber || 'Generated'}`;
      setBookingFeedback({ text: okMsg, type: 'success' });
      showFeedback(okMsg);
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to book courier shipment';
      setBookingFeedback({ text: errMsg, type: 'error' });
      showFeedback(errMsg, 'error');
    } finally {
      setIsBookingCourier(false);
    }
  };

  const handleSaveCustomerInfo = () => {
    if (!detailOrder) return;
    try {
      const updated = storeService.updateCustomerShippingInfo(
        detailOrder.id,
        {
          customerName: editCustomerName,
          customerPhone: editCustomerPhone,
          alternatePhone: editAlternatePhone,
          shippingAddress: editShippingAddress,
          city: editCity,
          notes: editNotes,
        },
        'Administrator'
      );
      setDetailOrder(updated);
      setIsEditingCustomer(false);
      onRefresh();
      showFeedback('Customer shipping info & notes updated.');
    } catch (err: any) {
      showFeedback(err.message || 'Failed to update info', 'error');
    }
  };

  const handleDeleteOrder = async (orderId: string, orderNumberLabel?: string) => {
    const label = orderNumberLabel ? ` ${orderNumberLabel}` : '';
    if (window.confirm(`Are you sure you want to permanently delete order${label}? This cannot be undone.`)) {
      const res = await storeService.deleteOrder(orderId);
      if (detailOrder?.id === orderId) {
        closeModal();
      }
      onRefresh();
      loadPaginatedFromServer(currentPage);
      if (res.success) {
        showFeedback(`Order${label} deleted permanently.`);
      } else {
        showFeedback(res.error || 'Deleted locally, but failed to remove from server.', 'error');
      }
    }
  };

  // WhatsApp Confirmation Helpers & Handlers
  const isWATimedOut = (order: Order, timeoutHours = whatsappTimeoutHours): boolean => {
    if (order.whatsappConfirmationStatus !== 'pending_confirmation') return false;
    if (!order.whatsappSentAt) return false;
    const sent = new Date(order.whatsappSentAt).getTime();
    return Date.now() - sent > timeoutHours * 3600 * 1000;
  };

  const getWhatsAppBadge = (order: Order) => {
    const isTimeout = isWATimedOut(order);
    const status = order.whatsappConfirmationStatus;

    if (status === 'confirmed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          <span>WA: Confirmed</span>
        </span>
      );
    }
    if (status === 'cancellation_requested') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-100 text-red-800 border border-red-300">
          <AlertCircle className="w-3 h-3 text-red-600" />
          <span>WA: Cancel Req</span>
        </span>
      );
    }
    if (status === 'no_response' || (status === 'pending_confirmation' && isTimeout)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
          <Clock className="w-3 h-3 text-amber-600" />
          <span>WA: No Response</span>
        </span>
      );
    }
    if (status === 'pending_confirmation') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-300">
          <Clock className="w-3 h-3 text-sky-600" />
          <span>WA: Pending</span>
        </span>
      );
    }
    if (status === 'message_failed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-300">
          <AlertCircle className="w-3 h-3 text-rose-600" />
          <span>WA: Failed</span>
        </span>
      );
    }
    return null;
  };

  const handleResendWhatsApp = async (order: Order) => {
    if (!order) return;
    if (order.whatsappConfirmationStatus === 'confirmed') {
      showFeedback('Order is already confirmed by the customer. Duplicate confirmation request prevented.', 'error');
      return;
    }
    if (order.status === 'cancelled') {
      showFeedback('Cannot send confirmation message to a cancelled order.', 'error');
      return;
    }

    setIsResendingWA(true);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resend', orderId: order.id })
      });
      const data = await res.json();
      if (data.success && data.order) {
        setDetailOrder(data.order);
        storeService.updateOrderWhatsAppStatus(order.id, data.order);
        onRefresh();
        showFeedback('WhatsApp confirmation message resent successfully!');
      } else {
        // Fallback local simulation update if running without serverless
        const nowIso = new Date().toISOString();
        const updated = storeService.updateOrderWhatsAppStatus(order.id, {
          whatsappConfirmationStatus: 'pending_confirmation',
          whatsappDeliveryStatus: 'sent',
          whatsappSentAt: nowIso,
          whatsappMessageId: `wamid.HBgM${Date.now()}`
        });
        setDetailOrder(updated);
        onRefresh();
        showFeedback('WhatsApp confirmation message resent (Simulated mode).');
      }
    } catch (err: any) {
      showFeedback(err?.message || 'Failed to resend WhatsApp confirmation', 'error');
    } finally {
      setIsResendingWA(false);
    }
  };

  const handleSimulateWhatsAppResponse = async (order: Order, choice: 'YES' | 'NO') => {
    if (!order) return;
    setIsSimulatingWA(true);
    try {
      const res = await fetch('/api/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'simulate_reply', orderId: order.id, choice })
      });
      const data = await res.json();
      if (data.success && data.order) {
        setDetailOrder(data.order);
        storeService.updateOrderWhatsAppStatus(order.id, data.order);
        onRefresh();
        showFeedback(data.message || 'WhatsApp customer response simulated.');
      } else {
        const isConfirm = choice === 'YES';
        const nowPkt = new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }) + ' PKT';
        const updated = storeService.updateOrderWhatsAppStatus(order.id, {
          whatsappConfirmationStatus: isConfirm ? 'confirmed' : 'cancellation_requested',
          whatsappCustomerResponse: isConfirm ? 'YES — CONFIRM ORDER' : 'NO — CANCEL ORDER',
          whatsappResponseReceivedAt: nowPkt,
          status: isConfirm && (order.status === 'pending' || order.status === 'order_placed') ? 'approved' : order.status,
          dispatchBlocked: !isConfirm,
          dispatchBlockReason: !isConfirm ? 'Customer requested cancellation via WhatsApp Quick Reply. Dispatch locked.' : undefined
        });
        setDetailOrder(updated);
        onRefresh();
        showFeedback(isConfirm ? 'Simulated customer confirmed order (YES)' : 'Simulated customer cancelled order (NO)');
      }
    } catch (err: any) {
      showFeedback(err?.message || 'Simulation error', 'error');
    } finally {
      setIsSimulatingWA(false);
    }
  };

  const handleFinalizeCancellation = (order: Order) => {
    if (window.confirm(`Finalize cancellation for order ${order.orderNumber}? This will mark the order as Cancelled and record in audit log.`)) {
      try {
        storeService.updateOrderStatusWithAudit(
          order.id,
          'cancelled',
          undefined,
          undefined,
          'Order cancelled following customer request via WhatsApp Quick Reply [NO]',
          'Administrator'
        );
        const waUpdated = storeService.updateOrderWhatsAppStatus(order.id, {
          dispatchBlocked: true,
          dispatchBlockReason: 'Order cancelled permanently upon customer WhatsApp request.'
        });
        setDetailOrder(waUpdated);
        onRefresh();
        showFeedback(`Order ${order.orderNumber} successfully marked as Cancelled.`);
      } catch (err: any) {
        showFeedback(err.message || 'Failed to cancel order', 'error');
      }
    }
  };

  // PDF Slip Actions (Print Slip)
  const handlePrintSlip = (order: Order) => {
    printOrderSlip(order, senderSettings);
  };

  const handleBulkDownloadSlips = (mode: 'a5-single' | 'a4-two-up' = 'a5-single') => {
    const selectedOrders = orders.filter(o => selectedOrderIds.includes(o.id));
    if (selectedOrders.length === 0) {
      alert('Please select at least one order to download slips.');
      return;
    }
    downloadBulkOrderSlipsPDF(selectedOrders, senderSettings, mode);
  };

  const handleBulkPrintSlips = (mode: 'a5-single' | 'a4-two-up' = 'a5-single') => {
    const selectedOrders = orders.filter(o => selectedOrderIds.includes(o.id));
    if (selectedOrders.length === 0) {
      alert('Please select at least one order to print slips.');
      return;
    }
    printBulkOrderSlips(selectedOrders, senderSettings, mode);
  };

  const handleExportCSV = () => {
    const headers = [
      'Order Number',
      'Date',
      'Status',
      'Customer Name',
      'Phone',
      'Alternate Phone',
      'City',
      'Shipping Address',
      'Items',
      'Subtotal (PKR)',
      'Delivery Fee (PKR)',
      'Total Payable (PKR)',
      'Payment Method',
      'Payment Status',
      'Courier',
      'Tracking Number',
      'Source Channel',
      'Source Placement',
      'Is Paid Ad',
      'Campaign Name',
      'UTM Source',
      'UTM Medium',
      'Customer Survey Source',
      'Landing Page'
    ];

    const rows = filteredOrders.map(o => [
      o.orderNumber,
      `"${o.date}"`,
      o.status,
      `"${o.customerName}"`,
      `"${o.customerPhone}"`,
      `"${o.alternatePhone || ''}"`,
      `"${o.city}"`,
      `"${o.shippingAddress.replace(/"/g, '""')}"`,
      `"${o.items.map(i => `${i.productName} (x${i.quantity})`).join('; ')}"`,
      o.subtotal,
      o.shippingFee,
      o.total,
      o.paymentMethod,
      o.paymentStatus,
      `"${o.deliveryCourier || ''}"`,
      `"${o.trackingNumber || ''}"`,
      `"${o.marketingAttribution?.sourceGroup || 'Direct'}"`,
      `"${o.marketingAttribution?.sourceSubgroup || 'Direct Traffic'}"`,
      o.marketingAttribution?.isPaid ? 'Yes' : 'No',
      `"${o.marketingAttribution?.campaignName || ''}"`,
      `"${o.marketingAttribution?.utmSource || ''}"`,
      `"${o.marketingAttribution?.utmMedium || ''}"`,
      `"${o.selfReportedSource || ''}"`,
      `"${o.marketingAttribution?.landingPage || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `tibra_orders_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered and Sorted Orders
  const filteredOrders = useMemo(() => {
    const baseList = serverOrders !== null ? serverOrders : orders;
    return baseList.filter((order) => {
      // Status filter
      if (activeStatusTab !== 'all') {
        if (activeStatusTab === 'approved' && (order.status === 'approved' || order.status === 'confirmed')) {
          // match approved / confirmed
        } else if (activeStatusTab === 'returned' && (order.status === 'returned' || order.status === 'returned_to_sender')) {
          // match returned
        } else if (order.status !== activeStatusTab) {
          return false;
        }
      }

      // Payment filter
      if (paymentFilter !== 'all' && order.paymentStatus !== paymentFilter) {
        return false;
      }

      // Traffic / Marketing Source filter
      if (sourceFilter !== 'all') {
        const attr = order.marketingAttribution;
        const group = (attr?.sourceGroup || (order.selfReportedSource ? order.selfReportedSource : 'Direct')).toLowerCase();
        const isPaid = Boolean(attr?.isPaid);

        if (sourceFilter === 'instagram_organic') {
          if (!group.includes('instagram') || isPaid) return false;
        } else if (sourceFilter === 'instagram_ads') {
          if (!group.includes('instagram') || !isPaid) return false;
        } else if (sourceFilter === 'facebook_organic') {
          if (!group.includes('facebook') || isPaid) return false;
        } else if (sourceFilter === 'facebook_ads') {
          if (!group.includes('facebook') || !isPaid) return false;
        } else if (sourceFilter === 'google_organic') {
          if (!group.includes('google') || isPaid) return false;
        } else if (sourceFilter === 'google_ads') {
          if (!group.includes('google') || !isPaid) return false;
        } else if (sourceFilter === 'whatsapp') {
          if (!group.includes('whatsapp')) return false;
        } else if (sourceFilter === 'direct') {
          if (!group.includes('direct')) return false;
        } else if (sourceFilter === 'referral') {
          if (!group.includes('referral')) return false;
        } else if (sourceFilter === 'unknown') {
          if (group !== 'unknown' && attr) return false;
        }
      }

      // WhatsApp Confirmation Status filter
      if (whatsappFilter !== 'all') {
        const isTimeout = isWATimedOut(order);
        const wStatus = order.whatsappConfirmationStatus;

        if (whatsappFilter === 'pending_confirmation') {
          if (wStatus !== 'pending_confirmation' || isTimeout) return false;
        } else if (whatsappFilter === 'confirmed') {
          if (wStatus !== 'confirmed') return false;
        } else if (whatsappFilter === 'cancellation_requested') {
          if (wStatus !== 'cancellation_requested') return false;
        } else if (whatsappFilter === 'no_response') {
          if (wStatus !== 'no_response' && !(wStatus === 'pending_confirmation' && isTimeout)) return false;
        } else if (whatsappFilter === 'message_failed') {
          if (wStatus !== 'message_failed' && order.whatsappDeliveryStatus !== 'failed') return false;
        }
      }

      // Date filter
      if (dateFilter !== 'all') {
        const orderDateStr = order.date.includes('T') ? order.date : order.date.replace(' ', 'T');
        const orderDate = new Date(orderDateStr);
        const now = new Date();
        if (dateFilter === 'today') {
          if (orderDate.toDateString() !== now.toDateString()) return false;
        } else if (dateFilter === '7days') {
          const diffDays = (now.getTime() - orderDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 7) return false;
        } else if (dateFilter === '30days') {
          const diffDays = (now.getTime() - orderDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 30) return false;
        } else if (dateFilter === 'month') {
          if (orderDate.getMonth() !== now.getMonth() || orderDate.getFullYear() !== now.getFullYear()) return false;
        } else if (dateFilter === 'custom') {
          if (customFromDate) {
            const from = new Date(`${customFromDate}T00:00:00`);
            if (orderDate < from) return false;
          }
          if (customToDate) {
            const to = new Date(`${customToDate}T23:59:59.999`);
            if (orderDate > to) return false;
          }
        }
      }

      // Search query
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;

      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerPhone.toLowerCase().includes(q) ||
        order.city.toLowerCase().includes(q) ||
        (order.trackingNumber && order.trackingNumber.toLowerCase().includes(q)) ||
        (order.marketingAttribution?.sourceGroup && order.marketingAttribution.sourceGroup.toLowerCase().includes(q)) ||
        (order.marketingAttribution?.sourceSubgroup && order.marketingAttribution.sourceSubgroup.toLowerCase().includes(q)) ||
        (order.marketingAttribution?.campaignName && order.marketingAttribution.campaignName.toLowerCase().includes(q)) ||
        (order.selfReportedSource && order.selfReportedSource.toLowerCase().includes(q))
      );
    }).sort((a, b) => {
      const timeA = new Date(a.date.replace(' ', 'T')).getTime();
      const timeB = new Date(b.date.replace(' ', 'T')).getTime();
      return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });
  }, [orders, serverOrders, activeStatusTab, paymentFilter, sourceFilter, dateFilter, customFromDate, customToDate, searchQuery, sortOrder]);

  const handleConfirmBulkStatus = async () => {
    if (selectedOrderIds.length === 0) return;
    setIsBulkUpdating(true);
    try {
      const res = await storeService.bulkUpdateOrderStatus(selectedOrderIds, bulkStatusTarget, 'Administrator');
      if (res.success) {
        const skippedMsg = [
          res.skippedAlreadyInStatus?.length ? `${res.skippedAlreadyInStatus.length} already ${bulkStatusTarget}` : '',
          res.skippedDispatchBlocked?.length ? `${res.skippedDispatchBlocked.length} blocked by customer cancellation` : ''
        ].filter(Boolean).join(', ');
        showFeedback(`Updated ${res.updatedCount} order(s) to ${bulkStatusTarget.toUpperCase()}${skippedMsg ? ` (${skippedMsg})` : ''}.`);
        setSelectedOrderIds([]);
        setShowBulkConfirmModal(false);
        await loadPaginatedFromServer(currentPage);
        onRefresh();
      } else {
        showFeedback(res.error || 'Bulk status update failed', 'error');
      }
    } finally {
      setIsBulkUpdating(false);
    }
  };

  // Bulk Selection Handlers
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedOrderIds(filteredOrders.map(o => o.id));
    } else {
      setSelectedOrderIds([]);
    }
  };

  const handleToggleSelectOrder = (id: string) => {
    setSelectedOrderIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const couriersList = [
    'Trax Logistics',
    'TCS Express',
    'PostEx',
    'Leopards Courier',
    'Call Courier',
    'M&P Express',
    'Rider Delivery',
    'Direct Dispatch / In-house Rider'
  ];

  // Pipeline Summary Counts
  const statusCounts = useMemo(() => {
    return {
      all: orders.length,
      pending: orders.filter(o => o.status === 'pending').length,
      approved: orders.filter(o => o.status === 'approved' || o.status === 'confirmed').length,
      processing: orders.filter(o => o.status === 'processing').length,
      packed: orders.filter(o => o.status === 'packed').length,
      ready_for_dispatch: orders.filter(o => o.status === 'ready_for_dispatch').length,
      dispatched: orders.filter(o => o.status === 'dispatched' || o.status === 'in_transit' || o.status === 'out_for_delivery').length,
      delivered: orders.filter(o => o.status === 'delivered').length,
      cancelled: orders.filter(o => o.status === 'cancelled').length,
      returned: orders.filter(o => o.status === 'returned' || o.status === 'returned_to_sender').length,
    };
  }, [orders]);

  const sourceMetrics = useMemo(() => {
    const stats = {
      instagram: { count: 0, revenue: 0 },
      facebook: { count: 0, revenue: 0 },
      google: { count: 0, revenue: 0 },
      paidAds: { count: 0, revenue: 0 },
      direct: { count: 0, revenue: 0 },
      whatsapp: { count: 0, revenue: 0 },
      unknown: { count: 0, revenue: 0 },
    };

    orders.forEach(o => {
      const attr = o.marketingAttribution;
      const group = (attr?.sourceGroup || (o.selfReportedSource ? o.selfReportedSource : 'Direct'));
      const isPaid = Boolean(attr?.isPaid);
      const isSuccessfulSale = o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'returned_to_sender';
      const revenue = isSuccessfulSale ? o.total : 0;

      if (group === 'Instagram') {
        stats.instagram.count += 1;
        stats.instagram.revenue += revenue;
      } else if (group === 'Facebook') {
        stats.facebook.count += 1;
        stats.facebook.revenue += revenue;
      } else if (group === 'Google' || group === 'Google Search') {
        stats.google.count += 1;
        stats.google.revenue += revenue;
      } else if (group === 'WhatsApp') {
        stats.whatsapp.count += 1;
        stats.whatsapp.revenue += revenue;
      } else if (group === 'Direct') {
        stats.direct.count += 1;
        stats.direct.revenue += revenue;
      } else {
        stats.unknown.count += 1;
        stats.unknown.revenue += revenue;
      }

      if (isPaid) {
        stats.paidAds.count += 1;
        stats.paidAds.revenue += revenue;
      }
    });

    return stats;
  }, [orders]);

  const getSourceIcon = (group?: string) => {
    switch (group) {
      case 'Instagram':
        return <Smartphone className="w-3.5 h-3.5 text-pink-600" />;
      case 'Facebook':
        return <Share2 className="w-3.5 h-3.5 text-blue-600" />;
      case 'Google':
        return <Globe className="w-3.5 h-3.5 text-emerald-600" />;
      case 'WhatsApp':
        return <MessageSquare className="w-3.5 h-3.5 text-green-600" />;
      case 'Direct':
        return <Compass className="w-3.5 h-3.5 text-zinc-500" />;
      case 'Referral':
        return <Megaphone className="w-3.5 h-3.5 text-purple-600" />;
      default:
        return <HelpCircle className="w-3.5 h-3.5 text-zinc-400" />;
    }
  };

  const getSourceBadgeClass = (group?: string) => {
    switch (group) {
      case 'Instagram':
        return 'bg-pink-50 text-pink-800 border-pink-200';
      case 'Facebook':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'Google':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'WhatsApp':
        return 'bg-green-50 text-green-800 border-green-200';
      case 'Direct':
        return 'bg-zinc-100 text-zinc-700 border-zinc-200';
      case 'Referral':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      default:
        return 'bg-zinc-100 text-zinc-600 border-zinc-200';
    }
  };

  const getStatusBadgeClass = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return 'bg-amber-50 text-amber-800 border border-amber-200';
      case 'approved':
      case 'confirmed':
        return 'bg-blue-50 text-blue-800 border border-blue-200';
      case 'processing':
        return 'bg-indigo-50 text-indigo-800 border border-indigo-200';
      case 'packed':
        return 'bg-purple-50 text-purple-800 border border-purple-200';
      case 'ready_for_dispatch':
        return 'bg-cyan-50 text-cyan-800 border border-cyan-200';
      case 'dispatched':
      case 'in_transit':
      case 'out_for_delivery':
        return 'bg-teal-50 text-teal-800 border border-teal-200';
      case 'delivered':
        return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
      case 'cancelled':
        return 'bg-red-50 text-red-800 border border-red-200';
      case 'returned':
      case 'returned_to_sender':
        return 'bg-rose-50 text-rose-800 border border-rose-200';
      default:
        return 'bg-zinc-100 text-zinc-700 border border-zinc-200';
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#252E15] font-serif">
            Order Management & Dispatch
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            Review customer orders, approve, print branded dispatch slips, and track shipments in real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live Database Sync Status Indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-medium bg-white shadow-2xs">
            <span className={`w-2 h-2 rounded-full ${syncStatus.isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-zinc-700 font-medium">
              {syncStatus.isConnected ? 'Live Database Connected' : 'Sync Alert'}
            </span>
            {syncStatus.lastSyncTime && (
              <span className="text-[10px] text-zinc-400 border-l border-zinc-200 pl-2">
                {syncStatus.lastSyncTime}
              </span>
            )}
          </div>

          {selectedOrderIds.length > 0 && (
            <>
              <button
                onClick={() => handleBulkDownloadSlips('a5-single')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#748C48] hover:bg-[#5F7339] text-white transition flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>Bulk A5 Slips ({selectedOrderIds.length})</span>
              </button>

              <button
                onClick={() => handleBulkDownloadSlips('a4-two-up')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#252E15] hover:bg-[#323D1D] text-white transition flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>A4 2-Up Bulk</span>
              </button>

              <button
                onClick={() => handleBulkPrintSlips('a5-single')}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-300 transition flex items-center gap-2 cursor-pointer shadow-2xs"
              >
                <Printer className="w-4 h-4 text-[#748C48]" />
                <span>Print Selected</span>
              </button>

              <div className="flex items-center gap-1.5 bg-white border border-zinc-300 rounded-xl px-2 py-1 shadow-2xs">
                <select
                  value={bulkStatusTarget}
                  onChange={(e) => setBulkStatusTarget(e.target.value as OrderStatus)}
                  className="bg-transparent text-xs font-semibold text-zinc-800 outline-none cursor-pointer"
                >
                  <option value="approved">Approve Selected</option>
                  <option value="packed">Mark Packed</option>
                  <option value="dispatched">Mark Dispatched</option>
                  <option value="delivered">Mark Delivered</option>
                  <option value="cancelled">Cancel Selected</option>
                </select>
                <button
                  onClick={() => setShowBulkConfirmModal(true)}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-[#252E15] hover:bg-[#354220] text-white transition cursor-pointer"
                >
                  Apply ({selectedOrderIds.length})
                </button>
              </div>
            </>
          )}

          <button
            onClick={async () => {
              setIsSyncing(true);
              try {
                await storeService.syncOrdersFromApi();
              } catch (e) {
                console.warn(e);
              } finally {
                setIsSyncing(false);
              }
            }}
            disabled={isSyncing}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-300 transition flex items-center gap-2 cursor-pointer shadow-2xs"
            title="Fetch latest customer orders from server"
          >
            <RefreshCw className={`w-4 h-4 text-[#748C48] ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Live Orders'}</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-zinc-50 text-zinc-700 border border-zinc-300 transition flex items-center gap-2 cursor-pointer shadow-2xs"
          >
            <Download className="w-4 h-4 text-[#748C48]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Database Error Banner if unreachable */}
      {!syncStatus.isConnected && syncStatus.lastError && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between text-xs shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <p className="font-bold text-amber-950">Central Database Synchronization Alert</p>
              <p className="text-[11px] text-amber-800">{syncStatus.lastError}</p>
            </div>
          </div>
          <button
            onClick={async () => {
              setIsSyncing(true);
              try {
                await storeService.syncOrdersFromApi();
              } finally {
                setIsSyncing(false);
              }
            }}
            disabled={isSyncing}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Retry Sync</span>
          </button>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-1.5">
        <div
          onClick={() => setActiveStatusTab('all')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'all'
              ? 'bg-[#748C48]/10 border-[#748C48] shadow-xs ring-1 ring-[#748C48]'
              : 'bg-white border-zinc-200 hover:border-zinc-300 shadow-2xs'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-500 leading-tight truncate">Total Orders</div>
          <div className="text-base font-bold text-zinc-900 leading-tight">{statusCounts.all}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('pending')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'pending'
              ? 'bg-amber-100/70 border-amber-400 shadow-xs ring-1 ring-amber-400'
              : 'bg-amber-50/50 border-amber-200 hover:border-amber-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-amber-800 flex items-center gap-1 leading-tight truncate">
            <Clock className="w-2.5 h-2.5 text-amber-600 shrink-0" />
            <span className="truncate">Pending</span>
          </div>
          <div className="text-base font-bold text-amber-900 leading-tight">{statusCounts.pending}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('approved')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'approved'
              ? 'bg-blue-100/70 border-blue-400 shadow-xs ring-1 ring-blue-400'
              : 'bg-blue-50/50 border-blue-200 hover:border-blue-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-blue-800 flex items-center gap-1 leading-tight truncate">
            <CheckCircle2 className="w-2.5 h-2.5 text-blue-600 shrink-0" />
            <span className="truncate">Approved</span>
          </div>
          <div className="text-base font-bold text-blue-900 leading-tight">{statusCounts.approved}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('processing')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'processing'
              ? 'bg-indigo-100/70 border-indigo-400 shadow-xs ring-1 ring-indigo-400'
              : 'bg-indigo-50/50 border-indigo-200 hover:border-indigo-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-indigo-800 flex items-center gap-1 leading-tight truncate">
            <PackageOpen className="w-2.5 h-2.5 text-indigo-600 shrink-0" />
            <span className="truncate">Processing</span>
          </div>
          <div className="text-base font-bold text-indigo-900 leading-tight">{statusCounts.processing}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('ready_for_dispatch')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'ready_for_dispatch'
              ? 'bg-cyan-100/70 border-cyan-400 shadow-xs ring-1 ring-cyan-400'
              : 'bg-cyan-50/50 border-cyan-200 hover:border-cyan-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-cyan-800 flex items-center gap-1 leading-tight truncate">
            <PackageCheck className="w-2.5 h-2.5 text-cyan-600 shrink-0" />
            <span className="truncate">Ready Dispatch</span>
          </div>
          <div className="text-base font-bold text-cyan-900 leading-tight">{statusCounts.ready_for_dispatch}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('dispatched')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'dispatched'
              ? 'bg-teal-100/70 border-teal-400 shadow-xs ring-1 ring-teal-400'
              : 'bg-teal-50/50 border-teal-200 hover:border-teal-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-teal-800 flex items-center gap-1 leading-tight truncate">
            <Truck className="w-2.5 h-2.5 text-teal-600 shrink-0" />
            <span className="truncate">Dispatched</span>
          </div>
          <div className="text-base font-bold text-teal-900 leading-tight">{statusCounts.dispatched}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('delivered')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'delivered'
              ? 'bg-emerald-100/70 border-emerald-400 shadow-xs ring-1 ring-emerald-400'
              : 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1 leading-tight truncate">
            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 shrink-0" />
            <span className="truncate">Delivered</span>
          </div>
          <div className="text-base font-bold text-emerald-900 leading-tight">{statusCounts.delivered}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('cancelled')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'cancelled'
              ? 'bg-red-100/70 border-red-400 shadow-xs ring-1 ring-red-400'
              : 'bg-red-50/50 border-red-200 hover:border-red-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-red-800 flex items-center gap-1 leading-tight truncate">
            <XCircle className="w-2.5 h-2.5 text-red-600 shrink-0" />
            <span className="truncate">Cancelled</span>
          </div>
          <div className="text-base font-bold text-red-900 leading-tight">{statusCounts.cancelled}</div>
        </div>

        <div
          onClick={() => setActiveStatusTab('returned')}
          className={`px-2 py-1.5 rounded-lg border transition cursor-pointer flex flex-col justify-between min-h-[46px] ${
            activeStatusTab === 'returned'
              ? 'bg-rose-100/70 border-rose-400 shadow-xs ring-1 ring-rose-400'
              : 'bg-rose-50/50 border-rose-200 hover:border-rose-300'
          }`}
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-rose-800 flex items-center gap-1 leading-tight truncate">
            <RefreshCw className="w-2.5 h-2.5 text-rose-600 shrink-0" />
            <span className="truncate">Returned / RTO</span>
          </div>
          <div className="text-base font-bold text-rose-900 leading-tight">{statusCounts.returned}</div>
        </div>
      </div>

      {/* Marketing Attribution & Acquisition Summary Cards */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-3.5 shadow-2xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#252E15] uppercase tracking-wider flex items-center gap-1.5">
            <Share2 className="w-3.5 h-3.5 text-[#748C48]" />
            <span>Marketing Attribution & Acquisition Sources</span>
          </span>
          <span className="text-[11px] text-zinc-400">
            Real order-level tracking (Excluding Cancelled & Returned)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {/* Instagram */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'instagram_organic' ? 'all' : 'instagram_organic')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter.includes('instagram')
                ? 'bg-pink-50 border-pink-400 ring-1 ring-pink-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-pink-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-pink-700 flex items-center gap-1">
                <Smartphone className="w-3 h-3 text-pink-600" />
                <span>Instagram</span>
              </span>
              <span className="text-xs font-bold text-zinc-900">{sourceMetrics.instagram.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.instagram.revenue.toLocaleString()}
            </div>
          </div>

          {/* Facebook */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'facebook_organic' ? 'all' : 'facebook_organic')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter.includes('facebook')
                ? 'bg-blue-50 border-blue-400 ring-1 ring-blue-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-blue-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-blue-700 flex items-center gap-1">
                <Share2 className="w-3 h-3 text-blue-600" />
                <span>Facebook</span>
              </span>
              <span className="text-xs font-bold text-zinc-900">{sourceMetrics.facebook.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.facebook.revenue.toLocaleString()}
            </div>
          </div>

          {/* Google */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'google_organic' ? 'all' : 'google_organic')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter.includes('google')
                ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-emerald-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-emerald-800 flex items-center gap-1">
                <Globe className="w-3 h-3 text-emerald-600" />
                <span>Google</span>
              </span>
              <span className="text-xs font-bold text-zinc-900">{sourceMetrics.google.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.google.revenue.toLocaleString()}
            </div>
          </div>

          {/* Paid Ads */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'facebook_ads' ? 'all' : 'facebook_ads')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter.includes('ads')
                ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-amber-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-amber-800 flex items-center gap-1">
                <Megaphone className="w-3 h-3 text-amber-600" />
                <span>Paid Ads</span>
              </span>
              <span className="text-xs font-bold text-amber-900">{sourceMetrics.paidAds.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.paidAds.revenue.toLocaleString()}
            </div>
          </div>

          {/* Direct Traffic */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'direct' ? 'all' : 'direct')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter === 'direct'
                ? 'bg-zinc-200 border-zinc-400 ring-1 ring-zinc-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-zinc-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-zinc-700 flex items-center gap-1">
                <Compass className="w-3 h-3 text-zinc-500" />
                <span>Direct Traffic</span>
              </span>
              <span className="text-xs font-bold text-zinc-900">{sourceMetrics.direct.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.direct.revenue.toLocaleString()}
            </div>
          </div>

          {/* WhatsApp */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'whatsapp' ? 'all' : 'whatsapp')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter === 'whatsapp'
                ? 'bg-green-50 border-green-400 ring-1 ring-green-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-green-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-green-700 flex items-center gap-1">
                <MessageSquare className="w-3 h-3 text-green-600" />
                <span>WhatsApp</span>
              </span>
              <span className="text-xs font-bold text-zinc-900">{sourceMetrics.whatsapp.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.whatsapp.revenue.toLocaleString()}
            </div>
          </div>

          {/* Unattributed */}
          <div
            onClick={() => setSourceFilter(sourceFilter === 'unknown' ? 'all' : 'unknown')}
            className={`p-2.5 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              sourceFilter === 'unknown'
                ? 'bg-zinc-200 border-zinc-400 ring-1 ring-zinc-400 shadow-xs'
                : 'bg-zinc-50/60 border-zinc-200 hover:border-zinc-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-zinc-600 flex items-center gap-1">
                <HelpCircle className="w-3 h-3 text-zinc-400" />
                <span>Unattributed</span>
              </span>
              <span className="text-xs font-bold text-zinc-900">{sourceMetrics.unknown.count}</span>
            </div>
            <div className="text-[10px] text-zinc-500 font-medium mt-1">
              Rs. {sourceMetrics.unknown.revenue.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3 shadow-xs">
        {/* Horizontal Status Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveStatusTab('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
              activeStatusTab === 'all'
                ? 'bg-[#748C48] text-white font-semibold shadow-2xs'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <span>All Orders</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${activeStatusTab === 'all' ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'}`}>
              {statusCounts.all}
            </span>
          </button>

          {ALL_STATUSES.map((statusKey) => {
            const count = (statusCounts as any)[statusKey] || 0;
            const isActive = activeStatusTab === statusKey;
            return (
              <button
                key={statusKey}
                onClick={() => setActiveStatusTab(statusKey)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#748C48] text-white font-semibold shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                <span>{STATUS_LABELS[statusKey]}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-white/20 text-white' : 'bg-zinc-200 text-zinc-700'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search, Date, Payment and Sort Controls */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 pt-2 border-t border-zinc-100">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by order #, phone, name, city, AWB..."
              className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] focus:ring-1 focus:ring-[#748C48] rounded-xl pl-10 pr-4 py-2 text-xs text-zinc-900 placeholder-zinc-400 outline-none"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0 flex-wrap">
            {/* Date Preset & Custom Range */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700">
                <Calendar className="w-3.5 h-3.5 text-zinc-500" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as any)}
                  className="bg-transparent text-xs text-zinc-800 outline-none cursor-pointer font-medium"
                >
                  <option value="30days">Last 30 Days</option>
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="7days">Last 7 Days</option>
                  <option value="month">This Month</option>
                  <option value="custom">Custom Range (کیلنڈر)</option>
                </select>
              </div>

              {/* Custom Date Range Pickers (From / To) */}
              {dateFilter === 'custom' && (
                <div className="flex items-center gap-1.5 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1 text-xs text-zinc-700 shadow-2xs">
                  <span className="text-[11px] font-semibold text-zinc-600">From:</span>
                  <input
                    type="date"
                    value={customFromDate}
                    onChange={(e) => setCustomFromDate(e.target.value)}
                    className="bg-white border border-zinc-200 rounded-lg px-2 py-0.5 text-xs text-zinc-800 outline-none focus:border-[#748C48] cursor-pointer"
                  />
                  <span className="text-[11px] font-semibold text-zinc-600">To:</span>
                  <input
                    type="date"
                    value={customToDate}
                    onChange={(e) => setCustomToDate(e.target.value)}
                    className="bg-white border border-zinc-200 rounded-lg px-2 py-0.5 text-xs text-zinc-800 outline-none focus:border-[#748C48] cursor-pointer"
                  />
                  {(customFromDate || customToDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomFromDate('');
                        setCustomToDate('');
                      }}
                      className="text-[10px] font-bold text-red-600 hover:text-red-700 px-1 py-0.5 rounded hover:bg-red-50 transition cursor-pointer"
                      title="Clear custom dates"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Payment Filter */}
            <div className="flex items-center gap-1 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700">
              <Filter className="w-3.5 h-3.5 text-zinc-500" />
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as any)}
                className="bg-transparent text-xs text-zinc-800 outline-none cursor-pointer"
              >
                <option value="all">Payment: All</option>
                <option value="paid">Paid Only</option>
                <option value="pending">COD Pending</option>
              </select>
            </div>

            {/* Traffic / Marketing Source Filter */}
            <div className="flex items-center gap-1 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700">
              <Share2 className="w-3.5 h-3.5 text-[#748C48]" />
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="bg-transparent text-xs text-zinc-800 outline-none cursor-pointer font-medium"
              >
                <option value="all">All Sources (تمام ذرائع)</option>
                <option value="instagram_organic">Instagram Organic</option>
                <option value="instagram_ads">Instagram Ads</option>
                <option value="facebook_organic">Facebook Organic</option>
                <option value="facebook_ads">Facebook Ads</option>
                <option value="google_organic">Google Organic</option>
                <option value="google_ads">Google Ads</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="direct">Direct Traffic</option>
                <option value="referral">Other Referral</option>
                <option value="unknown">Unknown / Unattributed</option>
              </select>
            </div>

            {/* WhatsApp Order Confirmation Status Filter */}
            <div className="flex items-center gap-1 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700">
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <select
                value={whatsappFilter}
                onChange={(e) => setWhatsappFilter(e.target.value)}
                className="bg-transparent text-xs text-zinc-800 outline-none cursor-pointer font-medium"
              >
                <option value="all">WhatsApp: All Orders</option>
                <option value="pending_confirmation">⏳ Pending Confirmation</option>
                <option value="confirmed">✅ Confirmed</option>
                <option value="cancellation_requested">🚫 Cancellation Requested</option>
                <option value="no_response">⏰ No Response</option>
                <option value="message_failed">⚠️ Message Failed</option>
              </select>
            </div>

            {/* Sort Order */}
            <button
              onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
              className="flex items-center gap-1.5 bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-zinc-500" />
              <span>{sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm">
        <div ref={ordersTableRef} className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left border-collapse min-w-[1150px]">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 bg-zinc-50/80">
                <th className="py-3.5 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={filteredOrders.length > 0 && selectedOrderIds.length === filteredOrders.length}
                    onChange={handleSelectAll}
                    className="rounded border-zinc-300 text-[#748C48] focus:ring-[#748C48] cursor-pointer"
                  />
                </th>
                <th className="py-3.5 px-4">Order</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Destination</th>
                <th className="py-3.5 px-4">Order Source</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Courier / AWB</th>
                <th className="py-3.5 px-4">Payable Amount</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-zinc-500">
                    No orders found matching the selected filters.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const isSelected = selectedOrderIds.includes(order.id);
                  return (
                    <tr
                      key={order.id}
                      className={`hover:bg-[#FAF8F5] transition ${isSelected ? 'bg-[#748C48]/5' : ''}`}
                    >
                      <td className="py-4 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectOrder(order.id)}
                          className="rounded border-zinc-300 text-[#748C48] focus:ring-[#748C48] cursor-pointer"
                        />
                      </td>

                      <td className="py-4 px-4">
                        <div className="font-mono font-bold text-[#252E15]">{order.orderNumber}</div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">{order.date}</div>
                        {order.items.length > 0 && (
                          <div className="text-[10px] text-zinc-600 mt-1 truncate max-w-[140px]">
                            {order.items.map(i => `${i.productName} (x${i.quantity})`).join(', ')}
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4">
                        <div className="font-semibold text-zinc-900 flex items-center gap-1.5">
                          <span>{order.customerName}</span>
                          {(() => {
                            const custOrders = orders.filter(o => crmService.phonesMatch(o.customerPhone, order.customerPhone));
                            const seq = crmService.getPurchaseSequence(custOrders, order.id);
                            if (seq.isDeliveredRepeat) {
                              return (
                                <span className="px-1.5 py-0.2 bg-blue-100 text-blue-800 text-[9px] font-bold rounded border border-blue-200">
                                  Repeat
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                        <div className="text-[11px] text-zinc-600 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3 text-[#748C48]" />
                          <span>{order.customerPhone}</span>
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="text-zinc-800 font-medium">{order.city}</div>
                        <div className="text-[11px] text-zinc-500 truncate max-w-[160px]">
                          {order.shippingAddress}
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${getSourceBadgeClass(order.marketingAttribution?.sourceGroup || (order.selfReportedSource ? order.selfReportedSource : 'Direct'))}`}>
                            {getSourceIcon(order.marketingAttribution?.sourceGroup || (order.selfReportedSource ? order.selfReportedSource : 'Direct'))}
                            <span>{order.marketingAttribution?.sourceSubgroup || order.marketingAttribution?.sourceGroup || (order.selfReportedSource ? order.selfReportedSource : 'Direct Traffic')}</span>
                            {order.marketingAttribution?.isPaid && (
                              <span className="bg-amber-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider ml-0.5">
                                Paid
                              </span>
                            )}
                          </span>
                          {order.selfReportedSource && (
                            <span className="text-[10px] text-zinc-500 italic">
                              Survey: {order.selfReportedSource}
                            </span>
                          )}
                          {order.marketingAttribution?.campaignName && (
                            <span className="text-[10px] text-zinc-400 font-mono truncate max-w-[130px]" title={order.marketingAttribution.campaignName}>
                              Camp: {order.marketingAttribution.campaignName}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${getStatusBadgeClass(order.status)}`}
                        >
                          {STATUS_LABELS[order.status] || order.status}
                        </span>
                        {order.whatsappConfirmationStatus && (
                          <div className="mt-1">
                            {getWhatsAppBadge(order)}
                          </div>
                        )}
                        {order.dispatchBlocked && (
                          <div className="mt-1 text-[9.5px] font-bold text-red-600 flex items-center gap-0.5">
                            <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                            <span>Dispatch Locked</span>
                          </div>
                        )}
                      </td>

                      <td className="py-4 px-4">
                        {order.deliveryCourier ? (
                          <div>
                            <div className="text-zinc-800 font-medium">{order.deliveryCourier}</div>
                            <div className="text-[10px] font-mono text-zinc-500">{order.trackingNumber || 'Pending AWB'}</div>
                          </div>
                        ) : (
                          <span className="text-zinc-400 italic text-[11px]">Unassigned</span>
                        )}
                      </td>

                      <td className="py-4 px-4 font-bold text-zinc-900">
                        <div>Rs. {order.total.toLocaleString()}</div>
                        <div className="text-[10px] text-zinc-500 font-normal">
                          {order.paymentMethod} • <span className={order.paymentStatus === 'paid' ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>{order.paymentStatus.toUpperCase()}</span>
                        </div>
                      </td>

                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => openModal(order)}
                            className="px-3 py-1.5 rounded-xl bg-[#748C48] hover:bg-[#5F7339] text-white text-xs font-semibold transition cursor-pointer shadow-2xs"
                          >
                            Manage
                          </button>

                          <button
                            onClick={() => handleDeleteOrder(order.id, order.orderNumber)}
                            title="Delete Order"
                            className="p-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition cursor-pointer shadow-2xs"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server-Side Pagination Controls */}
        <div className="px-5 py-3.5 border-t border-zinc-200 bg-zinc-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="text-zinc-600 font-medium">
            {isLoadingPage ? (
              <span>Loading orders...</span>
            ) : (
              <span>
                Showing <strong>{filteredOrders.length}</strong> of <strong>{paginationMeta.totalCount}</strong> orders
                {' • '}Page <strong>{paginationMeta.page}</strong> of <strong>{paginationMeta.totalPages}</strong> (50/page)
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={paginationMeta.page <= 1 || isLoadingPage}
              className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-zinc-700 font-semibold hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Previous
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.min(paginationMeta.totalPages, p + 1))}
              disabled={paginationMeta.page >= paginationMeta.totalPages || isLoadingPage}
              className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-zinc-700 font-semibold hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Status Update Confirmation Modal */}
      {showBulkConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-zinc-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-[#252E15] font-serif">Confirm Bulk Status Update</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              You are about to update <strong>{selectedOrderIds.length}</strong> selected order(s) to{' '}
              <span className="font-bold uppercase text-[#748C48]">{bulkStatusTarget}</span>.
              Orders already in this status or blocked by customer cancellation will be safely skipped.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowBulkConfirmModal(false)}
                disabled={isBulkUpdating}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmBulkStatus}
                disabled={isBulkUpdating}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#748C48] hover:bg-[#5F7339] text-white cursor-pointer disabled:opacity-50"
              >
                {isBulkUpdating ? 'Updating...' : 'Confirm & Update'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Screen-Fixed Bottom Horizontal Scrollbar */}
      <ScreenHorizontalScrollbar targetRef={ordersTableRef} />

      {/* Order Detail & Management Modal */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-zinc-200 rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl p-6 sm:p-8 space-y-6 my-auto text-zinc-900">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-zinc-200">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xl font-bold text-[#252E15]">
                    {detailOrder.orderNumber}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${getStatusBadgeClass(detailOrder.status)}`}>
                    {STATUS_LABELS[detailOrder.status] || detailOrder.status}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Placed on {detailOrder.date} (PKT)</span>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintSlip(detailOrder)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#748C48] hover:bg-[#5F7339] text-white flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                  title="Print Slip"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Slip</span>
                </button>

                <button
                  onClick={closeModal}
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Action Feedback Banner */}
            {actionMessage && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                  actionMessage.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-300 text-emerald-800'
                    : 'bg-red-50 border border-red-300 text-red-800'
                }`}
              >
                {actionMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                )}
                <span>{actionMessage.text}</span>
              </div>
            )}

            {/* Cancellation Requested Alert Banner */}
            {(detailOrder.whatsappConfirmationStatus === 'cancellation_requested' || detailOrder.dispatchBlocked) && (
              <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-400 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-red-900 shadow-sm animate-pulse">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-xs uppercase tracking-wider text-red-900">
                      ⚠️ Dispatch Blocked — Cancellation Requested by Customer
                    </h4>
                    <p className="text-[11px] text-red-800 mt-0.5 leading-snug">
                      Customer clicked <strong>NO — CANCEL ORDER</strong> via WhatsApp Quick Reply button.
                      Further courier booking, dispatch and manifest generation are locked.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleFinalizeCancellation(detailOrder)}
                    className="px-4 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition cursor-pointer shadow-xs"
                  >
                    Finalize Cancellation
                  </button>
                </div>
              </div>
            )}

            {/* Workflow Quick Action Bar for Pending Orders */}
            {detailOrder.status === 'pending' && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-amber-900 text-xs flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-700" />
                    <span>Order Pending Approval</span>
                  </div>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Verify customer address and phone number before approving for dispatch.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRecalculatePricing}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-300 transition cursor-pointer flex items-center gap-1 shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Recalculate Pricing</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleReject}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-red-100 hover:bg-red-200 text-red-800 border border-red-300 transition cursor-pointer"
                  >
                    Reject Order
                  </button>

                  <button
                    type="button"
                    onClick={handleApprove}
                    className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#748C48] hover:bg-[#5F7339] text-white transition cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve Order</span>
                  </button>
                </div>
              </div>
            )}

            {/* Customer & Shipping Summary (with Pre-Dispatch Editing) */}
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs space-y-3">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                  Customer & Delivery Address
                </span>
                {detailOrder.status !== 'dispatched' && detailOrder.status !== 'delivered' && (
                  <button
                    type="button"
                    onClick={() => setIsEditingCustomer(prev => !prev)}
                    className="text-xs text-[#748C48] hover:underline cursor-pointer font-semibold"
                  >
                    {isEditingCustomer ? 'Cancel Edit' : 'Edit Shipping Details'}
                  </button>
                )}
              </div>

              {!isEditingCustomer ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <p className="font-bold text-zinc-900 text-sm flex items-center gap-2">
                        <span>{detailOrder.customerName}</span>
                        {(() => {
                          const custOrders = orders.filter(o => crmService.phonesMatch(o.customerPhone, detailOrder.customerPhone));
                          const seq = crmService.getPurchaseSequence(custOrders, detailOrder.id);
                          return (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#748C48]/15 text-[#252E15] border border-[#748C48]/30">
                              {seq.sequenceLabel}
                            </span>
                          );
                        })()}
                      </p>
                      <p className="text-zinc-700 mt-1 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#748C48]" />
                        <span>{detailOrder.customerPhone}</span>
                        <span className="text-[10px] text-zinc-400 font-mono">
                          ({crmService.normalizePhoneNumber(detailOrder.customerPhone)})
                        </span>
                        {detailOrder.alternatePhone && (
                          <span className="text-zinc-500">/ Alt: {detailOrder.alternatePhone}</span>
                        )}
                      </p>
                      {detailOrder.customerEmail && (
                        <p className="text-zinc-600 mt-0.5 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-zinc-400" />
                          <span>{detailOrder.customerEmail}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-zinc-700 flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#748C48] shrink-0 mt-0.5" />
                        <span>{detailOrder.shippingAddress}, {detailOrder.city}</span>
                      </p>
                      <p className="text-[11px] text-zinc-600 mt-2">
                        Payment Mode: <strong className="text-zinc-900">{detailOrder.paymentMethod}</strong> (Status: <span className={detailOrder.paymentStatus === 'paid' ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>{detailOrder.paymentStatus.toUpperCase()}</span>)
                      </p>
                    </div>
                  </div>

                  {/* CRM Repeat Customer Identification Card */}
                  {(() => {
                    const custOrders = orders.filter(o => crmService.phonesMatch(o.customerPhone, detailOrder.customerPhone));
                    const seq = crmService.getPurchaseSequence(custOrders, detailOrder.id);
                    const badges = crmService.calculateBadges(custOrders);
                    const isDeliv = crmService.isDelivered(detailOrder);
                    return (
                      <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5 text-xs text-zinc-800">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-emerald-600" /> Repeat Customer & CRM Verification
                          </span>
                          <div className="flex items-center gap-1">
                            {badges.map(b => (
                              <span key={b} className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-white border border-emerald-300 text-emerald-800">
                                {b}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div>
                            <span className="text-zinc-500 text-[11px]">Purchase Status: </span>
                            <strong className="text-zinc-900">{seq.sequenceLabel}</strong>
                          </div>
                          <div className="text-zinc-700 font-medium text-[11px]">
                            {isDeliv ? (
                              <span className="text-emerald-800 font-bold">
                                ✓ Successful Delivered Purchase (Delivered #{seq.previousSuccessfulOrders + 1})
                              </span>
                            ) : (
                              <span className="text-amber-800 font-semibold">
                                {seq.potentialLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Customer Special Instructions / Note */}
                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 uppercase tracking-wider mb-1">
                      <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
                      <span>Customer Special Instructions / Delivery Note</span>
                    </div>
                    {detailOrder.notes ? (
                      <p className="text-xs text-zinc-900 font-medium bg-white p-2.5 rounded-lg border border-amber-200 leading-relaxed">
                        "{detailOrder.notes}"
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-500 italic">
                        No special delivery instructions provided by customer.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-zinc-600 mb-1">Customer Name</label>
                      <input
                        type="text"
                        value={editCustomerName}
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-zinc-600 mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={editCustomerPhone}
                        onChange={(e) => setEditCustomerPhone(e.target.value)}
                        className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-zinc-600 mb-1">Alternate Phone</label>
                      <input
                        type="text"
                        value={editAlternatePhone}
                        onChange={(e) => setEditAlternatePhone(e.target.value)}
                        placeholder="Optional"
                        className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-zinc-600 mb-1">Destination City</label>
                      <input
                        type="text"
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                        className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-zinc-600 mb-1">Complete Street Address</label>
                    <textarea
                      rows={2}
                      value={editShippingAddress}
                      onChange={(e) => setEditShippingAddress(e.target.value)}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-zinc-600 mb-1">
                      Customer Special Instructions / Delivery Note
                    </label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="e.g. Call before delivery, deliver after 5 PM, etc."
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsEditingCustomer(false)}
                      className="px-3 py-1 rounded-xl text-xs text-zinc-600 hover:text-zinc-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveCustomerInfo}
                      className="px-4 py-1 rounded-xl text-xs font-semibold bg-[#748C48] text-white hover:bg-[#5F7339] shadow-2xs"
                    >
                      Save Shipping Info
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* WhatsApp Interactive Confirmation & Response Card */}
            <div className="p-4 rounded-2xl bg-white border border-zinc-200 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#252E15]">
                      WhatsApp Order Confirmation (Official Cloud API)
                    </h3>
                    <p className="text-[10px] text-zinc-500">
                      Interactive template message with YES / NO quick reply buttons
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {getWhatsAppBadge(detailOrder)}
                  <button
                    type="button"
                    disabled={isResendingWA || detailOrder.whatsappConfirmationStatus === 'confirmed' || detailOrder.status === 'cancelled'}
                    onClick={() => handleResendWhatsApp(detailOrder)}
                    className="px-3 py-1 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
                    title={detailOrder.whatsappConfirmationStatus === 'confirmed' ? 'Already confirmed by customer' : 'Resend WhatsApp confirmation template'}
                  >
                    <RefreshCw className={`w-3 h-3 ${isResendingWA ? 'animate-spin' : ''}`} />
                    <span>{isResendingWA ? 'Sending...' : 'Resend Confirmation'}</span>
                  </button>
                </div>
              </div>

              {/* Delivery and Customer Response Matrix */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 p-3 rounded-xl text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-zinc-500 block">Confirmation State</span>
                  <span className="font-semibold text-zinc-900 capitalize">
                    {(detailOrder.whatsappConfirmationStatus || 'not_sent').replace('_', ' ')}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-zinc-500 block">Delivery Status</span>
                  <span className="font-semibold text-zinc-900 capitalize">
                    {detailOrder.whatsappDeliveryStatus || '—'}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-zinc-500 block">Customer Response</span>
                  <span className={`font-bold ${
                    detailOrder.whatsappCustomerResponse?.includes('YES')
                      ? 'text-emerald-700'
                      : detailOrder.whatsappCustomerResponse?.includes('NO')
                      ? 'text-red-700'
                      : 'text-zinc-600'
                  }`}>
                    {detailOrder.whatsappCustomerResponse || (isWATimedOut(detailOrder) ? 'No Response (Timed out)' : 'Pending Customer Action')}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-zinc-500 block">Sent At</span>
                  <span className="text-zinc-700 font-mono text-[11px]">
                    {detailOrder.whatsappSentAt ? new Date(detailOrder.whatsappSentAt).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : '—'}
                  </span>
                </div>
              </div>

              {/* Additional Technical Metadata */}
              <div className="flex flex-wrap items-center justify-between text-[11px] text-zinc-500 pt-1 border-t border-zinc-100 gap-2">
                <div className="flex items-center gap-2">
                  <span>Message ID:</span>
                  <code className="bg-zinc-100 px-2 py-0.5 rounded text-[10px] text-zinc-700 font-mono">
                    {detailOrder.whatsappMessageId || 'Pending live dispatch'}
                  </code>
                </div>

                {detailOrder.whatsappResponseReceivedAt && (
                  <div>
                    <span>Response Received:</span>
                    <strong className="text-zinc-800 ml-1 font-mono">{detailOrder.whatsappResponseReceivedAt}</strong>
                  </div>
                )}
              </div>

              {/* Error Alert if any */}
              {detailOrder.whatsappLastError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <div>
                    <span className="font-bold">WhatsApp API Notice: </span>
                    <span>{detailOrder.whatsappLastError}</span>
                  </div>
                </div>
              )}

              {/* Simulation Testing Tool inside Admin */}
              <div className="p-2.5 rounded-xl bg-zinc-50/80 border border-dashed border-zinc-300 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                <div className="text-[11px] text-zinc-600">
                  <strong className="text-zinc-800">WhatsApp Simulator: </strong>
                  <span>Test Meta webhook interactive button reply for this order</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSimulatingWA}
                    onClick={() => handleSimulateWhatsAppResponse(detailOrder, 'YES')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 transition cursor-pointer"
                  >
                    Simulate YES [Confirm]
                  </button>
                  <button
                    type="button"
                    disabled={isSimulatingWA}
                    onClick={() => handleSimulateWhatsAppResponse(detailOrder, 'NO')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-50 hover:bg-red-100 text-red-800 border border-red-300 transition cursor-pointer"
                  >
                    Simulate NO [Cancel]
                  </button>
                </div>
              </div>
            </div>

            {/* Ordered Line Items with Pricing Breakdown */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-2 flex items-center justify-between">
                <span>Ordered Items ({detailOrder.items.length})</span>
                {detailOrder.pricingSnapshot && (
                  <span className="text-[11px] text-[#252E15] font-medium">
                    Package: {detailOrder.pricingSnapshot.packageType.toUpperCase()} (Delivery: {detailOrder.pricingSnapshot.isDeliveryIncluded ? 'Included FREE' : `Rs. ${detailOrder.pricingSnapshot.deliveryCharges}`})
                  </span>
                )}
              </h3>

              <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 overflow-hidden bg-white shadow-2xs">
                {detailOrder.items.map((item, idx) => (
                  <div key={idx} className="p-3.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-zinc-50 border border-zinc-200 overflow-hidden flex items-center justify-center shrink-0">
                        <img src={item.image} alt={item.productName} width={40} height={40} loading="lazy" className="w-full h-full object-contain" />
                      </div>
                      <div>
                        <p className="font-semibold text-zinc-900">{item.productName}</p>
                        <p className="text-[11px] text-zinc-500">
                          SKU: <span className="font-mono text-zinc-700">{item.sku || 'TN-PRO-030'}</span> • Qty: {item.quantity} × Rs. {item.price.toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-zinc-900">
                      Rs. {(item.price * item.quantity).toLocaleString()}
                    </span>
                  </div>
                ))}

                <div className="p-3.5 bg-zinc-50 flex flex-col gap-1.5 text-xs border-t border-zinc-200">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span className="font-medium text-zinc-900">Rs. {detailOrder.subtotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Delivery Charges</span>
                    <span className="font-medium text-zinc-900">{detailOrder.shippingFee === 0 ? 'Delivery Included (FREE)' : `Rs. ${detailOrder.shippingFee}`}</span>
                  </div>
                  {detailOrder.discount ? (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Package Discount</span>
                      <span>- Rs. {detailOrder.discount.toLocaleString()}</span>
                    </div>
                  ) : null}

                  {/* Dynamic Payment & Collection Summary */}
                  <div className="space-y-1.5 pt-2 border-t border-zinc-200 mt-1">
                    <div className="flex justify-between items-center text-zinc-700">
                      <span>Payment Method:</span>
                      <span className="font-semibold text-zinc-900">
                        {detailOrder.paymentMethod === 'Direct Transfer' ? 'Direct Bank Transfer' : 'Cash on Delivery (COD)'}
                      </span>
                    </div>
                    {(() => {
                      const receivedAmt = detailOrder.amountPaid !== undefined && detailOrder.amountPaid > 0 ? detailOrder.amountPaid : detailOrder.total;
                      const remainingBalance = Math.max(0, detailOrder.total - receivedAmt);
                      const isPartialPaid = detailOrder.paymentStatus === 'paid' && remainingBalance > 0;
                      return (
                        <>
                          <div className="flex justify-between items-center text-zinc-700">
                            <span>Payment Status:</span>
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              detailOrder.paymentStatus === 'paid'
                                ? isPartialPaid
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-amber-100 text-amber-800 border border-amber-300'
                            }`}>
                              {detailOrder.paymentStatus === 'paid'
                                ? isPartialPaid
                                  ? 'Partial Paid (Balance COD)'
                                  : 'Paid / Settled'
                                : 'Payment Pending'}
                            </span>
                          </div>

                          {detailOrder.paymentStatus === 'paid' ? (
                            <>
                              <div className="flex justify-between items-center text-emerald-700 font-medium">
                                <span>Amount Received:</span>
                                <span className="font-mono font-bold">Rs. {receivedAmt.toLocaleString()}</span>
                              </div>
                              {detailOrder.paymentReference && (
                                <div className="flex justify-between items-center text-zinc-600 text-[11px]">
                                  <span>Bank Ref / TxID:</span>
                                  <span className="font-mono font-semibold text-zinc-900">{detailOrder.paymentReference}</span>
                                </div>
                              )}
                              <div className="flex justify-between text-zinc-900 font-bold text-sm pt-1.5 border-t border-dashed border-zinc-300">
                                <span className={remainingBalance > 0 ? 'text-amber-800' : 'text-emerald-700'}>
                                  Doorstep / PostEx COD Balance
                                </span>
                                <span className={`text-base font-mono ${remainingBalance > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                                  {remainingBalance > 0
                                    ? `Rs. ${remainingBalance.toLocaleString()} (Remaining COD)`
                                    : 'Rs. 0 (Fully Paid)'}
                                </span>
                              </div>
                            </>
                          ) : detailOrder.paymentMethod === 'Direct Transfer' ? (
                            (() => {
                              const isHalfPlan = detailOrder.paymentPlan === 'half';
                              const expectedAdvance = isHalfPlan ? Math.round(detailOrder.total / 2) : detailOrder.total;
                              const remainingCod = isHalfPlan ? Math.max(0, detailOrder.total - expectedAdvance) : 0;
                              return (
                                <>
                                  <div className="flex justify-between items-center text-amber-700 font-medium">
                                    <span>
                                      Awaiting {isHalfPlan ? 'Half Advance (5% OFF)' : 'Full Advance (10% OFF)'} Verification:
                                    </span>
                                    <span className="font-mono font-bold">Rs. {expectedAdvance.toLocaleString()}</span>
                                  </div>
                                  <div className="flex justify-between text-zinc-900 font-bold text-sm pt-1.5 border-t border-dashed border-zinc-300">
                                    <span>Doorstep COD Collection</span>
                                    <span className="text-amber-800 text-base font-mono">
                                      {isHalfPlan
                                        ? `Rs. ${remainingCod.toLocaleString()} (Remaining 50% COD)`
                                        : 'Rs. 0 (Prepaid Order Pending)'}
                                    </span>
                                  </div>
                                </>
                              );
                            })()
                          ) : (
                            <div className="flex justify-between text-zinc-900 font-bold text-sm pt-1.5 border-t border-dashed border-zinc-300">
                              <span>Doorstep COD Collection</span>
                              <span className="text-[#252E15] text-base font-mono">Rs. {detailOrder.total.toLocaleString()}</span>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {/* Direct Bank Transfer Admin Verification Controls */}
            {detailOrder.paymentMethod === 'Direct Transfer' && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
                    <CreditCard className="w-4 h-4 text-amber-700" />
                    <span>
                      Direct Transfer Verification
                      {detailOrder.paymentChannel ? ` (${detailOrder.paymentChannel})` : ''}
                      {detailOrder.paymentPlan === 'half' ? ' — Half Advance (5% OFF)' : ' — Full Advance (10% OFF)'}
                    </span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    detailOrder.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {detailOrder.paymentStatus === 'paid' ? 'Verified & Paid' : 'Verification Required'}
                  </span>
                </div>

                {/* Uploaded WebP Payment Screenshot */}
                {detailOrder.paymentScreenshot ? (
                  <div className="p-3 rounded-xl bg-white border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-zinc-800">
                        Customer Payment Receipt (WebP)
                      </span>
                      <a
                        href={detailOrder.paymentScreenshot}
                        download={`${detailOrder.orderNumber}_receipt.webp`}
                        className="text-[11px] font-bold text-[#748C48] hover:underline flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download WebP</span>
                      </a>
                    </div>
                    <a
                      href={detailOrder.paymentScreenshot}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block"
                    >
                      <img
                        src={detailOrder.paymentScreenshot}
                        alt={`Payment receipt for ${detailOrder.orderNumber}`}
                        className="max-h-72 w-auto rounded-lg border border-zinc-200 shadow-xs object-contain"
                      />
                    </a>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-800 italic">
                    No screenshot image attached for this order.
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                      Bank Transaction ID / Slip Number
                    </label>
                    <input
                      type="text"
                      value={bankTxRef}
                      onChange={(e) => setBankTxRef(e.target.value)}
                      placeholder="e.g. TXN-98472891 / JazzCash / Meezan"
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                      Amount Received (PKR) — <span className="text-amber-800 font-bold">Remaining COD: Rs. {Math.max(0, detailOrder.total - (Number(bankAmountReceived) || 0)).toLocaleString()}</span>
                    </label>
                    <input
                      type="number"
                      value={bankAmountReceived}
                      onChange={(e) => setBankAmountReceived(Number(e.target.value))}
                      className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                    />
                  </div>
                </div>

                {paymentFeedback && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                      paymentFeedback.type === 'error'
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    }`}
                  >
                    {paymentFeedback.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <span>{paymentFeedback.text}</span>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleVerifyBankPayment}
                    disabled={isVerifyingPayment}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 transition"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isVerifyingPayment ? 'Verifying...' : 'Mark as Paid & Save Reference'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Status Transition, Courier & Dispatch Assignment */}
            <div className="space-y-4 p-5 rounded-2xl bg-zinc-50 border border-zinc-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#252E15] flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#748C48]" />
                <span>Order Status & Courier Dispatch Controls</span>
              </h3>

              {/* Dispatch Blocked Warning if cancellation requested */}
              {(detailOrder.dispatchBlocked || detailOrder.whatsappConfirmationStatus === 'cancellation_requested') && (
                <div className="p-3 rounded-xl bg-red-100 border border-red-300 text-red-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-bold text-red-800">
                      Courier Dispatch Blocked: Cancellation Requested
                    </p>
                    <p className="text-[11px] text-red-700 mt-0.5">
                      Customer requested cancellation via WhatsApp Quick Reply. Changing status to Approved, Ready for Dispatch, or Dispatched is prevented until resolved.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Update Status
                  </label>
                  <select
                    value={(editingStatus as string) === 'confirmed' ? 'approved' : editingStatus}
                    onChange={(e) => setEditingStatus(e.target.value as OrderStatus)}
                    className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                  >
                    {ALL_STATUSES.map((status) => {
                      const effectiveCurrentStatus = (detailOrder.status as string) === 'confirmed' ? 'approved' : detailOrder.status;
                      const isValid = canTransitionStatus(effectiveCurrentStatus, status);
                      return (
                        <option key={status} value={status}>
                          {STATUS_LABELS[status]} {!isValid && status !== effectiveCurrentStatus ? '(Guarded)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Courier Partner
                  </label>
                  <select
                    value={editingCourier}
                    onChange={(e) => setEditingCourier(e.target.value)}
                    className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                  >
                    <option value="">Select Courier...</option>
                    {couriersList.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Tracking Number / Consignment #
                  </label>
                  <input
                    type="text"
                    value={editingTracking}
                    onChange={(e) => setEditingTracking(e.target.value)}
                    placeholder="e.g. 773129841"
                    className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[#748C48] font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                  Status Change Note / Audit Reason (Optional)
                </label>
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="e.g. Handed over to TCS Karachi Hub for same-day departure"
                  className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                />
              </div>

              {bookingFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    bookingFeedback.type === 'error'
                      ? 'bg-red-50 border-red-300 text-red-900'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  }`}
                >
                  {bookingFeedback.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <span>{bookingFeedback.text}</span>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => handleDeleteOrder(detailOrder.id)}
                  className="text-xs text-red-600 hover:text-red-700 font-medium cursor-pointer"
                >
                  Delete Record
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBookingCourier || !editingCourier}
                    onClick={handleBookCourierShipment}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#252E15] hover:bg-[#384620] text-white transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>
                      {isBookingCourier
                        ? `Booking ${editingCourier}...`
                        : editingCourier
                          ? `Book Shipment with ${editingCourier}`
                          : 'Select Courier to Book'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveOrderStatus}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#748C48] hover:bg-[#5F7339] text-white transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    {isSaving ? 'Saving...' : 'Apply Status & Save'}
                  </button>
                </div>
              </div>
            </div>

            {/* Marketing Attribution & Acquisition Journey */}
            <div className="p-4 rounded-2xl bg-white border border-zinc-200 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#252E15] flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#748C48]" />
                  <span>Marketing Attribution & Acquisition Source</span>
                </h3>
                {detailOrder.marketingAttribution?.isPaid ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                    <Megaphone className="w-3 h-3 text-amber-600" />
                    <span>Paid Social / Ad</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    <span>Organic Traffic</span>
                  </span>
                )}
              </div>

              {/* Source Highlights Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold block">Channel</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {getSourceIcon(detailOrder.marketingAttribution?.sourceGroup || (detailOrder.selfReportedSource ? detailOrder.selfReportedSource : 'Direct'))}
                    <span className="font-bold text-zinc-900">
                      {detailOrder.marketingAttribution?.sourceGroup || (detailOrder.selfReportedSource ? detailOrder.selfReportedSource : 'Direct')}
                    </span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold block">Placement / Subgroup</span>
                  <span className="font-bold text-zinc-900 mt-0.5 block truncate" title={detailOrder.marketingAttribution?.sourceSubgroup || 'Direct Traffic'}>
                    {detailOrder.marketingAttribution?.sourceSubgroup || (detailOrder.selfReportedSource ? detailOrder.selfReportedSource : 'Direct Traffic')}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold block">Campaign Name</span>
                  <span className="font-bold text-zinc-900 mt-0.5 block truncate" title={detailOrder.marketingAttribution?.campaignName || '—'}>
                    {detailOrder.marketingAttribution?.campaignName || '—'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold block">Customer Survey</span>
                  <span className="font-bold text-[#748C48] mt-0.5 block truncate" title={detailOrder.selfReportedSource || 'Not Provided'}>
                    {detailOrder.selfReportedSource ? detailOrder.selfReportedSource : '—'}
                  </span>
                </div>
              </div>

              {/* Technical UTM & Click ID Data */}
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2 text-[11px]">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                  <div>
                    <span className="text-zinc-500 text-[10px] block">utm_source:</span>
                    <span className="text-zinc-900 font-semibold">{detailOrder.marketingAttribution?.utmSource || '—'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[10px] block">utm_medium:</span>
                    <span className="text-zinc-900 font-semibold">{detailOrder.marketingAttribution?.utmMedium || '—'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[10px] block">utm_campaign:</span>
                    <span className="text-zinc-900 font-semibold">{detailOrder.marketingAttribution?.utmCampaign || '—'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[10px] block">utm_content:</span>
                    <span className="text-zinc-900 font-semibold">{detailOrder.marketingAttribution?.utmContent || '—'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[10px] block">utm_term:</span>
                    <span className="text-zinc-900 font-semibold">{detailOrder.marketingAttribution?.utmTerm || '—'}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 text-[10px] block">Capture Method:</span>
                    <span className="text-zinc-900 font-semibold uppercase">{detailOrder.marketingAttribution?.captureMethod || 'direct'}</span>
                  </div>
                </div>

                {/* Click IDs */}
                {(detailOrder.marketingAttribution?.fbclid || detailOrder.marketingAttribution?.gclid) && (
                  <div className="pt-2 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[10px]">
                    {detailOrder.marketingAttribution.fbclid && (
                      <div className="truncate">
                        <span className="text-blue-600 font-semibold">fbclid:</span>{' '}
                        <span className="text-zinc-800">{detailOrder.marketingAttribution.fbclid}</span>
                      </div>
                    )}
                    {detailOrder.marketingAttribution.gclid && (
                      <div className="truncate">
                        <span className="text-emerald-600 font-semibold">gclid:</span>{' '}
                        <span className="text-zinc-800">{detailOrder.marketingAttribution.gclid}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Landing page & Referrer */}
                <div className="pt-2 border-t border-zinc-200 flex flex-col gap-1 text-[10px] text-zinc-600">
                  <div className="flex items-start gap-1.5">
                    <span className="font-semibold text-zinc-500 shrink-0">Landing Page:</span>
                    <span className="font-mono text-zinc-800 break-all">{detailOrder.marketingAttribution?.landingPage || '/'}</span>
                  </div>
                  {detailOrder.marketingAttribution?.referrer && (
                    <div className="flex items-start gap-1.5">
                      <span className="font-semibold text-zinc-500 shrink-0">Referrer Domain:</span>
                      <span className="font-mono text-zinc-800 break-all">{detailOrder.marketingAttribution.referrer}</span>
                    </div>
                  )}
                  {detailOrder.marketingAttribution?.capturedAt && (
                    <div className="text-zinc-400 mt-0.5">
                      Captured at: {detailOrder.marketingAttribution.capturedAt} (Confidence: {detailOrder.marketingAttribution.confidence || 'high'})
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Audit Log / Status History Timeline */}
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 flex items-center gap-2">
                <History className="w-4 h-4 text-zinc-500" />
                <span>Status Audit Trail & History</span>
              </h3>

              {(!detailOrder.statusHistory || cleanStatusHistory(detailOrder.statusHistory).length === 0) ? (
                <p className="text-xs text-zinc-500 italic">No transition history recorded for this order yet.</p>
              ) : (
                <div className="space-y-2">
                  {cleanStatusHistory(detailOrder.statusHistory).map((entry, idx) => (
                    <div key={idx} className="flex items-start gap-3 text-xs p-2.5 rounded-xl bg-white border border-zinc-200 shadow-2xs">
                      <div className="w-2 h-2 rounded-full bg-[#748C48] mt-1.5 shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-zinc-900 capitalize">
                            {STATUS_LABELS[entry.status] || entry.status}
                          </span>
                          <span className="text-[10px] text-zinc-400 font-mono">{entry.timestamp}</span>
                        </div>
                        {entry.note && (
                          <p className="text-zinc-600 text-[11px] mt-0.5">{entry.note}</p>
                        )}
                        <p className="text-[10px] text-zinc-400 mt-0.5">By: {entry.updatedBy || 'System'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
