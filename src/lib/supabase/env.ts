export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project-ref")
  );
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    isSupabaseConfigured() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !process.env.SUPABASE_SERVICE_ROLE_KEY.includes("your-supabase-service-role-key")
  );
}

export function isMetaWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID &&
      !process.env.WHATSAPP_ACCESS_TOKEN.includes("your-system-user")
  );
}

export function getMetaConfig() {
  return {
    apiVersion: process.env.META_GRAPH_API_VERSION || "v22.0",
    appId: process.env.META_APP_ID || process.env.NEXT_PUBLIC_META_APP_ID || "",
    appSecret: process.env.META_APP_SECRET || "",
    embeddedConfigId:
      process.env.META_EMBEDDED_SIGNUP_CONFIG_ID ||
      process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID ||
      "",
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || "",
    wabaId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
    webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "",
    appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  };
}
