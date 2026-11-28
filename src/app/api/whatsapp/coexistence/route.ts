import { NextRequest, NextResponse } from "next/server";
import { getServerDbClient } from "@/lib/supabase/db-server";
import { inspectMetaCoexistenceStatus } from "@/lib/whatsapp/meta-client";
import { getMetaConfig } from "@/lib/supabase/env";

export async function GET() {
  const cfg = getMetaConfig();
  const supabase = await getServerDbClient();

  if (!supabase) {
    const liveCheck = await inspectMetaCoexistenceStatus();
    return NextResponse.json({
      connection: null,
      liveCheck,
      embeddedSignupConfig: {
        appId: cfg.appId,
        configId: cfg.embeddedConfigId,
        webhookUrl: `${cfg.appUrl.replace(/\/$/, "")}/api/whatsapp/webhook`,
        hasVerifyToken: Boolean(cfg.webhookVerifyToken),
      },
    });
  }

  const { data: existingConn } = await supabase
    .from("whatsapp_connections")
    .select("*")
    .limit(1)
    .maybeSingle();

  const liveCheck = await inspectMetaCoexistenceStatus(
    existingConn?.phone_number_id || undefined,
    existingConn?.waba_id || undefined
  );

  return NextResponse.json({
    connection: existingConn,
    liveCheck,
    embeddedSignupConfig: {
      appId: cfg.appId,
      configId: cfg.embeddedConfigId,
      webhookUrl: `${cfg.appUrl.replace(/\/$/, "")}/api/whatsapp/webhook`,
      hasVerifyToken: Boolean(cfg.webhookVerifyToken),
    },
  });
}

export async function POST(request: NextRequest) {
  const supabase = await getServerDbClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured in .env.local yet." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const liveCheck = await inspectMetaCoexistenceStatus(body.phoneNumberId, body.wabaId);

  const { data: existing } = await supabase
    .from("whatsapp_connections")
    .select("id")
    .limit(1)
    .maybeSingle();

  const updatePayload = {
    waba_id: body.wabaId || getMetaConfig().wabaId || null,
    phone_number_id: body.phoneNumberId || getMetaConfig().phoneNumberId || null,
    display_phone_number: liveCheck.displayPhoneNumber || body.displayPhoneNumber || null,
    verified_name: liveCheck.verifiedName || body.verifiedName || null,
    connection_mode:
      body.preferredMode === "coexistence" && liveCheck.coexistenceSupported
        ? "coexistence"
        : liveCheck.mode,
    coexistence_status: liveCheck.status,
    coexistence_details: {
      ...liveCheck.details,
      reason: liveCheck.reason,
      checked_at: new Date().toISOString(),
    },
    last_sync_at: new Date().toISOString(),
  };

  let saved;
  if (existing) {
    const { data, error } = await supabase
      .from("whatsapp_connections")
      .update(updatePayload)
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    saved = data;
  } else {
    const { data, error } = await supabase
      .from("whatsapp_connections")
      .insert(updatePayload)
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    saved = data;
  }

  return NextResponse.json({ connection: saved, liveCheck });
}
