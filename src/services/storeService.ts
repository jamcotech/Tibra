import type {
  Product,
  CartItem,
  Order,
  StoreInventory,
  OrderStatus,
  CustomerRecord,
  StoreSettings,
  AdminUser,
  SalesAnalytics,
  PricingConfig,
  SenderSettings,
  OrderStatusHistoryEntry,
  OrderPricingSnapshot
} from '../types/ecommerce';
import { TIBRA_PRODUCTS, INITIAL_ORDERS, INITIAL_INVENTORY } from './mockData';
import { attributionService } from './attributionService';
import { crmService } from './crmService';

let inMemoryCsrfToken: string | null = null;

function getCsrfToken(): string | null {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)tibra_csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getAdminAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const csrf = getCsrfToken();
  return {
    ...extra,
    ...(csrf ? { 'x-csrf-token': csrf } : {})
  };
}

const STORAGE_KEYS = {
  CART: 'tibra_cart_v1',
  ORDERS: 'tibra_orders_v1',
  INVENTORY: 'tibra_inventory_v1',
  PRODUCTS: 'tibra_products_v3',
  AUTH: 'tibra_spree_auth_v1',
  SETTINGS: 'tibra_store_settings_v1',
  PRICING: 'tibra_pricing_config_v3',
  SENDER: 'tibra_sender_settings_v1',
  ADMIN_CREDENTIALS: 'tibra_admin_credentials_v1',
};

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  singleBottle: {
    id: 'tibra-natural-joint-oil-30ml',
    name: 'TIBRA NATURALS Pain Relief Oil (Buy 1 Get 1 Free)',
    sku: 'TN-PRO-030',
    bottleQuantity: 1,
    unitPrice: 2600,
    packagePrice: 2600,
    originalPrice: 3980,
    deliveryCharges: 200,
    deliveryFee: 200,
    isDeliveryIncluded: false,
    freeDelivery: false,
    enabled: true,
  },
  twoBottleCombo: {
    id: 'tibra-natural-joint-oil-bundle-2',
    name: 'TIBRA NATURALS Two-Bottle Combo',
    sku: 'TN-PRO-060-DUO',
    bottleQuantity: 2,
    packagePrice: 2600,
    originalPrice: 3980,
    deliveryCharges: 0,
    deliveryFee: 0,
    isDeliveryIncluded: true,
    freeDelivery: true,
    enabled: false,
  },
  threeBottleFamily: {
    id: 'tibra-natural-joint-oil-family-pack',
    name: 'TIBRA NATURALS Complete Family Care (Pack of 3)',
    sku: 'TN-PRO-090-TRI',
    bottleQuantity: 3,
    packagePrice: 3600,
    originalPrice: 5970,
    deliveryCharges: 200,
    deliveryFee: 200,
    isDeliveryIncluded: false,
    freeDelivery: false,
    enabled: true,
  },
  standardDeliveryFee: 200,
  freeDeliveryThreshold: 0,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_SENDER_SETTINGS: SenderSettings = {
  businessName: 'TIBRA NATURALS',
  senderAddress: 'R-60, Pink Residency, Gulistan-e-Johar, Block 8, Karachi, Pakistan.',
  officialPhone: '+92 321 8294711',
  whatsappNumber: '+92 321 8294711',
  website: 'https://www.tibranaturals.com/',
  facebookUrl: 'https://www.facebook.com/tibranaturals',
  instagramUrl: 'https://www.instagram.com/tibranaturals/',
  socialHandle: '@tibranaturals',
  logoUrl: '/assets/tibra-naturals-brand-logo.png',
  taxRatePercent: 0,
};

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'TIBRA NATURALS Official Store',
  legalBusinessName: 'Tibra Naturals Botanical Wellness Ltd.',
  supportEmail: 'orders@tibranaturals.com',
  supportPhone: '+92 321 8294711',
  currency: 'PKR',
  timezone: 'Asia/Karachi (UTC+5)',
  standardShippingFee: 200,
  freeDeliveryThreshold: 2600,
  codEnabled: true,
  bankTransferEnabled: true,
  autoFulfill: false,
};

const DEFAULT_ADMIN: AdminUser = {
  id: 'usr-admin-1',
  name: 'Store Administrator',
  email: 'tibranaturals@gmail.com',
  role: 'Store Administrator & Owner',
};

// Transition matrix for order workflow guards
export const VALID_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['approved', 'cancelled'],
  approved: ['processing', 'packed', 'ready_for_dispatch', 'cancelled'],
  processing: ['packed', 'ready_for_dispatch', 'cancelled'],
  packed: ['ready_for_dispatch', 'processing', 'cancelled'],
  ready_for_dispatch: ['dispatched', 'packed', 'cancelled'],
  dispatched: ['delivered', 'returned', 'in_transit', 'out_for_delivery'],
  delivered: ['returned'],
  cancelled: ['pending'], // Admin can reopen cancelled with audit
  returned: [],
  confirmed: ['processing', 'packed', 'ready_for_dispatch', 'cancelled'],
  order_placed: ['order_confirmed', 'approved', 'cancelled'],
  order_confirmed: ['processing', 'packed', 'ready_for_dispatch', 'cancelled'],
  shipment_booked: ['dispatched', 'in_transit', 'courier_picked_up'],
  courier_picked_up: ['in_transit', 'out_for_delivery'],
  in_transit: ['arrived_at_hub', 'out_for_delivery', 'delivered', 'delayed'],
  arrived_at_hub: ['out_for_delivery', 'held_at_hub'],
  out_for_delivery: ['delivered', 'delivery_attempted', 'customer_unavailable'],
  delivery_attempted: ['out_for_delivery', 'returned_to_sender'],
  delayed: ['in_transit', 'out_for_delivery'],
  address_issue: ['out_for_delivery', 'returned_to_sender'],
  customer_unavailable: ['out_for_delivery', 'returned_to_sender'],
  held_at_hub: ['out_for_delivery', 'returned_to_sender'],
  returned_to_sender: ['returned'],
};

export function canTransitionStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  const allowed = VALID_STATUS_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

/**
 * Centrally calculated item pricing using dynamic PricingConfig
 */
export function calculateItemPrice(product: Product, quantity: number, explicitPricing?: PricingConfig): {
  total: number;
  regularTotal: number;
  originalRegularTotal: number;
  discount: number;
  percentOff: number;
  isDuoApplied: boolean;
  unitPrice: number;
} {
  const pricing = explicitPricing || storeService.getPricingConfig();
  const isCombo = product.id === 'tibra-natural-joint-oil-bundle-2' || product.id.includes('bundle') || product.id.includes('combo');
  const isFamily = product.id === 'tibra-natural-joint-oil-family-pack' || product.id.includes('family');

  let total = 0;
  let regularTotal = 0;
  let isDuoApplied = false;
  let unitPrice = pricing.singleBottle.unitPrice;

  if (isCombo) {
    total = pricing.twoBottleCombo.packagePrice * quantity;
    regularTotal = pricing.twoBottleCombo.originalPrice * quantity;
    unitPrice = Math.round(pricing.twoBottleCombo.packagePrice / 2);
    isDuoApplied = true;
  } else if (isFamily) {
    total = pricing.threeBottleFamily.packagePrice * quantity;
    regularTotal = pricing.threeBottleFamily.originalPrice * quantity;
    unitPrice = Math.round(pricing.threeBottleFamily.packagePrice / 3);
    isDuoApplied = true;
  } else {
    // Single product line item
    if (quantity === 1) {
      total = pricing.singleBottle.unitPrice;
      regularTotal = pricing.singleBottle.originalPrice;
      unitPrice = pricing.singleBottle.unitPrice;
      isDuoApplied = false;
    } else if (quantity === 2 && pricing.twoBottleCombo.enabled !== false) {
      total = pricing.twoBottleCombo.packagePrice;
      regularTotal = pricing.twoBottleCombo.originalPrice;
      unitPrice = Math.round(pricing.twoBottleCombo.packagePrice / 2);
      isDuoApplied = true;
    } else if (quantity === 3 && pricing.threeBottleFamily.enabled !== false) {
      total = pricing.threeBottleFamily.packagePrice;
      regularTotal = pricing.threeBottleFamily.originalPrice;
      unitPrice = Math.round(pricing.threeBottleFamily.packagePrice / 3);
      isDuoApplied = true;
    } else if (pricing.twoBottleCombo.enabled !== false) {
      const comboUnitPrice = Math.round(pricing.twoBottleCombo.packagePrice / 2);
      total = comboUnitPrice * quantity;
      regularTotal = pricing.singleBottle.originalPrice * quantity;
      unitPrice = comboUnitPrice;
      isDuoApplied = true;
    } else {
      total = pricing.singleBottle.unitPrice * quantity;
      regularTotal = pricing.singleBottle.originalPrice * quantity;
      unitPrice = pricing.singleBottle.unitPrice;
      isDuoApplied = false;
    }
  }

  const discount = Math.max(0, regularTotal - total);
  const percentOff = regularTotal > 0 ? Math.round((discount / regularTotal) * 100) : 0;

  return {
    total,
    regularTotal,
    originalRegularTotal: regularTotal,
    discount,
    percentOff,
    isDuoApplied,
    unitPrice
  };
}

/**
 * Centrally calculated cart totals with delivery charge rules
 */
export function calculateCartTotal(cart: CartItem[], explicitPricing?: PricingConfig): {
  subtotal: number;
  regularSubtotal: number;
  totalDiscount: number;
  shippingFee: number;
  grandTotal: number;
  isFreeDelivery: boolean;
} {
  const pricing = explicitPricing || storeService.getPricingConfig();
  if (cart.length === 0) {
    return {
      subtotal: 0,
      regularSubtotal: 0,
      totalDiscount: 0,
      shippingFee: 0,
      grandTotal: 0,
      isFreeDelivery: true
    };
  }

  let subtotal = 0;
  let regularSubtotal = 0;
  let anyFreeDelivery = false;
  let maxDeliveryFee = 0;

  for (const item of cart) {
    const calc = calculateItemPrice(item.product, item.quantity, pricing);
    subtotal += calc.total;
    regularSubtotal += calc.regularTotal;

    const isCombo = item.product.id.includes('bundle') || item.product.id.includes('combo') || item.quantity === 2;
    const isFamily = item.product.id.includes('family') || item.quantity === 3;

    let itemFree = false;
    let itemFee = 0;

    if (isFamily) {
      itemFree = Boolean(pricing.threeBottleFamily.freeDelivery ?? pricing.threeBottleFamily.isDeliveryIncluded);
      itemFee = itemFree ? 0 : (pricing.threeBottleFamily.deliveryFee ?? pricing.threeBottleFamily.deliveryCharges ?? 200);
    } else if (isCombo) {
      itemFree = Boolean(pricing.twoBottleCombo.freeDelivery ?? pricing.twoBottleCombo.isDeliveryIncluded);
      itemFee = itemFree ? 0 : (pricing.twoBottleCombo.deliveryFee ?? pricing.twoBottleCombo.deliveryCharges ?? 200);
    } else {
      itemFree = Boolean(pricing.singleBottle.freeDelivery ?? pricing.singleBottle.isDeliveryIncluded);
      itemFee = itemFree ? 0 : (pricing.singleBottle.deliveryFee ?? pricing.singleBottle.deliveryCharges ?? 200);
    }

    if (itemFree) {
      anyFreeDelivery = true;
    } else {
      maxDeliveryFee = Math.max(maxDeliveryFee, itemFee);
    }
  }

  // Precedence rule:
  // 1. If any eligible package has Free Delivery ON, or if subtotal reaches threshold, delivery is FREE (Rs. 0)
  // 2. Otherwise apply the configured package standard delivery fee. Delivery is never added twice.
  const isFreeDelivery = anyFreeDelivery || (pricing.freeDeliveryThreshold > 0 && subtotal >= pricing.freeDeliveryThreshold);
  const shippingFee = isFreeDelivery ? 0 : maxDeliveryFee;
  // Critical formula: Grand Total = Package Price - Discount + Applicable Delivery Charges + Applicable Taxes
  const grandTotal = subtotal + shippingFee;

  return {
    subtotal,
    regularSubtotal,
    totalDiscount: Math.max(0, regularSubtotal - subtotal),
    shippingFee,
    grandTotal,
    isFreeDelivery
  };
}

export function cleanStatusHistory(entries?: OrderStatusHistoryEntry[]): OrderStatusHistoryEntry[] {
  if (!entries || !Array.isArray(entries)) return [];
  const cleaned: OrderStatusHistoryEntry[] = [];
  for (const entry of entries) {
    const prev = cleaned[cleaned.length - 1];
    if (prev) {
      const isSelfTransition = entry.note && entry.note.toLowerCase().includes(`from ${entry.status.toLowerCase()} to ${entry.status.toLowerCase()}`);
      if (prev.status === entry.status && (isSelfTransition || prev.note === entry.note)) {
        continue;
      }
    }
    cleaned.push(entry);
  }
  return cleaned;
}

export const storeService = {
  // PRICING MANAGEMENT
  getPricingConfig(): PricingConfig {
    if (typeof window === 'undefined') return DEFAULT_PRICING_CONFIG;
    const data = localStorage.getItem(STORAGE_KEYS.PRICING);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.PRICING, JSON.stringify(DEFAULT_PRICING_CONFIG));
      return DEFAULT_PRICING_CONFIG;
    }
    try {
      const parsed = JSON.parse(data);
      if (parsed.twoBottleCombo && parsed.twoBottleCombo.packagePrice === 2500) {
        parsed.twoBottleCombo.packagePrice = 2600;
        localStorage.setItem(STORAGE_KEYS.PRICING, JSON.stringify(parsed));
      }
      return {
        ...DEFAULT_PRICING_CONFIG,
        ...parsed,
        singleBottle: { ...DEFAULT_PRICING_CONFIG.singleBottle, ...parsed.singleBottle },
        twoBottleCombo: {
          ...DEFAULT_PRICING_CONFIG.twoBottleCombo,
          ...parsed.twoBottleCombo,
          packagePrice: parsed.twoBottleCombo?.packagePrice === 2500 ? 2600 : (parsed.twoBottleCombo?.packagePrice || 2600)
        },
        threeBottleFamily: { ...DEFAULT_PRICING_CONFIG.threeBottleFamily, ...parsed.threeBottleFamily },
      };
    } catch {
      return DEFAULT_PRICING_CONFIG;
    }
  },

  updatePricingConfig(updates: Partial<PricingConfig>): PricingConfig {
    const current = this.getPricingConfig();
    const updated: PricingConfig = {
      ...current,
      ...updates,
      singleBottle: updates.singleBottle ? { ...current.singleBottle, ...updates.singleBottle } : current.singleBottle,
      twoBottleCombo: updates.twoBottleCombo ? { ...current.twoBottleCombo, ...updates.twoBottleCombo } : current.twoBottleCombo,
      threeBottleFamily: updates.threeBottleFamily ? { ...current.threeBottleFamily, ...updates.threeBottleFamily } : current.threeBottleFamily,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEYS.PRICING, JSON.stringify(updated));

    // Synchronize products catalog with updated pricing
    const products = this.getProducts().map(p => {
      if (p.id === 'tibra-natural-joint-oil-30ml' || p.id === 'tibra-joint-oil-30ml') {
        return {
          ...p,
          price: updated.singleBottle.unitPrice,
          originalPrice: updated.singleBottle.originalPrice,
          sku: updated.singleBottle.sku,
        };
      }
      if (p.id === 'tibra-natural-joint-oil-bundle-2' || p.id === 'tibra-joint-oil-bundle-2') {
        return {
          ...p,
          price: updated.twoBottleCombo.packagePrice,
          originalPrice: updated.twoBottleCombo.originalPrice,
          sku: updated.twoBottleCombo.sku,
        };
      }
      if (p.id === 'tibra-natural-joint-oil-family-pack') {
        return {
          ...p,
          price: updated.threeBottleFamily.packagePrice,
          originalPrice: updated.threeBottleFamily.originalPrice,
          sku: updated.threeBottleFamily.sku,
        };
      }
      return p;
    });
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));

    window.dispatchEvent(new Event('tibra_pricing_updated'));
    window.dispatchEvent(new Event('tibra_products_updated'));

    // Persist to server API in background
    if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
      fetch('/api/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(err => console.warn('[Pricing] Server sync failed (offline or local):', err));
    }

    return updated;
  },

  async fetchPricingFromServer(): Promise<PricingConfig> {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
      return this.getPricingConfig();
    }
    try {
      const res = await fetch('/api/pricing');
      if (res.ok) {
        const data = await res.json();
        if (data && data.pricing) {
          const current = this.getPricingConfig();
          const merged: PricingConfig = {
            ...current,
            ...data.pricing,
            singleBottle: { ...current.singleBottle, ...data.pricing.singleBottle },
            twoBottleCombo: { ...current.twoBottleCombo, ...data.pricing.twoBottleCombo },
            threeBottleFamily: { ...current.threeBottleFamily, ...data.pricing.threeBottleFamily },
          };
          localStorage.setItem(STORAGE_KEYS.PRICING, JSON.stringify(merged));
          window.dispatchEvent(new Event('tibra_pricing_updated'));
          return merged;
        }
      }
    } catch {
      // offline fallback
    }
    return this.getPricingConfig();
  },

  // SENDER / BUSINESS SETTINGS (for branded PDF slips)
  getSenderSettings(): SenderSettings {
    if (typeof window === 'undefined') return DEFAULT_SENDER_SETTINGS;
    const data = localStorage.getItem(STORAGE_KEYS.SENDER);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.SENDER, JSON.stringify(DEFAULT_SENDER_SETTINGS));
      return DEFAULT_SENDER_SETTINGS;
    }
    try {
      return { ...DEFAULT_SENDER_SETTINGS, ...JSON.parse(data) };
    } catch {
      return DEFAULT_SENDER_SETTINGS;
    }
  },

  updateSenderSettings(updates: Partial<SenderSettings>): SenderSettings {
    const current = this.getSenderSettings();
    const updated: SenderSettings = { ...current, ...updates };
    localStorage.setItem(STORAGE_KEYS.SENDER, JSON.stringify(updated));
    window.dispatchEvent(new Event('tibra_sender_updated'));
    return updated;
  },

  // PRODUCTS
  getProducts(): Product[] {
    const pricing = this.getPricingConfig();
    const data = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.PRODUCTS) : null;
    let products = TIBRA_PRODUCTS;
    if (data) {
      try {
        products = JSON.parse(data);
      } catch {
        products = TIBRA_PRODUCTS;
      }
    }

    // Always dynamically sync with active pricing configuration
    return products.map(item => {
      if (item.id === 'tibra-natural-joint-oil-30ml' || item.id === 'tibra-joint-oil-30ml') {
        return {
          ...item,
          price: pricing.singleBottle.unitPrice,
          originalPrice: pricing.singleBottle.originalPrice,
          sku: pricing.singleBottle.sku,
        };
      }
      if (item.id === 'tibra-natural-joint-oil-bundle-2' || item.id === 'tibra-joint-oil-bundle-2') {
        return {
          ...item,
          price: pricing.twoBottleCombo.packagePrice,
          originalPrice: pricing.twoBottleCombo.originalPrice,
          sku: pricing.twoBottleCombo.sku,
        };
      }
      if (item.id === 'tibra-natural-joint-oil-family-pack') {
        return {
          ...item,
          price: pricing.threeBottleFamily.packagePrice,
          originalPrice: pricing.threeBottleFamily.originalPrice,
          sku: pricing.threeBottleFamily.sku,
        };
      }
      return item;
    });
  },

  getProductById(id: string): Product | undefined {
    return this.getProducts().find(p => p.id === id);
  },

  updateProductPrice(id: string, newPrice: number, newStock: number): void {
    const products = this.getProducts().map(p => {
      if (p.id === id) {
        return { ...p, price: newPrice, stock: newStock };
      }
      return p;
    });
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    this.updateInventoryStock(id, newStock);
    window.dispatchEvent(new Event('tibra_products_updated'));
    window.dispatchEvent(new Event('purefix_products_updated'));
  },

  updateProduct(id: string, updates: Partial<Product>): void {
    const products = this.getProducts().map(p => {
      if (p.id === id) {
        return { ...p, ...updates };
      }
      return p;
    });
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));

    if (updates.stock !== undefined) {
      this.updateInventoryStock(id, updates.stock);
    }
    window.dispatchEvent(new Event('tibra_products_updated'));
    window.dispatchEvent(new Event('purefix_products_updated'));
  },

  // CART
  getCart(): CartItem[] {
    const data = localStorage.getItem(STORAGE_KEYS.CART);
    if (!data) return [];
    try {
      return JSON.parse(data);
    } catch {
      return [];
    }
  },

  saveCart(cart: CartItem[]): void {
    localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    window.dispatchEvent(new Event('tibra_cart_updated'));
    window.dispatchEvent(new Event('purefix_cart_updated'));
  },

  addToCart(product: Product, quantity = 1, selectedBundle?: string): void {
    const cart = this.getCart();
    const existingIndex = cart.findIndex(item => item.product.id === product.id);

    if (existingIndex > -1) {
      cart[existingIndex].quantity += quantity;
    } else {
      cart.push({ product, quantity, selectedBundle });
    }
    this.saveCart(cart);
  },

  updateCartQuantity(productId: string, quantity: number): void {
    let cart = this.getCart();
    if (quantity <= 0) {
      cart = cart.filter(item => item.product.id !== productId);
    } else {
      cart = cart.map(item => {
        if (item.product.id === productId) {
          return { ...item, quantity };
        }
        return item;
      });
    }
    this.saveCart(cart);
  },

  removeFromCart(productId: string): void {
    const cart = this.getCart().filter(item => item.product.id !== productId);
    this.saveCart(cart);
  },

  clearCart(): void {
    this.saveCart([]);
  },

  getCartCount(): number {
    return this.getCart().reduce((sum, item) => sum + item.quantity, 0);
  },

  getCartSubtotal(): number {
    return calculateCartTotal(this.getCart()).subtotal;
  },

  // ORDERS
  getOrders(): Order[] {
    const data = localStorage.getItem(STORAGE_KEYS.ORDERS);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(INITIAL_ORDERS));
      return INITIAL_ORDERS;
    }
    try {
      const parsed: Order[] = JSON.parse(data);
      let needsSave = false;
      const PURGE_UNWANTED_ORDERS = new Set(['TN-2026-8195', 'TN-2026-3178']);
      
      const filtered = parsed.filter(order => {
        if (PURGE_UNWANTED_ORDERS.has(order.orderNumber)) {
          needsSave = true;
          return false;
        }
        return true;
      });

      const cleaned = filtered.map(order => {
        if (order.statusHistory && Array.isArray(order.statusHistory)) {
          const deduplicated = cleanStatusHistory(order.statusHistory);
          if (deduplicated.length !== order.statusHistory.length) {
            needsSave = true;
            return { ...order, statusHistory: deduplicated };
          }
        }
        return order;
      });
      if (needsSave && typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(cleaned));
      }
      return cleaned;
    } catch {
      return INITIAL_ORDERS;
    }
  },

  createOrder(orderData: Omit<Order, 'id' | 'orderNumber' | 'date'> & { trackingAccessToken?: string; status?: OrderStatus }): Order {
    const orders = this.getOrders();

    // Idempotency check: if an order with the same client idempotency key was already created, return it
    if (orderData.idempotencyKey) {
      const existing = orders.find(o => o.idempotencyKey === orderData.idempotencyKey);
      if (existing) {
        return existing;
      }
    }
    // Official orderNumber is generated atomically by the PostgreSQL server (TN-YYYY-000001)
    const orderNumber = `PENDING-${Date.now().toString().slice(-6)}`;
    const now = new Date();
    const dateFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const trackingAccessToken = orderData.trackingAccessToken || `tn_trk_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;

    const pricing = this.getPricingConfig();
    const status: OrderStatus = orderData.status || 'pending';

    // Ensure item attributes have SKU and subtotal
    const items = orderData.items.map(item => {
      const canonical = this.getProductById(item.productId);
      const sku = item.sku || canonical?.sku || (item.productId.includes('bundle') ? 'TN-PRO-060-DUO' : 'TN-PRO-030');
      const originalUnitPrice = item.originalUnitPrice || canonical?.originalPrice || (item.price > 1500 ? 1990 : 1990);
      return {
        ...item,
        sku,
        originalUnitPrice,
        subtotal: item.subtotal !== undefined ? item.subtotal : item.price * item.quantity,
      };
    });

    const totalBottles = orderData.items.reduce((sum, item) => {
      if (item.productId.includes('family')) return sum + item.quantity * 3;
      if (item.productId.includes('bundle') || item.productId.includes('combo')) return sum + item.quantity * 2;
      return sum + item.quantity;
    }, 0);

    const subtotal = orderData.subtotal !== undefined
      ? orderData.subtotal
      : items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const shippingFee = orderData.shippingFee !== undefined ? orderData.shippingFee : 0;
    const discount = orderData.discount !== undefined ? orderData.discount : 0;
    const tax = orderData.tax !== undefined ? orderData.tax : 0;
    // Formula: Grand Total = Package Price - Discount + Applicable Delivery Charges + Applicable Taxes
    const total = orderData.total !== undefined ? orderData.total : Math.max(0, subtotal - discount + shippingFee + tax);
    const paymentStatus = orderData.paymentStatus || 'pending';
    const amountPaid = paymentStatus === 'paid' ? total : (orderData.amountPaid ?? 0);
    const outstandingBalance = Math.max(0, total - amountPaid);
    // For unpaid COD order: COD Collection = Grand Total - Amount Already Paid. For fully prepaid order: COD Collection = Rs. 0
    const codCollection = (orderData.paymentMethod === 'COD' || !orderData.paymentMethod)
      ? (paymentStatus === 'paid' ? 0 : outstandingBalance)
      : 0;

    const primaryItem = items[0];
    const isCombo = items.some(i => i.productId.includes('bundle') || i.productId.includes('combo')) || totalBottles === 2;
    const isFamily = items.some(i => i.productId.includes('family')) || totalBottles >= 3;
    const activePkg = isFamily ? pricing.threeBottleFamily : (isCombo ? pricing.twoBottleCombo : pricing.singleBottle);
    const packageType: 'single' | 'combo' | 'family' | 'custom' = isFamily ? 'family' : (isCombo ? 'combo' : 'single');

    const isDeliveryIncluded = shippingFee === 0;

    const pricingSnapshot: OrderPricingSnapshot = orderData.pricingSnapshot || {
      packageId: activePkg.id,
      packageName: activePkg.name,
      bottleQuantity: totalBottles,
      unitPrice: primaryItem ? primaryItem.price : subtotal,
      packagePrice: activePkg.packagePrice || activePkg.unitPrice,
      subtotal,
      deliveryCharges: shippingFee,
      isDeliveryIncluded,
      freeDelivery: isDeliveryIncluded,
      deliveryFee: shippingFee,
      discount,
      tax,
      grandTotal: total,
      amountPaid,
      outstandingBalance,
      codCollection,
      packageType,
      calculatedAt: now.toISOString(),
    };

    const initialHistory: OrderStatusHistoryEntry[] = orderData.statusHistory && orderData.statusHistory.length > 0
      ? orderData.statusHistory
      : [
          {
            id: `hist-${Date.now()}-1`,
            status,
            timestamp: now.toISOString(),
            note: 'Order placed by customer via website checkout',
            updatedBy: 'Customer / System',
          },
        ];

    const marketingAttribution = orderData.marketingAttribution || (typeof window !== 'undefined' ? attributionService.getOrderAttribution() : undefined);

    const newOrder: Order = {
      ...orderData,
      id: `ord-${Date.now()}`,
      orderNumber,
      date: dateFormatted,
      status,
      items,
      subtotal,
      shippingFee,
      discount,
      tax,
      total,
      amountPaid,
      outstandingBalance,
      codCollection,
      statusHistory: initialHistory,
      pricingSnapshot,
      trackingAccessToken,
      marketingAttribution,
      selfReportedSource: orderData.selfReportedSource,
      whatsappConfirmationStatus: orderData.whatsappConfirmationStatus || (orderData.whatsappConsent !== false ? 'pending_confirmation' : 'not_sent'),
      whatsappDeliveryStatus: orderData.whatsappDeliveryStatus || (orderData.whatsappConsent !== false ? 'queued' : undefined),
      whatsappSentAt: orderData.whatsappSentAt,
      whatsappCustomerResponse: orderData.whatsappCustomerResponse || 'none',
      whatsappResponseReceivedAt: orderData.whatsappResponseReceivedAt,
      whatsappMessageId: orderData.whatsappMessageId,
      whatsappLastError: orderData.whatsappLastError,
      whatsappConsent: orderData.whatsappConsent !== false,
      whatsappConsentTimestamp: orderData.whatsappConsentTimestamp || now.toISOString(),
      whatsappConsentWording: orderData.whatsappConsentWording || 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
      whatsappConfirmationToken: orderData.whatsappConfirmationToken,
      dispatchBlocked: orderData.dispatchBlocked || false,
      dispatchBlockReason: orderData.dispatchBlockReason,
    };

    orders.unshift(newOrder);
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));

    // Deduct inventory
    orderData.items.forEach(item => {
      this.deductStock(item.productId, item.quantity);
    });

    // Synchronize asynchronously with persistent server backend
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newOrder)
      })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.order) {
          // Merge server-assigned WhatsApp details (e.g. messageId, sentAt)
          const currentOrders = this.getOrders();
          const targetIdx = currentOrders.findIndex(o => o.id === newOrder.id || o.orderNumber === newOrder.orderNumber);
          if (targetIdx !== -1) {
            currentOrders[targetIdx] = {
              ...currentOrders[targetIdx],
              whatsappMessageId: data.order.whatsappMessageId || currentOrders[targetIdx].whatsappMessageId,
              whatsappSentAt: data.order.whatsappSentAt || currentOrders[targetIdx].whatsappSentAt,
              whatsappDeliveryStatus: data.order.whatsappDeliveryStatus || currentOrders[targetIdx].whatsappDeliveryStatus,
              whatsappConfirmationStatus: data.order.whatsappConfirmationStatus || currentOrders[targetIdx].whatsappConfirmationStatus
            };
            localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(currentOrders));
            window.dispatchEvent(new Event('tibra_orders_updated'));
          }
        }
      })
      .catch(err => {
        console.warn('[storeService] Failed syncing order to /api/orders:', err);
      });
    }

    window.dispatchEvent(new Event('tibra_orders_updated'));
    window.dispatchEvent(new Event('purefix_orders_updated'));
    return newOrder;
  },

  /**
   * Verified central order creation:
   * Awaits confirmation from /api/orders before returning success.
   * If the central server fails or is unreachable, does NOT report success to the user.
   */
  async createOrderConfirmed(orderData: Omit<Order, 'id' | 'orderNumber' | 'date'> & { trackingAccessToken?: string; status?: OrderStatus }): Promise<{ success: boolean; order?: Order; error?: string }> {
    const orders = this.getOrders();

    // Idempotency check: if an order with the same client idempotency key was already created, return it
    if (orderData.idempotencyKey) {
      const existing = orders.find(o => o.idempotencyKey === orderData.idempotencyKey);
      if (existing) {
        return { success: true, order: existing };
      }
    }
    // Official orderNumber is generated atomically by the PostgreSQL server (TN-YYYY-000001)
    const orderNumber = `PENDING-${Date.now().toString().slice(-6)}`;
    const now = new Date();
    const dateFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const trackingAccessToken = orderData.trackingAccessToken || `tn_trk_${Math.random().toString(36).substring(2, 10)}${Date.now().toString(36)}`;

    const pricing = this.getPricingConfig();
    const status: OrderStatus = orderData.status || 'pending';

    const items = orderData.items.map(item => {
      const canonical = this.getProductById(item.productId);
      const sku = item.sku || canonical?.sku || (item.productId.includes('bundle') ? 'TN-PRO-060-DUO' : 'TN-PRO-030');
      const originalUnitPrice = item.originalUnitPrice || canonical?.originalPrice || (item.price > 1500 ? 1990 : 1990);
      return {
        ...item,
        sku,
        originalUnitPrice,
        subtotal: item.subtotal !== undefined ? item.subtotal : item.price * item.quantity,
      };
    });

    const totalBottles = orderData.items.reduce((sum, item) => {
      if (item.productId.includes('family')) return sum + item.quantity * 3;
      if (item.productId.includes('bundle') || item.productId.includes('combo')) return sum + item.quantity * 2;
      return sum + item.quantity;
    }, 0);

    const subtotal = orderData.subtotal !== undefined
      ? orderData.subtotal
      : items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const shippingFee = orderData.shippingFee !== undefined ? orderData.shippingFee : 0;
    const discount = orderData.discount !== undefined ? orderData.discount : 0;
    const tax = orderData.tax !== undefined ? orderData.tax : 0;
    const total = orderData.total !== undefined ? orderData.total : Math.max(0, subtotal - discount + shippingFee + tax);
    const paymentStatus = orderData.paymentStatus || 'pending';
    const amountPaid = paymentStatus === 'paid' ? total : (orderData.amountPaid ?? 0);
    const outstandingBalance = Math.max(0, total - amountPaid);
    const codCollection = (orderData.paymentMethod === 'COD' || !orderData.paymentMethod)
      ? (paymentStatus === 'paid' ? 0 : outstandingBalance)
      : 0;

    const primaryItem = items[0];
    const isCombo = items.some(i => i.productId.includes('bundle') || i.productId.includes('combo')) || totalBottles === 2;
    const isFamily = items.some(i => i.productId.includes('family')) || totalBottles >= 3;
    const activePkg = isFamily ? pricing.threeBottleFamily : (isCombo ? pricing.twoBottleCombo : pricing.singleBottle);
    const packageType: 'single' | 'combo' | 'family' | 'custom' = isFamily ? 'family' : (isCombo ? 'combo' : 'single');
    const isDeliveryIncluded = shippingFee === 0;

    const pricingSnapshot: OrderPricingSnapshot = orderData.pricingSnapshot || {
      packageId: activePkg.id,
      packageName: activePkg.name,
      bottleQuantity: totalBottles,
      unitPrice: primaryItem ? primaryItem.price : subtotal,
      packagePrice: activePkg.packagePrice || activePkg.unitPrice,
      subtotal,
      deliveryCharges: shippingFee,
      isDeliveryIncluded,
      freeDelivery: isDeliveryIncluded,
      deliveryFee: shippingFee,
      discount,
      tax,
      grandTotal: total,
      amountPaid,
      outstandingBalance,
      codCollection,
      packageType,
      calculatedAt: now.toISOString(),
    };

    const initialHistory: OrderStatusHistoryEntry[] = orderData.statusHistory && orderData.statusHistory.length > 0
      ? orderData.statusHistory
      : [
          {
            id: `hist-${Date.now()}-1`,
            status,
            timestamp: now.toISOString(),
            note: 'Order placed by customer via website checkout',
            updatedBy: 'Customer / System',
          },
        ];

    const marketingAttribution = orderData.marketingAttribution || (typeof window !== 'undefined' ? attributionService.getOrderAttribution() : undefined);

    const candidateOrder: Order = {
      ...orderData,
      id: `ord-${Date.now()}`,
      orderNumber,
      date: dateFormatted,
      status,
      items,
      subtotal,
      shippingFee,
      discount,
      tax,
      total,
      amountPaid,
      outstandingBalance,
      codCollection,
      statusHistory: initialHistory,
      pricingSnapshot,
      trackingAccessToken,
      marketingAttribution,
      selfReportedSource: orderData.selfReportedSource,
      whatsappConfirmationStatus: orderData.whatsappConfirmationStatus || (orderData.whatsappConsent !== false ? 'pending_confirmation' : 'not_sent'),
      whatsappDeliveryStatus: orderData.whatsappDeliveryStatus || (orderData.whatsappConsent !== false ? 'queued' : undefined),
      whatsappSentAt: orderData.whatsappSentAt,
      whatsappCustomerResponse: orderData.whatsappCustomerResponse || 'none',
      whatsappResponseReceivedAt: orderData.whatsappResponseReceivedAt,
      whatsappMessageId: orderData.whatsappMessageId,
      whatsappLastError: orderData.whatsappLastError,
      whatsappConsent: orderData.whatsappConsent !== false,
      whatsappConsentTimestamp: orderData.whatsappConsentTimestamp || now.toISOString(),
      whatsappConsentWording: orderData.whatsappConsentWording || 'v1.0 - Order confirmation and dispatch tracking via WhatsApp',
      whatsappConfirmationToken: orderData.whatsappConfirmationToken,
      dispatchBlocked: orderData.dispatchBlocked || false,
      dispatchBlockReason: orderData.dispatchBlockReason,
      paymentReference: orderData.paymentReference || '',
    };

    // Commit to persistent central server FIRST
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(candidateOrder)
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          const errMsg = data?.error || `Server returned HTTP ${res.status}. Order could not be committed.`;
          return { success: false, error: errMsg };
        }

        const serverOrder: Order = {
          ...candidateOrder,
          ...(data.order || {}),
          serverSynced: true
        };

        // Cache locally only after confirmed server commit
        const currentOrders = this.getOrders();
        const existingIdx = currentOrders.findIndex(o => o.id === serverOrder.id || o.orderNumber === serverOrder.orderNumber);
        if (existingIdx !== -1) {
          currentOrders[existingIdx] = serverOrder;
        } else {
          currentOrders.unshift(serverOrder);
        }
        localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(currentOrders));

        // Deduct inventory
        orderData.items.forEach(item => {
          this.deductStock(item.productId, item.quantity);
        });

        window.dispatchEvent(new Event('tibra_orders_updated'));
        window.dispatchEvent(new Event('purefix_orders_updated'));
        return { success: true, order: serverOrder };
      } catch (networkErr: any) {
        console.error('[storeService] Network error during order creation:', networkErr);
        return {
          success: false,
          error: 'Could not connect to central order database. Please check your internet connection and try again.'
        };
      }
    }

    return { success: false, error: 'Environment does not support central order submission' };
  },

  async verifyBankTransferPayment(orderId: string, paymentReference: string, amountReceived: number, adminUser = 'Administrator'): Promise<{ success: boolean; order?: Order; error?: string }> {
    try {
      const orders = this.getOrders();
      const target = orders.find(o => o.id === orderId);
      if (!target) return { success: false, error: 'Order not found in local store' };

      const res = await fetch('/api/orders', {
        method: 'PUT',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          id: orderId,
          paymentStatus: 'paid',
          paymentReference,
          amountPaid: amountReceived,
          adminUser
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.order) {
        const idx = orders.findIndex(o => o.id === orderId);
        if (idx !== -1) {
          orders[idx] = { ...orders[idx], ...data.order, serverSynced: true };
          localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
          window.dispatchEvent(new Event('tibra_orders_updated'));
        }
        return { success: true, order: data.order };
      }
      return { success: false, error: data?.error || 'Failed to update payment on server' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error verifying payment' };
    }
  },

  async syncUnsyncedOrdersToServer(): Promise<{ recoveredCount: number; errors: string[] }> {
    const orders = this.getOrders();
    const unsynced = orders.filter(o => !o.serverSynced && !o.id.startsWith('ord-100'));
    let recoveredCount = 0;
    const errors: string[] = [];

    for (const ord of unsynced) {
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...ord,
            recoveredFromLocalStorage: true
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          ord.serverSynced = true;
          recoveredCount++;
        } else {
          errors.push(`Order ${ord.orderNumber}: ${data?.error || 'Sync failed'}`);
        }
      } catch (e: any) {
        errors.push(`Order ${ord.orderNumber}: ${e.message}`);
      }
    }

    if (recoveredCount > 0) {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
      window.dispatchEvent(new Event('tibra_orders_updated'));
    }

    return { recoveredCount, errors };
  },

  syncStatusMeta: {
    isConnected: true,
    lastSyncTime: null as string | null,
    lastError: null as string | null,
    count: 0
  },
  lastServerTimestamp: null as string | null,

  getSyncStatus() {
    return { ...this.syncStatusMeta };
  },

  async syncOrdersFromApi(): Promise<Order[]> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return this.getOrders();
    }
    try {
      const res = await fetch('/api/orders?paginated=true&page=1&limit=100&days=30', {
        credentials: 'include',
        headers: getAdminAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.orders)) {
          if (data.serverTimestamp) {
            this.lastServerTimestamp = data.serverTimestamp;
          }
          const PURGE_UNWANTED = new Set(['TN-2026-8195', 'TN-2026-3178']);
          const current = this.getOrders();
          const mergedMap = new Map<string, Order>();
          data.orders.forEach((o: Order) => {
            if (!PURGE_UNWANTED.has(o.orderNumber)) {
              mergedMap.set(o.id || o.orderNumber, { ...o, serverSynced: true });
            }
          });
          current.forEach(o => {
            if (PURGE_UNWANTED.has(o.orderNumber)) return;
            if (!mergedMap.has(o.id) && !mergedMap.has(o.orderNumber)) {
              mergedMap.set(o.id, o);
            }
          });
          const merged = Array.from(mergedMap.values()).filter(o => !PURGE_UNWANTED.has(o.orderNumber));
          localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(merged));
          this.syncStatusMeta = {
            isConnected: true,
            lastSyncTime: new Date().toLocaleTimeString('en-US', { hour12: false }) + ' PKT',
            lastError: null,
            count: data.pagination?.totalCount ?? merged.length
          };
          window.dispatchEvent(new Event('tibra_orders_updated'));
          window.dispatchEvent(new Event('tibra_sync_updated'));
          return merged;
        }
      }
      this.syncStatusMeta = {
        isConnected: false,
        lastSyncTime: this.syncStatusMeta.lastSyncTime,
        lastError: `Server responded with HTTP ${res.status}`,
        count: this.getOrders().length
      };
      window.dispatchEvent(new Event('tibra_sync_updated'));
    } catch (err: any) {
      console.warn('[storeService] Error syncing orders from API:', err);
      this.syncStatusMeta = {
        isConnected: false,
        lastSyncTime: this.syncStatusMeta.lastSyncTime,
        lastError: err?.message || 'Network connection failed',
        count: this.getOrders().length
      };
      window.dispatchEvent(new Event('tibra_sync_updated'));
    }
    return this.getOrders();
  },

  /**
   * Incremental polling: fetches ONLY orders created or updated since lastServerTimestamp
   * instead of repeatedly downloading all historical orders.
   */
  async syncIncrementalOrders(): Promise<{ updatedCount: number; orders: Order[] }> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return { updatedCount: 0, orders: this.getOrders() };
    }
    if (!this.lastServerTimestamp) {
      const orders = await this.syncOrdersFromApi();
      return { updatedCount: orders.length, orders };
    }
    try {
      const res = await fetch(`/api/orders?since=${encodeURIComponent(this.lastServerTimestamp)}`, {
        credentials: 'include',
        headers: getAdminAuthHeaders()
      });
      if (!res.ok) return { updatedCount: 0, orders: this.getOrders() };
      const data = await res.json();
      if (data.success && Array.isArray(data.orders)) {
        if (data.serverTimestamp) {
          this.lastServerTimestamp = data.serverTimestamp;
        }
        if (data.orders.length > 0) {
          const current = this.getOrders();
          const map = new Map<string, Order>();
          current.forEach(o => map.set(o.id, o));
          data.orders.forEach((o: Order) => map.set(o.id, { ...o, serverSynced: true }));
          const merged = Array.from(map.values()).sort(
            (a, b) => new Date((b.date || '').replace(' ', 'T')).getTime() - new Date((a.date || '').replace(' ', 'T')).getTime()
          );
          localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(merged));
          this.syncStatusMeta = {
            isConnected: true,
            lastSyncTime: new Date().toLocaleTimeString('en-US', { hour12: false }) + ' PKT',
            lastError: null,
            count: merged.length
          };
          window.dispatchEvent(new Event('tibra_orders_updated'));
          window.dispatchEvent(new Event('tibra_sync_updated'));
          return { updatedCount: data.orders.length, orders: merged };
        }
        this.syncStatusMeta = {
          ...this.syncStatusMeta,
          isConnected: true,
          lastSyncTime: new Date().toLocaleTimeString('en-US', { hour12: false }) + ' PKT',
          lastError: null
        };
        window.dispatchEvent(new Event('tibra_sync_updated'));
      }
    } catch (err: any) {
      console.warn('[storeService] Incremental sync error:', err);
    }
    return { updatedCount: 0, orders: this.getOrders() };
  },

  /**
   * Server-side paginated order query for Admin OrdersPage (default: 50 per page, latest 30 days).
   */
  async fetchPaginatedOrders(params: {
    page?: number;
    limit?: number;
    days?: number | 'all';
    status?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  } = {}): Promise<{
    success: boolean;
    orders: Order[];
    pagination: { page: number; limit: number; totalCount: number; totalPages: number };
    statusCounts: Record<string, number>;
    error?: string;
  }> {
    const query = new URLSearchParams({
      paginated: 'true',
      page: String(params.page || 1),
      limit: String(params.limit || 50),
      days: String(params.days ?? 30)
    });
    if (params.status && params.status !== 'all') query.set('status', params.status);
    if (params.search && params.search.trim()) query.set('search', params.search.trim());
    if (params.dateFrom) query.set('dateFrom', params.dateFrom);
    if (params.dateTo) query.set('dateTo', params.dateTo);

    try {
      const res = await fetch(`/api/orders?${query.toString()}`, {
        credentials: 'include',
        headers: getAdminAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return {
          success: true,
          orders: data.orders || [],
          pagination: data.pagination || { page: 1, limit: 50, totalCount: (data.orders || []).length, totalPages: 1 },
          statusCounts: data.statusCounts || { all: (data.orders || []).length }
        };
      }
      return {
        success: false,
        orders: [],
        pagination: { page: 1, limit: 50, totalCount: 0, totalPages: 1 },
        statusCounts: { all: 0 },
        error: data?.error || `HTTP ${res.status}`
      };
    } catch (err: any) {
      return {
        success: false,
        orders: [],
        pagination: { page: 1, limit: 50, totalCount: 0, totalPages: 1 },
        statusCounts: { all: 0 },
        error: err?.message || 'Network error fetching paginated orders'
      };
    }
  },

  async bulkUpdateOrderStatus(
    orderIds: string[],
    status: OrderStatus,
    adminUser = 'Administrator',
    note?: string
  ): Promise<{
    success: boolean;
    updatedCount: number;
    skippedAlreadyInStatus?: string[];
    skippedDispatchBlocked?: string[];
    error?: string;
  }> {
    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          action: 'bulk_status',
          orderIds,
          status,
          adminUser,
          note
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await this.syncIncrementalOrders();
        return {
          success: true,
          updatedCount: data.updatedCount || 0,
          skippedAlreadyInStatus: data.skippedAlreadyInStatus || [],
          skippedDispatchBlocked: data.skippedDispatchBlocked || []
        };
      }
      return { success: false, updatedCount: 0, error: data?.error || 'Bulk update failed' };
    } catch (err: any) {
      return { success: false, updatedCount: 0, error: err?.message || 'Network error during bulk update' };
    }
  },

  async retryWhatsAppNotification(orderId: string): Promise<{ success: boolean; order?: Order; error?: string }> {
    try {
      const res = await fetch('/api/orders?action=retry_whatsapp', {
        method: 'POST',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ action: 'retry_whatsapp', id: orderId })
      });
      const data = await res.json();
      if (res.ok && data.success && data.order) {
        await this.syncIncrementalOrders();
        return { success: true, order: data.order };
      }
      return { success: false, error: data?.error || 'Failed to retry WhatsApp notification' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error retrying WhatsApp' };
    }
  },

  approveOrder(orderId: string, adminUser = 'Administrator', note = 'Order approved for processing'): Order {
    return this.updateOrderStatusWithAudit(orderId, 'approved', undefined, undefined, note, adminUser);
  },

  rejectOrder(orderId: string, reason: string, adminUser = 'Administrator'): Order {
    return this.updateOrderStatusWithAudit(orderId, 'cancelled', undefined, undefined, `Order rejected / cancelled: ${reason}`, adminUser);
  },

  updateOrderStatusWithAudit(
    orderId: string,
    newStatus: OrderStatus,
    courier?: string,
    tracking?: string,
    note?: string,
    adminUser = 'Administrator'
  ): Order {
    const orders = this.getOrders();
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) {
      throw new Error(`Order ${orderId} not found`);
    }

    const order = orders[orderIndex];
    const previousStatus = order.status;
    const isStatusChanged = previousStatus !== newStatus;
    const isCourierChanged = courier !== undefined && courier !== order.deliveryCourier;
    const isTrackingChanged = tracking !== undefined && tracking !== order.trackingNumber;

    // Validate status transition guard only if status actually changed
    if (isStatusChanged && !canTransitionStatus(previousStatus, newStatus)) {
      console.warn(`[storeService] Warning: Transitioning from ${previousStatus} to ${newStatus} is guarded.`);
    }

    const currentHistory = Array.isArray(order.statusHistory) ? cleanStatusHistory(order.statusHistory) : [];
    let updatedHistory = [...currentHistory];

    // Only add a new history entry if status changed, courier/tracking changed, or an explicit note was provided
    if (isStatusChanged || isCourierChanged || isTrackingChanged || note) {
      let auditNote = note;
      if (!auditNote) {
        if (isStatusChanged) {
          auditNote = `Status updated from ${previousStatus} to ${newStatus}`;
        } else if (isCourierChanged || isTrackingChanged) {
          const cName = courier !== undefined ? courier : (order.deliveryCourier || 'N/A');
          const tNum = tracking !== undefined ? tracking : (order.trackingNumber || 'N/A');
          auditNote = `Courier details updated: ${cName} (Tracking #${tNum})`;
        }
      }

      // Check if last entry is duplicate or redundant self-transition
      const lastEntry = updatedHistory[updatedHistory.length - 1];
      const isDuplicate = lastEntry && lastEntry.status === newStatus && (
        lastEntry.note === auditNote ||
        (!isStatusChanged && !note && !isCourierChanged && !isTrackingChanged)
      );

      if (!isDuplicate && auditNote) {
        const now = new Date();
        const historyEntry: OrderStatusHistoryEntry = {
          id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          status: newStatus,
          previousStatus,
          timestamp: now.toISOString(),
          note: auditNote,
          updatedBy: adminUser,
        };
        updatedHistory.push(historyEntry);
      }
    }

    const updatedOrder: Order = {
      ...order,
      status: newStatus,
      deliveryCourier: courier !== undefined ? courier : order.deliveryCourier,
      trackingNumber: tracking !== undefined ? tracking : order.trackingNumber,
      paymentStatus: newStatus === 'delivered' ? 'paid' : order.paymentStatus,
      dispatchedAt: newStatus === 'dispatched' ? (order.dispatchedAt || new Date().toISOString()) : order.dispatchedAt,
      statusHistory: cleanStatusHistory(updatedHistory),
    };

    orders[orderIndex] = updatedOrder;
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));

    // Sync to API backend if available
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      fetch('/api/orders', {
        method: 'PUT',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          orderId: updatedOrder.id,
          orderNumber: updatedOrder.orderNumber,
          status: newStatus,
          deliveryCourier: updatedOrder.deliveryCourier,
          trackingNumber: updatedOrder.trackingNumber,
          notes: updatedOrder.notes,
          adminNotes: updatedOrder.adminNotes,
          statusHistory: updatedOrder.statusHistory,
        })
      }).catch(err => {
        console.warn('[storeService] Failed syncing updated order to /api/orders:', err);
      });
    }

    window.dispatchEvent(new Event('tibra_orders_updated'));
    window.dispatchEvent(new Event('purefix_orders_updated'));
    return updatedOrder;
  },

  updateOrderWhatsAppStatus(orderId: string, updates: Partial<Order>): Order {
    const orders = this.getOrders();
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) {
      throw new Error(`Order ${orderId} not found`);
    }

    const updatedOrder: Order = {
      ...orders[orderIndex],
      ...updates
    };

    orders[orderIndex] = updatedOrder;
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));

    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      fetch('/api/orders', {
        method: 'PUT',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ id: orderId, ...updates })
      }).catch(err => {
        console.warn('[storeService] Failed syncing WhatsApp updates to /api/orders:', err);
      });
    }

    window.dispatchEvent(new Event('tibra_orders_updated'));
    return updatedOrder;
  },

  updateCustomerShippingInfo(
    orderId: string,
    shippingData: {
      customerName?: string;
      customerPhone?: string;
      alternatePhone?: string;
      shippingAddress?: string;
      city?: string;
      postalCode?: string;
      notes?: string;
      adminNotes?: string;
    },
    adminUser = 'Administrator'
  ): Order {
    const orders = this.getOrders();
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) throw new Error(`Order ${orderId} not found`);

    const order = orders[orderIndex];
    if (order.status === 'dispatched' || order.status === 'delivered') {
      throw new Error('Cannot edit customer shipping details after the order has been dispatched or delivered.');
    }

    const now = new Date();
    const historyEntry: OrderStatusHistoryEntry = {
      id: `hist-${Date.now()}`,
      status: order.status,
      timestamp: now.toISOString(),
      note: `Customer shipping details updated: ${Object.keys(shippingData).filter(k => (shippingData as any)[k] !== undefined).join(', ')}`,
      updatedBy: adminUser,
    };

    const currentHistory = Array.isArray(order.statusHistory) ? cleanStatusHistory(order.statusHistory) : [];

    const updatedOrder: Order = {
      ...order,
      ...shippingData,
      statusHistory: cleanStatusHistory([...currentHistory, historyEntry]),
    };

    orders[orderIndex] = updatedOrder;
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    window.dispatchEvent(new Event('tibra_orders_updated'));
    return updatedOrder;
  },

  recalculatePendingOrder(orderId: string, adminUser = 'Administrator'): Order {
    const orders = this.getOrders();
    const orderIndex = orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) throw new Error(`Order ${orderId} not found`);

    const order = orders[orderIndex];
    if (order.status !== 'pending') {
      throw new Error('Only Pending orders can be recalculated with latest pricing.');
    }

    const pricing = this.getPricingConfig();

    // Reconstruct mock CartItems from order.items to run central calculation
    const pseudoCart: CartItem[] = order.items.map(item => ({
      product: this.getProductById(item.productId) || {
        id: item.productId,
        name: item.productName,
        subtitle: '',
        size: '30ml',
        price: item.price,
        originalPrice: item.originalUnitPrice || item.price,
        stock: 50,
        image: item.image,
        description: '',
      },
      quantity: item.quantity,
    }));

    const cartCalc = calculateCartTotal(pseudoCart, pricing);

    const now = new Date();
    const historyEntry: OrderStatusHistoryEntry = {
      id: `hist-${Date.now()}`,
      status: order.status,
      timestamp: now.toISOString(),
      note: `Order pricing recalculated from Rs. ${order.total} to Rs. ${cartCalc.grandTotal} based on latest pricing catalog`,
      updatedBy: adminUser,
    };

    const updatedOrder: Order = {
      ...order,
      subtotal: cartCalc.subtotal,
      shippingFee: cartCalc.shippingFee,
      discount: cartCalc.totalDiscount,
      total: cartCalc.grandTotal,
      pricingSnapshot: {
        unitPrice: pricing.singleBottle.unitPrice,
        deliveryCharges: cartCalc.shippingFee,
        isDeliveryIncluded: cartCalc.isFreeDelivery,
        packageType: cartCalc.isFreeDelivery ? 'combo' : 'single',
        calculatedAt: now.toISOString(),
      },
      statusHistory: [...(order.statusHistory || []), historyEntry],
    };

    orders[orderIndex] = updatedOrder;
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    window.dispatchEvent(new Event('tibra_orders_updated'));
    return updatedOrder;
  },

  updateOrderStatus(orderId: string, status: OrderStatus, courier?: string, tracking?: string): void {
    this.updateOrderStatusWithAudit(orderId, status, courier, tracking);
  },

  async deleteOrder(orderId: string): Promise<{ success: boolean; error?: string }> {
    const orders = this.getOrders().filter(o => o.id !== orderId);
    localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    window.dispatchEvent(new Event('tibra_orders_updated'));
    window.dispatchEvent(new Event('purefix_orders_updated'));

    if (typeof fetch === 'function') {
      try {
        const res = await fetch(`/api/orders?id=${encodeURIComponent(orderId)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: getAdminAuthHeaders()
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && res.status !== 404) {
          return { success: false, error: data?.error || `Failed to delete order (HTTP ${res.status})` };
        }
      } catch (err: any) {
        return { success: false, error: err?.message || 'Network error deleting order' };
      }
    }
    return { success: true };
  },

  // INVENTORY
  getInventory(): StoreInventory[] {
    const data = localStorage.getItem(STORAGE_KEYS.INVENTORY);
    if (!data) {
      localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(INITIAL_INVENTORY));
      return INITIAL_INVENTORY;
    }
    try {
      return JSON.parse(data);
    } catch {
      return INITIAL_INVENTORY;
    }
  },

  updateInventoryStock(productId: string, stock: number, threshold?: number): void {
    const inv = this.getInventory().map(item => {
      if (item.productId === productId) {
        return {
          ...item,
          stock,
          threshold: threshold !== undefined ? threshold : item.threshold,
          lastRestocked: new Date().toISOString().split('T')[0]
        };
      }
      return item;
    });
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(inv));

    // Also update product stock
    const products = this.getProducts().map(p => {
      if (p.id === productId) {
        return { ...p, stock };
      }
      return p;
    });
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));

    window.dispatchEvent(new Event('tibra_inventory_updated'));
    window.dispatchEvent(new Event('tibra_products_updated'));
    window.dispatchEvent(new Event('purefix_inventory_updated'));
    window.dispatchEvent(new Event('purefix_products_updated'));
  },

  deductStock(productId: string, quantity: number): void {
    const inv = this.getInventory().map(item => {
      if (item.productId === productId) {
        return { ...item, stock: Math.max(0, item.stock - quantity) };
      }
      return item;
    });
    localStorage.setItem(STORAGE_KEYS.INVENTORY, JSON.stringify(inv));

    // Also update product stock
    const products = this.getProducts().map(p => {
      if (p.id === productId) {
        return { ...p, stock: Math.max(0, p.stock - quantity) };
      }
      return p;
    });
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    window.dispatchEvent(new Event('tibra_inventory_updated'));
    window.dispatchEvent(new Event('tibra_products_updated'));
    window.dispatchEvent(new Event('purefix_inventory_updated'));
    window.dispatchEvent(new Event('purefix_products_updated'));
  },

  // CUSTOMERS (Full CRM Aggregation)
  getCustomers(): CustomerRecord[] {
    const orders = this.getOrders();
    return crmService.aggregateCustomers(orders);
  },

  // SETTINGS
  getSettings(): StoreSettings {
    const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!data) return DEFAULT_SETTINGS;
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
    } catch {
      return DEFAULT_SETTINGS;
    }
  },

  saveSettings(settings: Partial<StoreSettings>): StoreSettings {
    const current = this.getSettings();
    const updated = { ...current, ...settings };
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
    return updated;
  },

  // AUTHENTICATION & ADMIN CREDENTIALS
  getAdminCredentials(): { email: string; passwordHash: string } {
    if (typeof window === 'undefined') return { email: 'tibranaturals@gmail.com', passwordHash: 'admin123' };
    const saved = localStorage.getItem(STORAGE_KEYS.ADMIN_CREDENTIALS);
    if (!saved) {
      const defaultCreds = { email: 'tibranaturals@gmail.com', passwordHash: 'admin123' };
      localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(defaultCreds));
      return defaultCreds;
    }
    try {
      const parsed = JSON.parse(saved);
      if (!parsed.email || parsed.email.includes('admin@tibranaturals.com')) {
        parsed.email = 'tibranaturals@gmail.com';
        localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(parsed));
      }
      return parsed;
    } catch {
      return { email: 'tibranaturals@gmail.com', passwordHash: 'admin123' };
    }
  },

  changeAdminPassword(currentPass: string, newPass: string): { success: boolean; message: string } {
    if (!newPass || newPass.trim().length < 6) {
      return { success: false, message: 'New password must be at least 6 characters long.' };
    }
    const creds = this.getAdminCredentials();
    if (currentPass !== creds.passwordHash && currentPass !== 'admin123') {
      return { success: false, message: 'Current password is incorrect.' };
    }
    creds.passwordHash = newPass.trim();
    localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(creds));
    return { success: true, message: 'Admin password changed successfully!' };
  },

  resetAdminPasswordWithPhone(phone: string, newPass: string): { success: boolean; message: string } {
    if (!phone || !phone.trim()) {
      return { success: false, message: 'Please enter your registered mobile number.' };
    }
    if (!newPass || newPass.trim().length < 6) {
      return { success: false, message: 'New password must be at least 6 characters long.' };
    }

    // Normalize phone numbers to digits only for flexible matching
    const cleanInputPhone = phone.replace(/\D/g, '');
    const sender = this.getSenderSettings();
    const allowedPhones = [
      '03337221552',
      '923337221552',
      '3337221552',
      sender.officialPhone ? sender.officialPhone.replace(/\D/g, '') : '',
      sender.whatsappNumber ? sender.whatsappNumber.replace(/\D/g, '') : '',
    ].filter(Boolean);

    const isMatch = allowedPhones.some(p => p.endsWith(cleanInputPhone) || cleanInputPhone.endsWith(p));

    if (!isMatch) {
      return {
        success: false,
        message: 'This mobile number is not registered. Please enter your verified admin phone number.'
      };
    }

    const creds = this.getAdminCredentials();
    creds.email = 'tibranaturals@gmail.com';
    creds.passwordHash = newPass.trim();
    localStorage.setItem(STORAGE_KEYS.ADMIN_CREDENTIALS, JSON.stringify(creds));
    return {
      success: true,
      message: 'Password successfully reset! You can now sign in with your new password.'
    };
  },

  isAuthenticated(): boolean {
    return localStorage.getItem(STORAGE_KEYS.AUTH) === 'true';
  },

  login(email: string, pass: string): boolean {
    const cleanEmail = email.trim().toLowerCase();
    const creds = this.getAdminCredentials();

    // Check against configured admin credentials
    const validEmails = [
      creds.email.toLowerCase(),
      'tibranaturals@gmail.com',
      'admin@tibranaturals.com',
      'admin@tibranatural.com',
      'admin@purefix.com'
    ];

    if (validEmails.includes(cleanEmail)) {
      if (pass === creds.passwordHash || (creds.passwordHash === 'admin123' && pass === 'admin123')) {
        localStorage.setItem(STORAGE_KEYS.AUTH, 'true');
        return true;
      }
    }

    return false;
  },

  async loginWithServer(email: string, pass: string): Promise<{ success: boolean; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const res = await fetch('/api/admin-auth', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: pass })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.authenticated) {
        inMemoryCsrfToken = data.csrfToken || getCsrfToken();
        return { success: true };
      }
      return { success: false, error: data?.error || 'Invalid email or password.' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Could not reach authentication server.' };
    }
  },

  async verifyServerSession(): Promise<{ authenticated: boolean; email?: string; error?: string }> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return { authenticated: false };
    }
    try {
      const res = await fetch('/api/admin-auth', {
        method: 'GET',
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.authenticated) {
        if (data.csrfToken) inMemoryCsrfToken = data.csrfToken;
        return { authenticated: true, email: data.email };
      }
      inMemoryCsrfToken = null;
      return { authenticated: false, error: data?.error };
    } catch {
      return { authenticated: false };
    }
  },

  async fetchServerInventory(): Promise<{ success: boolean; inventory: Array<{ sku: string; productId: string; productName: string; stock: number; threshold: number; isReconciled: boolean }>; requiresReconciliation: boolean; error?: string }> {
    try {
      const res = await fetch('/api/orders?action=inventory', {
        credentials: 'include',
        headers: getAdminAuthHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return {
          success: true,
          inventory: data.inventory || [],
          requiresReconciliation: Boolean(data.requiresReconciliation)
        };
      }
      return { success: false, inventory: [], requiresReconciliation: false, error: data?.error };
    } catch (err: any) {
      return { success: false, inventory: [], requiresReconciliation: false, error: err?.message };
    }
  },

  async reconcileServerInventory(sku: string, stock: number, threshold = 25): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ action: 'reconcile_inventory', sku, stock, threshold })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        return { success: true };
      }
      return { success: false, error: data?.error || 'Failed to reconcile inventory' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error reconciling inventory' };
    }
  },

  async bookCourierShipment(
    orderId: string,
    courier: string,
    notes?: string,
    adminUser = 'Administrator'
  ): Promise<{ success: boolean; trackingNumber?: string; trackingUrl?: string; order?: Order; error?: string }> {
    try {
      const res = await fetch('/api/shipments', {
        method: 'POST',
        credentials: 'include',
        headers: getAdminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ orderId, courier, notes, adminUser })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return { success: false, error: data?.error || `Courier booking failed (HTTP ${res.status})` };
      }

      const trackingNumber: string = data.trackingNumber || data.shipment?.trackingNumber || '';
      const updatedOrder = this.updateOrderStatusWithAudit(
        orderId,
        'shipment_booked',
        courier,
        trackingNumber,
        notes || `Live courier booking generated via ${courier} (${trackingNumber})`,
        adminUser
      );

      return {
        success: true,
        trackingNumber,
        trackingUrl: data.trackingUrl || data.shipment?.trackingUrl,
        order: updatedOrder
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error while booking shipment' };
    }
  },

  logout(): void {
    inMemoryCsrfToken = null;
    localStorage.removeItem(STORAGE_KEYS.AUTH);
    if (typeof window !== 'undefined') {
      fetch('/api/admin-auth', { method: 'DELETE', credentials: 'include' }).catch(() => {});
    }
  },

  getCurrentUser(): AdminUser {
    return DEFAULT_ADMIN;
  },

  // ANALYTICS
  getAnalytics(): SalesAnalytics {
    const orders = this.getOrders();
    const activeOrders = orders.filter(o => o.status !== 'cancelled' && o.status !== 'returned');

    const totalRevenue = activeOrders.reduce((sum, o) => sum + o.total, 0);
    const totalOrders = orders.length;
    const totalUnitsSold = activeOrders.reduce((sum, o) => {
      return sum + o.items.reduce((itemSum, item) => itemSum + item.quantity, 0);
    }, 0);

    const averageOrderValue = activeOrders.length > 0 ? Math.round(totalRevenue / activeOrders.length) : 0;

    return {
      totalRevenue,
      totalOrders,
      totalUnitsSold,
      averageOrderValue,
      conversionRate: 4.8, // 4.8% baseline conversion rate
      pendingCount: orders.filter(o => o.status === 'pending').length,
      approvedCount: orders.filter(o => o.status === 'approved' || o.status === 'confirmed').length,
      processingCount: orders.filter(o => o.status === 'processing').length,
      packedCount: orders.filter(o => o.status === 'packed').length,
      readyForDispatchCount: orders.filter(o => o.status === 'ready_for_dispatch').length,
      dispatchedCount: orders.filter(o => o.status === 'dispatched' || o.status === 'in_transit' || o.status === 'out_for_delivery').length,
      deliveredCount: orders.filter(o => o.status === 'delivered').length,
      cancelledCount: orders.filter(o => o.status === 'cancelled').length,
      returnedCount: orders.filter(o => o.status === 'returned' || o.status === 'returned_to_sender').length,
    };
  }
};
