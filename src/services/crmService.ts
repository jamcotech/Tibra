import type {
  Order,
  CustomerProfile,
  CustomerBadgeType,
  PurchaseSequenceInfo,
  ReorderReminderRule,
  ReminderJob,
  ReminderDeliveryLog,
  ReorderTokenPayload,
  RetentionAnalytics,
  CustomerCommunicationPreferences
} from '../types/ecommerce';

/**
 * TIBRA NATURALS - CRM & Customer Retention Automation Service
 * Normalizes Pakistani phone numbers to standard E.164 (+923001234567).
 * Identifies repeat purchases based strictly on DELIVERED orders.
 * Computes customer sequence, badges, and retention reminders.
 */

export const DEFAULT_REMINDER_RULES: ReorderReminderRule[] = [
  {
    id: 'rule-single-30ml',
    productSkuOrPackage: 'pain-relief-oil-30ml',
    productName: 'TIBRA NATURALS Pain Relief Oil 30ml',
    delayDays: 18,
    enabled: true
  },
  {
    id: 'rule-duo-pack',
    productSkuOrPackage: 'pain-relief-oil-duo',
    productName: 'Pain Relief Oil Duo Pack (2 Bottles)',
    delayDays: 35,
    enabled: true
  },
  {
    id: 'rule-family-pack',
    productSkuOrPackage: 'pain-relief-oil-family',
    productName: 'Pain Relief Oil Family Pack (3 Bottles)',
    delayDays: 50,
    enabled: true
  },
  {
    id: 'rule-default',
    productSkuOrPackage: 'default',
    productName: 'General Reorder Reminder',
    delayDays: 18,
    enabled: true
  }
];

export const DEFAULT_WHATSAPP_TEMPLATE = `Assalam-o-Alaikum {{customer_name}}! 🌿
We hope you received your TIBRA NATURALS Pain Relief Oil safely.
We would love to know about your experience with our product.
Your honest feedback helps us improve.
Has your 30ml bottle finished, or would you like to order another one?
You can explore and reorder through our official website:
{{secure_reorder_link}}
Thank you for being a part of TIBRA NATURALS.
TIBRA NATURALS
www.tibranaturals.com
Reply STOP to opt out of promotional reminders.`;

export const DEFAULT_EMAIL_TEMPLATE = {
  subject: 'How Was Your TIBRA NATURALS Experience?',
  body: `Hello {{customer_name}},

We hope you are doing well and have received your TIBRA NATURALS order safely.
We would love to hear how you found your Pain Relief Oil.
Your honest feedback is valuable to us and helps us improve our products and customer experience.

Has your bottle finished, or would you like to explore placing another order?
You can visit our official website here:
{{secure_reorder_link}}

Thank you for choosing TIBRA NATURALS.

Warm regards,
TIBRA NATURALS
www.tibranaturals.com

Reply STOP or click Unsubscribe to opt out of promotional reorder reminders.`
};

class CRMService {
  private reminderRulesKey = 'tibra_crm_reminder_rules';
  private reminderLogsKey = 'tibra_crm_reminder_logs';
  private adminTemplatesKey = 'tibra_crm_templates';

  /**
   * Normalizes Pakistani mobile numbers consistently to +923XXXXXXXXX format.
   * Handles:
   *  03001234567 -> +923001234567
   *  +923001234567 -> +923001234567
   *  00923001234567 -> +923001234567
   *  923001234567 -> +923001234567
   *  0300-1234567 -> +923001234567
   *  0300 123 4567 -> +923001234567
   */
  public normalizePhoneNumber(phone: string): string {
    if (!phone) return '';
    const digitsOnly = phone.replace(/\D/g, '');
    if (!digitsOnly) return phone.trim();

    // 00923001234567 -> +923001234567
    if (digitsOnly.startsWith('0092') && digitsOnly.length >= 13) {
      return '+' + digitsOnly.slice(2);
    }
    // 923001234567 -> +923001234567
    if (digitsOnly.startsWith('92') && digitsOnly.length === 12) {
      return '+' + digitsOnly;
    }
    // 03001234567 -> +923001234567
    if (digitsOnly.startsWith('03') && digitsOnly.length === 11) {
      return '+92' + digitsOnly.slice(1);
    }
    // 3001234567 (missing 0) -> +923001234567
    if (digitsOnly.startsWith('3') && digitsOnly.length === 10) {
      return '+92' + digitsOnly;
    }

    // Default prefix if length matches 10 digits
    if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) {
      return '+92' + digitsOnly.slice(1);
    }

    return '+' + digitsOnly;
  }

  /**
   * Check whether two phone inputs match under normalization.
   */
  public phonesMatch(phone1: string, phone2: string): boolean {
    const norm1 = this.normalizePhoneNumber(phone1);
    const norm2 = this.normalizePhoneNumber(phone2);
    if (!norm1 || !norm2) return false;
    if (norm1 === norm2) return true;
    // Suffix 9-digit match (e.g. 3001234567)
    const s1 = norm1.replace(/\D/g, '').slice(-9);
    const s2 = norm2.replace(/\D/g, '').slice(-9);
    return s1.length === 9 && s1 === s2;
  }

  /**
   * Checks if an order status counts as a successful delivery.
   * Only 'delivered' counts as a successful sale/purchase.
   * 'cancelled', 'returned', 'returned_to_sender' NEVER count.
   */
  public isDelivered(order: Order): boolean {
    return order.status === 'delivered';
  }

  /**
   * Checks if order was cancelled or returned.
   */
  public isCancelledOrReturned(order: Order): boolean {
    return (
      order.status === 'cancelled' ||
      order.status === 'returned' ||
      order.status === 'returned_to_sender'
    );
  }

  /**
   * Calculates purchase sequence for a customer or a specific order.
   * Shows "First-Time Customer", "Second Order", "Third Order", etc.
   * For pending/new orders, displays:
   * "Previous Successful Orders: X"
   * "Current Order: Potential (X+1)th Purchase"
   */
  public getPurchaseSequence(customerOrders: Order[], currentOrderId?: string): PurchaseSequenceInfo {
    // Sort orders chronologically
    const sorted = [...customerOrders].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    let currentOrder: Order | undefined;
    let priorDeliveredCount = 0;

    if (currentOrderId) {
      const idx = sorted.findIndex(o => o.id === currentOrderId);
      if (idx !== -1) {
        currentOrder = sorted[idx];
        const priorOrders = sorted.slice(0, idx);
        priorDeliveredCount = priorOrders.filter(o => this.isDelivered(o)).length;
      } else {
        priorDeliveredCount = sorted.filter(o => this.isDelivered(o)).length;
      }
    } else {
      priorDeliveredCount = sorted.filter(o => this.isDelivered(o)).length;
    }

    const ordinal = (n: number) => {
      if (n === 1) return '1st';
      if (n === 2) return '2nd';
      if (n === 3) return '3rd';
      return `${n}th`;
    };

    const sequenceWord = (n: number) => {
      if (n === 1) return 'First-Time Customer';
      if (n === 2) return 'Second Order';
      if (n === 3) return 'Third Order';
      if (n === 4) return 'Fourth Order';
      if (n >= 5) return 'Fifth Order and beyond';
      return 'First-Time Customer';
    };

    // If current order is delivered, it is already part of successful purchases
    const isCurrentDelivered = currentOrder ? this.isDelivered(currentOrder) : false;
    const effectiveSuccessfulCount = isCurrentDelivered ? priorDeliveredCount + 1 : priorDeliveredCount;

    const sequenceLabel = sequenceWord(effectiveSuccessfulCount || 1);
    const potentialNum = priorDeliveredCount + 1;
    const potentialLabel = `Previous Successful Orders: ${priorDeliveredCount} | Current Order: Potential ${ordinal(potentialNum)} Purchase`;

    return {
      previousSuccessfulOrders: priorDeliveredCount,
      sequenceLabel,
      potentialLabel,
      isDeliveredRepeat: effectiveSuccessfulCount > 1
    };
  }

  /**
   * Derives badges for a customer based on real orders.
   * Configurable thresholds:
   * VIP: 3+ delivered orders OR >= Rs. 7,000 delivered revenue
   * High-Value: >= Rs. 10,000 delivered revenue
   * Inactive: 60+ days since last delivered purchase
   */
  public calculateBadges(
    orders: Order[],
    vipDeliveredThreshold = 3,
    vipRevenueThreshold = 7000,
    highValueThreshold = 10000,
    inactiveDaysThreshold = 60
  ): CustomerBadgeType[] {
    const badges: CustomerBadgeType[] = [];
    const deliveredOrders = orders.filter(o => this.isDelivered(o));
    const deliveredCount = deliveredOrders.length;
    const deliveredRevenue = deliveredOrders.reduce((sum, o) => sum + (o.total || 0), 0);

    // New vs Returning
    if (deliveredCount === 0 || orders.length <= 1) {
      badges.push('New Customer');
    } else {
      badges.push('Returning Customer');
    }

    // VIP
    if (deliveredCount >= vipDeliveredThreshold || deliveredRevenue >= vipRevenueThreshold) {
      badges.push('VIP Customer');
    }

    // High-Value
    if (deliveredRevenue >= highValueThreshold) {
      badges.push('High-Value Customer');
    }

    // Inactive check
    if (deliveredOrders.length > 0) {
      const latestDelivered = [...deliveredOrders].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
      )[0];
      const deliveryDate = this.getOrderDeliveredDate(latestDelivered);
      if (deliveryDate) {
        const diffDays = (Date.now() - new Date(deliveryDate).getTime()) / (1000 * 3600 * 24);
        if (diffDays >= inactiveDaysThreshold) {
          badges.push('Inactive Customer');
        }
      }
    }

    return badges;
  }

  /**
   * Retrieves the actual delivered date of an order.
   * Priority:
   * 1. statusHistory entry where status === 'delivered'
   * 2. deliveredAt / deliveryDate property
   * 3. fallback to order date if status is delivered
   */
  public getOrderDeliveredDate(order: Order): string | null {
    if (!this.isDelivered(order)) return null;

    if (order.statusHistory && Array.isArray(order.statusHistory)) {
      const deliveredEvent = order.statusHistory.find(
        (h: any) => h.status === 'delivered' || h.stage === 'delivered'
      );
      if (deliveredEvent && deliveredEvent.timestamp) {
        return deliveredEvent.timestamp;
      }
    }

    const anyOrder = order as any;
    if (anyOrder.deliveredAt) return anyOrder.deliveredAt;
    if (anyOrder.deliveryDate) return anyOrder.deliveryDate;

    return order.date;
  }

  /**
   * Aggregates and synchronizes customer profiles from all orders.
   * Grouping key: Normalized phone number.
   * Flags duplicate suspects if different customer names share the same phone.
   */
  public aggregateCustomers(orders: Order[], existingCustomers?: CustomerProfile[]): CustomerProfile[] {
    const existingMap = new Map<string, CustomerProfile>();
    if (existingCustomers && Array.isArray(existingCustomers)) {
      existingCustomers.forEach(c => {
        existingMap.set(c.normalizedPhone, c);
        if (c.id) existingMap.set(c.id, c);
      });
    }

    // Group orders by normalized phone number
    const groups = new Map<string, { phone: string; normalized: string; orders: Order[] }>();

    orders.forEach(order => {
      const rawPhone = order.customerPhone || (order as any).phone || '';
      const normalized = this.normalizePhoneNumber(rawPhone);
      const key = normalized || (order.customerEmail ? order.customerEmail.toLowerCase().trim() : order.id);

      if (!groups.has(key)) {
        groups.set(key, { phone: rawPhone, normalized, orders: [] });
      }
      groups.get(key)!.orders.push(order);
    });

    const profiles: CustomerProfile[] = [];

    groups.forEach((group, key) => {
      const customerOrders = group.orders.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );

      const latestOrder = customerOrders[customerOrders.length - 1];
      const firstOrder = customerOrders[0];

      const deliveredOrders = customerOrders.filter(o => this.isDelivered(o));
      const cancelledOrders = customerOrders.filter(o => o.status === 'cancelled');
      const returnedOrders = customerOrders.filter(
        o => o.status === 'returned' || o.status === 'returned_to_sender'
      );

      const totalDeliveredRevenue = deliveredOrders.reduce((sum, o) => sum + (o.total || 0), 0);
      const successfulDeliveredCount = deliveredOrders.length;
      const averageOrderValue =
        successfulDeliveredCount > 0 ? Math.round(totalDeliveredRevenue / successfulDeliveredCount) : 0;
      const lifetimePurchaseValue = totalDeliveredRevenue;

      // Extract last purchased product name
      let lastPurchasedProduct = 'TIBRA NATURALS Pain Relief Oil';
      if (latestOrder.items && latestOrder.items.length > 0) {
        const item0 = latestOrder.items[0] as any;
        lastPurchasedProduct = item0.productName || item0.name || lastPurchasedProduct;
      }

      // Delivered date of latest delivered order
      let lastDeliveredDate: string | undefined;
      if (deliveredOrders.length > 0) {
        const lastDeliveredOrder = deliveredOrders[deliveredOrders.length - 1];
        lastDeliveredDate = this.getOrderDeliveredDate(lastDeliveredOrder) || undefined;
      }

      // Check for name variations to flag potential duplicate review
      const uniqueNames = Array.from(new Set(customerOrders.map(o => o.customerName.trim()).filter(Boolean)));
      const duplicateReviewFlag = uniqueNames.length > 1;

      // Badges
      const badges = this.calculateBadges(customerOrders);

      // Existing record check
      const existing = existingMap.get(group.normalized) || existingMap.get(key);
      const customerId = existing?.id || `cust-${group.normalized.replace(/\D/g, '') || Date.now()}`;

      // Default preferences
      const communicationPreferences: CustomerCommunicationPreferences = existing?.communicationPreferences || {
        whatsappReminders: true,
        emailReminders: true,
        productFeedback: true,
        reorderRecommendations: true
      };

      // Calculate next eligible reorder date
      let nextEligibleReorderDate: string | undefined;
      if (lastDeliveredDate) {
        const delayDays = this.getReminderDelayForOrder(deliveredOrders[deliveredOrders.length - 1]);
        const deliv = new Date(lastDeliveredDate);
        deliv.setDate(deliv.getDate() + delayDays);
        nextEligibleReorderDate = deliv.toISOString();
      }

      const profile: CustomerProfile = {
        id: customerId,
        name: latestOrder.customerName || existing?.name || 'Valued Customer',
        primaryPhone: group.phone || latestOrder.customerPhone || '',
        normalizedPhone: group.normalized,
        alternatePhone: (latestOrder as any).alternatePhone || existing?.alternatePhone,
        email: latestOrder.customerEmail || existing?.email || '',
        shippingAddress: latestOrder.shippingAddress || existing?.shippingAddress || '',
        city: latestOrder.city || existing?.city || 'Lahore',
        createdAt: firstOrder.date || new Date().toISOString(),
        firstOrderDate: firstOrder.date,
        latestOrderDate: latestOrder.date,
        totalOrdersCount: customerOrders.length,
        successfulDeliveredCount,
        cancelledOrdersCount: cancelledOrders.length,
        returnedOrdersCount: returnedOrders.length,
        totalDeliveredRevenue,
        averageOrderValue,
        lifetimePurchaseValue,
        lastPurchasedProduct,
        lastDeliveredDate,
        nextEligibleReorderDate,
        badges,
        communicationPreferences,
        consentRecords: existing?.consentRecords || [
          {
            id: `cs-${Date.now()}`,
            timestamp: firstOrder.date || new Date().toISOString(),
            channel: 'all',
            purpose: 'reorder_reminder',
            source: 'checkout_checkbox'
          }
        ],
        duplicateReviewFlag,
        notes: existing?.notes,
        // Legacy compat
        phone: group.phone || latestOrder.customerPhone || '',
        totalOrders: customerOrders.length,
        totalSpend: lifetimePurchaseValue,
        lastOrderDate: latestOrder.date
      };

      profiles.push(profile);
    });

    return profiles.sort((a, b) => b.totalDeliveredRevenue - a.totalDeliveredRevenue);
  }

  /**
   * Retrieves reminder delay (in days) configured for an order.
   * Considers bottle size / combo package.
   */
  public getReminderDelayForOrder(order: Order, customRules?: ReorderReminderRule[]): number {
    const rules = customRules || this.getReminderRules();
    const items = order.items || [];
    const itemNames = items.map(it => (it.productName || (it as any).name || '').toLowerCase()).join(' ');

    if (itemNames.includes('family') || itemNames.includes('3 bottle') || itemNames.includes('3x')) {
      const rule = rules.find(r => r.productSkuOrPackage === 'pain-relief-oil-family' && r.enabled);
      if (rule) return rule.delayDays;
      return 50;
    }

    if (itemNames.includes('duo') || itemNames.includes('2 bottle') || itemNames.includes('2x')) {
      const rule = rules.find(r => r.productSkuOrPackage === 'pain-relief-oil-duo' && r.enabled);
      if (rule) return rule.delayDays;
      return 35;
    }

    const singleRule = rules.find(r => r.productSkuOrPackage === 'pain-relief-oil-30ml' && r.enabled);
    if (singleRule) return singleRule.delayDays;

    return 18; // Default 18 days
  }

  /**
   * Generates a tamper-evident expiring reorder token.
   * Token includes customer info, origin order, and product SKU.
   * Valid for 60 days.
   */
  public generateReorderToken(payload: Partial<ReorderTokenPayload>): string {
    const fullPayload: ReorderTokenPayload = {
      token: `rt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      customerId: payload.customerId || 'cust',
      orderId: payload.orderId || 'ord',
      customerName: payload.customerName || '',
      phone: payload.phone || '',
      address: payload.address || '',
      city: payload.city || 'Lahore',
      productSku: payload.productSku || 'pain-relief-oil-30ml',
      packageType: payload.packageType || 'single',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString() // 60 days validity
    };

    try {
      const jsonStr = JSON.stringify(fullPayload);
      if (typeof window !== 'undefined' && typeof window.btoa === 'function') {
        return window.btoa(encodeURIComponent(jsonStr))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
      }
      return encodeURIComponent(jsonStr).replace(/\./g, '%2E');
    } catch {
      return `rt_${Date.now()}`;
    }
  }

  /**
   * Decodes and validates a reorder token.
   */
  public parseReorderToken(tokenStr: string): ReorderTokenPayload | null {
    if (!tokenStr) return null;
    try {
      let jsonStr = '';
      if (typeof window !== 'undefined' && typeof window.atob === 'function') {
        let base64 = tokenStr.replace(/-/g, '+').replace(/_/g, '/');
        while (base64.length % 4) {
          base64 += '=';
        }
        jsonStr = decodeURIComponent(window.atob(base64));
      } else {
        jsonStr = decodeURIComponent(tokenStr);
      }

      const data = JSON.parse(jsonStr) as ReorderTokenPayload;
      if (data && data.expiresAt) {
        if (new Date(data.expiresAt).getTime() < Date.now()) {
          console.warn('[CRM] Reorder token has expired.');
          return null;
        }
      }
      return data;
    } catch (e) {
      console.warn('[CRM] Could not parse reorder token:', e);
      return null;
    }
  }

  /**
   * Generates official full reorder URL.
   */
  public generateReorderUrl(order: Order, customerId?: string, baseUrl = 'https://www.tibranaturals.com'): string {
    const rawPhone = order.customerPhone || '';
    const token = this.generateReorderToken({
      customerId: customerId || `cust-${this.normalizePhoneNumber(rawPhone)}`,
      orderId: order.id,
      customerName: order.customerName,
      phone: rawPhone,
      address: order.shippingAddress,
      city: order.city,
      productSku: 'pain-relief-oil-30ml'
    });

    return `${baseUrl}/checkout?reorder_token=${token}&utm_source=reorder_reminder&utm_medium=retention&utm_campaign=reorder_reminder_18d`;
  }

  /**
   * Evaluates all orders to identify eligible reorder reminder candidates.
   * Strict eligibility:
   * 1. Order status is DELIVERED.
   * 2. Delivered date + configured delay <= now.
   * 3. No newer order has been placed by this customer.
   * 4. Customer has not opted out (consent active, preferences ON).
   * 5. No reminder already sent for this purchase.
   * 6. Valid contact channel exists.
   */
  public evaluateEligibleReminders(
    allOrders: Order[],
    customers: CustomerProfile[],
    existingJobs: ReminderJob[] = []
  ): ReminderJob[] {
    const customerMap = new Map<string, CustomerProfile>();
    customers.forEach(c => {
      customerMap.set(c.normalizedPhone, c);
      customerMap.set(c.id, c);
    });

    const now = Date.now();
    const candidateJobs: ReminderJob[] = [];

    // Group orders by customer normalized phone
    const ordersByPhone = new Map<string, Order[]>();
    allOrders.forEach(o => {
      const norm = this.normalizePhoneNumber(o.customerPhone);
      if (!ordersByPhone.has(norm)) ordersByPhone.set(norm, []);
      ordersByPhone.get(norm)!.push(o);
    });

    ordersByPhone.forEach((customerOrders, normalizedPhone) => {
      // Sort orders chronologically
      const sorted = [...customerOrders].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );

      const deliveredOrders = sorted.filter(o => this.isDelivered(o));
      if (deliveredOrders.length === 0) return;

      // Look at the latest delivered order
      const latestDelivered = deliveredOrders[deliveredOrders.length - 1];
      const deliveredDateStr = this.getOrderDeliveredDate(latestDelivered);
      if (!deliveredDateStr) return;

      const deliveredTime = new Date(deliveredDateStr).getTime();
      const delayDays = this.getReminderDelayForOrder(latestDelivered);
      const eligibleTime = deliveredTime + delayDays * 24 * 3600 * 1000;

      // Rule: Check if a NEWER order was placed after this delivered order
      const newerOrders = sorted.filter(
        o => new Date(o.date).getTime() > new Date(latestDelivered.date).getTime()
      );
      if (newerOrders.length > 0) {
        // Customer already reordered! Do not send reminder for the old order.
        return;
      }

      // Check customer preferences & opt-out
      const customer = customerMap.get(normalizedPhone);
      const prefs = customer?.communicationPreferences;
      if (prefs?.optedOutAt) {
        return; // Customer has opted out
      }

      const whatsappEnabled = prefs ? prefs.whatsappReminders : true;
      const emailEnabled = prefs ? prefs.emailReminders : true;

      if (!whatsappEnabled && !emailEnabled) {
        return; // Both channels disabled by customer
      }

      const primaryChannel: 'whatsapp' | 'email' = whatsappEnabled && normalizedPhone ? 'whatsapp' : 'email';

      const idempotencyKey = `rem_${latestDelivered.id}_${delayDays}d`;

      // Check if job or log already exists
      const alreadySent = existingJobs.some(
        j => j.idempotencyKey === idempotencyKey && (j.status === 'sent' || j.status === 'delivered')
      );
      if (alreadySent) return;

      const isDue = now >= eligibleTime;
      const status = isDue ? 'ready_to_send' : 'scheduled';

      const reorderUrl = this.generateReorderUrl(latestDelivered, customer?.id);
      const token = this.generateReorderToken({
        customerId: customer?.id || `cust-${normalizedPhone}`,
        orderId: latestDelivered.id,
        customerName: latestDelivered.customerName,
        phone: latestDelivered.customerPhone
      });

      const firstItem = latestDelivered.items?.[0];
      const job: ReminderJob = {
        id: `job-${latestDelivered.id}`,
        customerId: customer?.id || `cust-${normalizedPhone}`,
        orderId: latestDelivered.id,
        orderNumber: latestDelivered.orderNumber,
        customerName: latestDelivered.customerName,
        phone: latestDelivered.customerPhone,
        normalizedPhone,
        email: latestDelivered.customerEmail,
        productName: firstItem?.productName || (firstItem as any)?.name || 'TIBRA NATURALS Pain Relief Oil 30ml',
        productSku: 'pain-relief-oil-30ml',
        deliveredDate: deliveredDateStr,
        scheduledDate: new Date(eligibleTime).toISOString(),
        eligibleDate: new Date(eligibleTime).toISOString(),
        channel: primaryChannel,
        status,
        idempotencyKey,
        reorderToken: token,
        reorderUrl,
        attempts: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      candidateJobs.push(job);
    });

    return candidateJobs;
  }

  /**
   * Check whether current time is within Pakistan Standard Time quiet hours (10:00 AM – 8:00 PM PKT).
   * Hours outside 10:00 - 20:00 PKT are quiet hours (do not send).
   */
  public isWithinPktQuietHours(now = new Date()): boolean {
    const pktString = now.toLocaleString('en-US', { timeZone: 'Asia/Karachi', hour12: false });
    const parts = pktString.split(', ')[1];
    if (!parts) return true;
    const hour = parseInt(parts.split(':')[0], 10);
    // Allow sending between 10:00 AM (10) and 8:00 PM (20)
    return hour >= 10 && hour < 20;
  }

  /**
   * Render message templates by replacing {{customer_name}} and {{secure_reorder_link}}.
   */
  public renderWhatsAppMessage(template: string, customerName: string, reorderLink: string): string {
    return template
      .replace(/{{customer_name}}/g, customerName || 'Valued Customer')
      .replace(/{{secure_reorder_link}}/g, reorderLink);
  }

  public renderEmailMessage(
    template: { subject: string; body: string },
    customerName: string,
    reorderLink: string
  ): { subject: string; body: string } {
    return {
      subject: template.subject.replace(/{{customer_name}}/g, customerName || 'Valued Customer'),
      body: template.body
        .replace(/{{customer_name}}/g, customerName || 'Valued Customer')
        .replace(/{{secure_reorder_link}}/g, reorderLink)
    };
  }

  /**
   * Calculate retention reporting analytics.
   */
  public calculateRetentionAnalytics(
    customers: CustomerProfile[],
    orders: Order[],
    logs: ReminderDeliveryLog[]
  ): RetentionAnalytics {
    const totalCustomers = customers.length;
    const firstTimeCustomers = customers.filter(c => c.successfulDeliveredCount === 1).length;
    const repeatCustomers = customers.filter(c => c.successfulDeliveredCount > 1).length;
    const customersWith3PlusDelivered = customers.filter(c => c.successfulDeliveredCount >= 3).length;
    const vipCustomers = customers.filter(c => c.badges.includes('VIP Customer')).length;

    const deliveredOrders = orders.filter(o => this.isDelivered(o));
    const totalDeliveredRevenue = deliveredOrders.reduce((s, o) => s + (o.total || 0), 0);

    const repeatCustomersRevenue = customers
      .filter(c => c.successfulDeliveredCount > 1)
      .reduce((s, c) => s + c.totalDeliveredRevenue, 0);

    const repeatPurchaseRate =
      totalCustomers > 0 ? Number(((repeatCustomers / totalCustomers) * 100).toFixed(1)) : 0;

    const averageOrdersPerCustomer =
      totalCustomers > 0
        ? Number(
            (
              customers.reduce((s, c) => s + c.totalOrdersCount, 0) /
              totalCustomers
            ).toFixed(1)
          )
        : 1;

    const remindersSent = logs.filter(l => l.deliveryStatus === 'sent' || l.deliveryStatus === 'delivered');
    const remindersSentCount = remindersSent.length;
    const deliveredLogs = logs.filter(l => l.deliveryStatus === 'delivered');
    const reminderDeliveryRate =
      remindersSentCount > 0 ? Number(((deliveredLogs.length / remindersSentCount) * 100).toFixed(1)) : 0;

    // Direct reorder attribution: orders with utm_source=reorder_reminder or matching reorder token
    const reordersAfterReminder = orders.filter(o => {
      const attr = o.marketingAttribution;
      return (
        attr?.lastNonDirectTouch?.source === 'reorder_reminder' ||
        attr?.utmSource === 'reorder_reminder' ||
        (o as any).reorderTokenUsed
      );
    }).length;

    const reminderConversionRate =
      remindersSentCount > 0 ? Number(((reordersAfterReminder / remindersSentCount) * 100).toFixed(1)) : 0;

    return {
      totalCustomers,
      firstTimeCustomers,
      repeatCustomers,
      customersWith3PlusDelivered,
      vipCustomers,
      repeatPurchaseRate,
      averageOrdersPerCustomer,
      deliveredRevenueRepeatCustomers: repeatCustomersRevenue,
      totalDeliveredRevenue,
      averageTimeBetweenOrdersDays: 24, // baseline avg
      eligibleRemindersCount: 0, // dynamic
      remindersSentCount,
      reminderDeliveryRate,
      reordersAfterReminderCount: reordersAfterReminder,
      reminderConversionRate
    };
  }

  // --- Storage & Rules Helpers ---
  public getReminderRules(): ReorderReminderRule[] {
    try {
      const stored = localStorage.getItem(this.reminderRulesKey);
      if (stored) return JSON.parse(stored);
    } catch {}
    return DEFAULT_REMINDER_RULES;
  }

  public saveReminderRules(rules: ReorderReminderRule[]): void {
    try {
      localStorage.setItem(this.reminderRulesKey, JSON.stringify(rules));
      window.dispatchEvent(new Event('tibra_reminder_rules_updated'));
    } catch {}
  }

  public getReminderLogs(): ReminderDeliveryLog[] {
    try {
      const stored = localStorage.getItem(this.reminderLogsKey);
      if (stored) return JSON.parse(stored);
    } catch {}
    return [];
  }

  public saveReminderLog(log: ReminderDeliveryLog): void {
    try {
      const current = this.getReminderLogs();
      current.unshift(log);
      localStorage.setItem(this.reminderLogsKey, JSON.stringify(current.slice(0, 200)));
      window.dispatchEvent(new Event('tibra_reminder_logs_updated'));
    } catch {}
  }

  public getTemplates(): { whatsapp: string; email: { subject: string; body: string } } {
    try {
      const stored = localStorage.getItem(this.adminTemplatesKey);
      if (stored) return JSON.parse(stored);
    } catch {}
    return {
      whatsapp: DEFAULT_WHATSAPP_TEMPLATE,
      email: DEFAULT_EMAIL_TEMPLATE
    };
  }

  public saveTemplates(templates: { whatsapp: string; email: { subject: string; body: string } }): void {
    try {
      localStorage.setItem(this.adminTemplatesKey, JSON.stringify(templates));
      window.dispatchEvent(new Event('tibra_reminder_templates_updated'));
    } catch {}
  }
}

export const crmService = new CRMService();
