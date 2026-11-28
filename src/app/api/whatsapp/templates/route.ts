import { NextRequest, NextResponse } from "next/server";
import { getServerDbClient } from "@/lib/supabase/db-server";
import { fetchMetaTemplatesFromWaba } from "@/lib/whatsapp/meta-client";

export async function GET() {
  const supabase = await getServerDbClient();
  if (!supabase) {
    return NextResponse.json({ templates: [] });
  }

  const { data, error } = await supabase
    .from("whatsapp_templates")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ templates: data || [] });
}

export async function POST(request: NextRequest) {
  const supabase = await getServerDbClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const body = await request.json().catch(() => ({}));

  if (body.action === "sync_meta") {
    const metaRes = await fetchMetaTemplatesFromWaba();
    if (!metaRes.ok || !metaRes.templates) {
      return NextResponse.json({ error: metaRes.error || "Sync failed" }, { status: 502 });
    }

    let syncedCount = 0;
    for (const tpl of metaRes.templates) {
      const components = (tpl.components as Record<string, unknown>[]) || [];
      const headerComp = components.find((c) => c.type === "HEADER");
      const bodyComp = components.find((c) => c.type === "BODY");
      const footerComp = components.find((c) => c.type === "FOOTER");
      const buttonsComp = components.find((c) => c.type === "BUTTONS");

      const bodyText = String(bodyComp?.text || "");
      const varMatches = bodyText.match(/\{\{\d+\}\}/g) || [];

      await supabase.from("whatsapp_templates").upsert(
        {
          meta_template_id: String(tpl.id || ""),
          name: String(tpl.name || ""),
          language: String(tpl.language || "en"),
          category: (String(tpl.category || "MARKETING").toUpperCase() as
            | "MARKETING"
            | "UTILITY"
            | "AUTHENTICATION"),
          status: (String(tpl.status || "PENDING").toUpperCase() as
            | "APPROVED"
            | "PENDING"
            | "REJECTED"
            | "PAUSED"
            | "DISABLED"),
          header_type: (String(headerComp?.format || "NONE").toUpperCase() as
            | "NONE"
            | "TEXT"
            | "IMAGE"
            | "DOCUMENT"
            | "VIDEO"),
          header_text: headerComp?.text ? String(headerComp.text) : null,
          body_text: bodyText,
          footer_text: footerComp?.text ? String(footerComp.text) : null,
          buttons: (buttonsComp?.buttons as unknown[]) || [],
          variable_count: varMatches.length,
          synced_at: new Date().toISOString(),
        },
        { onConflict: "name,language" }
      );
      syncedCount++;
    }

    return NextResponse.json({ syncedCount });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
