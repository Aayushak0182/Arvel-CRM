# ARVEL – Crafted Living CRM — System Architecture & Database Design

## 1. Architectural Overview

**ARVEL – Crafted Living CRM** is a full-stack Next.js (App Router, TypeScript, Tailwind CSS) + Supabase + Meta WhatsApp Business Platform application engineered specifically for a bespoke resin art & crafted living studio.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Next.js App Router (Frontend + SSR)                  │
│  White & Lavender-Purple UI Shell · Collapsible Sidebar · 14 Views      │
│  Supabase Realtime Subscriptions (WhatsApp Chat, Orders, Alerts)        │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐     ┌──────────────────┐    ┌──────────────────────────┐
│ Supabase Auth │     │ Next.js Route    │    │ Supabase PostgreSQL +    │
│ & RBAC Guards │     │ Handlers (/api)  │    │ Row-Level Security (RLS) │
│ (JWT Cookies) │     │ (Server Secrets) │    │ + Storage + Realtime     │
└───────────────┘     └────────┬─────────┘    └──────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│             Meta WhatsApp Business Platform (Graph API v22.0)           │
│  • Official Embedded Signup (WhatsApp Business App Coexistence)         │
│  • Webhooks: messages, statuses, smb_message_echoes, history,           │
│              smb_app_state_sync (HMAC-SHA256 verified)                  │
│  • Media Upload / Download Proxy & Approved Template Sync / Broadcasts  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Official Meta WhatsApp Business App Coexistence Architecture

To allow ARVEL's existing WhatsApp Business mobile number to operate **simultaneously** on the mobile WhatsApp Business App and inside this CRM **without unauthorized scraping or QR-session cloning**:

1. **Official Coexistence Onboarding (Meta Embedded Signup)**
   - Uses Meta's official Embedded Signup (`featureType: 'whatsapp_business_app_onboarding'`) configured with `NEXT_PUBLIC_META_APP_ID` and `NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID`.
   - When the user links their existing WhatsApp Business mobile app via the official Meta flow, Meta provisions Cloud API access **alongside** the mobile app on the same number (`connection_mode = 'coexistence'`).
2. **Real-Time Mobile ↔ CRM Synchronization**
   - **`messages` webhook**: Captures inbound customer messages and delivers them into `whatsapp_messages` (`origin_device = 'customer_phone'`), triggering Supabase Realtime updates in the CRM inbox.
   - **`smb_message_echoes` webhook**: Captures messages the studio owner sends directly from their **mobile WhatsApp Business App**, recording them in `whatsapp_messages` (`direction = 'outbound'`, `origin_device = 'mobile_whatsapp_business_app'`) so mobile replies immediately appear in the CRM timeline.
   - **`history` & `smb_app_state_sync` webhooks**: Syncs eligible historical chat context and contact/label state updates initiated from the mobile app.
   - **`statuses` webhook**: Updates delivery receipts (`sent`, `delivered`, `read`, `failed`) in real time for both CRM-sent and mobile-echoed messages.
3. **Eligibility & Transparent Fallback**
   - Official WhatsApp Business App Coexistence is subject to Meta eligibility rules (supported country/region, WhatsApp Business App version 2.24.17+, active Business App usage history, and Meta App Review / Tech Provider permissions).
   - `/api/whatsapp/coexistence` checks configured Graph API credentials, phone number registration metadata, and coexistence capability.
   - If Coexistence is unavailable or pending Meta Tech Provider approval:
     - The CRM **never** replaces the user's existing WhatsApp number without explicit confirmation and **never** falls back to unofficial scraping.
     - It clearly displays the exact limitation and provides two official supported paths: (a) completing Meta Coexistence Embedded Signup once eligible, or (b) registering a dedicated Cloud API number under the same WABA.
4. **24-Hour Customer Service Window & Compliant Broadcasts**
   - Free-form text/media replies are permitted within Meta's 24-hour customer care window (`last_customer_message_at`). Outside that window, the UI enforces sending an **Approved WhatsApp Template** (`whatsapp_templates`).
   - Broadcast campaigns filter strictly to `whatsapp_opt_in = true` contacts and record per-recipient status in `broadcast_recipients`.

---

## 3. Role-Based Access Control (RBAC)

Four workspace roles enforced at both UI/API and PostgreSQL RLS layers:
- **`admin`**: Full access to all modules, team RBAC management, brand settings, billing, WhatsApp connection, and destructive deletes.
- **`manager`**: Full CRM operations (orders, catalog, offers, pipelines, broadcasts, marketing, reports, contacts, WhatsApp inbox).
- **`sales_agent`**: WhatsApp inbox, contacts, leads/pipelines, creating orders, follow-up reminders, viewing catalog & offers.
- **`artisan_ops`**: Production & inventory operations (`Manage Catalog`, `Manage Orders` crafting/shipping status, `Order Reports`, `Contacts` read).

---

## 4. Module Map (All 13 Required Sidebar Modules + WhatsApp Inbox)

| Sidebar Module | Route | Primary Tables |
|---|---|---|
| 1. Onboarding | `/onboarding` | `brand_settings`, `whatsapp_connections`, `products`, `profiles` |
| 2. Dashboard | `/dashboard` | Aggregated live queries from `orders`, `customers`, `products`, `sales_leads`, `whatsapp_conversations`, `follow_up_reminders` |
| 3. WhatsApp Inbox | `/whatsapp` | `whatsapp_conversations`, `whatsapp_messages`, `whatsapp_internal_notes`, `whatsapp_templates`, `customers` |
| 4. Contacts | `/contacts` | `customers`, `orders`, `follow_up_reminders`, `activity_logs` |
| 5. Sales Pipelines | `/sales-pipelines` | `sales_leads`, `customers`, `marketing_campaigns`, `orders`, `follow_up_reminders` |
| 6. Manage Orders | `/orders` | `orders`, `order_items`, `products`, `inventory_logs`, `cart_offers`, `customers` |
| 7. Order Reports | `/order-reports` | `orders`, `order_items`, `products`, `payments` |
| 8. Manage Catalog | `/catalog` | `products` (resin art categories enforced), `inventory_logs` |
| 9. Cart Offers | `/cart-offers` | `cart_offers`, `orders` |
| 10. Broadcast | `/broadcast` | `broadcast_campaigns`, `broadcast_recipients`, `whatsapp_templates`, `customers` |
| 11. Marketing & Ads | `/marketing-ads` | `marketing_campaigns`, `sales_leads`, `orders` |
| 12. Billing & Plans | `/billing-plans` | `payments`, `orders`, `whatsapp_messages` |
| 13. Brand Management | `/brand-management` | `brand_settings` |
| 14. Settings | `/settings` | `profiles`, `whatsapp_connections`, `activity_logs` |
