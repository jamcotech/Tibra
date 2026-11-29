import React, { useState } from 'react';
import {
  Save,
  CheckCircle,
  Truck,
  CreditCard,
  FileText,
  Lock,
  ShieldCheck,
  AlertCircle,
  Eye,
  EyeOff,
  MessageSquare
} from 'lucide-react';
import type { StoreSettings, SenderSettings } from '../../types/ecommerce';
import { storeService } from '../../services/storeService';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<StoreSettings>(() => storeService.getSettings());
  const [senderSettings, setSenderSettings] = useState<SenderSettings>(() => storeService.getSenderSettings());
  const [isSaved, setIsSaved] = useState(false);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (!currentPassword) {
      setPasswordMsg({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMsg({ type: 'error', text: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    const res = storeService.changeAdminPassword(currentPassword, newPassword);
    if (res.success) {
      setPasswordMsg({ type: 'success', text: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPasswordMsg({ type: 'error', text: res.message });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    storeService.saveSettings(settings);
    storeService.updateSenderSettings(senderSettings);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Toast Notification */}
      {isSaved && (
        <div className="fixed top-6 right-6 z-50 bg-[#252E15] border border-[#748C48] text-[#F8F9FA] px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-[#748C48]" />
          <span className="text-xs font-semibold">Store settings and PDF slip sender metadata saved successfully.</span>
        </div>
      )}

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#252E15] font-serif">
          Store Configuration & Business Profile
        </h1>
        <p className="text-sm text-zinc-500 mt-1">
          Store metadata, branded PDF dispatch slip sender credentials, and payment options.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Official Sender & PDF Slip Settings */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-sm font-bold text-[#252E15] font-serif flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#748C48]" />
            <span>Official Sender Details (Printed on PDF Dispatch Slips)</span>
          </h2>
          <p className="text-xs text-zinc-500">
            These details appear directly on all generated A5 & A4 vector dispatch slips, customer receipts, and courier manifests.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Official Business / Brand Name
              </label>
              <input
                type="text"
                value={senderSettings.businessName}
                onChange={(e) => setSenderSettings({ ...senderSettings, businessName: e.target.value })}
                required
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 font-bold outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Official Contact / Helpline Phone
              </label>
              <input
                type="text"
                value={senderSettings.officialPhone}
                onChange={(e) => setSenderSettings({ ...senderSettings, officialPhone: e.target.value })}
                required
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Sender Dispatch Warehouse Address (Karachi)
              </label>
              <textarea
                rows={2}
                value={senderSettings.senderAddress}
                onChange={(e) => setSenderSettings({ ...senderSettings, senderAddress: e.target.value })}
                required
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                WhatsApp Order Support
              </label>
              <input
                type="text"
                value={senderSettings.whatsappNumber}
                onChange={(e) => setSenderSettings({ ...senderSettings, whatsappNumber: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Official Website URL
              </label>
              <input
                type="url"
                value={senderSettings.website}
                onChange={(e) => setSenderSettings({ ...senderSettings, website: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Facebook Page URL
              </label>
              <input
                type="text"
                value={senderSettings.facebookUrl}
                onChange={(e) => setSenderSettings({ ...senderSettings, facebookUrl: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Instagram Profile URL
              </label>
              <input
                type="text"
                value={senderSettings.instagramUrl}
                onChange={(e) => setSenderSettings({ ...senderSettings, instagramUrl: e.target.value })}
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Shipping & Delivery Profiles */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-sm font-bold text-[#252E15] font-serif flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#748C48]" />
            <span>Store Delivery Thresholds</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Standard Shipping Fee (PKR)
              </label>
              <input
                type="number"
                value={settings.standardShippingFee}
                onChange={(e) => setSettings({ ...settings, standardShippingFee: Number(e.target.value) })}
                min={0}
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
              <span className="text-[10px] text-zinc-500 mt-1 block">
                Default courier fee for a single bottle (Rs. 200).
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Free Delivery Threshold (PKR)
              </label>
              <input
                type="number"
                value={settings.freeDeliveryThreshold}
                onChange={(e) => setSettings({ ...settings, freeDeliveryThreshold: Number(e.target.value) })}
                min={0}
                className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl px-3 py-2 text-zinc-900 outline-none"
              />
              <span className="text-[10px] text-zinc-500 mt-1 block">
                Orders equal to or above this amount (e.g. Rs. 2,600 combo) qualify for Free Delivery.
              </span>
            </div>
          </div>
        </div>

        {/* Payment Methods */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <h2 className="text-sm font-bold text-[#252E15] font-serif flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#748C48]" />
            <span>Payment Options</span>
          </h2>

          <div className="space-y-3 text-xs">
            <label className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 border border-zinc-200 cursor-pointer hover:bg-zinc-100 transition">
              <input
                type="checkbox"
                checked={settings.codEnabled}
                onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#748C48] rounded"
              />
              <div>
                <span className="font-semibold text-zinc-900 block">Cash on Delivery (COD)</span>
                <span className="text-zinc-500 text-[11px]">
                  Allow customers to pay cash directly to the courier rider upon doorstep delivery.
                </span>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 border border-zinc-200 cursor-pointer hover:bg-zinc-100 transition">
              <input
                type="checkbox"
                checked={settings.bankTransferEnabled}
                onChange={(e) => setSettings({ ...settings, bankTransferEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#748C48] rounded"
              />
              <div>
                <span className="font-semibold text-zinc-900 block">Direct Bank Transfer / Raast</span>
                <span className="text-zinc-500 text-[11px]">
                  Display IBAN & account details for advance bank transfer or Raast instant payments.
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Official WhatsApp Cloud API & Template Status */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#252E15] font-serif flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>Official WhatsApp Interactive Order Confirmation Integration</span>
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              WhatsApp Cloud API Ready
            </span>
          </div>

          <p className="text-xs text-zinc-500">
            Real-time Meta WhatsApp Cloud API order confirmation dispatch with interactive YES / NO Quick Reply buttons and instant webhook feedback.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 block">Template Name & Category</span>
              <div className="font-mono font-bold text-zinc-900">tibra_order_confirmation (UTILITY)</div>
              <p className="text-[11px] text-zinc-600">
                Official pre-configured template category for order verification without marketing surcharges.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 block">Webhook Verification Endpoint</span>
              <div className="font-mono text-[11px] text-zinc-800 break-all">/api/webhooks/whatsapp</div>
              <p className="text-[11px] text-zinc-600">
                Subscribed to <code className="bg-zinc-200 px-1 rounded">messages</code> and <code className="bg-zinc-200 px-1 rounded">message_deliveries</code>.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 block">Customer Quick Reply Buttons</span>
              <div className="space-y-1 font-semibold">
                <div className="text-emerald-700">Button 1: YES — CONFIRM ORDER</div>
                <div className="text-red-700">Button 2: NO — CANCEL ORDER</div>
              </div>
              <p className="text-[10px] text-zinc-500">
                Signed cryptographic payload prevents button forgery and guarantees order matching.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 block">Response Timeout Guard</span>
              <div className="font-bold text-zinc-900">12 Hours (Editable)</div>
              <p className="text-[11px] text-zinc-600">
                Orders with no customer reply after 12 hours remain safely in Pending with a "No Response" tag.
              </p>
            </div>
          </div>
        </div>

        {/* Admin Access & Security (Change Password) */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#252E15] font-serif flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#748C48]" />
              <span>Admin Access & Security (Change Password)</span>
            </h2>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Security Credentials</span>
          </div>
          <p className="text-xs text-zinc-500">
            Update your administrative login password. Ensure your new password is at least 6 characters long.
          </p>

          {passwordMsg && (
            <div className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
              passwordMsg.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}>
              {passwordMsg.type === 'success' ? (
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPass ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl pl-3 pr-10 py-2 text-zinc-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass(!showCurrentPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition cursor-pointer p-1"
                  tabIndex={-1}
                  title={showCurrentPass ? "Hide password" : "Show password"}
                >
                  {showCurrentPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password (min. 6 chars)"
                  className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl pl-3 pr-10 py-2 text-zinc-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition cursor-pointer p-1"
                  tabIndex={-1}
                  title={showNewPass ? "Hide password" : "Show password"}
                >
                  {showNewPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full bg-zinc-50 border border-zinc-300 focus:bg-white focus:border-[#748C48] rounded-xl pl-3 pr-10 py-2 text-zinc-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 transition cursor-pointer p-1"
                  tabIndex={-1}
                  title={showConfirmPass ? "Hide password" : "Show password"}
                >
                  {showConfirmPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handlePasswordChange}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#252E15] hover:bg-[#34401E] text-white transition flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C5E18A]" />
              <span>Update Password</span>
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl text-xs font-bold bg-[#748C48] hover:bg-[#5F7339] text-white transition flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Store & PDF Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
};
