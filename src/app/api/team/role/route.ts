import { NextRequest, NextResponse } from "next/server";
import { getServerDbClient } from "@/lib/supabase/db-server";

export async function PATCH(request: NextRequest) {
  const supabase = await getServerDbClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const { profileId, role, isActive } = (await request.json()) as {
    profileId?: string;
    role?: "admin" | "manager" | "sales_agent" | "artisan_ops";
    isActive?: boolean;
  };

  if (!profileId) {
    return NextResponse.json({ error: "profileId is required" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (role) updates.role = role;
  if (typeof isActive === "boolean") updates.is_active = isActive;

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", profileId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ profile: data });
}
