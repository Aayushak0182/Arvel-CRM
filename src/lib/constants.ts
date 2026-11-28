import type {
  LeadStage,
  OrderStatus,
  ResinCategory,
  ResinFinish,
  ResinType,
  UserRole,
} from "@/types/crm";

export const RESIN_CATEGORIES: ResinCategory[] = [
  "Epoxy River Tables",
  "Geode Wall Art",
  "Resin Coasters & Trays",
  "Ocean Resin Art",
  "Resin Clocks",
  "Pressed Flower Resin",
  "Resin Lamps & Decor",
  "Custom Resin Commissions",
];

export const RESIN_TYPES: ResinType[] = [
  "Epoxy Resin",
  "UV Resin",
  "Polyurethane Resin",
  "Bio-Epoxy Resin",
];

export const RESIN_FINISHES: ResinFinish[] = [
  "High Gloss",
  "Satin Matte",
  "Glass Coat",
  "Textured Geode",
];

export const ORDER_STATUSES: { value: OrderStatus; label: string; color: string }[] = [
  { value: "pending", label: "Pending", color: "bg-amber-50 text-amber-700 border-amber-200" },
  { value: "confirmed", label: "Confirmed", color: "bg-violet-50 text-violet-700 border-violet-200" },
  { value: "in_crafting", label: "In Crafting / Curing", color: "bg-purple-50 text-purple-700 border-purple-200" },
  { value: "shipped", label: "Shipped", color: "bg-sky-50 text-sky-700 border-sky-200" },
  { value: "delivered", label: "Delivered", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { value: "cancelled", label: "Cancelled", color: "bg-rose-50 text-rose-700 border-rose-200" },
  { value: "refunded", label: "Refunded", color: "bg-slate-100 text-slate-600 border-slate-200" },
];

export const LEAD_STAGES: {
  value: LeadStage;
  label: string;
  probability: number;
  accent: string;
}[] = [
  { value: "new_inquiry", label: "New Inquiry", probability: 20, accent: "border-t-violet-400" },
  { value: "design_consultation", label: "Design Consultation", probability: 40, accent: "border-t-purple-500" },
  { value: "quote_sent", label: "Custom Quote Sent", probability: 60, accent: "border-t-fuchsia-500" },
  { value: "negotiation", label: "Advance / Negotiation", probability: 80, accent: "border-t-indigo-500" },
  { value: "won", label: "Won (Converted)", probability: 100, accent: "border-t-emerald-500" },
  { value: "lost", label: "Lost", probability: 0, accent: "border-t-rose-400" },
];

export const CUSTOMER_LABELS = [
  "VIP",
  "Repeat Buyer",
  "Custom Art",
  "Interior Designer",
  "Corporate Gifting",
  "Hot Lead",
  "Wholesale",
];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Studio Admin",
  manager: "Operations Manager",
  sales_agent: "Sales & WhatsApp Executive",
  artisan_ops: "Resin Artisan & Inventory",
};

export type Permission =
  | "manage_team"
  | "manage_brand"
  | "manage_whatsapp_connection"
  | "manage_catalog"
  | "manage_offers"
  | "manage_marketing"
  | "manage_orders"
  | "delete_records"
  | "send_broadcast"
  | "record_payments"
  | "chat_whatsapp";

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    "manage_team",
    "manage_brand",
    "manage_whatsapp_connection",
    "manage_catalog",
    "manage_offers",
    "manage_marketing",
    "manage_orders",
    "delete_records",
    "send_broadcast",
    "record_payments",
    "chat_whatsapp",
  ],
  manager: [
    "manage_brand",
    "manage_whatsapp_connection",
    "manage_catalog",
    "manage_offers",
    "manage_marketing",
    "manage_orders",
    "delete_records",
    "send_broadcast",
    "record_payments",
    "chat_whatsapp",
  ],
  sales_agent: ["manage_orders", "send_broadcast", "record_payments", "chat_whatsapp"],
  artisan_ops: ["manage_catalog", "manage_orders"],
};

export interface SidebarNavItem {
  id: string;
  label: string;
  href: string;
  icon: string;
  group: "Overview" | "Customer & Channels" | "Sales & Studio" | "Growth & Admin";
  badgeKey?: "whatsapp_unread" | "pending_orders";
}

export const SIDEBAR_MODULES: SidebarNavItem[] = [
  { id: "onboarding", label: "Onboarding", href: "/onboarding", icon: "Sparkles", group: "Overview" },
  { id: "dashboard", label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard", group: "Overview" },
  { id: "whatsapp", label: "WhatsApp Inbox", href: "/whatsapp", icon: "MessageCircle", group: "Customer & Channels", badgeKey: "whatsapp_unread" },
  { id: "contacts", label: "Contacts", href: "/contacts", icon: "Users", group: "Customer & Channels" },
  { id: "sales-pipelines", label: "Sales Pipelines", href: "/sales-pipelines", icon: "Kanban", group: "Customer & Channels" },
  { id: "orders", label: "Manage Orders", href: "/orders", icon: "ShoppingBag", group: "Sales & Studio", badgeKey: "pending_orders" },
  { id: "order-reports", label: "Order Reports", href: "/order-reports", icon: "BarChart3", group: "Sales & Studio" },
  { id: "catalog", label: "Manage Catalog", href: "/catalog", icon: "Palette", group: "Sales & Studio" },
  { id: "cart-offers", label: "Cart Offers", href: "/cart-offers", icon: "BadgePercent", group: "Sales & Studio" },
  { id: "broadcast", label: "Broadcast", href: "/broadcast", icon: "Megaphone", group: "Growth & Admin" },
  { id: "marketing-ads", label: "Marketing & Ads", href: "/marketing-ads", icon: "TrendingUp", group: "Growth & Admin" },
  { id: "brand-management", label: "Brand Management", href: "/brand-management", icon: "Crown", group: "Growth & Admin" },
  { id: "billing-plans", label: "Billing & Plans", href: "/billing-plans", icon: "CreditCard", group: "Growth & Admin" },
  { id: "settings", label: "Settings", href: "/settings", icon: "Settings", group: "Growth & Admin" },
];
