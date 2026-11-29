import React, { useState, useMemo } from 'react';
import {
  Search,
  Users,
  UserCheck,
  UserPlus,
  Crown,
  BellRing,
  RotateCcw,
  Banknote,
  Clock,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  Send,
  CheckCircle2,
  AlertTriangle,
  History,
  ShieldCheck,
  Eye,
  Edit,
  X,
  Share2,
  Copy,
  Check
} from 'lucide-react';
import type { CustomerProfile, Order, CustomerBadgeType, ReminderDeliveryLog } from '../../types/ecommerce';
import { crmService } from '../../services/crmService';

interface CustomersPageProps {
  customers: CustomerProfile[];
  orders?: Order[];
  onOpenOrderModal?: (order: Order) => void;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({
  customers,
  orders = [],
  onOpenOrderModal: _onOpenOrderModal
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [badgeFilter, setBadgeFilter] = useState<string>('all');
  const [reminderFilter, setReminderFilter] = useState<string>('all');

  // Modal state
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);
  const [activeModalTab, setActiveModalTab] = useState<'profile' | 'history' | 'preferences' | 'reminder'>('profile');
  const [copiedLink, setCopiedLink] = useState(false);
  const [manualSendStatus, setManualSendStatus] = useState<string | null>(null);

  // Edit customer state
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState({
    name: '',
    email: '',
    city: '',
    shippingAddress: '',
    notes: ''
  });

  // Local reminder logs
  const [reminderLogs, setReminderLogs] = useState<ReminderDeliveryLog[]>(() => crmService.getReminderLogs());

  // Aggregate or re-aggregate if orders exist
  const liveCustomers: CustomerProfile[] = useMemo(() => {
    if (orders.length > 0) {
      return crmService.aggregateCustomers(orders, customers);
    }
    return customers;
  }, [orders, customers]);

  // Compute 9 summary metrics
  const metrics = useMemo(() => {
    const totalCustomers = liveCustomers.length;
    const firstTimeCustomers = liveCustomers.filter(c => c.successfulDeliveredCount === 1).length;
    const repeatCustomers = liveCustomers.filter(c => c.successfulDeliveredCount > 1).length;
    const customersWith3Plus = liveCustomers.filter(c => c.successfulDeliveredCount >= 3).length;
    const vipOrHighValue = liveCustomers.filter(
      c => c.badges.includes('VIP Customer') || c.badges.includes('High-Value Customer')
    ).length;

    // Evaluate eligible reminders
    const eligibleJobs = crmService.evaluateEligibleReminders(orders, liveCustomers);
    const eligibleRemindersCount = eligibleJobs.filter(j => j.status === 'ready_to_send').length;

    // Sent reminders count from logs
    const sentCount = reminderLogs.filter(l => l.deliveryStatus === 'sent' || l.deliveryStatus === 'delivered').length;

    // Successful repeat purchases = sum of delivered repeat orders across all repeat customers
    const successfulRepeatPurchases = liveCustomers.reduce(
      (sum, c) => sum + Math.max(0, c.successfulDeliveredCount - 1),
      0
    );

    // Total delivered revenue
    const totalDeliveredRevenue = liveCustomers.reduce((sum, c) => sum + c.totalDeliveredRevenue, 0);

    return {
      totalCustomers,
      firstTimeCustomers,
      repeatCustomers,
      customersWith3Plus,
      vipOrHighValue,
      eligibleRemindersCount,
      sentCount,
      successfulRepeatPurchases,
      totalDeliveredRevenue
    };
  }, [liveCustomers, orders, reminderLogs]);

  // Filter customers
  const filteredCustomers = useMemo(() => {
    return liveCustomers.filter(c => {
      // Search
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.primaryPhone.toLowerCase().includes(q) ||
        c.normalizedPhone.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        c.city.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      // Badge Filter
      if (badgeFilter !== 'all') {
        if (!c.badges.includes(badgeFilter as CustomerBadgeType)) return false;
      }

      // Reminder Filter
      if (reminderFilter === 'eligible') {
        const isEligible = c.nextEligibleReorderDate && new Date(c.nextEligibleReorderDate).getTime() <= Date.now();
        if (!isEligible) return false;
      } else if (reminderFilter === 'sent') {
        const hasSent = reminderLogs.some(l => l.customerId === c.id);
        if (!hasSent) return false;
      }

      return true;
    });
  }, [liveCustomers, searchQuery, badgeFilter, reminderFilter, reminderLogs]);

  // Customer orders for modal
  const customerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders
      .filter(o => crmService.phonesMatch(o.customerPhone, selectedCustomer.primaryPhone))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [selectedCustomer, orders]);

  const handleOpenCustomer = (customer: CustomerProfile, tab: 'profile' | 'history' | 'preferences' | 'reminder' = 'profile') => {
    setSelectedCustomer(customer);
    setActiveModalTab(tab);
    setEditFormData({
      name: customer.name,
      email: customer.email || '',
      city: customer.city,
      shippingAddress: customer.shippingAddress,
      notes: customer.notes || ''
    });
    setIsEditing(false);
    setManualSendStatus(null);
  };

  const handleTogglePreference = (key: keyof CustomerProfile['communicationPreferences']) => {
    if (!selectedCustomer) return;
    const updatedCustomer = {
      ...selectedCustomer,
      communicationPreferences: {
        ...selectedCustomer.communicationPreferences,
        [key]: !selectedCustomer.communicationPreferences[key]
      }
    };
    setSelectedCustomer(updatedCustomer);
  };

  const handleCopyReorderLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleSendManualReminder = (channel: 'whatsapp' | 'email') => {
    if (!selectedCustomer) return;
    const template = crmService.getTemplates();
    const latestOrder = customerOrders[0];
    const reorderLink = latestOrder
      ? crmService.generateReorderUrl(latestOrder, selectedCustomer.id)
      : 'https://www.tibranaturals.com/checkout';

    const renderedMsg = crmService.renderWhatsAppMessage(template.whatsapp, selectedCustomer.name, reorderLink);

    if (channel === 'whatsapp') {
      const cleanPhone = selectedCustomer.normalizedPhone.replace(/\D/g, '');
      const waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(renderedMsg)}`;
      window.open(waUrl, '_blank');
      setManualSendStatus('WhatsApp client opened with pre-filled message template!');
    } else {
      setManualSendStatus('Transactional Email reminder queued via provider interface.');
    }

    // Record manual reminder log
    const newLog: ReminderDeliveryLog = {
      id: `log-${Date.now()}`,
      jobId: `job-manual-${Date.now()}`,
      customerId: selectedCustomer.id,
      orderId: latestOrder?.id || 'manual',
      orderNumber: latestOrder?.orderNumber || 'TN-MANUAL',
      channel,
      messageTemplate: channel === 'whatsapp' ? 'WhatsApp Reorder 18D' : 'Email Reorder 18D',
      scheduledDate: new Date().toISOString(),
      sentDate: new Date().toISOString(),
      provider: 'mock_simulation',
      providerMessageId: `msg-${Date.now()}`,
      deliveryStatus: 'sent',
      optOutStatus: false,
      createdAt: new Date().toISOString()
    };
    crmService.saveReminderLog(newLog);
    setReminderLogs(crmService.getReminderLogs());
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#252E15] font-serif">
              Customers & CRM Management
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#748C48]/15 text-[#252E15] border border-[#748C48]/30">
              Retention & LTV
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Centralized customer profiles, repeat purchase tracking, Pakistani phone normalization (+92), and automated reorder triggers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-1.5 rounded-xl bg-white border border-zinc-200 shadow-2xs text-right">
            <span className="text-[10px] text-zinc-400 uppercase tracking-wider block font-semibold">Total Delivered LTV</span>
            <span className="text-sm font-bold text-[#748C48]">
              Rs. {metrics.totalDeliveredRevenue.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* 9 Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
        {/* 1. Total Customers */}
        <div className="bg-white border border-zinc-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1 leading-tight truncate">
            <Users className="w-3 h-3 text-zinc-600 shrink-0" />
            <span className="truncate">Total Cust.</span>
          </div>
          <div className="text-lg font-bold text-zinc-900">{metrics.totalCustomers}</div>
        </div>

        {/* 2. First-Time Customers */}
        <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800 flex items-center gap-1 leading-tight truncate">
            <UserPlus className="w-3 h-3 text-amber-600 shrink-0" />
            <span className="truncate">First-Time</span>
          </div>
          <div className="text-lg font-bold text-amber-900">{metrics.firstTimeCustomers}</div>
        </div>

        {/* 3. Repeat Customers */}
        <div className="bg-blue-50/50 border border-blue-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-800 flex items-center gap-1 leading-tight truncate">
            <UserCheck className="w-3 h-3 text-blue-600 shrink-0" />
            <span className="truncate">Repeat Cust.</span>
          </div>
          <div className="text-lg font-bold text-blue-900">{metrics.repeatCustomers}</div>
        </div>

        {/* 4. Customers with 3+ Delivered Orders */}
        <div className="bg-indigo-50/50 border border-indigo-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-800 flex items-center gap-1 leading-tight truncate">
            <Crown className="w-3 h-3 text-indigo-600 shrink-0" />
            <span className="truncate">3+ Delivered</span>
          </div>
          <div className="text-lg font-bold text-indigo-900">{metrics.customersWith3Plus}</div>
        </div>

        {/* 5. VIP / High-Value Customers */}
        <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-800 flex items-center gap-1 leading-tight truncate">
            <Sparkles className="w-3 h-3 text-purple-600 shrink-0" />
            <span className="truncate">VIP / High-Val</span>
          </div>
          <div className="text-lg font-bold text-purple-900">{metrics.vipOrHighValue}</div>
        </div>

        {/* 6. Customers Eligible for Reminder */}
        <div className="bg-cyan-50/50 border border-cyan-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-800 flex items-center gap-1 leading-tight truncate">
            <Clock className="w-3 h-3 text-cyan-600 shrink-0" />
            <span className="truncate">Eligible Rem.</span>
          </div>
          <div className="text-lg font-bold text-cyan-900">{metrics.eligibleRemindersCount}</div>
        </div>

        {/* 7. Reminder Messages Sent */}
        <div className="bg-teal-50/50 border border-teal-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-800 flex items-center gap-1 leading-tight truncate">
            <BellRing className="w-3 h-3 text-teal-600 shrink-0" />
            <span className="truncate">Reminders Sent</span>
          </div>
          <div className="text-lg font-bold text-teal-900">{metrics.sentCount}</div>
        </div>

        {/* 8. Successful Repeat Purchases */}
        <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1 leading-tight truncate">
            <RotateCcw className="w-3 h-3 text-emerald-600 shrink-0" />
            <span className="truncate">Repeat Orders</span>
          </div>
          <div className="text-lg font-bold text-emerald-900">{metrics.successfulRepeatPurchases}</div>
        </div>

        {/* 9. Total Delivered Revenue */}
        <div className="bg-[#748C48]/10 border border-[#748C48]/30 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#252E15] flex items-center gap-1 leading-tight truncate">
            <Banknote className="w-3 h-3 text-[#748C48] shrink-0" />
            <span className="truncate">Delivered LTV</span>
          </div>
          <div className="text-base font-bold text-[#252E15] truncate">
            Rs. {(metrics.totalDeliveredRevenue / 1000).toFixed(1)}k
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name, phone (+92...), email, city..."
            className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl pl-10 pr-4 py-2 text-xs text-zinc-900 placeholder-zinc-400 outline-none transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {/* Customer Badge Filter */}
          <div className="flex items-center gap-1.5 text-xs text-zinc-600">
            <span className="font-semibold text-zinc-500 text-[11px] uppercase tracking-wider">Badge:</span>
            <select
              value={badgeFilter}
              onChange={e => setBadgeFilter(e.target.value)}
              className="bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
            >
              <option value="all">All Badges</option>
              <option value="New Customer">New Customer</option>
              <option value="Returning Customer">Returning Customer</option>
              <option value="VIP Customer">VIP Customer</option>
              <option value="High-Value Customer">High-Value Customer</option>
              <option value="Inactive Customer">Inactive Customer</option>
            </select>
          </div>

          {/* Reminder Filter */}
          <div className="flex items-center gap-1.5 text-xs text-zinc-600">
            <span className="font-semibold text-zinc-500 text-[11px] uppercase tracking-wider">Reminder:</span>
            <select
              value={reminderFilter}
              onChange={e => setReminderFilter(e.target.value)}
              className="bg-zinc-50 border border-zinc-300 rounded-xl px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#748C48]"
            >
              <option value="all">All</option>
              <option value="eligible">Eligible for Reorder</option>
              <option value="sent">Reminder Sent</option>
            </select>
          </div>
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 bg-zinc-50/80">
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Normalized Mobile</th>
                <th className="py-3.5 px-3">City</th>
                <th className="py-3.5 px-3">Total / Deliv</th>
                <th className="py-3.5 px-3">Lifetime Value</th>
                <th className="py-3.5 px-3">Last Product</th>
                <th className="py-3.5 px-3">Type / Badges</th>
                <th className="py-3.5 px-3">Reminder Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-800">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-zinc-500">
                    No customers found matching your search or filters.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map(cust => {
                  const seq = crmService.getPurchaseSequence(orders.filter(o => crmService.phonesMatch(o.customerPhone, cust.primaryPhone)));
                  const isEligible = cust.nextEligibleReorderDate && new Date(cust.nextEligibleReorderDate).getTime() <= Date.now();
                  const hasSentReminder = reminderLogs.some(l => l.customerId === cust.id);

                  return (
                    <tr key={cust.id} className="hover:bg-[#FAF8F5] transition">
                      {/* Name & Duplicate Alert */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#748C48] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                            {cust.name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-900 flex items-center gap-1.5">
                              <span className="truncate">{cust.name}</span>
                              {cust.duplicateReviewFlag && (
                                <span
                                  title="Multiple names share this phone. Flagged for admin review."
                                  className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[9px] font-bold rounded-sm border border-amber-300 flex items-center gap-0.5"
                                >
                                  <AlertTriangle className="w-2.5 h-2.5" /> Duplicate?
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">{cust.email || 'No email registered'}</div>
                          </div>
                        </div>
                      </td>

                      {/* Normalized Mobile */}
                      <td className="py-3 px-4 font-mono">
                        <div className="text-zinc-900 font-semibold">{cust.normalizedPhone || cust.primaryPhone}</div>
                        {cust.primaryPhone !== cust.normalizedPhone && (
                          <div className="text-[10px] text-zinc-400">Orig: {cust.primaryPhone}</div>
                        )}
                      </td>

                      {/* City */}
                      <td className="py-3 px-3 text-zinc-700">
                        {cust.city || '—'}
                      </td>

                      {/* Orders: Total / Delivered */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-zinc-900">{cust.totalOrdersCount}</span>
                          <span className="text-zinc-400 text-[11px]">total</span>
                          <span className="text-zinc-300">/</span>
                          <span className="font-bold text-emerald-700">{cust.successfulDeliveredCount}</span>
                          <span className="text-emerald-600 text-[10px]">deliv</span>
                        </div>
                        <div className="text-[10px] text-zinc-400 font-medium">
                          {seq.sequenceLabel}
                        </div>
                      </td>

                      {/* Lifetime Value */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#252E15]">
                          Rs. {cust.totalDeliveredRevenue.toLocaleString()}
                        </div>
                        {cust.successfulDeliveredCount > 0 && (
                          <div className="text-[10px] text-zinc-400">
                            AOV: Rs. {cust.averageOrderValue.toLocaleString()}
                          </div>
                        )}
                      </td>

                      {/* Last Product */}
                      <td className="py-3 px-3 text-zinc-600 max-w-[150px] truncate" title={cust.lastPurchasedProduct}>
                        {cust.lastPurchasedProduct || 'Pain Relief Oil 30ml'}
                      </td>

                      {/* Badges */}
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[140px]">
                          {cust.badges.map(b => {
                            let badgeStyle = 'bg-zinc-100 text-zinc-700 border-zinc-200';
                            if (b === 'VIP Customer') badgeStyle = 'bg-purple-100 text-purple-800 border-purple-300';
                            else if (b === 'High-Value Customer') badgeStyle = 'bg-emerald-100 text-emerald-800 border-emerald-300';
                            else if (b === 'Returning Customer') badgeStyle = 'bg-blue-100 text-blue-800 border-blue-300';
                            else if (b === 'Inactive Customer') badgeStyle = 'bg-zinc-100 text-zinc-600 border-zinc-300 line-through';
                            else if (b === 'New Customer') badgeStyle = 'bg-amber-100 text-amber-800 border-amber-300';

                            return (
                              <span
                                key={b}
                                className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${badgeStyle}`}
                              >
                                {b}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      {/* Reminder Status */}
                      <td className="py-3 px-3">
                        {hasSentReminder ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-300 flex items-center gap-1 w-fit">
                            <CheckCircle2 className="w-2.5 h-2.5 text-teal-600" /> Sent
                          </span>
                        ) : isEligible ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-300 flex items-center gap-1 w-fit">
                            <Clock className="w-2.5 h-2.5 text-cyan-600" /> Due (18d)
                          </span>
                        ) : (
                          <span className="text-[11px] text-zinc-400">
                            {cust.successfulDeliveredCount > 0 ? 'Scheduled' : 'Pending First Deliv'}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenCustomer(cust, 'profile')}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-[#748C48] hover:border-[#748C48] bg-white transition cursor-pointer"
                            title="View Customer Profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenCustomer(cust, 'history')}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-blue-600 hover:border-blue-400 bg-white transition cursor-pointer"
                            title="View Order History & Timeline"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenCustomer(cust, 'reminder')}
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-emerald-600 hover:border-emerald-400 bg-white transition cursor-pointer"
                            title="Send Manual Reorder Reminder"
                          >
                            <Send className="w-3.5 h-3.5" />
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
      </div>

      {/* CUSTOMER DETAIL MODAL */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full border border-zinc-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#748C48] text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  {selectedCustomer.name.charAt(0)}
                </div>
                <div>
                  <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
                    {selectedCustomer.name}
                    <span className="text-xs font-normal text-zinc-500 font-mono">
                      ({selectedCustomer.normalizedPhone})
                    </span>
                  </h2>
                  <div className="flex items-center gap-2 mt-0.5">
                    {selectedCustomer.badges.map(b => (
                      <span key={b} className="text-[10px] font-semibold px-2 py-0.2 rounded-full bg-[#748C48]/10 text-[#252E15]">
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-xl hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-zinc-200 px-5 gap-4 text-xs font-semibold bg-white">
              <button
                type="button"
                onClick={() => setActiveModalTab('profile')}
                className={`py-3 border-b-2 transition cursor-pointer ${
                  activeModalTab === 'profile'
                    ? 'border-[#748C48] text-[#748C48]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Profile & Overview
              </button>
              <button
                type="button"
                onClick={() => setActiveModalTab('history')}
                className={`py-3 border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                  activeModalTab === 'history'
                    ? 'border-[#748C48] text-[#748C48]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Order History Timeline ({customerOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveModalTab('preferences')}
                className={`py-3 border-b-2 transition cursor-pointer ${
                  activeModalTab === 'preferences'
                    ? 'border-[#748C48] text-[#748C48]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Consent & Preferences
              </button>
              <button
                type="button"
                onClick={() => setActiveModalTab('reminder')}
                className={`py-3 border-b-2 transition cursor-pointer text-emerald-700 flex items-center gap-1 ${
                  activeModalTab === 'reminder'
                    ? 'border-emerald-600 font-bold'
                    : 'border-transparent hover:text-emerald-900'
                }`}
              >
                <Send className="w-3 h-3" /> Reorder Reminder
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* TAB 1: Profile & Overview */}
              {activeModalTab === 'profile' && (
                <div className="space-y-4">
                  {/* Financial & Purchase Sequence Card */}
                  <div className="bg-zinc-50 rounded-xl p-4 border border-zinc-200">
                    <span className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider block mb-2">
                      Purchase Sequence & Lifetime Performance
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Sequence Status:</span>
                        <span className="font-bold text-zinc-900">
                          {crmService.getPurchaseSequence(customerOrders).sequenceLabel}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Successful Delivered:</span>
                        <span className="font-bold text-emerald-700">
                          {selectedCustomer.successfulDeliveredCount} Orders
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Delivered Revenue:</span>
                        <span className="font-bold text-[#252E15]">
                          Rs. {selectedCustomer.totalDeliveredRevenue.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-zinc-500 block text-[11px]">Average Order Value:</span>
                        <span className="font-bold text-zinc-900">
                          Rs. {selectedCustomer.averageOrderValue.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Customer Information */}
                  <div className="bg-white rounded-xl border border-zinc-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-800 uppercase tracking-wider">
                        Customer Contact & Address
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsEditing(!isEditing)}
                        className="text-xs text-[#748C48] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Edit className="w-3 h-3" /> {isEditing ? 'Cancel Edit' : 'Edit Customer'}
                      </button>
                    </div>

                    {!isEditing ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="flex items-start gap-2">
                          <Phone className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold block text-zinc-900">{selectedCustomer.primaryPhone}</span>
                            <span className="text-[10px] text-zinc-500 font-mono">
                              Normalized: {selectedCustomer.normalizedPhone}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold block text-zinc-900">
                              {selectedCustomer.email || 'No Email Registered'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 sm:col-span-2">
                          <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold block text-zinc-900">
                              {selectedCustomer.shippingAddress || 'No Address Recorded'}
                            </span>
                            <span className="text-[11px] text-zinc-500">City: {selectedCustomer.city}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Full Name</label>
                            <input
                              type="text"
                              value={editFormData.name}
                              onChange={e => setEditFormData({ ...editFormData, name: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Email</label>
                            <input
                              type="email"
                              value={editFormData.email}
                              onChange={e => setEditFormData({ ...editFormData, email: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">City</label>
                            <input
                              type="text"
                              value={editFormData.city}
                              onChange={e => setEditFormData({ ...editFormData, city: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Address</label>
                            <input
                              type="text"
                              value={editFormData.shippingAddress}
                              onChange={e => setEditFormData({ ...editFormData, shippingAddress: e.target.value })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 text-xs"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setIsEditing(false)}
                            className="px-3 py-1.5 rounded-lg border border-zinc-300 text-zinc-600 text-xs font-semibold hover:bg-zinc-100"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCustomer({
                                ...selectedCustomer,
                                name: editFormData.name,
                                email: editFormData.email,
                                city: editFormData.city,
                                shippingAddress: editFormData.shippingAddress
                              });
                              setIsEditing(false);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#748C48] text-white text-xs font-semibold hover:bg-[#5e7239]"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: Order History Timeline */}
              {activeModalTab === 'history' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span>Showing complete chronological timeline of purchases:</span>
                    <span className="font-semibold text-zinc-800">{customerOrders.length} orders recorded</span>
                  </div>

                  {customerOrders.length === 0 ? (
                    <div className="p-8 text-center text-zinc-400 text-xs">No orders found for this customer.</div>
                  ) : (
                    <div className="space-y-3">
                      {customerOrders.map(order => {
                        const seqInfo = crmService.getPurchaseSequence(customerOrders, order.id);
                        const isDelivered = crmService.isDelivered(order);
                        const isCancelled = order.status === 'cancelled';
                        const isReturned = order.status === 'returned' || order.status === 'returned_to_sender';

                        let statusColor = 'bg-zinc-100 text-zinc-800 border-zinc-300';
                        if (isDelivered) statusColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
                        else if (isCancelled) statusColor = 'bg-red-100 text-red-800 border-red-300';
                        else if (isReturned) statusColor = 'bg-rose-100 text-rose-800 border-rose-300';
                        else if (order.status === 'dispatched') statusColor = 'bg-teal-100 text-teal-800 border-teal-300';

                        return (
                          <div
                            key={order.id}
                            className="p-3.5 rounded-xl border border-zinc-200 bg-white hover:border-[#748C48]/50 transition shadow-2xs space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-zinc-900">{order.orderNumber}</span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusColor}`}>
                                  {order.status.toUpperCase()}
                                </span>
                                <span className="text-[10px] text-zinc-400 font-mono">
                                  {order.date}
                                </span>
                              </div>

                              <div className="text-right">
                                <span className="text-xs font-bold text-[#252E15]">Rs. {order.total.toLocaleString()}</span>
                                <span className="text-[10px] text-zinc-400 block">{order.paymentMethod}</span>
                              </div>
                            </div>

                            {/* Purchase sequence tag for this order */}
                            <div className="text-[11px] bg-zinc-50 px-2.5 py-1 rounded-lg text-zinc-600 flex items-center justify-between">
                              <span>
                                Purchase Sequence: <strong className="text-zinc-900">{seqInfo.sequenceLabel}</strong>
                              </span>
                              {!isDelivered && (
                                <span className="text-[10px] text-amber-700 italic">
                                  {seqInfo.potentialLabel}
                                </span>
                              )}
                            </div>

                            {/* Items */}
                            <div className="text-xs text-zinc-700 space-y-1">
                              {order.items.map((it, idx) => (
                                <div key={idx} className="flex justify-between text-[11px]">
                                  <span>{it.quantity}x {it.productName}</span>
                                  <span className="font-semibold">Rs. {(it.price * it.quantity).toLocaleString()}</span>
                                </div>
                              ))}
                            </div>

                            {/* Marketing Attribution if available */}
                            {order.marketingAttribution && (
                              <div className="pt-1.5 border-t border-zinc-100 flex items-center gap-2 text-[10px] text-zinc-500">
                                <Share2 className="w-3 h-3 text-[#748C48]" />
                                <span>
                                  Source: <strong>{order.marketingAttribution.sourceSubgroup || order.marketingAttribution.sourceGroup || 'Marketing'}</strong>
                                </span>
                                {order.marketingAttribution.utmCampaign && (
                                  <span>| Campaign: {order.marketingAttribution.utmCampaign}</span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Consent & Communication Preferences */}
              {activeModalTab === 'preferences' && (
                <div className="space-y-4">
                  <div className="bg-zinc-50 rounded-xl p-4 border border-zinc-200 space-y-3">
                    <span className="text-xs font-bold text-zinc-800 uppercase tracking-wider block">
                      Customer Communication Consent & Toggles
                    </span>

                    <div className="space-y-2.5">
                      <label className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-zinc-200 cursor-pointer">
                        <div>
                          <span className="text-xs font-semibold text-zinc-900 block">WhatsApp Reorder Reminders</span>
                          <span className="text-[11px] text-zinc-500">Allow post-purchase 18-day reminders via official WhatsApp</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={selectedCustomer.communicationPreferences.whatsappReminders}
                          onChange={() => handleTogglePreference('whatsappReminders')}
                          className="w-4 h-4 accent-[#748C48]"
                        />
                      </label>

                      <label className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-zinc-200 cursor-pointer">
                        <div>
                          <span className="text-xs font-semibold text-zinc-900 block">Email Reorder Reminders</span>
                          <span className="text-[11px] text-zinc-500">Send transactional reminder & feedback requests via email</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={selectedCustomer.communicationPreferences.emailReminders}
                          onChange={() => handleTogglePreference('emailReminders')}
                          className="w-4 h-4 accent-[#748C48]"
                        />
                      </label>

                      <label className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-zinc-200 cursor-pointer">
                        <div>
                          <span className="text-xs font-semibold text-zinc-900 block">Product Experience Feedback</span>
                          <span className="text-[11px] text-zinc-500">Prompt for genuine experience feedback after bottle consumption</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={selectedCustomer.communicationPreferences.productFeedback}
                          onChange={() => handleTogglePreference('productFeedback')}
                          className="w-4 h-4 accent-[#748C48]"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Consent Audit Trail */}
                  <div className="bg-white rounded-xl p-4 border border-zinc-200 space-y-2">
                    <span className="text-xs font-bold text-zinc-800 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Consent Audit Log
                    </span>
                    <div className="text-xs text-zinc-600 space-y-1.5">
                      <div className="p-2 bg-zinc-50 rounded-lg flex justify-between text-[11px]">
                        <span>Opt-in Source: <strong>Checkout Privacy Checkbox</strong></span>
                        <span className="text-zinc-400">Timestamp: {selectedCustomer.firstOrderDate || 'Initial Purchase'}</span>
                      </div>
                      <div className="p-2 bg-zinc-50 rounded-lg flex justify-between text-[11px]">
                        <span>Opt-out Status: <strong>{selectedCustomer.communicationPreferences.optedOutAt ? 'Opted Out (STOP)' : 'Active / Subscribed'}</strong></span>
                        <span className="text-zinc-400">Purpose: Reorder & Feedback Reminders</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: Manual Reorder Reminder Send */}
              {activeModalTab === 'reminder' && (
                <div className="space-y-4">
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-emerald-600" />
                        Send Official Product Feedback & Reorder Reminder
                      </span>
                      <span className="text-[10px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full font-semibold">
                        Authorized Reorder Link
                      </span>
                    </div>

                    <p className="text-xs text-emerald-800 leading-relaxed">
                      This will generate an official expiring reorder link prefilled with current live product prices and delivery fees. Customer must review and confirm checkout.
                    </p>

                    {/* Pre-rendered message preview */}
                    <div className="bg-white border border-emerald-200 rounded-xl p-3.5 font-sans text-xs text-zinc-800 space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
                        Message Preview (WhatsApp Template):
                      </span>
                      <div className="whitespace-pre-wrap leading-relaxed text-zinc-700 bg-zinc-50 p-3 rounded-lg border border-zinc-100 font-mono text-[11px]">
                        {crmService.renderWhatsAppMessage(
                          crmService.getTemplates().whatsapp,
                          selectedCustomer.name,
                          customerOrders[0]
                            ? crmService.generateReorderUrl(customerOrders[0], selectedCustomer.id)
                            : 'https://www.tibranaturals.com/checkout'
                        )}
                      </div>
                    </div>

                    {/* Direct Reorder Link Box */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={
                          customerOrders[0]
                            ? crmService.generateReorderUrl(customerOrders[0], selectedCustomer.id)
                            : 'https://www.tibranaturals.com/checkout'
                        }
                        className="flex-1 bg-white border border-zinc-300 rounded-lg px-3 py-1.5 text-xs text-zinc-700 outline-none select-all font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyReorderLink(
                            customerOrders[0]
                              ? crmService.generateReorderUrl(customerOrders[0], selectedCustomer.id)
                              : 'https://www.tibranaturals.com/checkout'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedLink ? 'Copied!' : 'Copy Link'}
                      </button>
                    </div>

                    {manualSendStatus && (
                      <div className="p-2.5 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold">
                        {manualSendStatus}
                      </div>
                    )}

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => handleSendManualReminder('whatsapp')}
                        className="flex-1 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Send via WhatsApp
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendManualReminder('email')}
                        className="flex-1 py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Send via Email
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
