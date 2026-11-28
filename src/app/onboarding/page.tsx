"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import { Badge, Button, Card, InputField } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";

interface HealthState {
  supabaseConfigured: boolean;
  supabaseAdminConfigured: boolean;
  metaWhatsAppConfigured: boolean;
}

interface CoexistenceState {
  connection: {
    waba_id?: string | null;
    phone_number_id?: string | null;
    display_phone_number?: string | null;
    verified_name?: string | null;
    connection_mode?: string;
    coexistence_status?: string;
    webhook_verified?: boolean;
    last_webhook_at?: string | null;
    last_sync_at?: string | null;
  } | null;
  liveCheck: {
    configured: boolean;
    coexistenceSupported: boolean;
    mode: string;
    status: string;
    reason: string;
    displayPhoneNumber?: string;
    verifiedName?: string;
  } | null;
  embeddedSignupConfig?: {
    appId: string;
    configId: string;
    webhookUrl: string;
    hasVerifyToken: boolean;
  };
}

export default function OnboardingPage() {
  const { toast } = useToast();
  const [health, setHealth] = useState<HealthState | null>(null);
  const [coexistence, setCoexistence] = useState<CoexistenceState | null>(null);
  const [checking, setChecking] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const [manualPhoneId, setManualPhoneId] = useState("");
  const [manualWabaId, setManualWabaId] = useState("");
  const [manualDisplayNumber, setManualDisplayNumber] = useState("");

  const loadChecks = useCallback(async () => {
    setChecking(true);
    try {
      const hRes = await fetch("/api/health").catch(() => null);
      if (hRes?.ok) {
        const hJson = await hRes.json();
        setHealth(hJson);
      }

      const cRes = await fetch("/api/whatsapp/coexistence").catch(() => null);
      if (cRes?.ok) {
        const cJson = (await cRes.json()) as CoexistenceState;
        setCoexistence(cJson);
        if (cJson.connection?.phone_number_id) {
          setManualPhoneId(cJson.connection.phone_number_id);
        }
        if (cJson.connection?.waba_id) {
          setManualWabaId(cJson.connection.waba_id);
        }
        if (cJson.connection?.display_phone_number) {
          setManualDisplayNumber(cJson.connection.display_phone_number);
        }
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    loadChecks();
  }, [loadChecks]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const error = params.get("error_description") || params.get("error");
    if (!code && !error) return;

    if (error) {
      toast({ title: "Meta login cancelled", description: error, type: "info" });
      window.history.replaceState({}, "", "/onboarding");
      return;
    }

    setConnecting(true);
    fetch("/api/whatsapp/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, redirectUri: `${window.location.origin}/onboarding` }),
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Meta connection failed");
        toast({
          title: "WhatsApp connected to ARVEL CRM",
          description: json.warning || "Your WhatsApp Business account is ready for CRM sync.",
          type: json.warning ? "info" : "success",
        });
        window.opener?.postMessage({ type: "arvel-whatsapp-connected" }, window.location.origin);
        await loadChecks();
        window.history.replaceState({}, "", "/onboarding");
        if (window.opener) window.setTimeout(() => window.close(), 700);
      })
      .catch((connectionError: Error) => {
        toast({ title: "WhatsApp connection failed", description: connectionError.message, type: "error" });
        window.history.replaceState({}, "", "/onboarding");
      })
      .finally(() => setConnecting(false));
  }, [loadChecks, toast]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin === window.location.origin && event.data?.type === "arvel-whatsapp-connected") {
        loadChecks();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [loadChecks]);

  async function handleSaveCoexistenceCheck(preferredMode: "coexistence" | "cloud_api_dedicated") {
    const res = await fetch("/api/whatsapp/coexistence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneNumberId: manualPhoneId.trim() || undefined,
        wabaId: manualWabaId.trim() || undefined,
        displayPhoneNumber: manualDisplayNumber.trim() || undefined,
        preferredMode,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Check failed", description: json.error, type: "error" });
      return;
    }
    toast({
      title: "WhatsApp connection state refreshed",
      description: json.liveCheck?.reason,
      type: json.liveCheck?.coexistenceSupported ? "success" : "info",
    });
    loadChecks();
  }

  function launchOfficialMetaEmbeddedSignup() {
    const appId = coexistence?.embeddedSignupConfig?.appId;
    const configId = coexistence?.embeddedSignupConfig?.configId;
    if (!appId || !configId) {
      toast({
        title: "Meta Embedded Signup IDs required",
        description:
          "Set NEXT_PUBLIC_META_APP_ID and NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID in .env.local to launch Meta's official Coexistence popup.",
        type: "info",
      });
      return;
    }

    const redirectUri = encodeURIComponent(`${window.location.origin}/whatsapp/callback`);
    const extras = encodeURIComponent(
      JSON.stringify({
        featureType: "whatsapp_business_app_onboarding",
        sessionInfoVersion: "3",
      })
    );
    const url = `https://www.facebook.com/v22.0/dialog/oauth?client_id=${appId}&config_id=${configId}&response_type=code&override_default_response_type=true&redirect_uri=${redirectUri}&extras=${extras}`;
    window.open(url, "arvel_meta_coexistence", "width=640,height=760");
  }

  const webhookUrl = coexistence?.embeddedSignupConfig?.webhookUrl || "/api/whatsapp/webhook";

  return (
    <CrmShell
      title="Studio Onboarding & WhatsApp Coexistence"
      subtitle="Step-by-Step Setup for Supabase, RBAC, Resin Art Catalog & Official Meta WhatsApp Business Platform"
      actions={
        <Button variant="outline" size="sm" onClick={loadChecks} disabled={checking}>
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} /> Refresh Status
        </Button>
      }
    >
      <div className="space-y-5">
        <Card className="overflow-hidden border-2 border-violet-200 bg-gradient-to-r from-violet-700 via-purple-700 to-fuchsia-700 p-6 text-white shadow-xl shadow-purple-500/15">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <Smartphone className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-100">Quick start</p>
                <h2 className="mt-1 text-xl font-extrabold">Connect to WhatsApp</h2>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-violet-100">
                  Meta login se apna WhatsApp Business account connect karein. Uske baad incoming messages, mobile replies aur CRM replies ek hi inbox mein sync honge.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="lg"
              className="shrink-0 bg-white text-purple-700 shadow-lg hover:bg-violet-50"
              onClick={launchOfficialMetaEmbeddedSignup}
              disabled={connecting}
            >
              <Sparkles className="h-4 w-4" />
              {connecting ? "Connecting..." : "Connect to WhatsApp"}
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-violet-100">
            <span>✓ Official Meta login</span><span>✓ Mobile + CRM coexistence</span><span>✓ Messages managed in WhatsApp Inbox</span>
          </div>
        </Card>

        {/* Step 1: Supabase & Environment */}
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  1. Supabase Auth, PostgreSQL & Realtime
                </h2>
                <p className="text-xs text-slate-500">
                  Schema: <code>supabase/migrations/001_initial_schema.sql</code> · Optional Resin Seed:{" "}
                  <code>supabase/seed.sql</code>
                </p>
              </div>
            </div>
            <Badge
              className={
                health?.supabaseConfigured
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }
            >
              {health?.supabaseConfigured ? "Connected" : "Configure .env.local"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-3">
              <p className="font-bold text-slate-900">Public Supabase Keys</p>
              <p className="mt-1 text-slate-600">
                {health?.supabaseConfigured ? "Configured" : "Missing NEXT_PUBLIC_SUPABASE_URL / ANON_KEY"}
              </p>
            </div>
            <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-3">
              <p className="font-bold text-slate-900">Service Role (Webhooks)</p>
              <p className="mt-1 text-slate-600">
                {health?.supabaseAdminConfigured
                  ? "Configured"
                  : "Add SUPABASE_SERVICE_ROLE_KEY for Meta webhook ingestion"}
              </p>
            </div>
            <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-3">
              <p className="font-bold text-slate-900">Meta Cloud API Token</p>
              <p className="mt-1 text-slate-600">
                {health?.metaWhatsAppConfigured
                  ? "Configured"
                  : "Add WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID"}
              </p>
            </div>
          </div>
        </Card>

        {/* Step 2: Official WhatsApp Business App Coexistence */}
        <Card id="whatsapp-coexistence" className="p-6 border-2 border-purple-200">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center shrink-0">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  2. Official Meta WhatsApp Business App Coexistence
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 max-w-2xl leading-relaxed">
                  Keep using your existing WhatsApp Business number on your mobile phone AND inside ARVEL CRM simultaneously via Meta&apos;s official Coexistence platform (`smb_message_echoes` + `history` + `messages` webhooks). No QR scraping or unofficial automation is ever used.
                </p>
              </div>
            </div>
            <Badge
              className={
                coexistence?.liveCheck?.coexistenceSupported
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }
            >
              {coexistence?.liveCheck?.coexistenceSupported
                ? "Coexistence Active"
                : coexistence?.liveCheck?.configured
                ? "Eligibility / Onboarding Required"
                : "Not Connected"}
            </Badge>
          </div>

          {coexistence?.liveCheck && (
            <div
              className={`mb-5 rounded-2xl border p-4 text-xs leading-relaxed ${
                coexistence.liveCheck.coexistenceSupported
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : "bg-amber-50/70 border-amber-200 text-amber-900"
              }`}
            >
              <p className="font-bold flex items-center gap-1.5">
                {coexistence.liveCheck.coexistenceSupported ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                )}
                Live Meta Eligibility & Connection Diagnostic
              </p>
              <p className="mt-1">{coexistence.liveCheck.reason}</p>
              {!coexistence.liveCheck.coexistenceSupported && (
                <div className="mt-2.5 pt-2.5 border-t border-amber-200/80 space-y-1">
                  <p className="font-semibold">Supported Official Options (Your existing number is never replaced without permission):</p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    <li>
                      <strong>Option A — Coexistence Embedded Signup:</strong> Ensure your mobile WhatsApp Business App is v2.24.17+ in a Meta-supported country and launch Meta Embedded Signup with <code>featureType: whatsapp_business_app_onboarding</code>.
                    </li>
                    <li>
                      <strong>Option B — Dedicated Official Cloud API Number:</strong> If Coexistence is unavailable for your region/account, link a dedicated Cloud API number under your Meta WABA while keeping your mobile number untouched.
                    </li>
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Webhook Callback & Subscribed Fields */}
          <div className="rounded-2xl bg-purple-50/60 border border-purple-100 p-4 mb-5 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900">Meta Webhook Callback URL</span>
              <div className="flex items-center gap-2">
                <code className="rounded-lg bg-white border border-purple-100 px-2.5 py-1 text-purple-700">
                  {webhookUrl}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    toast({ title: "Webhook URL copied", type: "success" });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <p className="text-slate-600">
              Required Meta Webhook Subscriptions for Coexistence:{" "}
              <code>messages</code>, <code>smb_message_echoes</code>,{" "}
              <code>smb_app_state_sync</code>, <code>history</code>
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <InputField
              label="Meta WABA ID"
              value={manualWabaId}
              onChange={(e) => setManualWabaId(e.target.value)}
              placeholder="e.g. 102938475610293"
            />
            <InputField
              label="Phone Number ID"
              value={manualPhoneId}
              onChange={(e) => setManualPhoneId(e.target.value)}
              placeholder="e.g. 109283746501928"
            />
            <InputField
              label="Existing Business Phone"
              value={manualDisplayNumber}
              onChange={(e) => setManualDisplayNumber(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={launchOfficialMetaEmbeddedSignup}>
              <Sparkles className="h-4 w-4" /> Launch Meta Coexistence Embedded Signup
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleSaveCoexistenceCheck("coexistence")}
            >
              <ShieldCheck className="h-4 w-4" /> Verify Coexistence Status
            </Button>
          </div>
        </Card>

        {/* Step 3: Studio Launch Shortcuts */}
        <Card className="p-6">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            3. Launch ARVEL – Crafted Living CRM Modules
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Link href="/brand-management" className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4 hover:bg-purple-50">
              <p className="text-sm font-bold text-purple-800">Brand Management</p>
              <p className="text-xs text-slate-600 mt-1">Configure ARVEL logo, GST & signature</p>
            </Link>
            <Link href="/catalog" className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4 hover:bg-purple-50">
              <p className="text-sm font-bold text-purple-800">Resin Art Catalog</p>
              <p className="text-xs text-slate-600 mt-1">Manage river tables, geodes & stock</p>
            </Link>
            <Link href="/whatsapp" className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4 hover:bg-purple-50">
              <p className="text-sm font-bold text-purple-800">WhatsApp Inbox</p>
              <p className="text-xs text-slate-600 mt-1">Chat live with mobile coexistence sync</p>
            </Link>
            <Link href="/dashboard" className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4 hover:bg-purple-50">
              <p className="text-sm font-bold text-purple-800">Studio Dashboard</p>
              <p className="text-xs text-slate-600 mt-1">Track live sales & conversion KPIs</p>
            </Link>
          </div>
        </Card>
      </div>
    </CrmShell>
  );
}
