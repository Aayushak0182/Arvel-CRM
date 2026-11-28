import { NextRequest, NextResponse } from "next/server";
import { getServerDbClient } from "@/lib/supabase/db-server";
import { sendWhatsAppCloudMessage } from "@/lib/whatsapp/meta-client";
import { normalizePhoneE164 } from "@/lib/utils";

export async function POST(request: NextRequest) {
  const supabase = await getServerDbClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase is not configured in .env.local yet." },
      { status: 503 }
    );
  }

  const { campaignId } = (await request.json()) as { campaignId?: string };
  if (!campaignId) {
    return NextResponse.json({ error: "campaignId is required" }, { status: 400 });
  }

  const { data: campaign, error: campErr } = await supabase
    .from("broadcast_campaigns")
    .select("*, whatsapp_templates(*)")
    .eq("id", campaignId)
    .single();

  if (campErr || !campaign) {
    return NextResponse.json({ error: "Broadcast campaign not found" }, { status: 404 });
  }

  const template = campaign.whatsapp_templates;
  if (!template || template.status !== "APPROVED") {
    return NextResponse.json(
      { error: "Only APPROVED WhatsApp templates can be used for compliant broadcasts." },
      { status: 422 }
    );
  }

  let query = supabase.from("customers").select("*").eq("whatsapp_opt_in", true);
  if (Array.isArray(campaign.target_labels) && campaign.target_labels.length > 0) {
    query = query.overlaps("labels", campaign.target_labels);
  }
  const { data: recipients, error: recErr } = await query;

  if (recErr) {
    return NextResponse.json({ error: recErr.message }, { status: 500 });
  }

  const list = recipients || [];
  if (list.length === 0) {
    return NextResponse.json(
      { error: "No opted-in contacts match the selected audience labels." },
      { status: 400 }
    );
  }

  await supabase
    .from("broadcast_campaigns")
    .update({ status: "sending", total_recipients: list.length, sent_at: new Date().toISOString() })
    .eq("id", campaign.id);

  let sentCount = 0;
  let failedCount = 0;

  for (const customer of list) {
    const { waId } = normalizePhoneE164(customer.whatsapp_wa_id || customer.phone);
    const variables = Array.isArray(campaign.variable_values)
      ? campaign.variable_values.map((v: string) =>
          v.replace(/\{\{customer_name\}\}/gi, customer.full_name)
        )
      : [];

    const result = await sendWhatsAppCloudMessage({
      toWaId: waId,
      type: "template",
      templateName: template.name,
      templateLanguage: template.language,
      templateVariables: variables,
    });

    if (result.success) sentCount++;
    else failedCount++;

    await supabase.from("broadcast_recipients").insert({
      campaign_id: campaign.id,
      customer_id: customer.id,
      wa_message_id: result.waMessageId || null,
      status: result.success ? "sent" : "failed",
      error_message: result.error || null,
      sent_at: result.success ? new Date().toISOString() : null,
    });
  }

  const finalStatus =
    failedCount === 0 ? "completed" : sentCount > 0 ? "partial_failed" : "partial_failed";

  await supabase
    .from("broadcast_campaigns")
    .update({
      status: finalStatus,
      sent_count: sentCount,
      failed_count: failedCount,
    })
    .eq("id", campaign.id);

  return NextResponse.json({
    totalRecipients: list.length,
    sentCount,
    failedCount,
    status: finalStatus,
  });
}
