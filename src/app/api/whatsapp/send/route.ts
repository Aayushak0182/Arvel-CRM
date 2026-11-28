import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerDbClient } from "@/lib/supabase/db-server";
import { sendWhatsAppCloudMessage } from "@/lib/whatsapp/meta-client";
import { isWithin24HourWindow, normalizePhoneE164 } from "@/lib/utils";

const sendSchema = z.object({
  conversationId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  toPhone: z.string().min(6),
  type: z.enum(["text", "image", "video", "document", "audio", "template"]),
  text: z.string().optional(),
  mediaId: z.string().optional(),
  mediaUrl: z.string().optional(),
  mediaMimeType: z.string().optional(),
  mediaFilename: z.string().optional(),
  templateName: z.string().optional(),
  templateLanguage: z.string().optional(),
  templateVariables: z.array(z.string()).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const supabase = await getServerDbClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured in .env.local yet." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = sendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payload" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const { e164, waId } = normalizePhoneE164(input.toPhone);

    let customerId = input.customerId;
    if (!customerId) {
      const { data: existingCust } = await supabase
        .from("customers")
        .select("id")
        .or(`whatsapp_wa_id.eq.${waId},phone.eq.${e164}`)
        .maybeSingle();

      if (existingCust) {
        customerId = existingCust.id;
      } else {
        const { data: newCust, error: custErr } = await supabase
          .from("customers")
          .insert({
            full_name: `Contact ${e164}`,
            phone: e164,
            whatsapp_wa_id: waId,
            source: "whatsapp",
          })
          .select("id")
          .single();

        if (custErr || !newCust) {
          return NextResponse.json(
            { error: custErr?.message || "Failed to create customer" },
            { status: 500 }
          );
        }
        customerId = newCust.id;
      }
    }

    let conversationId = input.conversationId;
    let lastCustomerMsgAt: string | null = null;

    if (conversationId) {
      const { data: conv } = await supabase
        .from("whatsapp_conversations")
        .select("id, last_customer_message_at")
        .eq("id", conversationId)
        .single();
      lastCustomerMsgAt = conv?.last_customer_message_at || null;
    } else {
      const { data: existingConv } = await supabase
        .from("whatsapp_conversations")
        .select("id, last_customer_message_at")
        .eq("wa_id", waId)
        .maybeSingle();

      if (existingConv) {
        conversationId = existingConv.id;
        lastCustomerMsgAt = existingConv.last_customer_message_at;
      } else {
        const { data: newConv, error: convErr } = await supabase
          .from("whatsapp_conversations")
          .insert({
            customer_id: customerId,
            wa_id: waId,
            status: "open",
          })
          .select("id, last_customer_message_at")
          .single();

        if (convErr || !newConv) {
          return NextResponse.json(
            { error: convErr?.message || "Failed to create conversation" },
            { status: 500 }
          );
        }
        conversationId = newConv.id;
      }
    }

    if (
      input.type !== "template" &&
      lastCustomerMsgAt &&
      !isWithin24HourWindow(lastCustomerMsgAt)
    ) {
      return NextResponse.json(
        {
          error:
            "The 24-hour WhatsApp customer care window has closed. Send an approved WhatsApp Template message to re-open the conversation.",
          code: "WINDOW_CLOSED",
        },
        { status: 422 }
      );
    }

    const metaResult = await sendWhatsAppCloudMessage({
      toWaId: waId,
      type: input.type,
      text: input.text,
      mediaId: input.mediaId,
      mediaUrl: input.mediaUrl,
      caption: input.text,
      filename: input.mediaFilename,
      templateName: input.templateName,
      templateLanguage: input.templateLanguage,
      templateVariables: input.templateVariables,
    });

    const previewBody =
      input.type === "template"
        ? `[Template: ${input.templateName}]`
        : input.text || input.mediaFilename || `[${input.type}]`;

    const nowIso = new Date().toISOString();

    const { data: savedMsg, error: msgErr } = await supabase
      .from("whatsapp_messages")
      .insert({
        conversation_id: conversationId,
        customer_id: customerId,
        wa_message_id: metaResult.waMessageId || null,
        direction: "outbound",
        origin_device: "crm",
        message_type: input.type,
        body: previewBody,
        media_id: input.mediaId || null,
        media_url:
          input.mediaUrl ||
          (input.mediaId ? `/api/whatsapp/media?mediaId=${input.mediaId}` : null),
        media_mime_type: input.mediaMimeType || null,
        media_filename: input.mediaFilename || null,
        template_name: input.templateName || null,
        status: metaResult.success ? "sent" : "failed",
        error_code: metaResult.errorCode || null,
        error_message: metaResult.error || null,
        timestamp: nowIso,
      })
      .select("*")
      .single();

    if (msgErr) {
      return NextResponse.json({ error: msgErr.message }, { status: 500 });
    }

    await supabase
      .from("whatsapp_conversations")
      .update({
        last_message_preview: previewBody.slice(0, 140),
        last_message_type: input.type,
        last_message_at: nowIso,
      })
      .eq("id", conversationId);

    if (!metaResult.success) {
      return NextResponse.json(
        {
          message: savedMsg,
          warning: metaResult.error,
          errorCode: metaResult.errorCode,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ message: savedMsg, waMessageId: metaResult.waMessageId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send WhatsApp message" },
      { status: 500 }
    );
  }
}
