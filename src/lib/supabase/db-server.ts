import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getServerDbClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (isSupabaseAdminConfigured()) {
    return createAdminSupabaseClient();
  }
  return createServerSupabaseClient();
}
