import { NextRequest, NextResponse } from "next/server";
import { getServerDbClient } from "@/lib/supabase/db-server";
import { fetchMetaMediaDownload, uploadWhatsAppMedia } from "@/lib/whatsapp/meta-client";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const mediaId = searchParams.get("mediaId");
  if (!mediaId) {
    return NextResponse.json({ error: "Missing mediaId parameter" }, { status: 400 });
  }

  const downloaded = await fetchMetaMediaDownload(mediaId);
  if (!downloaded.ok || !downloaded.buffer) {
    return NextResponse.json({ error: downloaded.error || "Media fetch failed" }, { status: 502 });
  }

  return new NextResponse(downloaded.buffer, {
    status: 200,
    headers: {
      "Content-Type": downloaded.mimeType || "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}

export async function POST(request: NextRequest) {
  const supabase = await getServerDbClient();
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }

  let publicUrl: string | null = null;
  if (supabase) {
    const ext = file.name.split(".").pop() || "bin";
    const storagePath = `whatsapp/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: uploadErr } = await supabase.storage
      .from("arvel-media")
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (!uploadErr) {
      const { data: urlData } = supabase.storage.from("arvel-media").getPublicUrl(storagePath);
      publicUrl = urlData.publicUrl;
    }
  }

  const metaUpload = await uploadWhatsAppMedia(
    file,
    file.name,
    file.type || "application/octet-stream"
  );

  return NextResponse.json({
    mediaId: metaUpload.mediaId || null,
    publicUrl,
    mimeType: file.type,
    filename: file.name,
    metaWarning: metaUpload.success ? null : metaUpload.error,
  });
}
