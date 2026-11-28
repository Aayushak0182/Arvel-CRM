-- ============================================================================
-- Migration 002: Direct Studio Access (No-Login Mode)
-- Grants workspace table access without requiring Supabase Auth login.
-- ============================================================================

create or replace function public.is_crm_member()
returns boolean
language sql
stable
as $$
  select true;
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
as $$
  select 'admin'::text;
$$;
