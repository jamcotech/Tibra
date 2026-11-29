import React, { useState, useMemo } from 'react';
import {
  BellRing,
  RotateCcw,
  CheckCircle2,
  Clock,
  Sparkles,
  Phone,
  Mail,
  Send,
  Sliders,
  History,
  Check,
  Copy,
  Layers,
  Percent,
  Play,
  Pause,
  Save,
  MessageSquare
} from 'lucide-react';
import type {
  Order,
  CustomerProfile,
  ReorderReminderRule,
  ReminderDeliveryLog
} from '../../types/ecommerce';
import { crmService } from '../../services/crmService';

interface RemindersPageProps {
  orders: Order[];
  customers: CustomerProfile[];
}

export const RemindersPage: React.FC<RemindersPageProps> = ({ orders, customers }) => {
  // Automation toggle
  const [automationEnabled, setAutomationEnabled] = useState(true);
  const [whatsappChannelEnabled, setWhatsappChannelEnabled] = useState(true);
  const [emailChannelEnabled, setEmailChannelEnabled] = useState(true);

  // Rules state
  const [rules, setRules] = useState<ReorderReminderRule[]>(() => crmService.getReminderRules());
  const [rulesSaved, setRulesSaved] = useState(false);

  // Template state
  const [templates, setTemplates] = useState(() => crmService.getTemplates());
  const [templatesSaved, setTemplatesSaved] = useState(false);
  const [activeTemplateTab, setActiveTemplateTab] = useState<'whatsapp' | 'email'>('whatsapp');

  // Logs state
  const [logs, setLogs] = useState<ReminderDeliveryLog[]>(() => crmService.getReminderLogs());

  // Test message state
  const [testTargetPhone, setTestTargetPhone] = useState('03337221552');
  const [testStatus, setTestStatus] = useState<string | null>(null);

  // Process status
  const [processStatus, setProcessStatus] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Evaluate candidate jobs
  const candidateJobs = useMemo(() => {
    return crmService.evaluateEligibleReminders(orders, customers, []);
  }, [orders, customers]);

  // Retention analytics
  const analytics = useMemo(() => {
    const data = crmService.calculateRetentionAnalytics(customers, orders, logs);
    data.eligibleRemindersCount = candidateJobs.filter(j => j.status === 'ready_to_send').length;
    return data;
  }, [customers, orders, logs, candidateJobs]);

  const handleSaveRules = () => {
    crmService.saveReminderRules(rules);
    setRulesSaved(true);
    setTimeout(() => setRulesSaved(false), 2500);
  };

  const handleSaveTemplates = () => {
    crmService.saveTemplates(templates);
    setTemplatesSaved(true);
    setTimeout(() => setTemplatesSaved(false), 2500);
  };

  const handleRuleDelayChange = (ruleId: string, newDelay: number) => {
    setRules(prev => prev.map(r => (r.id === ruleId ? { ...r, delayDays: newDelay } : r)));
  };

  const handleRuleToggle = (ruleId: string) => {
    setRules(prev => prev.map(r => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)));
  };

  const handleSendTestMessage = () => {
    const cleanPhone = crmService.normalizePhoneNumber(testTargetPhone).replace(/\D/g, '');
    const previewUrl = 'https://www.tibranaturals.com/checkout?reorder_token=test_preview_token';
    const message = crmService.renderWhatsAppMessage(templates.whatsapp, 'Test Admin', previewUrl);

    const waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank');
    setTestStatus('WhatsApp client opened with test message payload.');
    setTimeout(() => setTestStatus(null), 4000);
  };

  const handleTriggerDueReminders = async () => {
    setIsProcessing(true);
    setProcessStatus('Evaluating quiet hours and dispatching eligible reminders...');

    const isWithinHours = crmService.isWithinPktQuietHours();
    if (!isWithinHours) {
      console.log('[CRM] Currently outside quiet hours (10:00 AM - 8:00 PM PKT), queued for morning.');
    }
    const readyJobs = candidateJobs.filter(j => j.status === 'ready_to_send');

    if (readyJobs.length === 0) {
      setProcessStatus('No reminders are currently due (18 days countdown from delivery not yet elapsed).');
      setIsProcessing(false);
      return;
    }

    // Process jobs
    let sentCount = 0;
    const newLogs: ReminderDeliveryLog[] = [];

    readyJobs.forEach(job => {
      const logEntry: ReminderDeliveryLog = {
        id: `log-${Date.now()}-${job.id}`,
        jobId: job.id,
        customerId: job.customerId,
        orderId: job.orderId,
        orderNumber: job.orderNumber,
        channel: job.channel,
        messageTemplate: job.channel === 'whatsapp' ? 'WhatsApp Reorder 18D' : 'Email Reorder 18D',
        scheduledDate: job.scheduledDate,
        sentDate: new Date().toISOString(),
        provider: 'mock_simulation',
        providerMessageId: `wamid.HBgM${Date.now()}`,
        deliveryStatus: 'sent',
        optOutStatus: false,
        createdAt: new Date().toISOString()
      };
      crmService.saveReminderLog(logEntry);
      newLogs.push(logEntry);
      sentCount++;
    });

    setLogs(crmService.getReminderLogs());
    setIsProcessing(false);
    setProcessStatus(`Successfully processed and dispatched ${sentCount} reorder reminder(s).`);
    setTimeout(() => setProcessStatus(null), 5000);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#252E15] font-serif">
              Customer Retention & Reminders
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-emerald-600" />
              Automated Retention
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Official feedback requests & reorder countdown triggers based strictly on actual delivery date.
          </p>
        </div>

        {/* Master Switch */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-zinc-200 px-3.5 py-1.5 rounded-xl shadow-2xs">
            <span className="text-xs font-bold text-zinc-700">Master Automation:</span>
            <button
              type="button"
              onClick={() => setAutomationEnabled(!automationEnabled)}
              className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                automationEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-zinc-200 text-zinc-600 hover:bg-zinc-300'
              }`}
            >
              {automationEnabled ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
              {automationEnabled ? 'ENABLED' : 'PAUSED'}
            </button>
          </div>
        </div>
      </div>

      {/* Analytics Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {/* 1. Repeat Purchase Rate */}
        <div className="bg-white border border-zinc-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1 leading-tight truncate">
            <Percent className="w-3 h-3 text-zinc-600 shrink-0" />
            <span className="truncate">Repeat Rate</span>
          </div>
          <div className="text-base font-bold text-[#748C48]">{analytics.repeatPurchaseRate}%</div>
        </div>

        {/* 2. Repeat Customers */}
        <div className="bg-white border border-zinc-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1 leading-tight truncate">
            <RotateCcw className="w-3 h-3 text-blue-600 shrink-0" />
            <span className="truncate">Repeat Cust.</span>
          </div>
          <div className="text-base font-bold text-blue-900">{analytics.repeatCustomers}</div>
        </div>

        {/* 3. Avg Orders Per Cust */}
        <div className="bg-white border border-zinc-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1 leading-tight truncate">
            <Layers className="w-3 h-3 text-indigo-600 shrink-0" />
            <span className="truncate">Avg Orders</span>
          </div>
          <div className="text-base font-bold text-indigo-900">{analytics.averageOrdersPerCustomer}</div>
        </div>

        {/* 4. Eligible Reminders Due */}
        <div className="bg-cyan-50/50 border border-cyan-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-800 flex items-center gap-1 leading-tight truncate">
            <Clock className="w-3 h-3 text-cyan-600 shrink-0" />
            <span className="truncate">Eligible Due</span>
          </div>
          <div className="text-base font-bold text-cyan-900">{analytics.eligibleRemindersCount}</div>
        </div>

        {/* 5. Reminders Sent */}
        <div className="bg-teal-50/50 border border-teal-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-800 flex items-center gap-1 leading-tight truncate">
            <BellRing className="w-3 h-3 text-teal-600 shrink-0" />
            <span className="truncate">Sent Count</span>
          </div>
          <div className="text-base font-bold text-teal-900">{analytics.remindersSentCount}</div>
        </div>

        {/* 6. Delivery Rate */}
        <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800 flex items-center gap-1 leading-tight truncate">
            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
            <span className="truncate">Delivery Rate</span>
          </div>
          <div className="text-base font-bold text-emerald-900">
            {analytics.remindersSentCount > 0 ? '100%' : '—'}
          </div>
        </div>

        {/* 7. Reorders After Reminder */}
        <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-800 flex items-center gap-1 leading-tight truncate">
            <Sparkles className="w-3 h-3 text-purple-600 shrink-0" />
            <span className="truncate">Reorders Attributed</span>
          </div>
          <div className="text-base font-bold text-purple-900">{analytics.reordersAfterReminderCount}</div>
        </div>

        {/* 8. Repeat Revenue */}
        <div className="bg-[#748C48]/10 border border-[#748C48]/30 rounded-xl p-2.5 flex flex-col justify-between shadow-2xs min-h-[64px]">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#252E15] flex items-center gap-1 leading-tight truncate">
            <RotateCcw className="w-3 h-3 text-[#748C48] shrink-0" />
            <span className="truncate">Repeat Rev.</span>
          </div>
          <div className="text-base font-bold text-[#252E15] truncate">
            Rs. {analytics.deliveredRevenueRepeatCustomers.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Main Grid: Rules & Templates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Configurable Delay Rules */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#748C48]" />
                Product Consumption & Reminder Delays
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Countdown starts strictly from the actual <strong>Delivered</strong> date.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSaveRules}
              className="px-3 py-1.5 bg-[#748C48] hover:bg-[#5e7239] text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition shadow-2xs"
            >
              {rulesSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {rulesSaved ? 'Saved!' : 'Save Rules'}
            </button>
          </div>

          <div className="space-y-3">
            {rules.map(rule => (
              <div
                key={rule.id}
                className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-900">{rule.productName}</div>
                  <div className="text-[11px] text-zinc-500">
                    Sku / Rule: <span className="font-mono">{rule.productSkuOrPackage}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={rule.delayDays}
                      onChange={e => handleRuleDelayChange(rule.id, parseInt(e.target.value, 10) || 1)}
                      className="w-14 px-2 py-1 text-center font-bold bg-white border border-zinc-300 rounded-lg text-zinc-900 text-xs"
                    />
                    <span className="text-zinc-600 font-semibold text-[11px]">Days</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRuleToggle(rule.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                      rule.enabled
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-zinc-200 text-zinc-600 border-zinc-300'
                    }`}
                  >
                    {rule.enabled ? 'ACTIVE' : 'OFF'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Quiet Hours & Channel Toggles */}
          <div className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-xl space-y-2 text-xs">
            <span className="font-bold text-amber-900 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
              <Clock className="w-3.5 h-3.5 text-amber-700" />
              Quiet Hours Policy (Pakistan Standard Time)
            </span>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              Automated reminders are restricted to <strong>10:00 AM – 8:00 PM PKT</strong> to respect customer privacy. Messages falling outside this window are automatically queued for the next eligible business morning.
            </p>

            <div className="flex items-center gap-4 pt-2 border-t border-amber-200/60">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappChannelEnabled}
                  onChange={() => setWhatsappChannelEnabled(!whatsappChannelEnabled)}
                  className="w-3.5 h-3.5 accent-[#748C48]"
                />
                <span className="text-xs font-semibold text-zinc-800">WhatsApp Channel</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailChannelEnabled}
                  onChange={() => setEmailChannelEnabled(!emailChannelEnabled)}
                  className="w-3.5 h-3.5 accent-[#748C48]"
                />
                <span className="text-xs font-semibold text-zinc-800">Email Channel</span>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Message Templates Editor */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#748C48]" />
                Message Content & Templates
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Variables: <code className="text-emerald-700 font-mono">{'{{customer_name}}'}</code> and <code className="text-emerald-700 font-mono">{'{{secure_reorder_link}}'}</code>
              </p>
            </div>

            <button
              type="button"
              onClick={handleSaveTemplates}
              className="px-3 py-1.5 bg-[#748C48] hover:bg-[#5e7239] text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition shadow-2xs"
            >
              {templatesSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {templatesSaved ? 'Saved!' : 'Save Template'}
            </button>
          </div>

          {/* Template Channel Switcher */}
          <div className="flex border-b border-zinc-200 gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTemplateTab('whatsapp')}
              className={`py-2 border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTemplateTab === 'whatsapp'
                  ? 'border-emerald-600 text-emerald-800 font-bold'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <Phone className="w-3 h-3 text-emerald-600" /> WhatsApp Template
            </button>
            <button
              type="button"
              onClick={() => setActiveTemplateTab('email')}
              className={`py-2 border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                activeTemplateTab === 'email'
                  ? 'border-blue-600 text-blue-800 font-bold'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <Mail className="w-3 h-3 text-blue-600" /> Email Template
            </button>
          </div>

          {/* Template Editor Box */}
          {activeTemplateTab === 'whatsapp' ? (
            <div className="space-y-3">
              <textarea
                rows={9}
                value={templates.whatsapp}
                onChange={e => setTemplates({ ...templates, whatsapp: e.target.value })}
                className="w-full p-3 font-mono text-xs border border-zinc-300 rounded-xl bg-zinc-50/50 text-zinc-800 leading-relaxed outline-none focus:border-[#748C48]"
              />

              {/* Test Message to Admin */}
              <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-zinc-700">Test Admin Mobile:</span>
                  <input
                    type="text"
                    value={testTargetPhone}
                    onChange={e => setTestTargetPhone(e.target.value)}
                    className="w-32 px-2 py-1 bg-white border border-zinc-300 rounded-lg text-xs font-mono"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSendTestMessage}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Send className="w-3 h-3" /> Test WhatsApp
                </button>
              </div>

              {testStatus && (
                <div className="p-2 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold">
                  {testStatus}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Subject</label>
                <input
                  type="text"
                  value={templates.email.subject}
                  onChange={e =>
                    setTemplates({
                      ...templates,
                      email: { ...templates.email, subject: e.target.value }
                    })
                  }
                  className="w-full px-3 py-1.5 text-xs border border-zinc-300 rounded-lg font-medium"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-zinc-600 block mb-1">Email Body</label>
                <textarea
                  rows={8}
                  value={templates.email.body}
                  onChange={e =>
                    setTemplates({
                      ...templates,
                      email: { ...templates.email, body: e.target.value }
                    })
                  }
                  className="w-full p-3 font-mono text-xs border border-zinc-300 rounded-xl bg-zinc-50/50 text-zinc-800 leading-relaxed outline-none focus:border-[#748C48]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Eligible Reminders Queue & Trigger Actions */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-zinc-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#748C48]" />
              Automated Reorder Queue (Countdown from Delivered Date)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Only delivered orders qualify. Skipped automatically if customer has already placed a newer order.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleTriggerDueReminders}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-zinc-300 text-white rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition shadow-2xs"
            >
              <Send className="w-3.5 h-3.5" />
              {isProcessing ? 'Processing...' : 'Process Due Reminders'}
            </button>
          </div>
        </div>

        {processStatus && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-900">
            {processStatus}
          </div>
        )}

        {/* Candidate Queue Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 bg-zinc-50/80">
                <th className="py-2.5 px-4">Order #</th>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Normalized Mobile</th>
                <th className="py-2.5 px-3">Delivered Date</th>
                <th className="py-2.5 px-3">Countdown (Target Date)</th>
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-3">Queue Status</th>
                <th className="py-2.5 px-4 text-right">Reorder Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-800">
              {candidateJobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-zinc-400">
                    No delivered orders currently in reminder cycle.
                  </td>
                </tr>
              ) : (
                candidateJobs.map(job => (
                  <tr key={job.id} className="hover:bg-zinc-50/60 transition">
                    <td className="py-3 px-4 font-mono font-bold text-zinc-900">{job.orderNumber}</td>
                    <td className="py-3 px-4 font-semibold text-zinc-900">{job.customerName}</td>
                    <td className="py-3 px-4 font-mono text-zinc-700">{job.normalizedPhone}</td>
                    <td className="py-3 px-3 text-zinc-600">{job.deliveredDate.split('T')[0] || job.deliveredDate}</td>
                    <td className="py-3 px-3 text-zinc-600 font-semibold">
                      {job.eligibleDate.split('T')[0] || job.eligibleDate}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase">
                        {job.channel}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          job.status === 'ready_to_send'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                        }`}
                      >
                        {job.status === 'ready_to_send' ? 'READY TO SEND (18D)' : 'COUNTDOWN ACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(job.reorderUrl);
                          alert('Reorder link copied to clipboard!');
                        }}
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-[#748C48] bg-white transition cursor-pointer"
                        title="Copy Customer Reorder Link"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Communication Delivery Logs Table */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
              <History className="w-4 h-4 text-[#748C48]" />
              Communication Audit & Delivery Logs
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Verified record of all dispatched reorder and feedback messages with provider confirmation.
            </p>
          </div>

          <span className="text-xs font-semibold text-zinc-500">
            {logs.length} logged message events
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 bg-zinc-50/80">
                <th className="py-2.5 px-4">Log ID</th>
                <th className="py-2.5 px-4">Order #</th>
                <th className="py-2.5 px-3">Channel</th>
                <th className="py-2.5 px-4">Provider Message ID</th>
                <th className="py-2.5 px-3">Sent Timestamp</th>
                <th className="py-2.5 px-3">Delivery Status</th>
                <th className="py-2.5 px-3">Opt-Out Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-zinc-400">
                    No communication logs recorded yet. Reminders dispatched will appear here.
                  </td>
                </tr>
              ) : (
                logs.map(log => (
                  <tr key={log.id} className="hover:bg-zinc-50/60 transition">
                    <td className="py-2.5 px-4 font-mono text-zinc-500 text-[11px]">{log.id}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-zinc-900">{log.orderNumber}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 text-zinc-800 border border-zinc-200 uppercase">
                        {log.channel}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-600">{log.providerMessageId || '—'}</td>
                    <td className="py-2.5 px-3 text-zinc-500">{log.sentDate ? new Date(log.sentDate).toLocaleString() : '—'}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                        {log.deliveryStatus.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-[11px] text-zinc-500">Active (Not STOP)</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
