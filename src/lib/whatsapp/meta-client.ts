import crypto from "crypto";
import { getMetaConfig } from "@/lib/supabase/env";

export interface MetaSendResult {
  success: boolean;
  waMessageId?: string;
  error?: string;
  errorCode?: string;
  raw?: unknown;
}

export function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const { appSecret } = getMetaConfig();
  if (!appSecret) {
    // Allow local testing only if explicitly unconfigured, but log warning; production requires META_APP_SECRET
    return process.env.NODE_ENV !== "production";
  }
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const expected = crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const received = signatureHeader.slice("sha256=".length);
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(received, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

async function metaGraphFetch(
  path: string,
  options: RequestInit = {},
  overrideToken?: string
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const { apiVersion, accessToken } = getMetaConfig();
  const token = overrideToken || accessToken;
  if (!token) {
    return {
      ok: false,
      status: 503,
      data: { error: { message: "WHATSAPP_ACCESS_TOKEN is not configured in environment variables." } },
    };
  }

  const url = `https://graph.facebook.com/${apiVersion}/${path.replace(/^\//, "")}`;
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...options,
    headers,
    cache: "no-store",
  });

  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data: json };
}

export async function sendWhatsAppCloudMessage(params: {
  toWaId: string;
  type: "text" | "image" | "video" | "document" | "audio" | "template";
  text?: string;
  mediaId?: string;
  mediaUrl?: string;
  caption?: string;
  filename?: string;
  templateName?: string;
  templateLanguage?: string;
  templateVariables?: string[];
  phoneNumberIdOverride?: string;
  accessTokenOverride?: string;
}): Promise<MetaSendResult> {
  const { phoneNumberId } = getMetaConfig();
  const activePhoneId = params.phoneNumberIdOverride || phoneNumberId;

  if (!activePhoneId) {
    return {
      success: false,
      error: "WHATSAPP_PHONE_NUMBER_ID is not configured.",
      errorCode: "CONFIG_MISSING",
    };
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: params.toWaId,
    type: params.type,
  };

  if (params.type === "text") {
    payload.text = { preview_url: true, body: params.text || "" };
  } else if (params.type === "image") {
    payload.image = params.mediaId
      ? { id: params.mediaId, caption: params.caption }
      : { link: params.mediaUrl, caption: params.caption };
  } else if (params.type === "video") {
    payload.video = params.mediaId
      ? { id: params.mediaId, caption: params.caption }
      : { link: params.mediaUrl, caption: params.caption };
  } else if (params.type === "document") {
    payload.document = params.mediaId
      ? { id: params.mediaId, caption: params.caption, filename: params.filename }
      : { link: params.mediaUrl, caption: params.caption, filename: params.filename };
  } else if (params.type === "audio") {
    payload.audio = params.mediaId ? { id: params.mediaId } : { link: params.mediaUrl };
  } else if (params.type === "template") {
    const components: Record<string, unknown>[] = [];
    if (params.templateVariables && params.templateVariables.length > 0) {
      components.push({
        type: "body",
        parameters: params.templateVariables.map((val) => ({
          type: "text",
          text: val,
        })),
      });
    }
    payload.template = {
      name: params.templateName,
      language: { code: params.templateLanguage || "en" },
      ...(components.length > 0 ? { components } : {}),
    };
  }

  const res = await metaGraphFetch(
    `${activePhoneId}/messages`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    params.accessTokenOverride
  );

  if (!res.ok) {
    const errObj = (res.data.error || {}) as { message?: string; code?: number };
    return {
      success: false,
      error: errObj.message || "Meta Cloud API request failed.",
      errorCode: errObj.code ? String(errObj.code) : String(res.status),
      raw: res.data,
    };
  }

  const messages = (res.data.messages as { id?: string }[] | undefined) || [];
  return {
    success: true,
    waMessageId: messages[0]?.id,
    raw: res.data,
  };
}

export async function markWhatsAppMessageRead(waMessageId: string): Promise<void> {
  const { phoneNumberId } = getMetaConfig();
  if (!phoneNumberId || !waMessageId) return;
  await metaGraphFetch(`${phoneNumberId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp",
      status: "read",
      message_id: waMessageId,
    }),
  }).catch(() => null);
}

export async function uploadWhatsAppMedia(
  file: Blob,
  filename: string,
  mimeType: string
): Promise<{ success: boolean; mediaId?: string; error?: string }> {
  const { phoneNumberId } = getMetaConfig();
  if (!phoneNumberId) {
    return { success: false, error: "WHATSAPP_PHONE_NUMBER_ID is not configured." };
  }

  const formData = new FormData();
  formData.append("messaging_product", "whatsapp");
  formData.append("file", file, filename);
  formData.append("type", mimeType);

  const res = await metaGraphFetch(`${phoneNumberId}/media`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errObj = (res.data.error || {}) as { message?: string };
    return { success: false, error: errObj.message || "Failed to upload media to Meta." };
  }

  return { success: true, mediaId: String(res.data.id || "") };
}

export async function fetchMetaMediaDownload(
  mediaId: string
): Promise<{ ok: boolean; buffer?: ArrayBuffer; mimeType?: string; error?: string }> {
  const { accessToken } = getMetaConfig();
  if (!accessToken) return { ok: false, error: "WHATSAPP_ACCESS_TOKEN not configured." };

  const metaInfo = await metaGraphFetch(`${mediaId}`);
  if (!metaInfo.ok || !metaInfo.data.url) {
    return { ok: false, error: "Unable to resolve Meta media URL." };
  }

  const binaryRes = await fetch(String(metaInfo.data.url), {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });

  if (!binaryRes.ok) {
    return { ok: false, error: "Failed to download media binary from Meta CDN." };
  }

  return {
    ok: true,
    buffer: await binaryRes.arrayBuffer(),
    mimeType: String(metaInfo.data.mime_type || "application/octet-stream"),
  };
}

export async function fetchMetaTemplatesFromWaba(): Promise<{
  ok: boolean;
  templates?: Record<string, unknown>[];
  error?: string;
}> {
  const { wabaId } = getMetaConfig();
  if (!wabaId) {
    return { ok: false, error: "WHATSAPP_BUSINESS_ACCOUNT_ID is not configured." };
  }
  const res = await metaGraphFetch(`${wabaId}/message_templates?limit=100`);
  if (!res.ok) {
    const errObj = (res.data.error || {}) as { message?: string };
    return { ok: false, error: errObj.message || "Failed to fetch Meta message templates." };
  }
  return {
    ok: true,
    templates: (res.data.data as Record<string, unknown>[]) || [],
  };
}

export async function inspectMetaCoexistenceStatus(
  phoneNumberIdOverride?: string,
  wabaIdOverride?: string
) {
  const cfg = getMetaConfig();
  const phoneId = phoneNumberIdOverride || cfg.phoneNumberId;
  const wabaId = wabaIdOverride || cfg.wabaId;

  if (!cfg.accessToken || !phoneId) {
    return {
      configured: false,
      coexistenceSupported: false,
      mode: "unconfigured" as const,
      status: "pending_check" as const,
      reason:
        "Meta Cloud API credentials (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID) are not yet configured in environment variables.",
      details: {
        hasAppId: Boolean(cfg.appId),
        hasEmbeddedConfigId: Boolean(cfg.embeddedConfigId),
        hasWebhookVerifyToken: Boolean(cfg.webhookVerifyToken),
      },
    };
  }

  const phoneRes = await metaGraphFetch(
    `${phoneId}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status,platform_type,is_official_business_account,throughput`
  );

  const wabaRes = wabaId
    ? await metaGraphFetch(`${wabaId}?fields=id,name,account_review_status,business_verification_status`)
    : null;

  if (!phoneRes.ok) {
    const errObj = (phoneRes.data.error || {}) as { message?: string };
    return {
      configured: true,
      coexistenceSupported: false,
      mode: "unconfigured" as const,
      status: "ineligible_fallback_required" as const,
      reason: errObj.message || "Could not verify phone number with Meta Graph API.",
      details: phoneRes.data,
    };
  }

  const platformType = String(phoneRes.data.platform_type || "");
  // In Meta Graph API, WhatsApp Business App Coexistence numbers report platform_type or SMB onboarding linkage
  const isCoexistenceActive =
    platformType.toUpperCase().includes("SMB") || platformType.toUpperCase().includes("COEXISTENCE");

  return {
    configured: true,
    coexistenceSupported: isCoexistenceActive,
    mode: isCoexistenceActive ? ("coexistence" as const) : ("cloud_api_dedicated" as const),
    status: isCoexistenceActive
      ? ("connected_coexistence" as const)
      : ("ineligible_fallback_required" as const),
    displayPhoneNumber: String(phoneRes.data.display_phone_number || ""),
    verifiedName: String(phoneRes.data.verified_name || ""),
    reason: isCoexistenceActive
      ? "WhatsApp Business App Coexistence is active: messages from both your mobile WhatsApp Business App and CRM stay synchronized."
      : "Number is connected on standard Cloud API. To use your existing mobile WhatsApp Business App simultaneously, complete Meta Embedded Signup with Coexistence (`whatsapp_business_app_onboarding`) — subject to Meta country, app version (v2.24.17+), and Tech Provider eligibility.",
    details: {
      phone: phoneRes.data,
      waba: wabaRes?.data || null,
      platformType: platformType || "CLOUD_API",
      hasEmbeddedConfigId: Boolean(cfg.embeddedConfigId),
    },
  };
}
