"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Download, Printer } from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import { Badge, Button, Card, StatCard } from "@/components/ui/Primitives";
import { createClient } from "@/lib/supabase/client";
import { downloadCsv, formatCurrency, formatDateTime } from "@/lib/utils";
import type { Order, Product } from "@/types/crm";

export default function OrderReportsPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadReports = useCallback(async () => {
    const supabase = createClient();
    const [ordRes, prodRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*, customer:customers(id, full_name, phone, city), order_items(*)")
        .order("order_date", { ascending: false }),
      supabase.from("products").select("*"),
    ]);
    if (ordRes.data) setOrders(ordRes.data as Order[]);
    if (prodRes.data) setProducts(prodRes.data as Product[]);
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      const dt = new Date(o.order_date).getTime();
      if (fromDate && dt < new Date(fromDate).getTime()) return false;
      if (toDate && dt > new Date(toDate + "T23:59:59").getTime()) return false;
      return true;
    });
  }, [orders, statusFilter, fromDate, toDate]);

  const summary = useMemo(() => {
    const valid = filteredOrders.filter(
      (o) => o.status !== "cancelled" && o.status !== "refunded"
    );
    const gross = valid.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const discounts = valid.reduce((s, o) => s + Number(o.discount_amount || 0), 0);
    const taxes = valid.reduce((s, o) => s + Number(o.tax_amount || 0), 0);
    const aov = valid.length > 0 ? gross / valid.length : 0;
    return { gross, discounts, taxes, aov, count: valid.length };
  }, [filteredOrders]);

  const categoryBreakdown = useMemo(() => {
    const prodCategoryMap = new Map<string, string>();
    for (const p of products) prodCategoryMap.set(p.id, p.category);

    const totals = new Map<string, { revenue: number; units: number }>();
    for (const o of filteredOrders) {
      if (o.status === "cancelled" || o.status === "refunded") continue;
      for (const item of o.order_items || []) {
        const cat = (item.product_id && prodCategoryMap.get(item.product_id)) || "Resin Art";
        const cur = totals.get(cat) || { revenue: 0, units: 0 };
        cur.revenue += Number(item.line_total || 0);
        cur.units += item.quantity;
        totals.set(cat, cur);
      }
    }
    return Array.from(totals.entries())
      .map(([category, vals]) => ({ category, ...vals }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [filteredOrders, products]);

  function handleExportCsv() {
    downloadCsv(
      `arvel-order-report-${new Date().toISOString().slice(0, 10)}.csv`,
      filteredOrders.map((o) => ({
        OrderNumber: o.order_number,
        OrderDate: formatDateTime(o.order_date),
        Customer: o.customer?.full_name || "",
        Phone: o.customer?.phone || "",
        Status: o.status,
        PaymentStatus: o.payment_status,
        PaymentMethod: o.payment_method || "",
        Subtotal: o.subtotal,
        Discount: o.discount_amount,
        Tax: o.tax_amount,
        Shipping: o.shipping_fee,
        TotalAmount: o.total_amount,
      }))
    );
  }

  return (
    <CrmShell
      title="Order Reports & Sales Analytics"
      subtitle="Downloadable Financial Reports, Resin Category Performance & Tax Summaries"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print Report
          </Button>
          <Button size="sm" onClick={handleExportCsv} disabled={filteredOrders.length === 0}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>
      }
    >
      <Card className="p-4 mb-5 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">From Date</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 rounded-xl border border-purple-100 px-3 text-sm"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">To Date</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-10 rounded-xl border border-purple-100 px-3 text-sm"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-600">Order Status</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-xl border border-purple-100 bg-white px-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="in_crafting">In Crafting</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Net Revenue"
          value={formatCurrency(summary.gross)}
          sublabel={`${summary.count} active orders`}
          icon={<BarChart3 className="h-5 w-5" />}
        />
        <StatCard
          label="Average Order Value"
          value={formatCurrency(summary.aov)}
          icon={<BarChart3 className="h-5 w-5" />}
        />
        <StatCard
          label="Total Tax Collected"
          value={formatCurrency(summary.taxes)}
          icon={<BarChart3 className="h-5 w-5" />}
        />
        <StatCard
          label="Discounts Applied"
          value={formatCurrency(summary.discounts)}
          icon={<BarChart3 className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Revenue by Resin Category</h2>
          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500">No category sales recorded for this period.</p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map((c) => (
                <div key={c.category} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-800">{c.category}</span>
                    <span className="text-purple-700">
                      {formatCurrency(c.revenue)} ({c.units} pcs)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-purple-100 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-600 to-purple-500 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((c.revenue / Math.max(summary.gross, 1)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-5 py-4 border-b border-purple-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Order Ledger</h2>
            <Badge>{filteredOrders.length} Orders</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-purple-50/70 font-bold uppercase text-purple-700">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {filteredOrders.slice(0, 25).map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-2.5 font-bold text-slate-900">{o.order_number}</td>
                    <td className="px-4 py-2.5 text-slate-600">{o.customer?.full_name}</td>
                    <td className="px-4 py-2.5">
                      <Badge className="capitalize">{o.status.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-purple-700">
                      {formatCurrency(o.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </CrmShell>
  );
}
