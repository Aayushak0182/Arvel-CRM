import { ROLE_PERMISSIONS, type Permission } from "@/lib/constants";
import type { Profile, UserRole } from "@/types/crm";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function hasPermission(role: UserRole | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export async function getCurrentUserAndProfile(): Promise<{
  configured: boolean;
  userId: string | null;
  profile: Profile | null;
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, userId: null, profile: null };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { configured: true, userId: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    configured: true,
    userId: user.id,
    profile: (profile as Profile | null) ?? null,
  };
}
