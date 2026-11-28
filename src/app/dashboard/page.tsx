"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  CheckCircle2,
  Clock,
  IndianRupee,
  MessageCircle,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import { Badge, Button, Card, EmptyState, StatCard } from "@/components/ui/Primitives";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDateTime, formatShortTime } from "@/lib/utils";
import type {
  ActivityLog,
  FollowUpReminder,
  Order,
  OrderItem,
  SalesLead,
  WhatsAppConversation,
} from "@/types/crm";

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [customerCount, setCustomerCount] = useState(0);
  const [leads, setLeads] = useState<SalesLead[]>([]);
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  const [reminders, setReminders] = useState<FollowUpReminder[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    const supabase = createClient();
    const [ordersRes, itemsRes, custCountRes, leadsRes, convRes, remRes, actRes] =
      await Promise.all([
        supabase.from("orders").select("*").order("order_date", { ascending: false }),
        supabase.from("order_items").select("*"),
        supabase.from("customers").select("id", { count: "exact", head: true }),
        supabase.from("sales_leads").select("*"),
        supabase
          .from("whatsapp_conversations")
          .select("*, customer:customers(id, full_name, phone, profile_pic_url)")
          .order("last_message_at", { ascending: false })
          .limit(6),
        supabase
          .from("follow_up_reminders")
          .select("*, customer:customers(id, full_name, phone)")
          .eq("is_completed", false)
          .order("due_at", { ascending: true })
          .limit(6),
        supabase
          .from("activity_logs")
          .select("*, actor:profiles(id, full_name, role)")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);

    if (ordersRes.data) setOrders(ordersRes.data as Order[]);
    if (itemsRes.data) setOrderItems(itemsRes.data as OrderItem[]);
    setCustomerCount(custCountRes.count || 0);
    if (leadsRes.data) setLeads(leadsRes.data as SalesLead[]);
    if (convRes.data) setConversations(convRes.data as WhatsAppConversation[]);
    if (remRes.data) setReminders(remRes.data as FollowUpReminder[]);
    if (actRes.data) setActivities(actRes.data as ActivityLog[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboard();
    const supabase = createClient();
    const channel = supabase
      .channel("arvel-dashboard-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, loadDashboard)
      .on("postgres_changes", { event: "*", schema: "public", table: "sales_leads" }, loadDashboard)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_conversations" },
        loadDashboard
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadDashboard]);

  const kpis = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== "cancelled" && o.status !== "refunded");
    const totalRevenue = validOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const pendingOrders = orders.filter((o) =>
      ["pending", "confirmed", "in_crafting"].includes(o.status)
    ).length;
    const completedOrders = orders.filter((o) => o.status === "delivered").length;

    const newLeads = leads.filter((l) => l.stage === "new_inquiry").length;
    const wonLeads = leads.filter((l) => l.stage === "won").length;
    const conversionRate =
      leads.length > 0 ? ((wonLeads / leads.length) * 100).toFixed(1) : "0.0";

    return {
      totalRevenue,
      totalOrders: orders.length,
      pendingOrders,
      completedOrders,
      newLeads,
      conversionRate,
    };
  }, [orders, leads]);

  // 12-Month Sales Aggregation
  const monthlySales = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string; revenue: number; count: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short" });
      months.push({ key, label, revenue: 0, count: 0 });
    }
    for (const o of orders) {
      if (o.status === "cancelled" || o.status === "refunded") continue;
      const d = new Date(o.order_date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const bucket = months.find((m) => m.key === key);
      if (bucket) {
        bucket.revenue += Number(o.total_amount || 0);
        bucket.count += 1;
      }
    }
    return months;
  }, [orders]);

  const maxMonthlyRevenue = useMemo(
    () => Math.max(...monthlySales.map((m) => m.revenue), 1),
    [monthlySales]
  );

  // Best-Selling Resin Products
  const bestSellers = useMemo(() => {
    const map = new Map<string, { name: string; sku: string | null; qty: number; revenue: number }>();
    const cancelledIds = new Set(
      orders.filter((o) => o.status === "cancelled" || o.status === "refunded").map((o) => o.id)
    );
    for (const item of orderItems) {
      if (cancelledIds.has(item.order_id)) continue;
      const key = item.product_id || item.product_name;
      const prev = map.get(key) || {
        name: item.product_name,
        sku: item.product_sku,
        qty: 0,
        revenue: 0,
      };
      prev.qty += item.quantity;
      prev.revenue += Number(item.line_total || 0);
      map.set(key, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [orderItems, orders]);

  async function completeReminder(id: string) {
    const supabase = createClient();
    await supabase
      .from("follow_up_reminders")
      .update({ is_completed: true, completed_at: new Date().toISOString() })
      .eq("id", id);
    loadDashboard();
  }

  return (
    <CrmShell
      title="Studio Dashboard"
      subtitle="ARVEL – Crafted Living · Real-time Resin Art Revenue, Orders & WhatsApp Pulse"
      actions={
        <div className="flex items-center gap-2">
          <Link href="/orders">
            <Button size="sm">New Order</Button>
          </Link>
        </div>
      }
    >
      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Revenue"
          value={formatCurrency(kpis.totalRevenue)}
          sublabel="Excludes cancelled & refunded orders"
          icon={<IndianRupee className="h-5 w-5" />}
        />
        <StatCard
          label="Total Orders"
          value={kpis.totalOrders}
          sublabel={`${kpis.pendingOrders} pending · ${kpis.completedOrders} completed`}
          icon={<ShoppingBag className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Orders"
          value={kpis.pendingOrders}
          sublabel="Pending, confirmed & in crafting"
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          label="Completed Orders"
          value={kpis.completedOrders}
          sublabel="Delivered resin artworks"
          icon={<PackageCheck className="h-5 w-5" />}
        />
        <StatCard
          label="Total Customers"
          value={customerCount}
          sublabel="Synced CRM & WhatsApp contacts"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="New Leads"
          value={kpis.newLeads}
          sublabel={`${leads.length} total pipeline opportunities`}
          icon={<UserPlus className="h-5 w-5" />}
        />
        <StatCard
          label="Conversion Rate"
          value={`${kpis.conversionRate}%`}
          sublabel="Won deals vs total pipeline leads"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label="Active Follow-Ups"
          value={reminders.length}
          sublabel="Pending studio reminders"
          icon={<Sparkles className="h-5 w-5" />}
        />
      </div>

      {/* Monthly Sales Graph + Best-Selling Products */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 mb-6">
        <Card className="xl:col-span-8 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Monthly Sales Graph</h2>
              <p className="text-xs text-slate-500">12-month live revenue from Supabase orders</p>
            </div>
            <Link href="/order-reports">
              <Button variant="secondary" size="sm">
                Full Reports
              </Button>
            </Link>
          </div>

          <div className="h-64 flex items-end gap-2 sm:gap-3 pt-6 pb-2 px-1">
            {monthlySales.map((m) => {
              const heightPct = Math.max(
                m.revenue > 0 ? Math.round((m.revenue / maxMonthlyRevenue) * 100) : 4,
                4
              );
              return (
                <div key={m.key} className="flex-1 flex flex-col items-center gap-2 group h-full justify-end">
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold bg-slate-900 text-white px-2 py-1 rounded-lg whitespace-nowrap">
                    {formatCurrency(m.revenue)} ({m.count})
                  </div>
                  <div className="w-full flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-xl transition-all duration-300 ${
                        m.revenue > 0
                          ? "bg-gradient-to-t from-violet-600 to-purple-400 shadow-sm shadow-purple-400/30 group-hover:from-violet-700 group-hover:to-purple-500"
                          : "bg-purple-100/80"
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">{m.label}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="xl:col-span-4 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Award className="h-4 w-4 text-purple-600" /> Best-Selling Products
              </h2>
              <p className="text-xs text-slate-500">Top resin art pieces by revenue</p>
            </div>
            <Link href="/catalog">
              <Button variant="ghost" size="sm">
                Catalog
              </Button>
            </Link>
          </div>

          {bestSellers.length === 0 ? (
            <EmptyState
              icon={<Award className="h-5 w-5" />}
              title="No Order Sales Yet"
              description="Once orders are placed for ARVEL resin artworks, top-performing pieces appear here automatically."
            />
          ) : (
            <div className="space-y-3">
              {bestSellers.map((prod, idx) => (
                <div
                  key={prod.name}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-purple-100/80 bg-purple-50/40 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-xs font-bold text-white">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{prod.name}</p>
                      <p className="text-[11px] text-slate-500">{prod.qty} units sold</p>
                    </div>
                  </div>
                  <p className="text-xs font-extrabold text-purple-700 shrink-0">
                    {formatCurrency(prod.revenue)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Row: Recent WhatsApp Conversations + Follow-ups + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-purple-600" /> Recent WhatsApp Conversations
            </h2>
            <Link href="/whatsapp">
              <Button variant="secondary" size="sm">
                Open Inbox
              </Button>
            </Link>
          </div>

          {loading ? (
            <p className="text-xs text-slate-500">Loading live conversations...</p>
          ) : conversations.length === 0 ? (
            <EmptyState
              icon={<MessageCircle className="h-5 w-5" />}
              title="No Conversations Yet"
              description="Inbound customer WhatsApp chats and mobile app coexistence echoes will stream here in real time."
              action={
                <Link href="/whatsapp">
                  <Button size="sm">Go to WhatsApp Inbox</Button>
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-purple-50">
              {conversations.map((conv) => (
                <Link
                  key={conv.id}
                  href={`/whatsapp?conversation=${conv.id}`}
                  className="flex items-center justify-between gap-3 py-3 hover:bg-purple-50/40 rounded-xl px-2 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {conv.customer?.full_name || conv.wa_id}
                      </p>
                      {conv.unread_count > 0 && (
                        <Badge className="bg-violet-600 text-white border-violet-600">
                          {conv.unread_count} new
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {conv.last_message_preview || "Open thread"}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatShortTime(conv.last_message_at)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-4 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Follow-Up Reminders</h2>
            <Link href="/contacts">
              <Button variant="ghost" size="sm">
                Manage
              </Button>
            </Link>
          </div>
          {reminders.length === 0 ? (
            <p className="text-xs text-slate-500">No pending follow-ups. Create reminders inside Contacts or Sales Pipelines.</p>
          ) : (
            <div className="space-y-2.5">
              {reminders.map((rem) => (
                <div
                  key={rem.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-purple-100 bg-purple-50/30 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{rem.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {rem.customer?.full_name ? `${rem.customer.full_name} · ` : ""}
                      Due {formatDateTime(rem.due_at)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => completeReminder(rem.id)}
                    title="Mark completed"
                    className="rounded-lg p-1.5 text-purple-600 hover:bg-emerald-50 hover:text-emerald-600 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3 p-5">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4 text-purple-600" /> Activity Feed
          </h2>
          {activities.length === 0 ? (
            <p className="text-xs text-slate-500">Studio activity logs will appear here as orders, leads, and contacts are updated.</p>
          ) : (
            <div className="space-y-3">
              {activities.map((act) => (
                <div key={act.id} className="border-l-2 border-purple-200 pl-3">
                  <p className="text-xs text-slate-800 font-medium">{act.description}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {act.actor?.full_name || "System"} · {formatShortTime(act.created_at)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </CrmShell>
  );
}
