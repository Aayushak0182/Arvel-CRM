"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Menu, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { Sidebar } from "@/components/layout/Sidebar";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function CrmShell({
  children,
  title,
  subtitle,
  actions,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadWhatsApp, setUnreadWhatsApp] = useState(0);
  const [pendingOrders, setPendingOrders] = useState(0);
  const supabaseReady = isSupabaseConfigured();

  useEffect(() => {
    if (!supabaseReady) return;
    const supabase = createClient();

    async function loadShellData() {
      const { data: convs } = await supabase
        .from("whatsapp_conversations")
        .select("unread_count");
      if (convs) {
        const total = convs.reduce((acc, c) => acc + (c.unread_count || 0), 0);
        setUnreadWhatsApp(total);
      }

      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "confirmed", "in_crafting"]);
      setPendingOrders(count || 0);
    }

    loadShellData();

    const channel = supabase
      .channel("arvel-shell-badges")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_conversations" },
        () => loadShellData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => loadShellData()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabaseReady]);

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-[#fcfaff] via-[#f4eeff] to-white">
      {process.env.NODE_ENV === "development" && (
        <div
          aria-label="ARVEL"
          className="fixed bottom-4 left-4 z-50 flex h-11 w-11 items-center justify-center rounded-full border-2 border-slate-700 bg-gradient-to-br from-violet-600 to-purple-700 text-sm font-extrabold text-white shadow-lg shadow-purple-900/30"
        >
          A
        </div>
      )}
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        unreadWhatsAppCount={unreadWhatsApp}
        pendingOrdersCount={pendingOrders}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 px-4 sm:px-6 pt-3 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-100/90 bg-white/85 backdrop-blur-xl px-4 py-3 shadow-[0_6px_24px_-12px_rgba(124,58,237,0.12)]">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-xl border border-purple-100 bg-purple-50/70 p-2 text-purple-700 hover:bg-purple-100"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-slate-500 truncate">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {actions}

              <Link
                href="/whatsapp"
                className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-purple-200/80 bg-purple-50/80 px-3 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-100 transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-purple-600" />
                <span>WhatsApp</span>
                {unreadWhatsApp > 0 && (
                  <span className="rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadWhatsApp}
                  </span>
                )}
              </Link>

              <Link
                href="/onboarding"
                className="flex items-center gap-2 rounded-xl border border-purple-100 bg-white px-2.5 py-1.5 hover:bg-purple-50/50 transition-colors"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-xs font-bold text-white">
                  A
                </div>
                <div className="hidden md:block leading-tight">
                  <p className="text-xs font-bold text-slate-900">ARVEL Studio</p>
                  <p className="text-[10px] font-medium text-purple-600 flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" />
                    Direct Workspace
                  </p>
                </div>
              </Link>
            </div>
          </div>

          {!supabaseReady && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2 text-xs text-amber-900">
              <span className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                Database not connected yet — add your Supabase keys in <code>.env.local</code> to persist records.
              </span>
              <Link
                href="/onboarding"
                className="inline-flex items-center gap-1 font-bold text-purple-700 hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" /> Open Setup Guide
              </Link>
            </div>
          )}
        </header>

        {/* Main View */}
        <main className="flex-1 px-4 sm:px-6 pb-8 pt-2 animate-arvel-in">{children}</main>
      </div>
    </div>
  );
}
