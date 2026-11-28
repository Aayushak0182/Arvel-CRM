export type UserRole = "admin" | "manager" | "sales_agent" | "artisan_ops";

export type ResinCategory =
  | "Epoxy River Tables"
  | "Geode Wall Art"
  | "Resin Coasters & Trays"
  | "Ocean Resin Art"
  | "Resin Clocks"
  | "Pressed Flower Resin"
  | "Resin Lamps & Decor"
  | "Custom Resin Commissions";

export type ResinType =
  | "Epoxy Resin"
  | "UV Resin"
  | "Polyurethane Resin"
  | "Bio-Epoxy Resin";

export type ResinFinish =
  | "High Gloss"
  | "Satin Matte"
  | "Glass Coat"
  | "Textured Geode";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "in_crafting"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentStatus = "unpaid" | "partial" | "paid" | "refunded";

export type PaymentMethod =
  | "UPI"
  | "Razorpay"
  | "Stripe"
  | "Bank Transfer"
  | "Cash"
  | "Card";

export type LeadStage =
  | "new_inquiry"
  | "design_consultation"
  | "quote_sent"
  | "negotiation"
  | "won"
  | "lost";

export type WhatsAppMessageType =
  | "text"
  | "image"
  | "video"
  | "document"
  | "audio"
  | "template"
  | "interactive"
  | "reaction"
  | "system";

export type WhatsAppMessageStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "received";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  notification_prefs: {
    whatsapp_alerts: boolean;
    order_alerts: boolean;
    reminder_alerts: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface BrandSettings {
  id: string;
  brand_name: string;
  tagline: string;
  logo_url: string | null;
  studio_address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  postal_code: string | null;
  support_email: string | null;
  support_phone: string | null;
  website_url: string | null;
  gst_number: string | null;
  currency: string;
  invoice_prefix: string;
  whatsapp_signature: string;
  primary_color: string;
  accent_color: string;
  social_links: Record<string, string>;
  onboarding_steps: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  full_name: string;
  phone: string;
  whatsapp_wa_id: string | null;
  email: string | null;
  profile_pic_url: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string;
  labels: string[];
  source: "whatsapp" | "instagram" | "website" | "referral" | "exhibition" | "manual";
  whatsapp_opt_in: boolean;
  opt_in_updated_at: string | null;
  total_orders: number;
  total_spent: number;
  notes: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ResinCategory;
  description: string | null;
  resin_type: ResinType;
  finish: ResinFinish;
  dimensions: string | null;
  color_palette: string | null;
  curing_days: number;
  price: number;
  cost_price: number;
  stock_quantity: number;
  low_stock_threshold: number;
  is_custom_order: boolean;
  is_active: boolean;
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventoryLog {
  id: string;
  product_id: string;
  change_amount: number;
  previous_quantity: number;
  new_quantity: number;
  reason: "manual_adjustment" | "order_placed" | "order_cancelled" | "restock" | "damage_loss";
  reference_order_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CartOffer {
  id: string;
  title: string;
  code: string;
  description: string | null;
  discount_type: "percentage" | "fixed_amount" | "free_shipping";
  discount_value: number;
  min_cart_value: number;
  max_discount_amount: number | null;
  applicable_categories: string[];
  usage_limit: number | null;
  usage_count: number;
  valid_from: string;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel:
    | "Meta Click-to-WhatsApp"
    | "Instagram Ads"
    | "Google Ads"
    | "WhatsApp Broadcast"
    | "Pinterest"
    | "Art Exhibition"
    | "Influencer";
  status: "draft" | "active" | "paused" | "completed";
  objective: string;
  budget: number;
  spent: number;
  impressions: number;
  clicks: number;
  leads_count: number;
  conversions_count: number;
  revenue_attributed: number;
  utm_campaign: string | null;
  target_audience: string | null;
  start_date: string | null;
  end_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesLead {
  id: string;
  title: string;
  customer_id: string | null;
  campaign_id: string | null;
  stage: LeadStage;
  estimated_value: number;
  probability: number;
  expected_close_date: string | null;
  resin_interest: string | null;
  priority: "low" | "medium" | "high" | "urgent";
  lost_reason: string | null;
  converted_order_id: string | null;
  assigned_to: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  customer?: Pick<Customer, "id" | "full_name" | "phone" | "profile_pic_url" | "labels"> | null;
  assignee?: Pick<Profile, "id" | "full_name" | "avatar_url"> | null;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  product_sku: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
  customization_details: string | null;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  lead_id: string | null;
  offer_id: string | null;
  offer_code: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_fee: number;
  total_amount: number;
  shipping_address: string | null;
  tracking_number: string | null;
  courier_name: string | null;
  custom_notes: string | null;
  order_date: string;
  completed_at: string | null;
  assigned_to: string | null;
  created_at: string;
  updated_at: string;
  customer?: Pick<Customer, "id" | "full_name" | "phone" | "email" | "city"> | null;
  order_items?: OrderItem[];
}

export interface Payment {
  id: string;
  invoice_number: string;
  order_id: string;
  customer_id: string;
  amount: number;
  method: PaymentMethod;
  status: "pending" | "completed" | "failed" | "refunded";
  transaction_ref: string | null;
  paid_at: string;
  notes: string | null;
  created_at: string;
  order?: Pick<Order, "id" | "order_number" | "total_amount" | "status"> | null;
  customer?: Pick<Customer, "id" | "full_name" | "phone"> | null;
}

export interface WhatsAppConnection {
  id: string;
  waba_id: string | null;
  phone_number_id: string | null;
  display_phone_number: string | null;
  verified_name: string | null;
  connection_mode: "unconfigured" | "coexistence" | "cloud_api_dedicated";
  coexistence_status:
    | "pending_check"
    | "eligible"
    | "connected_coexistence"
    | "ineligible_fallback_required"
    | "disconnected";
  coexistence_details: Record<string, unknown>;
  webhook_verified: boolean;
  last_webhook_at: string | null;
  last_sync_at: string | null;
  updated_at: string;
}

export interface WhatsAppConversation {
  id: string;
  customer_id: string;
  wa_id: string;
  assigned_to: string | null;
  status: "open" | "pending" | "resolved" | "archived";
  labels: string[];
  unread_count: number;
  last_message_preview: string | null;
  last_message_type: string;
  last_message_at: string;
  last_customer_message_at: string | null;
  coexistence_origin: "cloud_api" | "mobile_app_echo";
  created_at: string;
  updated_at: string;
  customer?: Customer | null;
  assignee?: Pick<Profile, "id" | "full_name" | "role"> | null;
}

export interface WhatsAppMessage {
  id: string;
  conversation_id: string;
  customer_id: string;
  wa_message_id: string | null;
  direction: "inbound" | "outbound";
  origin_device: "crm" | "mobile_whatsapp_business_app" | "customer_phone" | "broadcast_system";
  message_type: WhatsAppMessageType;
  body: string | null;
  media_id: string | null;
  media_url: string | null;
  media_mime_type: string | null;
  media_filename: string | null;
  template_name: string | null;
  status: WhatsAppMessageStatus;
  error_code: string | null;
  error_message: string | null;
  sent_by: string | null;
  timestamp: string;
  metadata: Record<string, unknown>;
}

export interface WhatsAppInternalNote {
  id: string;
  conversation_id: string;
  author_id: string | null;
  note: string;
  created_at: string;
  author?: Pick<Profile, "id" | "full_name" | "role"> | null;
}

export interface WhatsAppTemplate {
  id: string;
  meta_template_id: string | null;
  name: string;
  language: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED";
  header_type: "NONE" | "TEXT" | "IMAGE" | "DOCUMENT" | "VIDEO";
  header_text: string | null;
  body_text: string;
  footer_text: string | null;
  buttons: unknown[];
  variable_count: number;
  synced_at: string | null;
}

export interface BroadcastCampaign {
  id: string;
  name: string;
  template_id: string | null;
  template_name: string;
  target_labels: string[];
  status: "draft" | "scheduled" | "sending" | "completed" | "partial_failed" | "cancelled";
  scheduled_at: string | null;
  sent_at: string | null;
  total_recipients: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  variable_values: string[];
  created_at: string;
  updated_at: string;
}

export interface FollowUpReminder {
  id: string;
  customer_id: string | null;
  lead_id: string | null;
  order_id: string | null;
  title: string;
  due_at: string;
  priority: "low" | "medium" | "high";
  is_completed: boolean;
  completed_at: string | null;
  assigned_to: string | null;
  created_at: string;
  customer?: Pick<Customer, "id" | "full_name" | "phone"> | null;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
  actor?: Pick<Profile, "id" | "full_name" | "role"> | null;
}
