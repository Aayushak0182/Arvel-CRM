import { NextRequest, NextResponse } from "next/server";
import { getServerDbClient } from "@/lib/supabase/db-server";
import { getMetaConfig } from "@/lib/supabase/env";

type MetaObject = Record<string, unknown>;

async function graphRequest(path: string, accessToken: string) {
  const { apiVersion } = getMetaConfig();
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  return {
    ok: response.ok,
    data: (await response.json().catch(() => ({}))) as MetaObject,
  };
}

export async function POST(request: NextRequest) {
  const { appId, appSecret, embeddedConfigId } = getMetaConfig();
  const body = (await request.json().catch(() => ({}))) as {
    code?: string;
    redirectUri?: string;
  };

  if (!body.code || !appId || !appSecret || !embeddedConfigId) {
    return NextResponse.json(
      { error: "Meta Embedded Signup is not configured. Add META_APP_ID, META_APP_SECRET and META_EMBEDDED_SIGNUP_CONFIG_ID." },
      { status: 503 }
    );
  }

  const redirectUri = body.redirectUri || `${getMetaConfig().appUrl.replace(/\/$/, "")}/onboarding`;
  const params = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    code: body.code,
    redirect_uri: redirectUri,
  });
  const exchange = await fetch(`https://graph.facebook.com/oauth/access_token?${params.toString()}`, {
    cache: "no-store",
  });
  const exchangeData = (await exchange.json().catch(() => ({}))) as MetaObject;
  const accessToken = typeof exchangeData.access_token === "string" ? exchangeData.access_token : "";

  if (!exchange.ok || !accessToken) {
    const error = exchangeData.error as MetaObject | undefined;
    return NextResponse.json(
      { error: error?.message || "Meta could not complete the WhatsApp signup." },
      { status: 502 }
    );
  }

  const businesses = await graphRequest(
    "me/businesses?fields=id,name,owned_whatsapp_business_accounts{id,name,phone_numbers{id,display_phone_number,verified_name}}",
    accessToken
  );
  const business = Array.isArray(businesses.data.data) ? (businesses.data.data[0] as MetaObject | undefined) : undefined;
  const accounts = Array.isArray(business?.owned_whatsapp_business_accounts)
    ? (business.owned_whatsapp_business_accounts as MetaObject[])
    : [];
  const waba = accounts[0];
  const phoneData = waba?.phone_numbers as MetaObject | undefined;
  const phones = Array.isArray(phoneData?.data)
    ? (phoneData.data as MetaObject[])
    : [];
  const phone = phones[0];

  const connectionPayload = {
    waba_id: typeof waba?.id === "string" ? waba.id : null,
    phone_number_id: typeof phone?.id === "string" ? phone.id : null,
    display_phone_number: typeof phone?.display_phone_number === "string" ? phone.display_phone_number : null,
    verified_name: typeof phone?.verified_name === "string" ? phone.verified_name : null,
    connection_mode: "coexistence",
    coexistence_status: "connected_coexistence",
    coexistence_details: {
      source: "meta_embedded_signup",
      connected_at: new Date().toISOString(),
      business_id: business?.id || null,
      business_name: business?.name || null,
      token_received: true,
    },
    last_sync_at: new Date().toISOString(),
  };

  const supabase = await getServerDbClient();
  if (supabase) {
    const { data: existing } = await supabase
      .from("whatsapp_connections")
      .select("id")
      .limit(1)
      .maybeSingle();
    const result = existing
      ? await supabase.from("whatsapp_connections").update(connectionPayload).eq("id", existing.id)
      : await supabase.from("whatsapp_connections").insert(connectionPayload);
    if (result.error) {
      const missingTable = result.error.message.includes("whatsapp_connections") && result.error.message.includes("schema cache");
      const permissionDenied = result.error.message.toLowerCase().includes("permission denied");
      return NextResponse.json(
        {
          error: missingTable
            ? "Supabase database is not initialized. Run supabase/migrations/001_initial_schema.sql in the Supabase SQL Editor, then retry Meta login."
            : permissionDenied
            ? "Supabase table permissions are incomplete. Run supabase/migrations/003_whatsapp_connection_grants.sql in the Supabase SQL Editor, then retry Meta login."
            : result.error.message,
        },
        { status: missingTable || permissionDenied ? 503 : 500 }
      );
    }
  }

  return NextResponse.json({
    connected: true,
    connection: connectionPayload,
    warning: !phone ? "Meta login succeeded, but no WhatsApp phone was returned. Refresh after completing the WABA setup in Meta Business Manager." : undefined,
  });
}
