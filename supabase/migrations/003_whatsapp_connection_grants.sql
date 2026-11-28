grant usage on schema public to service_role, authenticated;
grant select, insert, update, delete on table public.whatsapp_connections to service_role;
grant select on table public.whatsapp_connections to authenticated;
