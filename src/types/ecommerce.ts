export interface Product {
  id: string;
  name: string;
  subtitle: string;
  size: string;
  price: number;
  originalPrice: number;
  costPrice?: number;
  sku?: string;
  status?: 'active' | 'draft' | 'archived';
  rating?: number;
  reviewsCount?: number;
  stock: number;
  image: string;
  description: string;
  badge?: string;
  bundleOffer?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedBundle?: string;
}

export type OrderStatus =
  | 'pending'
  | 'approved'
  | 'processing'
  | 'packed'
  | 'ready_for_dispatch'
  | 'dispatched'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'confirmed' // legacy alias for approved
  | 'order_placed'
  | 'order_confirmed'
  | 'shipment_booked'
  | 'courier_picked_up'
  | 'in_transit'
  | 'arrived_at_hub'
  | 'out_for_delivery'
  | 'delivery_attempted'
  | 'delayed'
  | 'address_issue'
  | 'customer_unavailable'
  | 'held_at_hub'
  | 'returned_to_sender';

export type WhatsAppConfirmationStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'cancellation_requested'
  | 'no_response'
  | 'message_failed'
  | 'not_sent';

export type WhatsAppDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

export type WhatsAppCustomerResponse =
  | 'YES — CONFIRM ORDER'
  | 'NO — CANCEL ORDER'
  | 'none';

export interface WhatsAppOrderConfirmationInfo {
  status: WhatsAppConfirmationStatus;
  deliveryStatus: WhatsAppDeliveryStatus;
  sentAt?: string;
  response?: WhatsAppCustomerResponse;
  responseReceivedAt?: string;
  messageId?: string;
  lastError?: string;
  consent: boolean;
  consentTimestamp?: string;
  consentWording?: string;
  token?: string;
  dispatchBlocked?: boolean;
  dispatchBlockReason?: string;
  reminderSentAt?: string;
  attempts?: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  sku?: string;
  quantity: number;
  price: number;
  originalUnitPrice?: number;
  subtotal?: number;
  image: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  status: OrderStatus;
  timestamp: string;
  note?: string;
  updatedBy?: string;
  previousStatus?: OrderStatus;
}

export interface OrderPricingSnapshot {
  packageId?: string;
  packageName?: string;
  bottleQuantity?: number;
  unitPrice: number;
  packagePrice?: number;
  subtotal?: number;
  deliveryCharges: number;
  isDeliveryIncluded: boolean;
  freeDelivery?: boolean;
  deliveryFee?: number;
  discount?: number;
  tax?: number;
  grandTotal?: number;
  amountPaid?: number;
  outstandingBalance?: number;
  codCollection?: number;
  packageType: 'single' | 'combo' | 'family' | 'custom';
  calculatedAt: string;
}

export type AttributionSourceGroup =
  | 'Instagram'
  | 'Facebook'
  | 'Google'
  | 'WhatsApp'
  | 'Direct'
  | 'Referral'
  | 'Unknown';

export type AttributionSourceSubgroup =
  | 'Instagram Organic'
  | 'Instagram Bio'
  | 'Instagram Stories'
  | 'Instagram Reels'
  | 'Instagram Ads'
  | 'Facebook Organic'
  | 'Facebook Ads'
  | 'Google Organic'
  | 'Google Ads'
  | 'WhatsApp'
  | 'Direct Traffic'
  | 'Other Referral'
  | 'Unknown / Unattributed';

export interface TouchPoint {
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  landingPage: string;
  referrer?: string;
  timestamp: string;
}

export interface MarketingAttribution {
  firstTouch: TouchPoint;
  lastNonDirectTouch: TouchPoint;
  sourceGroup: AttributionSourceGroup;
  sourceSubgroup: AttributionSourceSubgroup;
  isPaid: boolean;
  fbclid?: string;
  gclid?: string;
  campaignName?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPage: string;
  referrer: string;
  captureMethod: 'utm_parameters' | 'click_id' | 'referrer' | 'direct' | 'unattributed';
  confidence: 'high' | 'medium' | 'low';
  capturedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  trackingAccessToken?: string;
  date: string;
  customerName: string;
  customerPhone: string;
  alternatePhone?: string;
  customerEmail?: string;
  shippingAddress: string;
  city: string;
  postalCode?: string;
  paymentMethod: 'COD' | 'Direct Transfer' | 'Online';
  paymentStatus: 'pending' | 'paid';
  paymentChannel?: string;
  paymentPlan?: 'full' | 'half';
  paymentScreenshot?: string;
  marketingConsent?: boolean;
  eventSourceUrl?: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  discount?: number;
  tax?: number;
  total: number;
  amountPaid?: number;
  outstandingBalance?: number;
  codCollection?: number;
  status: OrderStatus;
  deliveryCourier?: string;
  trackingNumber?: string;
  notes?: string;
  adminNotes?: string;
  dispatchedAt?: string;
  estimatedDeliveryDate?: string;
  shipmentId?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  pricingSnapshot?: OrderPricingSnapshot;
  marketingAttribution?: MarketingAttribution;
  selfReportedSource?: string;
  reorderTokenUsed?: string;
  purchaseSequence?: PurchaseSequenceInfo;
  whatsappConfirmationStatus?: WhatsAppConfirmationStatus;
  whatsappDeliveryStatus?: WhatsAppDeliveryStatus;
  whatsappSentAt?: string;
  whatsappCustomerResponse?: WhatsAppCustomerResponse;
  whatsappResponseReceivedAt?: string;
  whatsappMessageId?: string;
  whatsappLastError?: string;
  whatsappConsent?: boolean;
  whatsappConsentTimestamp?: string;
  whatsappConsentWording?: string;
  whatsappConfirmationToken?: string;
  dispatchBlocked?: boolean;
  dispatchBlockReason?: string;
  idempotencyKey?: string;
  paymentReference?: string;
  serverSynced?: boolean;
}

export interface PackagePricingItem {
  id: string;
  name: string;
  sku: string;
  bottleQuantity: number;
  unitPrice?: number;
  packagePrice: number;
  originalPrice: number;
  deliveryCharges: number;
  isDeliveryIncluded: boolean;
  freeDelivery: boolean;
  deliveryFee: number;
  enabled: boolean;
}

export interface PricingConfig {
  singleBottle: PackagePricingItem & { unitPrice: number };
  twoBottleCombo: PackagePricingItem;
  threeBottleFamily: PackagePricingItem;
  standardDeliveryFee: number;
  freeDeliveryThreshold: number;
  updatedAt?: string;
}

export interface SenderSettings {
  businessName: string;
  senderAddress: string;
  officialPhone: string;
  whatsappNumber: string;
  website: string;
  facebookUrl: string;
  instagramUrl: string;
  socialHandle: string;
  logoUrl: string;
  taxRatePercent?: number;
}

export interface StoreInventory {
  productId: string;
  productName: string;
  sku: string;
  stock: number;
  threshold: number;
  lastRestocked: string;
}

export interface CustomerCommunicationPreferences {
  whatsappReminders: boolean;
  emailReminders: boolean;
  productFeedback: boolean;
  reorderRecommendations: boolean;
  optedOutAt?: string;
  optedOutReason?: string;
}

export interface ConsentRecord {
  id: string;
  timestamp: string;
  channel: 'whatsapp' | 'email' | 'all';
  purpose: 'order_updates' | 'reorder_reminder' | 'feedback' | 'promotional';
  source: 'checkout_checkbox' | 'admin_manual' | 'customer_portal' | 'whatsapp_optin';
  ipAddress?: string;
  revoked?: boolean;
  revokedAt?: string;
}

export type CustomerBadgeType = 'New Customer' | 'Returning Customer' | 'VIP Customer' | 'Inactive Customer' | 'High-Value Customer';

export interface CustomerProfile {
  id: string;
  name: string;
  primaryPhone: string;
  normalizedPhone: string; // E.164-like +923001234567 format
  alternatePhone?: string;
  email?: string;
  shippingAddress: string;
  city: string;
  createdAt: string;
  firstOrderDate?: string;
  latestOrderDate?: string;
  totalOrdersCount: number;
  successfulDeliveredCount: number;
  cancelledOrdersCount: number;
  returnedOrdersCount: number;
  totalDeliveredRevenue: number;
  averageOrderValue: number;
  lifetimePurchaseValue: number;
  lastPurchasedProduct?: string;
  lastDeliveredDate?: string;
  nextEligibleReorderDate?: string;
  badges: CustomerBadgeType[];
  communicationPreferences: CustomerCommunicationPreferences;
  consentRecords: ConsentRecord[];
  duplicateReviewFlag?: boolean;
  potentialDuplicateIds?: string[];
  notes?: string;
  // Legacy compatibility fields
  phone: string;
  totalOrders: number;
  totalSpend: number;
  lastOrderDate: string;
}

export interface CustomerRecord extends CustomerProfile {}

export interface PurchaseSequenceInfo {
  previousSuccessfulOrders: number;
  sequenceLabel: string; // e.g. "First-Time Customer", "Second Order", "Third Order", etc.
  potentialLabel: string; // e.g. "Current Order: Potential 3rd Purchase"
  isDeliveredRepeat: boolean;
}

export interface ReorderReminderRule {
  id: string;
  productSkuOrPackage: string; // e.g. 'pain-relief-oil-30ml', 'pain-relief-oil-duo', 'pain-relief-oil-family' or 'default'
  productName: string;
  delayDays: number; // e.g. 18 for 30ml, 35 for Duo, 50 for Family
  enabled: boolean;
}

export type ReminderDeliveryStatus =
  | 'scheduled'
  | 'ready_to_send'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'skipped'
  | 'cancelled';

export interface ReminderJob {
  id: string;
  customerId: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  normalizedPhone: string;
  email?: string;
  productName: string;
  productSku: string;
  packageType?: string;
  deliveredDate: string;
  scheduledDate: string;
  eligibleDate: string;
  channel: 'whatsapp' | 'email';
  status: ReminderDeliveryStatus;
  idempotencyKey: string;
  reorderToken: string;
  reorderUrl: string;
  attempts: number;
  lastAttemptAt?: string;
  skipReason?: string;
  failureReason?: string;
  providerMessageId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderDeliveryLog {
  id: string;
  jobId: string;
  customerId: string;
  orderId: string;
  orderNumber: string;
  channel: 'whatsapp' | 'email';
  messageTemplate: string;
  scheduledDate: string;
  sentDate?: string;
  provider: 'meta_whatsapp' | 'resend_email' | 'mock_simulation' | 'none';
  providerMessageId?: string;
  deliveryStatus: ReminderDeliveryStatus;
  failureReason?: string;
  consentRefId?: string;
  optOutStatus: boolean;
  createdAt: string;
}

export interface ReorderTokenPayload {
  token: string;
  customerId: string;
  orderId: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  productSku: string;
  packageType?: string;
  issuedAt: string;
  expiresAt: string;
}

export interface RetentionAnalytics {
  totalCustomers: number;
  firstTimeCustomers: number;
  repeatCustomers: number;
  customersWith3PlusDelivered: number;
  vipCustomers: number;
  repeatPurchaseRate: number; // percentage
  averageOrdersPerCustomer: number;
  deliveredRevenueRepeatCustomers: number;
  totalDeliveredRevenue: number;
  averageTimeBetweenOrdersDays: number;
  eligibleRemindersCount: number;
  remindersSentCount: number;
  reminderDeliveryRate: number; // percentage
  reordersAfterReminderCount: number;
  reminderConversionRate: number; // percentage
}

export interface StoreSettings {
  storeName: string;
  legalBusinessName: string;
  supportEmail: string;
  supportPhone: string;
  currency: string;
  timezone: string;
  standardShippingFee: number;
  freeDeliveryThreshold: number;
  codEnabled: boolean;
  bankTransferEnabled: boolean;
  autoFulfill: boolean;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface SalesAnalytics {
  totalRevenue: number;
  totalOrders: number;
  totalUnitsSold: number;
  averageOrderValue: number;
  conversionRate: number;
  pendingCount: number;
  approvedCount?: number;
  processingCount?: number;
  packedCount?: number;
  readyForDispatchCount?: number;
  dispatchedCount: number;
  deliveredCount: number;
  cancelledCount?: number;
  returnedCount?: number;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface CustomerReview {
  id: string;
  customerName: string;
  email?: string; // Private, omitted in public endpoints
  productId?: string;
  productName?: string;
  rating: number; // 1 to 5
  reviewTitle: string;
  reviewDescription: string;
  imageUrl?: string;
  status: ReviewStatus;
  isVerified?: boolean;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
}

export interface ReviewSubmission {
  customerName: string;
  email?: string;
  productId?: string;
  productName?: string;
  rating: number;
  reviewTitle?: string;
  reviewDescription: string;
  imageUrl?: string;
  honeypot?: string;
}

export interface ReviewStats {
  averageRating: number;
  totalReviews: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  ratingDistribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}
