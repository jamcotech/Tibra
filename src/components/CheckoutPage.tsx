import React, { useState, useEffect } from 'react';
import { ArrowLeft, ShieldCheck, CheckCircle2, Lock, Truck, CreditCard, Gift, Minus, Plus, RefreshCw, MessageCircle, AlertCircle, Landmark, Smartphone, Upload, Copy, Check, Image as ImageIcon, X } from 'lucide-react';
import { useShop } from '../context/ShopContext';
import { storeService, calculateItemPrice, calculateCartTotal } from '../services/storeService';
import analyticsService from '../services/analyticsService';
import metaPixelService from '../services/metaPixelService';
import { crmService } from '../services/crmService';
import { SeoHead } from './SeoHead';

export const CheckoutPage: React.FC = () => {
  const { cart, cartSubtotal, cartDiscount, clearCart, setCurrentView, setLastCreatedOrder, updateQuantity, removeFromCart, addToCart } = useShop();

  const [reorderCustomerName, setReorderCustomerName] = useState<string | null>(null);
  const [activeReorderToken, setActiveReorderToken] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

    // Handle ?reorder_token= parameter
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get('reorder_token');
      if (token) {
        const payload = crmService.parseReorderToken(token);
        if (payload) {
          setActiveReorderToken(token);
          if (payload.customerName) setReorderCustomerName(payload.customerName);
          setFormData(prev => ({
            ...prev,
            name: payload.customerName || prev.name,
            phone: payload.phone || prev.phone,
            address: payload.address || prev.address,
            city: payload.city || prev.city
          }));

          // If cart is empty, add product with current live price
          if (cart.length === 0) {
            const allProducts = storeService.getProducts();
            const targetProduct = allProducts.find(p => p.id === payload.productSku) || allProducts[0];
            if (targetProduct) {
              addToCart(targetProduct, 1);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Could not inspect reorder token:', e);
    }
  }, []);

  const [idempotencyKey] = useState<string>(() => 'idem_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36));

  const [formData, setFormData] = useState(() => {
    let prefillName = '';
    let prefillPhone = '';
    let prefillAddress = '';
    let prefillCity = '';
    let prefillNotes = '';
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('tibra_checkout_prefill');
        if (stored) {
          const parsed = JSON.parse(stored);
          prefillName = parsed.name || '';
          prefillPhone = parsed.phone || '';
          prefillAddress = parsed.address || '';
          prefillCity = parsed.city || '';
          prefillNotes = parsed.notes || '';
          localStorage.removeItem('tibra_checkout_prefill');
        }
      } catch {
        // ignore
      }
    }
    return {
      name: prefillName,
      phone: prefillPhone,
      email: '',
      address: prefillAddress,
      city: prefillCity || '',
      paymentMethod: 'COD' as 'COD' | 'Direct Transfer',
      notes: prefillNotes,
      selfReportedSource: ''
    };
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [retryAttempts, setRetryAttempts] = useState(0);
  const [whatsappConsent, setWhatsappConsent] = useState(true);

  // Direct Transfer state (Easypaisa / Faysal Bank + Full 10% / Half 5% Discount + Auto-WebP Screenshot)
  const [paymentChannel, setPaymentChannel] = useState<'Easypaisa' | 'Faysal Bank'>('Easypaisa');
  const [paymentPlan, setPaymentPlan] = useState<'full' | 'half'>('full');
  const [paymentScreenshot, setPaymentScreenshot] = useState<string>('');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [isConvertingWebp, setIsConvertingWebp] = useState<boolean>(false);
  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);

  const convertFileToWebP = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxWidth = 1000;
          let width = img.width;
          let height = img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(objectUrl);
            return reject(new Error('Canvas context unavailable'));
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webpDataUrl = canvas.toDataURL('image/webp', 0.82);
          URL.revokeObjectURL(objectUrl);
          if (!webpDataUrl.startsWith('data:image/webp')) {
            return reject(new Error('Browser does not support WebP encoding'));
          }
          resolve(webpDataUrl);
        } catch (err) {
          URL.revokeObjectURL(objectUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not read uploaded image file'));
      };
      img.src = objectUrl;
    });
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitError(null);
    setIsConvertingWebp(true);
    try {
      const webpUrl = await convertFileToWebP(file);
      setPaymentScreenshot(webpUrl);
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not process screenshot. Please upload a valid PNG, JPG, or WebP image.');
    } finally {
      setIsConvertingWebp(false);
    }
  };

  const handleCopyAccountNumber = (num: string) => {
    navigator.clipboard.writeText(num);
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2000);
  };

  const cartSummary = calculateCartTotal(cart);
  const shippingFee = cartSummary.shippingFee;
  const preDiscountTotal = cartSummary.grandTotal;
  const discountRate = formData.paymentMethod === 'Direct Transfer'
    ? (paymentPlan === 'half' ? 0.05 : 0.10)
    : 0;
  const directTransferDiscount = Math.round(preDiscountTotal * discountRate);
  const total = Math.max(0, preDiscountTotal - directTransferDiscount);
  const amountToTransferNow = formData.paymentMethod === 'Direct Transfer'
    ? (paymentPlan === 'half' ? Math.round(total / 2) : total)
    : 0;
  const remainingCodAmount = formData.paymentMethod === 'Direct Transfer' && paymentPlan === 'half'
    ? Math.max(0, total - amountToTransferNow)
    : 0;

  // Preview numbers for both plans
  const fullPlanDiscount = Math.round(preDiscountTotal * 0.10);
  const fullPlanTotal = Math.max(0, preDiscountTotal - fullPlanDiscount);
  const halfPlanDiscount = Math.round(preDiscountTotal * 0.05);
  const halfPlanTotal = Math.max(0, preDiscountTotal - halfPlanDiscount);
  const halfPlanAdvance = Math.round(halfPlanTotal / 2);
  const halfPlanRemaining = Math.max(0, halfPlanTotal - halfPlanAdvance);

  useEffect(() => {
    if (cart.length > 0) {
      const checkoutItems = cart.map(i => {
        const calc = calculateItemPrice(i.product, i.quantity);
        return {
          id: i.product.id,
          name: i.product.name,
          price: calc.unitPrice,
          quantity: i.quantity,
        };
      });
      analyticsService.trackBeginCheckout(
        checkoutItems.map(i => ({
          item_id: i.id,
          item_name: i.name,
          price: i.price,
          quantity: i.quantity,
        })),
        cartSubtotal
      );
      metaPixelService.trackInitiateCheckout(
        checkoutItems,
        cartSubtotal
      );
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    if (submitError) setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    if (formData.paymentMethod === 'Direct Transfer' && !paymentScreenshot && !paymentReference.trim()) {
      setSubmitError('Please upload your Easypaisa / Faysal Bank payment screenshot (or enter Transaction ID) to confirm Direct Transfer.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await storeService.createOrderConfirmed({
        customerName: formData.name,
        customerPhone: formData.phone,
        customerEmail: formData.email,
        shippingAddress: formData.address,
        city: formData.city,
        paymentMethod: formData.paymentMethod,
        paymentChannel: formData.paymentMethod === 'Direct Transfer' ? paymentChannel : undefined,
        paymentPlan: formData.paymentMethod === 'Direct Transfer' ? paymentPlan : undefined,
        paymentScreenshot: formData.paymentMethod === 'Direct Transfer' ? (paymentScreenshot || undefined) : undefined,
        paymentReference: formData.paymentMethod === 'Direct Transfer' ? (paymentReference.trim() || undefined) : undefined,
        paymentStatus: 'pending',
        items: cart.map(item => {
          const calc = calculateItemPrice(item.product, item.quantity);
          return {
            productId: item.product.id,
            productName: item.product.name,
            quantity: item.quantity,
            price: Math.round(calc.total / item.quantity),
            image: item.product.image
          };
        }),
        subtotal: cartSubtotal,
        shippingFee,
        discount: directTransferDiscount,
        total,
        status: 'pending',
        notes: formData.notes,
        selfReportedSource: formData.selfReportedSource.trim() || undefined,
        reorderTokenUsed: activeReorderToken || undefined,
        idempotencyKey,
        whatsappConsent,
        whatsappConsentTimestamp: new Date().toISOString(),
        whatsappConsentWording: 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
        whatsappConfirmationStatus: whatsappConsent ? 'pending_confirmation' : 'not_sent',
        marketingConsent: metaPixelService.getMarketingConsentState(),
        eventSourceUrl: typeof window !== 'undefined' ? window.location.href : undefined
      });

      if (!res.success || !res.order) {
        setSubmitError(res.error || 'Server could not record order. Please tap Retry.');
        setRetryAttempts(c => c + 1);
        return;
      }

      const order = res.order;
      setLastCreatedOrder(order);
      clearCart();

      const purchaseEventId = `purchase_${order.orderNumber}`;

      analyticsService.trackPurchase(
        order.orderNumber,
        order.subtotal,
        order.items.map(i => ({
          item_id: i.productId,
          item_name: i.productName,
          price: i.price,
          quantity: i.quantity,
        })),
        order.shippingFee
      );

      metaPixelService.trackPurchase(
        order.orderNumber,
        order.items.map(i => ({
          id: i.productId,
          name: i.productName,
          price: i.price,
          quantity: i.quantity,
        })),
        order.total,
        purchaseEventId
      );

      // Dynamic import canvas-confetti on successful checkout to keep initial bundle ultra-light
      try {
        const confetti = (await import('canvas-confetti')).default;
        confetti({
          particleCount: 90,
          spread: 70,
          origin: { y: 0.55 },
          colors: ['#748C48', '#D4AF37', '#252E15', '#F5E6A3'],
        });
      } catch (confettiErr) {
        console.warn('Confetti animation error:', confettiErr);
      }

      setCurrentView('order-success');
    } catch (err: any) {
      console.error(err);
      setSubmitError(err?.message || 'Could not connect to central order database. Please tap Retry.');
      setRetryAttempts(c => c + 1);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] pt-32 pb-20 text-center">
        <div className="max-w-md mx-auto p-8 bg-white rounded-3xl border border-cream-200 shadow-sm space-y-4">
          <h2 className="font-serif font-bold text-xl text-botanical-950">No items to checkout</h2>
          <p className="text-xs text-botanical-700">Please add TIBRA NATURALS Pain Relief Oil to your cart first.</p>
          <button
            onClick={() => setCurrentView('home')}
            className="px-6 py-2.5 rounded-full text-xs font-bold uppercase bg-botanical-900 text-cream-50"
          >
            Return to Store
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pt-20 sm:pt-28 pb-12 sm:pb-24">
      <SeoHead
        title="Secure Checkout | TIBRA NATURALS"
        description="Secure checkout for TIBRA NATURALS herbal wellness orders with Cash on Delivery across Pakistan."
        canonicalPath="/checkout"
        noindex={true}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Back Link */}
        <div className="mb-8">
          <button
            onClick={() => setCurrentView('cart')}
            className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-botanical-700 hover:text-botanical-950 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Shopping Cart</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-start">
          
          {/* Customer & Shipping Form — Appears 2nd on mobile (below review) and 1st on desktop */}
          <div className="lg:col-span-7 order-2 lg:order-1 bg-white rounded-3xl border border-cream-200/90 shadow-luxury p-5 sm:p-8 space-y-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-botanical-100 text-botanical-800 text-[11px] font-bold uppercase tracking-wider mb-2">
                <Lock className="w-3.5 h-3.5 text-botanical-600" />
                <span>Express Secure Checkout</span>
              </div>
              <h1 className="font-serif font-bold text-2xl text-botanical-950">
                Delivery Details
              </h1>
              <p className="text-xs text-botanical-700/80 mt-1">
                Enter your genuine delivery information to receive your order within 24-48 hours.
              </p>
            </div>

            {/* Reorder Welcome Banner */}
            {reorderCustomerName && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-900 shadow-2xs mb-3">
                <RefreshCw className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Welcome back, {reorderCustomerName}! 🌿</span>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    Your details and product have been prefilled for quick reordering at our current live official pricing. Please review and confirm your checkout below.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
              
              {/* Full Name */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="e.g. Tariq Mehmood"
                  value={formData.name}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs sm:text-sm bg-cream-50/50 outline-none transition-all placeholder:text-stone-400 shadow-2xs"
                />
              </div>

              {/* Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                    Phone / WhatsApp Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    required
                    placeholder="0300 1234567"
                    value={formData.phone}
                    onChange={handleChange}
                    className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs sm:text-sm bg-cream-50/50 outline-none transition-all placeholder:text-stone-400 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                    Email Address <span className="text-botanical-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    placeholder="tariq@gmail.com"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs sm:text-sm bg-cream-50/50 outline-none transition-all placeholder:text-stone-400 shadow-2xs"
                  />
                </div>
              </div>

              {/* Delivery Address */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                  Complete Delivery Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  name="address"
                  required
                  rows={2}
                  placeholder="House / Apartment #, Street name, Sector/Block, Landmark"
                  value={formData.address}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs sm:text-sm bg-cream-50/50 outline-none transition-all placeholder:text-stone-400 shadow-2xs"
                />
              </div>

              {/* City */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                  City <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="city"
                  required
                  placeholder="e.g. Lahore, Karachi, Rawalpindi"
                  value={formData.city}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs sm:text-sm bg-cream-50/50 outline-none transition-all placeholder:text-stone-400 shadow-2xs"
                />
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2 pt-1">
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900">
                  Select Payment Method
                </label>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-start gap-2.5 p-2.5 sm:p-3 rounded-xl border cursor-pointer transition-all ${
                      formData.paymentMethod === 'COD'
                        ? 'border-[#748C48] bg-[#748C48]/10 ring-1 ring-[#748C48]'
                        : 'border-cream-300 bg-cream-50/30 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="COD"
                      checked={formData.paymentMethod === 'COD'}
                      onChange={handleChange}
                      className="mt-0.5 text-[#748C48] focus:ring-[#748C48]"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-botanical-700" />
                        <span className="font-bold text-xs text-botanical-950">Cash On Delivery</span>
                      </div>
                      <p className="text-[10px] text-botanical-700/80 mt-0.5">
                        Pay cash directly to courier rider upon delivery.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-2.5 sm:p-3 rounded-xl border cursor-pointer transition-all relative ${
                      formData.paymentMethod === 'Direct Transfer'
                        ? 'border-[#748C48] bg-[#748C48]/10 ring-1 ring-[#748C48]'
                        : 'border-cream-300 bg-cream-50/30 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="Direct Transfer"
                      checked={formData.paymentMethod === 'Direct Transfer'}
                      onChange={handleChange}
                      className="mt-0.5 text-[#748C48] focus:ring-[#748C48]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-botanical-700 shrink-0" />
                        <span className="font-bold text-xs text-botanical-950">Direct Bank / Easypaisa</span>
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-[#748C48] text-white">
                          Up to 10% OFF
                        </span>
                      </div>
                      <p className="text-[10px] text-[#5D7336] font-semibold mt-0.5">
                        Full Amount (10% OFF) or Half Amount (5% OFF)!
                      </p>
                    </div>
                  </label>
                </div>

                {/* Direct Transfer Account & Screenshot Upload Panel */}
                {formData.paymentMethod === 'Direct Transfer' && (
                  <div className="mt-3 p-3.5 sm:p-4 rounded-2xl bg-[#748C48]/5 border border-[#748C48]/30 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#748C48]/20">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-botanical-950">
                        <CheckCircle2 className="w-4 h-4 text-[#748C48]" />
                        <span>
                          {paymentPlan === 'full'
                            ? 'Direct Transfer (Full) — 10% Discount Applied!'
                            : 'Direct Transfer (Half) — 5% Discount Applied!'}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#5D7336] bg-white px-2.5 py-0.5 rounded-full border border-[#748C48]/40">
                        Send Now: Rs. {amountToTransferNow.toLocaleString()} (Saved Rs. {directTransferDiscount.toLocaleString()})
                      </span>
                    </div>

                    {/* Step 1: Choose Transfer Plan (Full 10% OFF vs Half 5% OFF) */}
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-botanical-900">
                        1. Choose Payment Plan
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentPlan('full')}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                            paymentPlan === 'full'
                              ? 'bg-[#748C48] text-white border-[#748C48] shadow-sm'
                              : 'bg-white text-botanical-900 border-cream-300 hover:border-[#748C48]/60'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              paymentPlan === 'full' ? 'border-white bg-white' : 'border-botanical-400 bg-white'
                            }`}
                          >
                            {paymentPlan === 'full' && <span className="w-1.5 h-1.5 rounded-full bg-[#748C48]" />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">Pay Full Amount</span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                paymentPlan === 'full' ? 'bg-white text-[#5D7336]' : 'bg-[#748C48]/15 text-[#5D7336]'
                              }`}>
                                10% OFF
                              </span>
                            </div>
                            <p className={`text-[10px] mt-1 font-medium ${paymentPlan === 'full' ? 'text-white/90' : 'text-botanical-600'}`}>
                              Transfer Rs. {fullPlanTotal.toLocaleString()} now • Rs. 0 on delivery
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setPaymentPlan('half')}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                            paymentPlan === 'half'
                              ? 'bg-[#748C48] text-white border-[#748C48] shadow-sm'
                              : 'bg-white text-botanical-900 border-cream-300 hover:border-[#748C48]/60'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              paymentPlan === 'half' ? 'border-white bg-white' : 'border-botanical-400 bg-white'
                            }`}
                          >
                            {paymentPlan === 'half' && <span className="w-1.5 h-1.5 rounded-full bg-[#748C48]" />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">Send Half Amount</span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                                paymentPlan === 'half' ? 'bg-white text-[#5D7336]' : 'bg-amber-100 text-amber-800'
                              }`}>
                                5% OFF
                              </span>
                            </div>
                            <p className={`text-[10px] mt-1 font-medium ${paymentPlan === 'half' ? 'text-white/90' : 'text-botanical-600'}`}>
                              Send Rs. {halfPlanAdvance.toLocaleString()} now • Rs. {halfPlanRemaining.toLocaleString()} COD
                            </p>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Step 2: Sub-method Tabs: Easypaisa vs Faysal Bank */}
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-botanical-900">
                        2. Select Account (Easypaisa or Faysal Bank)
                      </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentChannel('Easypaisa')}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          paymentChannel === 'Easypaisa'
                            ? 'bg-[#748C48] text-white border-[#748C48] shadow-sm'
                            : 'bg-white text-botanical-900 border-cream-300 hover:border-[#748C48]/60'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            paymentChannel === 'Easypaisa' ? 'border-white bg-white' : 'border-botanical-400 bg-white'
                          }`}
                        >
                          {paymentChannel === 'Easypaisa' && <span className="w-1.5 h-1.5 rounded-full bg-[#748C48]" />}
                        </span>
                        <Smartphone className="w-4 h-4 shrink-0" />
                        <span>Easypaisa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentChannel('Faysal Bank')}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          paymentChannel === 'Faysal Bank'
                            ? 'bg-[#748C48] text-white border-[#748C48] shadow-sm'
                            : 'bg-white text-botanical-900 border-cream-300 hover:border-[#748C48]/60'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            paymentChannel === 'Faysal Bank' ? 'border-white bg-white' : 'border-botanical-400 bg-white'
                          }`}
                        >
                          {paymentChannel === 'Faysal Bank' && <span className="w-1.5 h-1.5 rounded-full bg-[#748C48]" />}
                        </span>
                        <Landmark className="w-4 h-4 shrink-0" />
                        <span>Faysal Bank</span>
                      </button>
                    </div>

                    {/* Selected Account Details Card */}
                    {paymentChannel === 'Easypaisa' ? (
                      <div className="p-3 rounded-xl bg-white border border-[#748C48]/30 flex items-center justify-between gap-3">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-[#5D7336]">
                            <Smartphone className="w-3.5 h-3.5" />
                            <span>Easypaisa Account</span>
                          </div>
                          <p className="text-botanical-700">
                            Account Title: <strong className="text-botanical-950">Muhammad Jamalullah</strong>
                          </p>
                          <p className="text-botanical-700">
                            Account Number: <strong className="font-mono text-sm text-botanical-950">03337221552</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyAccountNumber('03337221552')}
                          className="px-3 py-1.5 rounded-lg bg-[#748C48]/10 hover:bg-[#748C48]/20 text-[#5D7336] border border-[#748C48]/30 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedAccount ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-white border border-[#748C48]/30 flex items-center justify-between gap-3">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-[#5D7336]">
                            <Landmark className="w-3.5 h-3.5" />
                            <span>Faysal Bank Account</span>
                          </div>
                          <p className="text-botanical-700">
                            Account Title: <strong className="text-botanical-950">Muhammad Jamalullah</strong>
                          </p>
                          <p className="text-botanical-700">
                            Account Number: <strong className="font-mono text-sm text-botanical-950">3516390000005787</strong>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyAccountNumber('3516390000005787')}
                          className="px-3 py-1.5 rounded-lg bg-[#748C48]/10 hover:bg-[#748C48]/20 text-[#5D7336] border border-[#748C48]/30 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedAccount ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                    </div>

                    {/* Payment Screenshot Upload (Auto-Converted to WebP) */}
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold text-botanical-950">
                        Upload Payment Screenshot <span className="text-red-500">*</span>
                        <span className="text-[10px] font-normal text-botanical-600 ml-1">(PNG/JPG auto-converts to WebP)</span>
                      </label>

                      {!paymentScreenshot ? (
                        <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-[#748C48]/50 bg-white hover:bg-[#748C48]/5 transition cursor-pointer text-center">
                          <Upload className="w-5 h-5 text-[#748C48] mb-1" />
                          <span className="text-xs font-bold text-botanical-900">
                            {isConvertingWebp ? 'Converting screenshot to WebP...' : 'Tap to Upload Payment Screenshot'}
                          </span>
                          <span className="text-[10px] text-botanical-500 mt-0.5">
                            Transfer Rs. {amountToTransferNow.toLocaleString()} to {paymentChannel} and attach receipt
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleScreenshotUpload}
                            className="sr-only"
                          />
                        </label>
                      ) : (
                        <div className="p-2.5 rounded-xl bg-white border border-[#748C48]/40 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={paymentScreenshot}
                              alt="Uploaded payment receipt (WebP)"
                              className="w-14 h-14 rounded-lg object-cover border border-cream-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 text-xs font-bold text-[#5D7336]">
                                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">Receipt Attached (WebP)</span>
                              </div>
                              <p className="text-[10px] text-botanical-600">
                                Converted to optimized WebP for Admin verification
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPaymentScreenshot('')}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition cursor-pointer shrink-0"
                            title="Remove screenshot"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <input
                        type="text"
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="Optional: Transaction ID / TID (if not in screenshot)"
                        className="w-full px-3 py-1.5 rounded-lg border border-cream-300 text-xs bg-white outline-none focus:border-[#748C48]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Special Instructions */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                  Special Delivery Instructions <span className="text-botanical-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  name="notes"
                  placeholder="e.g. Call before delivery, deliver in afternoon"
                  value={formData.notes}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs bg-cream-50/50 outline-none transition-all placeholder:text-stone-400 shadow-2xs"
                />
              </div>

              {/* How did you hear about TIBRA NATURALS? (Optional Survey) */}
              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-botanical-900 mb-0.5">
                  How did you hear about TIBRA NATURALS? <span className="text-botanical-400 font-normal">(Optional)</span>
                </label>
                <select
                  name="selfReportedSource"
                  value={formData.selfReportedSource}
                  onChange={handleChange}
                  className="w-full px-3 py-1.5 sm:py-2 rounded-lg border border-cream-300 focus:border-botanical-500 focus:ring-1.5 focus:ring-botanical-200 text-xs bg-cream-50/50 outline-none transition-all text-botanical-900 shadow-2xs"
                >
                  <option value="">Please select an option (Optional)</option>
                  <option value="Instagram">Instagram</option>
                  <option value="Facebook">Facebook</option>
                  <option value="Google Search">Google Search</option>
                  <option value="Friend / Family">Friend / Family</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* WhatsApp Order Confirmation Permission / Consent */}
              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/90 shadow-2xs space-y-1.5">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={whatsappConsent}
                    onChange={(e) => setWhatsappConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-[#748C48] rounded border-emerald-300 focus:ring-[#748C48] cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-[#252E15]">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600 fill-emerald-100" />
                      <span>Instant WhatsApp Order Confirmation & Tracking</span>
                    </div>
                    <p className="text-[11px] text-zinc-600 mt-0.5 leading-snug">
                      Receive an interactive WhatsApp message with Order No., payable amount, and one-click YES / NO confirmation buttons. No promotional spam.
                    </p>
                  </div>
                </label>
              </div>

              {/* Server Failure / Retry Banner */}
              {submitError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="flex-1 text-xs">
                      <p className="font-bold text-rose-950">Order Verification Failed</p>
                      <p className="text-[11px] text-rose-800 mt-0.5 leading-snug">{submitError}</p>
                      <p className="text-[10px] text-zinc-500 mt-1">
                        Your cart and entered details have been preserved. Tap Retry to submit again without re-typing.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSubmit}
                      disabled={isSubmitting}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSubmitting ? 'animate-spin' : ''}`} />
                      <span>{isSubmitting ? 'Retrying...' : `Retry Order (Attempt ${retryAttempts + 1})`}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Submit CTA — Compact and Refined */}
              <div className="flex justify-center pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto px-6 py-2 sm:py-2.5 rounded-full text-[11px] sm:text-xs font-bold tracking-wider uppercase bg-[#748C48] hover:bg-[#5F7339] text-white transition-all shadow-md shadow-[#748C48]/25 hover:shadow-lg disabled:opacity-50 flex items-center justify-center gap-2 border border-[#62773C] cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  <span>{isSubmitting ? 'Confirming Order...' : `Confirm Order • Rs. ${total.toLocaleString()}`}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Cart Summary Review — Appears 1st on mobile (above delivery form) and 2nd on desktop */}
          <div className="lg:col-span-5 order-1 lg:order-2 bg-white rounded-3xl border border-cream-200/90 shadow-luxury p-5 sm:p-7 space-y-5 lg:sticky lg:top-28">
            
            {/* Offer Banner: Buy 1 Get 1 Free (Gift Included) when Duo Combo is deactivated, otherwise Special Duo Offer */}
            {storeService.getPricingConfig().twoBottleCombo.enabled === false ? (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#748C48]/15 via-emerald-500/10 to-[#748C48]/15 border border-[#748C48]/40 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#748C48] text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Gift className="w-4 h-4 text-[#F5E6A3]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-[#748C48] text-white px-2 py-0.5 rounded-full">
                        🎁 Offer Live • Buy 1 Get 1 Free
                      </span>
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100/90 border border-emerald-200 px-2 py-0.5 rounded-full">
                        1 Free Gift Included
                      </span>
                    </div>
                    <h4 className="font-serif font-bold text-xs sm:text-sm text-botanical-950 mt-1">
                      1 Product Added + 1 Free Gift From TIBRA NATURALS!
                    </h4>
                    <p className="text-[11px] text-botanical-800/85 mt-0.5 leading-snug">
                      You have added <strong>1 bottle</strong> to your cart, and <strong>1 extra bottle (30 ML)</strong> is included FREE as a gift from our site!
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              cart.reduce((sum, i) => sum + i.quantity, 0) < 2 && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-r from-[#748C48]/15 via-gold/15 to-[#748C48]/15 border border-[#748C48]/40 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-[#748C48] text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Gift className="w-4 h-4 text-[#F5E6A3]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-[#748C48] text-white px-2 py-0.5 rounded-full">
                          🔥 Special Duo Offer
                        </span>
                        <span className="text-[10px] font-bold text-red-700 bg-red-100/90 border border-red-200 px-1.5 py-0.5 rounded-full">
                          Save 35% (Flat Rs. 1,380 OFF)
                        </span>
                      </div>
                      <h4 className="font-serif font-bold text-xs sm:text-sm text-botanical-950 mt-1">
                        Buy 2 Bottles for Rs. 2,600 Only!
                      </h4>
                      <p className="text-[11px] text-botanical-800/85 mt-0.5 leading-snug">
                        Regular: <span className="line-through text-stone-400 font-mono">Rs. 3,980</span> • Continuous 60-Day Mobility Relief.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const duoProduct = storeService.getProducts().find(p => p.id === 'tibra-natural-joint-oil-bundle-2') || {
                            id: 'tibra-natural-joint-oil-bundle-2',
                            name: 'TIBRA NATURALS Joint Oil (Duo Pack of 2)',
                            price: 2600,
                            originalPrice: 3980,
                            image: '/assets/purefix-bottle-box-showcase.webp'
                          };
                          clearCart();
                          addToCart(duoProduct as any, 1);
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-[#748C48] hover:bg-[#5F7339] text-white shadow-xs transition-all active:scale-95 cursor-pointer"
                      >
                        <span>Upgrade to 2-Bottle Pack (Rs. 2,600)</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}

            <h2 className="font-serif font-bold text-base sm:text-lg text-botanical-950 pb-3 border-b border-cream-200">
              Order Review ({cart.reduce((sum, i) => sum + i.quantity, 0)} item{cart.reduce((sum, i) => sum + i.quantity, 0) !== 1 ? 's' : ''})
            </h2>

            <div className="divide-y divide-cream-100 max-h-80 overflow-y-auto pr-1 space-y-3.5">
              {cart.map(item => {
                const calc = calculateItemPrice(item.product, item.quantity);
                return (
                  <div key={item.product.id} className="pt-3.5 first:pt-0 space-y-2">
                    {/* Top Row: Dynamic Bottle Images (1, 2, 3, 3+) + Name in 2 Clear Lines + Price */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-13 sm:w-15 h-15 rounded-xl bg-cream-50 border border-cream-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                        {item.quantity === 1 && (
                          <img src={item.product.image} alt={item.product.name} width={52} height={52} loading="lazy" className="h-12 sm:h-13 object-contain" />
                        )}
                        {item.quantity === 2 && (
                          <div className="flex items-end justify-center gap-0.5">
                            <img src={item.product.image} alt="Bottle 1" width={36} height={40} loading="lazy" className="h-10 object-contain" />
                            <img src={item.product.image} alt="Bottle 2" width={36} height={40} loading="lazy" className="h-10 object-contain" />
                          </div>
                        )}
                        {item.quantity >= 3 && (
                          <div className="flex flex-col items-center justify-center">
                            <div className="flex items-end justify-center gap-0.5">
                              <img src={item.product.image} alt="Bottle 1" width={32} height={36} loading="lazy" className="h-8.5 sm:h-9 object-contain" />
                              <img src={item.product.image} alt="Bottle 2" width={32} height={36} loading="lazy" className="h-8.5 sm:h-9 object-contain" />
                            </div>
                            <span className="text-[9px] font-bold font-mono text-[#748C48] bg-[#748C48]/15 px-1.5 py-0.2 rounded-full leading-none mt-0.5 border border-[#748C48]/25">
                              +{item.quantity - 2}
                            </span>
                          </div>
                        )}
                      </div>
                      
                      {/* Name strictly formatted in 2 clean, elegant lines (never breaks awkwardly) */}
                      <div className="flex-1 min-w-0">
                        <h4 className="font-serif font-bold text-xs sm:text-sm text-botanical-950 leading-tight">
                          <span className="block truncate">TIBRA NATURALS</span>
                          <span className="block text-[11px] sm:text-xs text-botanical-800 font-medium truncate">
                            {storeService.getPricingConfig().twoBottleCombo.enabled === false && !item.product.id.includes('family')
                              ? `Pain Relief Oil (Buy 1 Get 1 Free)`
                              : item.quantity >= 2
                                ? `Joint Oil (${item.quantity} Bottles Duo Bundle)`
                                : 'Pain Relief Oil (30 ML)'}
                          </span>
                        </h4>
                        <span className="text-[10px] font-mono text-botanical-600 block mt-0.5">
                          {storeService.getPricingConfig().twoBottleCombo.enabled === false && !item.product.id.includes('family')
                            ? `${item.quantity} Paid + ${item.quantity} Free Gift Bottle (30 ML each)`
                            : item.quantity === 1
                              ? '1 Bottle (30 ML) • 100% Herbal Dropper'
                              : `${item.quantity} Bottles • 100% Pure Botanical`}
                        </span>
                      </div>

                      {/* Clean Price on Right */}
                      <div className="text-right shrink-0">
                        <div className="font-bold text-xs sm:text-sm text-botanical-950 font-mono">
                          Rs. {calc.total.toLocaleString()}
                        </div>
                        {calc.regularTotal > calc.total && (
                          <span className="text-[11px] text-stone-400 line-through font-mono block">
                            Rs. {calc.regularTotal.toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Sub-row: Quantity Stepper on Left + Discount Badge on Right */}
                    <div className="flex items-center justify-between gap-2 pl-15">
                      <div className="inline-flex items-center border border-cream-300 rounded-lg bg-cream-50/70 p-0.5 shadow-2xs">
                        <button
                          type="button"
                          onClick={() => {
                            if (item.quantity > 1) {
                              updateQuantity(item.product.id, item.quantity - 1);
                            } else {
                              removeFromCart(item.product.id);
                            }
                          }}
                          className="w-5 h-5 flex items-center justify-center rounded-md hover:bg-white text-botanical-800 hover:text-botanical-950 transition-colors cursor-pointer"
                          title="Decrease Quantity"
                          aria-label="Decrease Quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-5 text-center font-mono font-bold text-xs text-botanical-950">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                          className="w-5 h-5 flex items-center justify-center rounded-md hover:bg-white text-botanical-800 hover:text-botanical-950 transition-colors cursor-pointer"
                          title="Increase Quantity"
                          aria-label="Increase Quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {calc.regularTotal > calc.total && (
                        <span className="text-[9px] sm:text-[10px] font-bold text-[#748C48] bg-[#748C48]/10 border border-[#748C48]/30 px-2 py-0.5 rounded-full whitespace-nowrap">
                          {calc.isDuoApplied
                            ? `Save ${calc.percentOff}% (Flat Rs. ${calc.discount.toLocaleString()} OFF)`
                            : `Save ${calc.percentOff}% (Flat Rs. ${calc.discount.toLocaleString()} OFF)`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-cream-200 space-y-2 text-xs">
              <div className="flex justify-between text-botanical-700">
                <span>Items Subtotal</span>
                <span className="font-bold text-botanical-950 font-mono">Rs. {cartSubtotal.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-botanical-700">
                <span>Shipping Fee (Nationwide)</span>
                <span className="font-bold text-botanical-950 font-mono">
                  {shippingFee === 0 ? (
                    <span className="text-[#748C48] font-bold">FREE (Delivery Included)</span>
                  ) : (
                    `Rs. ${shippingFee}`
                  )}
                </span>
              </div>
              {cartDiscount > 0 && (
                <div className="flex justify-between text-[#748C48] font-bold text-[11px] bg-[#748C48]/10 px-2.5 py-1.5 rounded-lg border border-[#748C48]/30">
                  <span>Special Savings Applied</span>
                  <span className="font-mono">Save Rs. {cartDiscount.toLocaleString()}</span>
                </div>
              )}
              {directTransferDiscount > 0 && (
                <div className="flex justify-between text-emerald-800 font-bold text-[11px] bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-300">
                  <span>Direct Transfer Bonus ({paymentPlan === 'half' ? '5% OFF' : '10% OFF'})</span>
                  <span className="font-mono">- Rs. {directTransferDiscount.toLocaleString()}</span>
                </div>
              )}
              <div className="pt-2 border-t border-cream-200 flex justify-between items-center text-xs sm:text-sm font-serif font-bold text-botanical-950">
                <span>{formData.paymentMethod === 'Direct Transfer' && paymentPlan === 'half' ? 'Discounted Order Total' : 'Total Amount Due'}</span>
                <span className="text-sm sm:text-base text-botanical-950 font-sans font-bold">
                  Rs. {total.toLocaleString()}
                </span>
              </div>
              {formData.paymentMethod === 'Direct Transfer' && paymentPlan === 'half' && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1 text-[11px]">
                  <div className="flex justify-between font-bold text-emerald-800">
                    <span>Transfer Half Now (50%):</span>
                    <span className="font-mono">Rs. {amountToTransferNow.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-amber-900">
                    <span>Pay on Delivery (COD):</span>
                    <span className="font-mono">Rs. {remainingCodAmount.toLocaleString()}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-cream-50/80 border border-cream-200 space-y-2 text-[11px] text-botanical-700">
              <div className="flex items-center gap-2 text-botanical-900 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-botanical-600" />
                <span>TIBRA NATURALS Authenticity Guarantee</span>
              </div>
              <p>
                Each bottle arrives factory sealed in amber glass with security mark and batch registration.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] text-botanical-600/80 pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-botanical-600" />
              <span>Official TIBRA NATURALS Brand Checkout</span>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};
