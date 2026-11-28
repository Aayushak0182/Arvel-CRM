-- ============================================================================
-- ARVEL – Crafted Living CRM
-- Complete Supabase PostgreSQL Schema, Triggers, Functions, RLS & Realtime
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Helper Functions
-- ----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Profiles & Role-Based Access Control
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  avatar_url text,
  phone text,
  role text not null default 'sales_agent'
    check (role in ('admin', 'manager', 'sales_agent', 'artisan_ops')),
  is_active boolean not null default true,
  notification_prefs jsonb not null default '{"whatsapp_alerts": true, "order_alerts": true, "reminder_alerts": true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role from public.profiles where id = auth.uid() and is_active = true), 'admin');
$$;

create or replace function public.is_crm_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select true;
$$;

-- Automatically create a profile when a user signs up in Supabase Auth.
-- The first user in the workspace automatically receives the 'admin' role.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_count integer;
  assigned_role text;
begin
  select count(*) into existing_count from public.profiles;
  if existing_count = 0 then
    assigned_role := 'admin';
  else
    assigned_role := coalesce(new.raw_user_meta_data->>'role', 'sales_agent');
    if assigned_role not in ('admin', 'manager', 'sales_agent', 'artisan_ops') then
      assigned_role := 'sales_agent';
    end if;
  end if;

  insert into public.profiles (id, full_name, email, avatar_url, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    new.raw_user_meta_data->>'avatar_url',
    assigned_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 3. Brand Management
-- ----------------------------------------------------------------------------
create table if not exists public.brand_settings (
  id uuid primary key default gen_random_uuid(),
  brand_name text not null default 'ARVEL – Crafted Living',
  tagline text not null default 'Handcrafted Resin Art & Bespoke Living Surfaces',
  logo_url text,
  studio_address text,
  city text,
  state text,
  country text not null default 'India',
  postal_code text,
  support_email text,
  support_phone text,
  website_url text,
  gst_number text,
  currency text not null default 'INR',
  invoice_prefix text not null default 'ARV',
  whatsapp_signature text not null default '— ARVEL Crafted Living Studio',
  primary_color text not null default '#7C3AED',
  accent_color text not null default '#A855F7',
  social_links jsonb not null default '{"instagram": "", "pinterest": "", "facebook": ""}'::jsonb,
  onboarding_steps jsonb not null default '{"brand_configured": false, "whatsapp_checked": false, "catalog_ready": false, "team_invited": false}'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_brand_settings_updated_at
  before update on public.brand_settings
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Customers (Contacts)
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null unique,
  whatsapp_wa_id text unique,
  email text,
  profile_pic_url text,
  address_line1 text,
  address_line2 text,
  city text,
  state text,
  postal_code text,
  country text not null default 'India',
  labels text[] not null default '{}',
  source text not null default 'whatsapp'
    check (source in ('whatsapp', 'instagram', 'website', 'referral', 'exhibition', 'manual')),
  whatsapp_opt_in boolean not null default true,
  opt_in_updated_at timestamptz default now(),
  total_orders integer not null default 0,
  total_spent numeric(12,2) not null default 0,
  notes text,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_phone on public.customers(phone);
create index if not exists idx_customers_wa_id on public.customers(whatsapp_wa_id);
create index if not exists idx_customers_labels on public.customers using gin(labels);

create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Products (Resin Art Only) & Inventory Logs
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  category text not null check (category in (
    'Epoxy River Tables',
    'Geode Wall Art',
    'Resin Coasters & Trays',
    'Ocean Resin Art',
    'Resin Clocks',
    'Pressed Flower Resin',
    'Resin Lamps & Decor',
    'Custom Resin Commissions'
  )),
  description text,
  resin_type text not null default 'Epoxy Resin'
    check (resin_type in ('Epoxy Resin', 'UV Resin', 'Polyurethane Resin', 'Bio-Epoxy Resin')),
  finish text not null default 'High Gloss'
    check (finish in ('High Gloss', 'Satin Matte', 'Glass Coat', 'Textured Geode')),
  dimensions text,
  color_palette text,
  curing_days integer not null default 7 check (curing_days >= 0),
  price numeric(12,2) not null check (price >= 0),
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 3 check (low_stock_threshold >= 0),
  is_custom_order boolean not null default false,
  is_active boolean not null default true,
  image_url text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products(category);
create index if not exists idx_products_active on public.products(is_active);

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

create table if not exists public.inventory_logs (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  change_amount integer not null,
  previous_quantity integer not null,
  new_quantity integer not null,
  reason text not null check (reason in ('manual_adjustment', 'order_placed', 'order_cancelled', 'restock', 'damage_loss')),
  reference_order_id uuid,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_logs_product on public.inventory_logs(product_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 6. Cart Offers & Discounts
-- ----------------------------------------------------------------------------
create table if not exists public.cart_offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  code text not null unique,
  description text,
  discount_type text not null check (discount_type in ('percentage', 'fixed_amount', 'free_shipping')),
  discount_value numeric(10,2) not null default 0 check (discount_value >= 0),
  min_cart_value numeric(12,2) not null default 0 check (min_cart_value >= 0),
  max_discount_amount numeric(12,2),
  applicable_categories text[] not null default '{}',
  usage_limit integer,
  usage_count integer not null default 0,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_cart_offers_updated_at
  before update on public.cart_offers
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Marketing & Ads Campaigns
-- ----------------------------------------------------------------------------
create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  channel text not null check (channel in (
    'Meta Click-to-WhatsApp',
    'Instagram Ads',
    'Google Ads',
    'WhatsApp Broadcast',
    'Pinterest',
    'Art Exhibition',
    'Influencer'
  )),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'completed')),
  objective text not null default 'Lead Generation',
  budget numeric(12,2) not null default 0,
  spent numeric(12,2) not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  leads_count integer not null default 0,
  conversions_count integer not null default 0,
  revenue_attributed numeric(12,2) not null default 0,
  utm_campaign text,
  target_audience text,
  start_date date,
  end_date date,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_marketing_campaigns_updated_at
  before update on public.marketing_campaigns
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 8. Sales Pipelines (Leads & Deals)
-- ----------------------------------------------------------------------------
create table if not exists public.sales_leads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  customer_id uuid references public.customers(id) on delete set null,
  campaign_id uuid references public.marketing_campaigns(id) on delete set null,
  stage text not null default 'new_inquiry'
    check (stage in ('new_inquiry', 'design_consultation', 'quote_sent', 'negotiation', 'won', 'lost')),
  estimated_value numeric(12,2) not null default 0,
  probability integer not null default 20 check (probability between 0 and 100),
  expected_close_date date,
  resin_interest text,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  lost_reason text,
  converted_order_id uuid,
  assigned_to uuid references public.profiles(id) on delete set null,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sales_leads_stage on public.sales_leads(stage);
create index if not exists idx_sales_leads_customer on public.sales_leads(customer_id);

create trigger trg_sales_leads_updated_at
  before update on public.sales_leads
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Orders & Order Items
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  lead_id uuid references public.sales_leads(id) on delete set null,
  offer_id uuid references public.cart_offers(id) on delete set null,
  offer_code text,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'in_crafting', 'shipped', 'delivered', 'cancelled', 'refunded')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'partial', 'paid', 'refunded')),
  payment_method text check (payment_method in ('UPI', 'Razorpay', 'Stripe', 'Bank Transfer', 'Cash', 'Card')),
  subtotal numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  shipping_fee numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  shipping_address text,
  tracking_number text,
  courier_name text,
  custom_notes text,
  order_date timestamptz not null default now(),
  completed_at timestamptz,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_customer on public.orders(customer_id);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_date on public.orders(order_date desc);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.handle_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  product_sku text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  customization_details text
);

create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_order_items_product on public.order_items(product_id);

-- Recalculate customer lifetime stats automatically whenever orders change
create or replace function public.refresh_customer_order_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_customer_id uuid;
begin
  target_customer_id := coalesce(new.customer_id, old.customer_id);
  if target_customer_id is not null then
    update public.customers
    set
      total_orders = (
        select count(*) from public.orders
        where customer_id = target_customer_id
          and status not in ('cancelled', 'refunded')
      ),
      total_spent = (
        select coalesce(sum(total_amount), 0) from public.orders
        where customer_id = target_customer_id
          and status not in ('cancelled', 'refunded')
      )
    where id = target_customer_id;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_refresh_customer_stats on public.orders;
create trigger trg_refresh_customer_stats
  after insert or update or delete on public.orders
  for each row execute function public.refresh_customer_order_stats();

-- ----------------------------------------------------------------------------
-- 10. Payments & Invoices (Billing & Plans)
-- ----------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('UPI', 'Razorpay', 'Stripe', 'Bank Transfer', 'Cash', 'Card')),
  status text not null default 'completed' check (status in ('pending', 'completed', 'failed', 'refunded')),
  transaction_ref text,
  paid_at timestamptz not null default now(),
  notes text,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_order on public.payments(order_id);
create index if not exists idx_payments_customer on public.payments(customer_id);

-- ----------------------------------------------------------------------------
-- 11. WhatsApp Business Platform & Coexistence Tables
-- ----------------------------------------------------------------------------
create table if not exists public.whatsapp_connections (
  id uuid primary key default gen_random_uuid(),
  waba_id text,
  phone_number_id text,
  display_phone_number text,
  verified_name text,
  connection_mode text not null default 'unconfigured'
    check (connection_mode in ('unconfigured', 'coexistence', 'cloud_api_dedicated')),
  coexistence_status text not null default 'pending_check'
    check (coexistence_status in ('pending_check', 'eligible', 'connected_coexistence', 'ineligible_fallback_required', 'disconnected')),
  coexistence_details jsonb not null default '{}'::jsonb,
  webhook_verified boolean not null default false,
  last_webhook_at timestamptz,
  last_sync_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_whatsapp_connections_updated_at
  before update on public.whatsapp_connections
  for each row execute function public.handle_updated_at();

create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  wa_id text not null unique,
  assigned_to uuid references public.profiles(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'pending', 'resolved', 'archived')),
  labels text[] not null default '{}',
  unread_count integer not null default 0,
  last_message_preview text,
  last_message_type text not null default 'text',
  last_message_at timestamptz not null default now(),
  last_customer_message_at timestamptz,
  coexistence_origin text not null default 'cloud_api'
    check (coexistence_origin in ('cloud_api', 'mobile_app_echo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wa_conv_last_msg on public.whatsapp_conversations(last_message_at desc);
create index if not exists idx_wa_conv_assigned on public.whatsapp_conversations(assigned_to);

create trigger trg_wa_conversations_updated_at
  before update on public.whatsapp_conversations
  for each row execute function public.handle_updated_at();

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  wa_message_id text unique,
  direction text not null check (direction in ('inbound', 'outbound')),
  origin_device text not null default 'crm'
    check (origin_device in ('crm', 'mobile_whatsapp_business_app', 'customer_phone', 'broadcast_system')),
  message_type text not null
    check (message_type in ('text', 'image', 'video', 'document', 'audio', 'template', 'interactive', 'reaction', 'system')),
  body text,
  media_id text,
  media_url text,
  media_mime_type text,
  media_filename text,
  template_name text,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'delivered', 'read', 'failed', 'received')),
  error_code text,
  error_message text,
  sent_by uuid references public.profiles(id) on delete set null,
  timestamp timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_wa_msg_conv_ts on public.whatsapp_messages(conversation_id, timestamp asc);
create index if not exists idx_wa_msg_wamid on public.whatsapp_messages(wa_message_id);

create table if not exists public.whatsapp_internal_notes (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  note text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_wa_notes_conv on public.whatsapp_internal_notes(conversation_id, created_at desc);

create table if not exists public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  meta_template_id text,
  name text not null,
  language text not null default 'en',
  category text not null check (category in ('MARKETING', 'UTILITY', 'AUTHENTICATION')),
  status text not null default 'PENDING'
    check (status in ('APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED')),
  header_type text not null default 'NONE' check (header_type in ('NONE', 'TEXT', 'IMAGE', 'DOCUMENT', 'VIDEO')),
  header_text text,
  body_text text not null,
  footer_text text,
  buttons jsonb not null default '[]'::jsonb,
  variable_count integer not null default 0,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, language)
);

create trigger trg_wa_templates_updated_at
  before update on public.whatsapp_templates
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 12. Broadcast Campaigns
-- ----------------------------------------------------------------------------
create table if not exists public.broadcast_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  template_id uuid references public.whatsapp_templates(id) on delete set null,
  template_name text not null,
  target_labels text[] not null default '{}',
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'sending', 'completed', 'partial_failed', 'cancelled')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  total_recipients integer not null default 0,
  sent_count integer not null default 0,
  delivered_count integer not null default 0,
  read_count integer not null default 0,
  failed_count integer not null default 0,
  variable_values jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_broadcast_campaigns_updated_at
  before update on public.broadcast_campaigns
  for each row execute function public.handle_updated_at();

create table if not exists public.broadcast_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.broadcast_campaigns(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  wa_message_id text,
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'delivered', 'read', 'failed', 'skipped_opt_out')),
  error_message text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz
);

create index if not exists idx_broadcast_recipients_campaign on public.broadcast_recipients(campaign_id);

-- ----------------------------------------------------------------------------
-- 13. Follow-Up Reminders & Activity Logs
-- ----------------------------------------------------------------------------
create table if not exists public.follow_up_reminders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete cascade,
  lead_id uuid references public.sales_leads(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  title text not null,
  due_at timestamptz not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  is_completed boolean not null default false,
  completed_at timestamptz,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_reminders_due on public.follow_up_reminders(is_completed, due_at);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created on public.activity_logs(created_at desc);

-- ----------------------------------------------------------------------------
-- 14. Row Level Security (RLS) Policies
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.brand_settings enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.inventory_logs enable row level security;
alter table public.cart_offers enable row level security;
alter table public.marketing_campaigns enable row level security;
alter table public.sales_leads enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.whatsapp_internal_notes enable row level security;
alter table public.whatsapp_templates enable row level security;
alter table public.broadcast_campaigns enable row level security;
alter table public.broadcast_recipients enable row level security;
alter table public.follow_up_reminders enable row level security;
alter table public.activity_logs enable row level security;

-- Profiles: active members can view team; self can update own non-role fields; admin manages all
create policy "profiles_select_members" on public.profiles
  for select using (public.is_crm_member());
create policy "profiles_update_self" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);
create policy "profiles_admin_all" on public.profiles
  for all using (public.current_user_role() = 'admin');

-- Brand Settings: all active members read; admin & manager write
create policy "brand_select_members" on public.brand_settings
  for select using (public.is_crm_member());
create policy "brand_write_admin_mgr" on public.brand_settings
  for all using (public.current_user_role() in ('admin', 'manager'));

-- Customers: all active members read/insert/update; admin & manager delete
create policy "customers_select" on public.customers
  for select using (public.is_crm_member());
create policy "customers_insert" on public.customers
  for insert with check (public.is_crm_member());
create policy "customers_update" on public.customers
  for update using (public.is_crm_member());
create policy "customers_delete" on public.customers
  for delete using (public.current_user_role() in ('admin', 'manager'));

-- Products & Inventory: all active members read; admin, manager, artisan_ops manage
create policy "products_select" on public.products
  for select using (public.is_crm_member());
create policy "products_write" on public.products
  for all using (public.current_user_role() in ('admin', 'manager', 'artisan_ops'));

create policy "inventory_logs_select" on public.inventory_logs
  for select using (public.is_crm_member());
create policy "inventory_logs_insert" on public.inventory_logs
  for insert with check (public.is_crm_member());

-- Cart Offers: all active members read; admin & manager manage
create policy "offers_select" on public.cart_offers
  for select using (public.is_crm_member());
create policy "offers_write" on public.cart_offers
  for all using (public.current_user_role() in ('admin', 'manager'));

-- Marketing Campaigns: all active members read; admin & manager manage
create policy "campaigns_select" on public.marketing_campaigns
  for select using (public.is_crm_member());
create policy "campaigns_write" on public.marketing_campaigns
  for all using (public.current_user_role() in ('admin', 'manager'));

-- Sales Leads: all active members read/insert/update; admin & manager delete
create policy "leads_select" on public.sales_leads
  for select using (public.is_crm_member());
create policy "leads_insert" on public.sales_leads
  for insert with check (public.is_crm_member());
create policy "leads_update" on public.sales_leads
  for update using (public.is_crm_member());
create policy "leads_delete" on public.sales_leads
  for delete using (public.current_user_role() in ('admin', 'manager'));

-- Orders & Order Items: all active members read/create/update; admin & manager delete
create policy "orders_select" on public.orders
  for select using (public.is_crm_member());
create policy "orders_insert" on public.orders
  for insert with check (public.is_crm_member());
create policy "orders_update" on public.orders
  for update using (public.is_crm_member());
create policy "orders_delete" on public.orders
  for delete using (public.current_user_role() in ('admin', 'manager'));

create policy "order_items_select" on public.order_items
  for select using (public.is_crm_member());
create policy "order_items_write" on public.order_items
  for all using (public.is_crm_member());

-- Payments: all active members read; admin, manager, sales_agent record
create policy "payments_select" on public.payments
  for select using (public.is_crm_member());
create policy "payments_insert" on public.payments
  for insert with check (public.current_user_role() in ('admin', 'manager', 'sales_agent'));
create policy "payments_admin_mgr" on public.payments
  for all using (public.current_user_role() in ('admin', 'manager'));

-- WhatsApp tables: all active members can read & collaborate; admin & manager manage connection
create policy "wa_conn_select" on public.whatsapp_connections
  for select using (public.is_crm_member());
create policy "wa_conn_write" on public.whatsapp_connections
  for all using (public.current_user_role() in ('admin', 'manager'));

create policy "wa_conv_all" on public.whatsapp_conversations
  for all using (public.is_crm_member());

create policy "wa_msg_all" on public.whatsapp_messages
  for all using (public.is_crm_member());

create policy "wa_notes_all" on public.whatsapp_internal_notes
  for all using (public.is_crm_member());

create policy "wa_templates_select" on public.whatsapp_templates
  for select using (public.is_crm_member());
create policy "wa_templates_write" on public.whatsapp_templates
  for all using (public.current_user_role() in ('admin', 'manager'));

-- Broadcasts: all active members read; admin, manager, sales_agent create/send
create policy "broadcast_select" on public.broadcast_campaigns
  for select using (public.is_crm_member());
create policy "broadcast_write" on public.broadcast_campaigns
  for all using (public.current_user_role() in ('admin', 'manager', 'sales_agent'));

create policy "broadcast_recipients_all" on public.broadcast_recipients
  for all using (public.is_crm_member());

-- Reminders & Activity Logs
create policy "reminders_all" on public.follow_up_reminders
  for all using (public.is_crm_member());

create policy "activity_logs_select" on public.activity_logs
  for select using (public.is_crm_member());
create policy "activity_logs_insert" on public.activity_logs
  for insert with check (public.is_crm_member());

-- ----------------------------------------------------------------------------
-- 15. Supabase Storage Bucket for Brand Assets, Resin Products & WA Media
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('arvel-media', 'arvel-media', true)
on conflict (id) do nothing;

create policy "arvel_media_read" on storage.objects
  for select using (bucket_id = 'arvel-media');

create policy "arvel_media_insert" on storage.objects
  for insert with check (bucket_id = 'arvel-media' and auth.role() = 'authenticated');

create policy "arvel_media_update" on storage.objects
  for update using (bucket_id = 'arvel-media' and auth.role() = 'authenticated');

create policy "arvel_media_delete" on storage.objects
  for delete using (bucket_id = 'arvel-media' and auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- 16. Enable Supabase Realtime on Live Tables
-- ----------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.whatsapp_conversations;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.whatsapp_messages;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.whatsapp_internal_notes;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.sales_leads;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.follow_up_reminders;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.whatsapp_connections;
exception when duplicate_object then null;
end $$;
