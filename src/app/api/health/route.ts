import { NextResponse } from "next/server";
import { isMetaWhatsAppConfigured, isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/supabase/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    supabaseConfigured: isSupabaseConfigured(),
    supabaseAdminConfigured: isSupabaseAdminConfigured(),
    metaWhatsAppConfigured: isMetaWhatsAppConfigured(),
    timestamp: new Date().toISOString(),
  });
}
