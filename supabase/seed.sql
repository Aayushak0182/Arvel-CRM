-- ============================================================================
-- ARVEL – Crafted Living CRM — Optional Starter Resin Art Seed Data
-- Run this ONLY if you want starter resin art catalog, brand defaults, and
-- approved template placeholders in a fresh Supabase project.
-- ============================================================================

insert into public.brand_settings (
  brand_name,
  tagline,
  studio_address,
  city,
  state,
  country,
  support_email,
  currency,
  invoice_prefix,
  whatsapp_signature
)
select
  'ARVEL – Crafted Living',
  'Handcrafted Resin Art & Bespoke Living Surfaces',
  'Studio 14, Craft Design District',
  'Bengaluru',
  'Karnataka',
  'India',
  'studio@arvelcraftedliving.com',
  'INR',
  'ARV',
  '— ARVEL Crafted Living Studio'
where not exists (select 1 from public.brand_settings);

insert into public.whatsapp_connections (
  connection_mode,
  coexistence_status,
  coexistence_details
)
select
  'unconfigured',
  'pending_check',
  '{"note": "Run Meta Embedded Signup or configure Cloud API credentials in .env.local"}'::jsonb
where not exists (select 1 from public.whatsapp_connections);

insert into public.products (
  sku, name, category, description, resin_type, finish, dimensions, color_palette, curing_days, price, cost_price, stock_quantity, low_stock_threshold, is_custom_order
)
values
  ('ARV-RIV-001', 'Emerald Walnut Epoxy River Dining Table', 'Epoxy River Tables', 'Hand-poured deep emerald translucent epoxy river paired with seasoned Indian walnut slabs.', 'Epoxy Resin', 'High Gloss', '72 x 36 x 30 in', 'Emerald & Walnut', 14, 68500.00, 34000.00, 3, 2, true),
  ('ARV-GEO-002', 'Amethyst Quartz Geode Wall Art', 'Geode Wall Art', 'Layered lavender, amethyst pigment, crushed crystal quartz, and 24k gold leaf edging on birch panel.', 'Epoxy Resin', 'Textured Geode', '30 x 42 in', 'Lavender, Violet & Gold', 10, 24500.00, 10500.00, 6, 2, false),
  ('ARV-OCN-003', 'Turquoise Coastline Ocean Resin Triptych', 'Ocean Resin Art', 'Three-panel ocean wave lacing created with UV-stabilized marine epoxy and natural sea sand.', 'Bio-Epoxy Resin', 'Glass Coat', '48 x 24 in (Set of 3)', 'Aegean Teal & Pearl White', 9, 19800.00, 8200.00, 5, 2, false),
  ('ARV-CST-004', 'Gilded Pearl Resin Coaster & Serving Tray Set', 'Resin Coasters & Trays', 'Set of 4 irregular organic edge coasters with matching brass-handled serving tray.', 'Epoxy Resin', 'High Gloss', 'Tray 14 x 10 in · Coasters 4.5 in', 'Pearl Lilac & Champagne Gold', 5, 4200.00, 1450.00, 22, 5, false),
  ('ARV-CLK-005', 'Midnight Indigo Marble Resin Wall Clock', 'Resin Clocks', 'Silent sweep quartz movement embedded in poured indigo-violet marbled resin with metallic numerals.', 'Epoxy Resin', 'Satin Matte', '18 in Diameter', 'Indigo, Plum & Silver', 6, 6800.00, 2600.00, 9, 3, false),
  ('ARV-FLR-006', 'Pressed Botanical Heirloom Resin Keepsake Block', 'Pressed Flower Resin', 'Crystal-clear botanical preservation block encapsulating dried florals in zero-bubble bio-resin.', 'Bio-Epoxy Resin', 'Glass Coat', '8 x 10 x 2.5 in', 'Clear Crystal & Dried Rose/Lavender', 12, 5900.00, 1900.00, 11, 3, true)
on conflict (sku) do nothing;
