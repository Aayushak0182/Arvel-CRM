"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Download, MessageCircle, Plus, Receipt } from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  SelectField,
  StatCard,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { downloadCsv, formatCurrency, formatDateTime } from "@/lib/utils";
import type { Order, Payment, PaymentMethod } from "@/types/crm";

export default function BillingPlansPage() {
  const { toast } = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [waMessageCount, setWaMessageCount] = useState(0);
  const [templateMessageCount, setTemplateMessageCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    order_id: "",
    amount: "",
    method: "UPI" as PaymentMethod,
    transaction_ref: "",
    notes: "",
  });

  const loadBilling = useCallback(async () => {
    const supabase = createClient();
    const [payRes, ordRes, msgCountRes, tplMsgCountRes] = await Promise.all([
      supabase
        .from("payments")
        .select(
          "*, order:orders(id, order_number, total_amount, status), customer:customers(id, full_name, phone)"
        )
        .order("paid_at", { ascending: false }),
      supabase
        .from("orders")
        .select("*, customer:customers(id, full_name, phone)")
        .neq("status", "cancelled")
        .order("order_date", { ascending: false }),
      supabase.from("whatsapp_messages").select("id", { count: "exact", head: true }),
      supabase
        .from("whatsapp_messages")
        .select("id", { count: "exact", head: true })
        .eq("message_type", "template"),
    ]);

    if (payRes.data) setPayments(payRes.data as Payment[]);
    if (ordRes.data) setOrders(ordRes.data as Order[]);
    setWaMessageCount(msgCountRes.count || 0);
    setTemplateMessageCount(tplMsgCountRes.count || 0);
  }, []);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const totals = useMemo(() => {
    const collected = payments
      .filter((p) => p.status === "completed")
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalBilled = orders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const outstanding = Math.max(0, totalBilled - collected);
    return { collected, totalBilled, outstanding };
  }, [payments, orders]);

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const ord = orders.find((o) => o.id === form.order_id);
    if (!ord) return;

    const amount = Number(form.amount || 0);
    if (amount <= 0) {
      toast({ title: "Enter a valid payment amount", type: "error" });
      return;
    }

    const supabase = createClient();
    const invoiceNum = `INV-${Date.now().toString().slice(-6)}`;

    const { error } = await supabase.from("payments").insert({
      invoice_number: invoiceNum,
      order_id: ord.id,
      customer_id: ord.customer_id,
      amount,
      method: form.method,
      status: "completed",
      transaction_ref: form.transaction_ref.trim() || null,
      notes: form.notes.trim() || null,
    });

    if (error) {
      toast({ title: "Failed to record payment", description: error.message, type: "error" });
      return;
    }

    // Recalculate cumulative paid amount for this order
    const existingPaid = payments
      .filter((p) => p.order_id === ord.id && p.status === "completed")
      .reduce((s, p) => s + Number(p.amount), 0);
    const newPaidTotal = existingPaid + amount;
    const nextPaymentStatus = newPaidTotal >= Number(ord.total_amount) ? "paid" : "partial";

    await supabase
      .from("orders")
      .update({ payment_status: nextPaymentStatus, payment_method: form.method })
      .eq("id", ord.id);

    toast({ title: `Invoice ${invoiceNum} recorded`, type: "success" });
    setModalOpen(false);
    setForm({ order_id: "", amount: "", method: "UPI", transaction_ref: "", notes: "" });
    loadBilling();
  }

  function handleExportLedger() {
    downloadCsv(
      `arvel-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      payments.map((p) => ({
        InvoiceNumber: p.invoice_number,
        OrderNumber: p.order?.order_number || "",
        Customer: p.customer?.full_name || "",
        Amount: p.amount,
        Method: p.method,
        Status: p.status,
        TransactionRef: p.transaction_ref || "",
        PaidAt: formatDateTime(p.paid_at),
      }))
    );
  }

  return (
    <CrmShell
      title="Billing, Payments & Plans"
      subtitle="Customer Invoice Ledger, Order Settlements & Meta WhatsApp Usage Tracking"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportLedger} disabled={payments.length === 0}>
            <Download className="h-3.5 w-3.5" /> Export Ledger
          </Button>
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Record Payment
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Collected"
          value={formatCurrency(totals.collected)}
          sublabel={`${payments.length} settled invoices`}
          icon={<CreditCard className="h-5 w-5" />}
        />
        <StatCard
          label="Outstanding Balance"
          value={formatCurrency(totals.outstanding)}
          sublabel="Across unpaid/partial orders"
          icon={<Receipt className="h-5 w-5" />}
        />
        <StatCard
          label="WhatsApp Messages"
          value={waMessageCount}
          sublabel={`${templateMessageCount} template dispatches`}
          icon={<MessageCircle className="h-5 w-5" />}
        />
        <StatCard
          label="Workspace Plan"
          value="ARVEL Studio Pro"
          sublabel="Supabase + Meta Cloud API"
          icon={<CreditCard className="h-5 w-5" />}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-purple-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Customer Payment & Invoice Ledger</h2>
          <Badge>{payments.length} Transactions</Badge>
        </div>
        {payments.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Receipt className="h-6 w-6" />}
              title="No Payments Recorded Yet"
              description="Record UPI, Razorpay, Stripe, card, or bank transfer settlements against customer orders."
              action={
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  Record First Payment
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-purple-50/70 text-xs font-bold uppercase text-purple-700">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Order / Customer</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Paid At</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-bold text-slate-900">{p.invoice_number}</td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900">{p.customer?.full_name}</p>
                      <p className="text-slate-500">{p.order?.order_number}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge>{p.method}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {p.transaction_ref || "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(p.paid_at)}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-emerald-700">
                      {formatCurrency(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Order Payment"
        subtitle="Automatically updates order payment status (Partial / Paid)."
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <SelectField
            label="Order"
            required
            value={form.order_id}
            onChange={(e) => {
              const id = e.target.value;
              const ord = orders.find((o) => o.id === id);
              setForm({
                ...form,
                order_id: id,
                amount: ord ? String(ord.total_amount) : "",
              });
            }}
          >
            <option value="">Select order...</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_number} · {o.customer?.full_name} ({formatCurrency(o.total_amount)} ·{" "}
                {o.payment_status})
              </option>
            ))}
          </SelectField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Amount Received"
              type="number"
              step="0.01"
              min={1}
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
            <SelectField
              label="Payment Method"
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}
            >
              <option value="UPI">UPI</option>
              <option value="Razorpay">Razorpay</option>
              <option value="Stripe">Stripe</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
            </SelectField>
          </div>

          <InputField
            label="Transaction / UTR Reference"
            value={form.transaction_ref}
            onChange={(e) => setForm({ ...form, transaction_ref: e.target.value })}
          />
          <InputField
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Payment</Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
