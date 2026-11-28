import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getMetaConfig, isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { verifyMetaSignature } from "@/lib/whatsapp/meta-client";
import { normalizePhoneE164 } from "@/lib/utils";

/**
 * GET /api/whatsapp/webhook
 * Meta WhatsApp Cloud API Webhook Verification Challenge
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const { webhookVerifyToken } = getMetaConfig();

  if (mode === "subscribe" && token && token === webhookVerifyToken) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }

  return NextResponse.json({ error: "Webhook verification failed" }, { status: 403 });
}

/**
 * POST /api/whatsapp/webhook
 * Handles:
 * - messages (inbound customer messages: text, image, video, document, audio)
 * - statuses (outbound delivery receipts: sent, delivered, read, failed)
 * - smb_message_echoes (WhatsApp Business App Coexistence: messages sent from mobile app)
 * - smb_app_state_sync / history (Coexistence contact/history sync notifications)
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (!verifyMetaSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ received: true, note: "Supabase admin client not configured yet" });
  }

  const admin = createAdminSupabaseClient();

  try {
    const payload = JSON.parse(rawBody) as {
      object?: string;
      entry?: {
        id?: string;
        changes?: {
          field?: string;
          value?: Record<string, unknown>;
        }[];
      }[];
    };

    if (payload.object !== "whatsapp_business_account") {
      return NextResponse.json({ received: true });
    }

    for (const entry of payload.entry || []) {
      for (const change of entry.changes || []) {
        const field = change.field || "";
        const value = change.value || {};

        // Update webhook health timestamp
        await admin
          .from("whatsapp_connections")
          .update({
            webhook_verified: true,
            last_webhook_at: new Date().toISOString(),
          })
          .neq("id", "00000000-0000-0000-0000-000000000000");

        if (field === "messages") {
          await handleMessagesAndStatuses(admin, value, "customer_phone");
        } else if (field === "smb_message_echoes") {
          // Official WhatsApp Business App Coexistence echo from mobile app
          await handleMobileCoexistenceEchoes(admin, value);
        } else if (field === "history" || field === "smb_app_state_sync") {
          await handleCoexistenceStateSync(admin, field, value);
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Meta webhook processing error:", err);
    return NextResponse.json({ error: "Webhook processing error" }, { status: 500 });
  }
}

async function ensureCustomerAndConversation(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  waId: string,
  profileName?: string,
  origin: "cloud_api" | "mobile_app_echo" = "cloud_api"
) {
  const { e164 } = normalizePhoneE164(waId);

  let { data: customer } = await admin
    .from("customers")
    .select("*")
    .or(`whatsapp_wa_id.eq.${waId},phone.eq.${e164}`)
    .maybeSingle();

  if (!customer) {
    const { data: created } = await admin
      .from("customers")
      .insert({
        full_name: profileName || `WhatsApp ${e164}`,
        phone: e164,
        whatsapp_wa_id: waId,
        source: "whatsapp",
        whatsapp_opt_in: true,
      })
      .select("*")
      .single();
    customer = created;
  } else if (!customer.whatsapp_wa_id) {
    await admin.from("customers").update({ whatsapp_wa_id: waId }).eq("id", customer.id);
  }

  let { data: conversation } = await admin
    .from("whatsapp_conversations")
    .select("*")
    .eq("wa_id", waId)
    .maybeSingle();

  if (!conversation && customer) {
    const { data: createdConv } = await admin
      .from("whatsapp_conversations")
      .insert({
        customer_id: customer.id,
        wa_id: waId,
        status: "open",
        coexistence_origin: origin,
      })
      .select("*")
      .single();
    conversation = createdConv;
  }

  return { customer, conversation };
}

function extractMessageContent(msg: Record<string, unknown>) {
  const type = String(msg.type || "text");
  let body = "";
  let mediaId: string | null = null;
  let mediaMimeType: string | null = null;
  let mediaFilename: string | null = null;

  if (type === "text") {
    body = String((msg.text as { body?: string })?.body || "");
  } else if (type === "image") {
    const media = msg.image as { id?: string; caption?: string; mime_type?: string } | undefined;
    mediaId = media?.id || null;
    mediaMimeType = media?.mime_type || "image/jpeg";
    body = media?.caption || "[Image]";
  } else if (type === "video") {
    const media = msg.video as { id?: string; caption?: string; mime_type?: string } | undefined;
    mediaId = media?.id || null;
    mediaMimeType = media?.mime_type || "video/mp4";
    body = media?.caption || "[Video]";
  } else if (type === "document") {
    const media = msg.document as { id?: string; caption?: string; filename?: string; mime_type?: string } | undefined;
    mediaId = media?.id || null;
    mediaMimeType = media?.mime_type || "application/pdf";
    mediaFilename = media?.filename || "document";
    body = media?.caption || mediaFilename;
  } else if (type === "audio") {
    const media = msg.audio as { id?: string; mime_type?: string; voice?: boolean } | undefined;
    mediaId = media?.id || null;
    mediaMimeType = media?.mime_type || "audio/ogg";
    body = media?.voice ? "[Voice Note]" : "[Audio]";
  } else if (type === "button" || type === "interactive") {
    const interactive = msg.interactive as { button_reply?: { title?: string }; list_reply?: { title?: string } } | undefined;
    body =
      interactive?.button_reply?.title ||
      interactive?.list_reply?.title ||
      String((msg.button as { text?: string })?.text || "[Interactive Reply]");
  } else {
    body = `[${type}]`;
  }

  const normalizedType = ["text", "image", "video", "document", "audio"].includes(type)
    ? type
    : "interactive";

  return { normalizedType, body, mediaId, mediaMimeType, mediaFilename };
}

async function handleMessagesAndStatuses(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  value: Record<string, unknown>,
  originDevice: "customer_phone" | "mobile_whatsapp_business_app"
) {
  const contacts = (value.contacts as { wa_id?: string; profile?: { name?: string } }[]) || [];
  const messages = (value.messages as Record<string, unknown>[]) || [];
  const statuses = (value.statuses as Record<string, unknown>[]) || [];

  for (const msg of messages) {
    const fromWaId = String(msg.from || "");
    if (!fromWaId) continue;
    const contactMatch = contacts.find((c) => c.wa_id === fromWaId);
    const { customer, conversation } = await ensureCustomerAndConversation(
      admin,
      fromWaId,
      contactMatch?.profile?.name
    );
    if (!customer || !conversation) continue;

    const extracted = extractMessageContent(msg);
    const tsIso = msg.timestamp
      ? new Date(Number(msg.timestamp) * 1000).toISOString()
      : new Date().toISOString();

    await admin.from("whatsapp_messages").upsert(
      {
        conversation_id: conversation.id,
        customer_id: customer.id,
        wa_message_id: String(msg.id || ""),
        direction: "inbound",
        origin_device: originDevice,
        message_type: extracted.normalizedType,
        body: extracted.body,
        media_id: extracted.mediaId,
        media_url: extracted.mediaId ? `/api/whatsapp/media?mediaId=${extracted.mediaId}` : null,
        media_mime_type: extracted.mediaMimeType,
        media_filename: extracted.mediaFilename,
        status: "received",
        timestamp: tsIso,
        metadata: msg,
      },
      { onConflict: "wa_message_id" }
    );

    await admin
      .from("whatsapp_conversations")
      .update({
        last_message_preview: extracted.body.slice(0, 140),
        last_message_type: extracted.normalizedType,
        last_message_at: tsIso,
        last_customer_message_at: tsIso,
        unread_count: (conversation.unread_count || 0) + 1,
        status: "open",
      })
      .eq("id", conversation.id);
  }

  for (const st of statuses) {
    const waMessageId = String(st.id || "");
    const status = String(st.status || "");
    if (!waMessageId || !["sent", "delivered", "read", "failed"].includes(status)) continue;

    const errInfo = ((st.errors as { code?: number; title?: string }[]) || [])[0];
    await admin
      .from("whatsapp_messages")
      .update({
        status,
        error_code: errInfo?.code ? String(errInfo.code) : null,
        error_message: errInfo?.title || null,
      })
      .eq("wa_message_id", waMessageId);

    // Sync broadcast recipient metrics if this wamid belonged to a broadcast
    const timestampField =
      status === "delivered" ? "delivered_at" : status === "read" ? "read_at" : null;
    await admin
      .from("broadcast_recipients")
      .update({
        status,
        ...(timestampField ? { [timestampField]: new Date().toISOString() } : {}),
        ...(errInfo?.title ? { error_message: errInfo.title } : {}),
      })
      .eq("wa_message_id", waMessageId);
  }
}

async function handleMobileCoexistenceEchoes(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  value: Record<string, unknown>
) {
  const echoes = (value.message_echoes as Record<string, unknown>[]) || [];
  for (const echo of echoes) {
    const toWaId = String(echo.to || "");
    if (!toWaId) continue;

    const { customer, conversation } = await ensureCustomerAndConversation(
      admin,
      toWaId,
      undefined,
      "mobile_app_echo"
    );
    if (!customer || !conversation) continue;

    const extracted = extractMessageContent(echo);
    const tsIso = echo.timestamp
      ? new Date(Number(echo.timestamp) * 1000).toISOString()
      : new Date().toISOString();

    await admin.from("whatsapp_messages").upsert(
      {
        conversation_id: conversation.id,
        customer_id: customer.id,
        wa_message_id: String(echo.id || ""),
        direction: "outbound",
        origin_device: "mobile_whatsapp_business_app",
        message_type: extracted.normalizedType,
        body: extracted.body,
        media_id: extracted.mediaId,
        media_url: extracted.mediaId ? `/api/whatsapp/media?mediaId=${extracted.mediaId}` : null,
        media_mime_type: extracted.mediaMimeType,
        media_filename: extracted.mediaFilename,
        status: "sent",
        timestamp: tsIso,
        metadata: { ...echo, coexistence_echo: true },
      },
      { onConflict: "wa_message_id" }
    );

    await admin
      .from("whatsapp_conversations")
      .update({
        last_message_preview: `Mobile App: ${extracted.body.slice(0, 120)}`,
        last_message_type: extracted.normalizedType,
        last_message_at: tsIso,
        coexistence_origin: "mobile_app_echo",
      })
      .eq("id", conversation.id);
  }

  await admin
    .from("whatsapp_connections")
    .update({
      connection_mode: "coexistence",
      coexistence_status: "connected_coexistence",
      last_sync_at: new Date().toISOString(),
    })
    .neq("id", "00000000-0000-0000-0000-000000000000");
}

async function handleCoexistenceStateSync(
  admin: ReturnType<typeof createAdminSupabaseClient>,
  field: string,
  value: Record<string, unknown>
) {
  await admin
    .from("whatsapp_connections")
    .update({
      connection_mode: "coexistence",
      coexistence_status: "connected_coexistence",
      last_sync_at: new Date().toISOString(),
      coexistence_details: {
        last_sync_field: field,
        synced_at: new Date().toISOString(),
        summary: Object.keys(value),
      },
    })
    .neq("id", "00000000-0000-0000-0000-000000000000");
}
