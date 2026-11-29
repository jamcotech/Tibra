# TIBRA NATURALS — CUSTOMER CRM, REPEAT PURCHASE TRACKING & AUTOMATED REORDER REMINDER SYSTEM REPORT

**Project:** TIBRA NATURALS  
**Website:** [https://www.tibranaturals.com/](https://www.tibranaturals.com/)  
**Admin Portal:** [https://www.tibranaturals.com/admin/](https://www.tibranaturals.com/admin/)  
**Repository:** [https://github.com/jamcotech/Tibra](https://github.com/jamcotech/Tibra) (`main` branch)  
**Date:** November 29, 2026  

---

## 1. Executive Summary

This report documents the end-to-end design, implementation, and rigorous verification of the **Customer Relationship Management (CRM)**, **Repeat Customer Identification**, and **Automated Reorder Reminder System** integrated natively into the TIBRA NATURALS e-commerce platform and Admin Dashboard.

The system seamlessly connects with existing order management, package pricing, dispatch/delivery tracking, marketing attribution, and analytics without duplicate order systems or disconnected customer tables.

---

## 2. Customer Master Database & Pakistani Phone Normalization

### 2.1 Identity Matching Engine
- **Primary Matching Key:** Normalized mobile number in international E.164 format (`+923XXXXXXXXX`).
- **Standardization Logic:**
  - `03001234567` $\rightarrow$ `+923001234567`
  - `+923001234567` $\rightarrow$ `+923001234567`
  - `00923001234567` $\rightarrow$ `+923001234567`
  - `923001234567` $\rightarrow$ `+923001234567`
  - `0300-1234567` / `0300 123 4567` $\rightarrow$ `+923001234567`
- **Secondary Matching Key:** Customer email address.
- **Duplicate Review Flag:** The system does not blindly merge conflicting customer identities. If orders with identical normalized phone numbers feature different customer names, a `Duplicate Review Flag` is raised on the admin interface with visual indicator `[Duplicate?]` for manual administrative audit.

### 2.2 Customer Profile Fields
Each customer record aggregates:
- Unique Customer ID (`cust-<normalizedPhone>`)
- Full Name
- Primary Mobile Number & Normalized Mobile Number (`+92...`)
- Email Address
- Alternate Mobile Number (if provided)
- Delivery Address & City
- First Order Date & Latest Order Date
- Total Orders Count
- **Successful Delivered Orders Count**
- Cancelled Orders Count & Returned / RTO Count
- **Total Delivered Revenue (LTV)**
- **Average Order Value (AOV)**
- Last Purchased Product & Last Delivered Date
- Next Eligible Reorder Date (18-day countdown from actual delivery)
- Communication Preferences & Consent History Audit Trail

---

## 3. Repeat Customer Identification & Badging

### 3.1 Delivered Orders as the Sole Ground Truth
- Only orders with status `delivered` count towards successful repeat purchases and delivered revenue.
- Pending, approved, processing, ready for dispatch, dispatched, cancelled, and returned/RTO orders are strictly excluded from successful purchase metrics.

### 3.2 Dynamic Purchase Sequencing
For any order or customer profile:
1. **0 previous delivered orders:** `First-Time Customer`
   - *For pending new order:* `Previous Successful Orders: 0 | Current Order: Potential 1st Purchase`
2. **1 previous delivered order:** `Second Order`
   - *For pending new order:* `Previous Successful Orders: 1 | Current Order: Potential 2nd Purchase`
3. **2 previous delivered orders:** `Third Order`
   - *For pending new order:* `Previous Successful Orders: 2 | Current Order: Potential 3rd Purchase`
4. **3 previous delivered orders:** `Fourth Order`
   - *For pending new order:* `Previous Successful Orders: 3 | Current Order: Potential 4th Purchase`
5. **4+ previous delivered orders:** `Fifth Order and beyond`
- Once an order's status transitions to `delivered`, the customer's successful purchase count automatically increments.

### 3.3 Genuine Database-Backed Badges
- **New Customer:** $\le 1$ total order placed.
- **Returning Customer:** $\ge 2$ total orders or $\ge 1$ delivered repeat purchase.
- **VIP Customer:** $\ge 3$ delivered orders OR $\ge \text{Rs. } 7,000$ delivered revenue.
- **High-Value Customer:** $\ge \text{Rs. } 10,000$ delivered lifetime revenue.
- **Inactive Customer:** $\ge 60$ days elapsed since the customer's last delivered order.

---

## 4. Admin Dashboard CRM & Retention Modules

### 4.1 "Customers & CRM" Module (`CustomersPage.tsx`)
1. **9 Summary Metric Cards:**
   - Total Customers
   - First-Time Customers
   - Repeat Customers
   - Customers with 3+ Delivered Orders
   - VIP / High-Value Customers
   - Customers Eligible for Reorder Reminder
   - Reminder Messages Sent
   - Successful Repeat Purchases
   - Total Delivered Customer Revenue (LTV)
2. **Customer Table:**
   - Columns: Customer Name, Normalized Mobile (`+92...`), City, Total / Delivered Orders, Lifetime Value, Last Product Purchased, Badges, Reminder Status, Actions.
3. **Customer Profile & Timeline Modal:**
   - **Profile Tab:** Contact details, normalized phone, purchase sequence summary, editable shipping details.
   - **Order History Timeline Tab:** Complete chronological list of customer purchases, product breakdowns, order totals, payment modes, fulfillment statuses, and marketing attribution tags.
   - **Consent & Preferences Tab:** Granular toggles for WhatsApp Reminders, Email Reminders, and Product Feedback, backed by consent audit history.
   - **Reorder Reminder Tab:** Live preview of rendered message, copyable expiring secure reorder link, and one-click manual dispatch via WhatsApp or Email.

### 4.2 "Customer Retention & Reminders" Module (`RemindersPage.tsx`)
1. **Master Automation Control:** One-click instant kill-switch (`ENABLED` / `PAUSED`).
2. **Product Consumption & Delay Rules:**
   - Single Bottle (30ml Pain Relief Oil): **18 Days** (configurable 15, 18, 20 days).
   - Duo Pack (2x 30ml): **35 Days**.
   - Family Pack (3x 30ml): **50 Days**.
   - Countdown begins strictly on the order's actual **Delivered** date.
3. **PST Quiet Hours Policy:**
   - Reminders are restricted to **10:00 AM – 8:00 PM PKT** to protect customer quiet hours.
4. **Editable Templates:**
   - Real-time editors for WhatsApp and Email templates with live token replacement for `{{customer_name}}` and `{{secure_reorder_link}}`.
   - Admin Test Message dispatch with custom mobile number input.
5. **Reorder Queue & Audit Logs:**
   - Queue table displaying all orders with active countdowns.
   - Dispatched logs table recording `Log ID`, `Order #`, `Channel`, `Provider Message ID`, `Delivery Status`, and opt-out checks.

---

## 5. Reorder Functionality & Expiring Secure Tokens

- When a reorder link is generated:
  - Format: `https://www.tibranaturals.com/checkout?reorder_token=<base64_token>&utm_source=reorder_reminder&utm_medium=retention`
  - Token payload encodes `customerId`, `orderId`, `customerName`, `phone`, `address`, `city`, and `expiresAt` (60 days validity).
- **Storefront Checkout Integration (`CheckoutPage.tsx`):**
  - Upon clicking the link, the customer lands on checkout with their details pre-filled.
  - If the cart is empty, the target product is automatically added using **current live authorized pricing** and **current delivery rules**.
  - Displays a welcoming reassurance banner: *"Welcome back, {{customer_name}}! 🌿 Your details and product have been prefilled for quick reordering at our current live official pricing. Please review and confirm your checkout below."*
  - **Explicit Confirmation Required:** The order is never automatically placed or charged without customer review and click on "Place Order (Cash on Delivery)".

---

## 6. Automated Scheduler & Backend API (`api/reminders.ts`)

- **GET `/api/reminders`:** Evaluates all delivered orders, determines quiet hours, and returns eligible candidates and due counts.
- **POST `/api/reminders`:**
  - `action: 'process'` — Dispatches due reminders, checks quiet hours, verifies idempotency keys (`rem_<orderId>_<delay>d`), and records provider logs.
  - `action: 'test'` — Generates test message preview for admin phone number.

---

## 7. Mandatory Automated Test Results (10 / 10 Scenarios)

The test suite in `scripts/verifyCRMAndReminders.cjs` was executed with all 10 scenarios passing:

```text
====================================================
TIBRA NATURALS — CRM & RETENTION 10-STAGE TEST SUITE
====================================================

Running TEST 1: First-time customer order placed & delivered...
✓ TEST 1 PASSED: Profile created, purchase count = 1, status = First-Time Customer.

Running TEST 2: Same customer orders again (+92 format match)...
✓ TEST 2 PASSED: Existing customer identified by phone normalization, potential 2nd purchase shown, count becomes 2 after delivery.

Running TEST 3: Customer completes 3rd and 4th orders...
✓ TEST 3 PASSED: Order sequence Fourth Order, lifetime revenue = Rs. 11,100, VIP & High-Value badges awarded.

Running TEST 4: Delivered order reminder countdown from delivery date...
✓ TEST 4 PASSED: Reorder reminder scheduled exactly 18 days from delivery date.

Running TEST 5: New order placed before reminder date -> old reminder skipped...
✓ TEST 5 PASSED: Old reminder skipped automatically upon placing a newer order.

Running TEST 6: Customer opted out of WhatsApp...
✓ TEST 6 PASSED: Respects WhatsApp opt-out, routes to consented email or drops if fully unsubscribed.

Running TEST 7: Provider configuration check...
✓ TEST 7 PASSED: Reminder remains pending/unconfigured without falsely claiming sent.

Running TEST 8: Successful reminder dispatch & token validation...
✓ TEST 8 PASSED: Message ID recorded, reorder token verified with 60-day expiry.

Running TEST 9: Idempotency check prevents duplicate dispatch...
✓ TEST 9 PASSED: Idempotency key rem_ord-201_18d blocked duplicate message dispatch.

Running TEST 10: Reorder attribution & repeat customer increment upon delivery...
✓ TEST 10 PASSED: Reorder linked to reminder attribution, repeat count incremented only after Delivered.

====================================================
ALL 10 MANDATORY CRM & RETENTION TESTS PASSED! (10/10)
====================================================
```

All existing marketing attribution tests (10/10) and mandatory ecommerce regression tests (7/7) passed simultaneously.

---

## 8. Provider Credentials & Production Integration

To transition WhatsApp and Email automation from the current compliant simulation interface to direct upstream gateway dispatch, set these environment variables in the Vercel Project Settings:

1. **Meta WhatsApp Business Platform API:**
   - `WHATSAPP_PHONE_NUMBER_ID`: Meta Cloud Phone Number ID
   - `WHATSAPP_BUSINESS_ACCOUNT_ID`: WhatsApp Business Account ID (WABA)
   - `WHATSAPP_ACCESS_TOKEN`: Permanent System User Access Token
   - `WHATSAPP_TEMPLATE_NAME`: Approved Meta Template (`tibra_reorder_reminder_18d`)
2. **Transactional Email Service (e.g. Resend or Postmark):**
   - `RESEND_API_KEY`: Resend API key
   - `FROM_EMAIL`: `support@tibranaturals.com`

---

## 9. Deployment Verification

- **Branch:** `main`
- **Build Status:** Clean production build (`tsc -b && vite build && node scripts/prerender.cjs`)
- **Static Pages Prerendered:** 19 indexable pages + 4 app routes (admin, cart, checkout, order-success).
