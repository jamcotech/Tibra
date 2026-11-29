import React, { useState, useMemo, useRef, useEffect } from 'react';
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
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import type { Order, OrderStatus } from '../../types/ecommerce';
import { storeService, canTransitionStatus, cleanStatusHistory } from '../../services/storeService';
import { crmService } from '../../services/crmService';
import {
  downloadBulkOrderSlipsPDF,
  printOrderSlip,
  printBulkOrderSlips
} from '../../services/pdfSlipService';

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
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | 'month' | 'custom'>('all');
  const [customFromDate, setCustomFromDate] = useState<string>('');
  const [customToDate, setCustomToDate] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Synchronized Horizontal Scrollbar State & Refs
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const proxyScrollRef = useRef<HTMLDivElement>(null);
  const isSyncingScrollRef = useRef(false);
  const [tableScrollWidth, setTableScrollWidth] = useState(0);
  const [hasHorizontalOverflow, setHasHorizontalOverflow] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Modal State
  const [detailOrder, setDetailOrder] = useState<Order | null>(selectedOrderForModal || null);
  const [editingStatus, setEditingStatus] = useState<OrderStatus>('pending');
  const [editingCourier, setEditingCourier] = useState('');
  const [editingTracking, setEditingTracking] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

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
  useEffect(() => {
    if (selectedOrderForModal) {
      openModal(selectedOrderForModal);
    }
  }, [selectedOrderForModal]);

  const openModal = (order: Order) => {
    setDetailOrder(order);
    setEditingStatus(order.status);
    setEditingCourier(order.deliveryCourier || '');
    setEditingTracking(order.trackingNumber || '');
    setAdminNotes(order.adminNotes || '');
    setStatusNote('');
    setIsEditingCustomer(false);
    setEditCustomerName(order.customerName);
    setEditCustomerPhone(order.customerPhone);
    setEditAlternatePhone(order.alternatePhone || '');
    setEditShippingAddress(order.shippingAddress);
    setEditCity(order.city);
    setEditNotes(order.notes || '');
    setActionMessage(null);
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

  const handleDeleteOrder = (orderId: string) => {
    if (window.confirm('Are you sure you want to permanently delete this order record?')) {
      storeService.deleteOrder(orderId);
      closeModal();
      onRefresh();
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
    return orders.filter((order) => {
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
  }, [orders, activeStatusTab, paymentFilter, sourceFilter, dateFilter, customFromDate, customToDate, searchQuery, sortOrder]);

  // Measure table width & overflow on mount, window resize, orders filter change
  useEffect(() => {
    const tableEl = tableScrollRef.current;
    if (!tableEl) return;

    const updateDimensions = () => {
      const sw = tableEl.scrollWidth;
      const cw = tableEl.clientWidth;
      setTableScrollWidth(sw);
      setHasHorizontalOverflow(sw > cw + 4);

      const maxScroll = sw - cw;
      if (maxScroll > 0) {
        setScrollProgress(Math.min(100, Math.max(0, Math.round((tableEl.scrollLeft / maxScroll) * 100))));
      } else {
        setScrollProgress(0);
      }
    };

    // Initial measure
    updateDimensions();

    const resizeObserver = new ResizeObserver(() => {
      updateDimensions();
    });
    resizeObserver.observe(tableEl);

    window.addEventListener('resize', updateDimensions);

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateDimensions);
    };
  }, [filteredOrders, orders]);

  // Synchronize: Table -> Bottom Proxy
  const handleTableScroll = () => {
    if (isSyncingScrollRef.current) return;
    const tableEl = tableScrollRef.current;
    const proxyEl = proxyScrollRef.current;
    if (!tableEl || !proxyEl) return;

    isSyncingScrollRef.current = true;
    proxyEl.scrollLeft = tableEl.scrollLeft;

    const maxScroll = tableEl.scrollWidth - tableEl.clientWidth;
    if (maxScroll > 0) {
      setScrollProgress(Math.min(100, Math.max(0, Math.round((tableEl.scrollLeft / maxScroll) * 100))));
    }

    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  // Synchronize: Bottom Proxy -> Table
  const handleProxyScroll = () => {
    if (isSyncingScrollRef.current) return;
    const tableEl = tableScrollRef.current;
    const proxyEl = proxyScrollRef.current;
    if (!tableEl || !proxyEl) return;

    isSyncingScrollRef.current = true;
    tableEl.scrollLeft = proxyEl.scrollLeft;

    const maxScroll = tableEl.scrollWidth - tableEl.clientWidth;
    if (maxScroll > 0) {
      setScrollProgress(Math.min(100, Math.max(0, Math.round((proxyEl.scrollLeft / maxScroll) * 100))));
    }

    requestAnimationFrame(() => {
      isSyncingScrollRef.current = false;
    });
  };

  const scrollTableBy = (delta: number) => {
    const tableEl = tableScrollRef.current;
    if (!tableEl) return;
    tableEl.scrollBy({ left: delta, behavior: 'smooth' });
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

        <div className="flex items-center gap-2">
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

      {/* Orders Table Container */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-sm flex flex-col relative">
        {/* Table Viewport with vertical & horizontal scrolling */}
        <div
          ref={tableScrollRef}
          onScroll={handleTableScroll}
          className="overflow-x-auto overflow-y-auto max-h-[620px] focus:outline-none custom-horizontal-scrollbar"
        >
          <table className="w-full text-left border-collapse min-w-[1150px]">
            <thead className="sticky top-0 z-10 bg-zinc-50/95 backdrop-blur-xs shadow-2xs">
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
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
                            onClick={() => handlePrintSlip(order)}
                            title="Print Order Slip"
                            className="p-2 rounded-xl bg-zinc-100 hover:bg-[#748C48] text-zinc-700 hover:text-white transition cursor-pointer shadow-2xs"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => openModal(order)}
                            className="px-3 py-1.5 rounded-xl bg-[#748C48] hover:bg-[#5F7339] text-white text-xs font-semibold transition cursor-pointer shadow-2xs"
                          >
                            Manage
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

        {/* Dedicated Always-Visible Sticky Horizontal Scrollbar */}
        {hasHorizontalOverflow && (
          <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur-xs border-t border-zinc-200 px-4 py-2 flex items-center gap-3 shadow-md select-none">
            <button
              type="button"
              onClick={() => scrollTableBy(-250)}
              className="p-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 transition shadow-2xs cursor-pointer shrink-0"
              title="Scroll Left"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div
              ref={proxyScrollRef}
              onScroll={handleProxyScroll}
              className="flex-1 overflow-x-auto h-3.5 custom-horizontal-scrollbar cursor-pointer"
              title="Drag left/right to scroll order columns"
            >
              <div style={{ width: `${tableScrollWidth}px`, height: '1px' }} />
            </div>

            <button
              type="button"
              onClick={() => scrollTableBy(250)}
              className="p-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-600 transition shadow-2xs cursor-pointer shrink-0"
              title="Scroll Right"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-semibold text-zinc-500 font-mono shrink-0 bg-zinc-50 px-2 py-0.5 rounded border border-zinc-200">
              <span className="w-1.5 h-1.5 rounded-full bg-[#748C48]"></span>
              <span>{scrollProgress}% scrolled</span>
            </div>
          </div>
        )}
      </div>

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
                  <div className="flex justify-between text-zinc-900 font-bold text-sm pt-2 border-t border-zinc-200 mt-1">
                    <span>Final COD Collection</span>
                    <span className="text-[#252E15] text-base">Rs. {detailOrder.total.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Status Transition, Courier & Dispatch Assignment */}
            <div className="space-y-4 p-5 rounded-2xl bg-zinc-50 border border-zinc-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#252E15] flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#748C48]" />
                <span>Order Status & Courier Dispatch Controls</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Update Status
                  </label>
                  <select
                    value={editingStatus}
                    onChange={(e) => setEditingStatus(e.target.value as OrderStatus)}
                    className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
                  >
                    {ALL_STATUSES.map((status) => {
                      const isValid = canTransitionStatus(detailOrder.status, status);
                      return (
                        <option key={status} value={status}>
                          {STATUS_LABELS[status]} {!isValid && status !== detailOrder.status ? '(Guarded)' : ''}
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

              <div className="pt-2 flex items-center justify-between border-t border-zinc-200">
                <button
                  type="button"
                  onClick={() => handleDeleteOrder(detailOrder.id)}
                  className="text-xs text-red-600 hover:text-red-700 font-medium cursor-pointer"
                >
                  Delete Record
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
