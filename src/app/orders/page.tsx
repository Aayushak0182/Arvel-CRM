"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Eye,
  MessageCircle,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  Pagination,
  SearchInput,
  SelectField,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { ORDER_STATUSES } from "@/lib/constants";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import type {
  CartOffer,
  Customer,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
} from "@/types/crm";

const PAGE_SIZE = 10;

export default function ManageOrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [offers, setOffers] = useState<CartOffer[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  // Create order form
  const [customerId, setCustomerId] = useState("");
  const [leadId, setLeadId] = useState("");
  const [offerCode, setOfferCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [shippingFee, setShippingFee] = useState("0");
  const [taxRate, setTaxRate] = useState("18");
  const [shippingAddress, setShippingAddress] = useState("");
  const [customNotes, setCustomNotes] = useState("");
  const [lineItems, setLineItems] = useState<
    { product_id: string; quantity: number; customization_details: string }[]
  >([{ product_id: "", quantity: 1, customization_details: "" }]);

  const loadData = useCallback(async () => {
    const supabase = createClient();
    const [ordRes, custRes, prodRes, offRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*, customer:customers(id, full_name, phone, email, city), order_items(*)")
        .order("order_date", { ascending: false }),
      supabase.from("customers").select("*").order("full_name"),
      supabase.from("products").select("*").eq("is_active", true).order("name"),
      supabase.from("cart_offers").select("*").eq("is_active", true),
    ]);
    if (ordRes.data) setOrders(ordRes.data as Order[]);
    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (prodRes.data) setProducts(prodRes.data as Product[]);
    if (offRes.data) setOffers(offRes.data as CartOffer[]);
  }, []);

  useEffect(() => {
    loadData();
    const params = new URLSearchParams(window.location.search);
    const cid = params.get("customerId");
    const lid = params.get("leadId");
    if (cid) {
      setCustomerId(cid);
      setCreateOpen(true);
    }
    if (lid) setLeadId(lid);
  }, [loadData]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.customer?.full_name || "").toLowerCase().includes(q) ||
        (o.customer?.phone || "").toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  // Order pricing calculation
  const pricing = useMemo(() => {
    let subtotal = 0;
    for (const item of lineItems) {
      const prod = products.find((p) => p.id === item.product_id);
      if (prod) subtotal += Number(prod.price) * item.quantity;
    }

    let discount = 0;
    const matchedOffer = offers.find(
      (of) => of.code.toLowerCase() === offerCode.trim().toLowerCase()
    );
    let shipping = Number(shippingFee || 0);

    if (matchedOffer && subtotal >= matchedOffer.min_cart_value) {
      if (matchedOffer.discount_type === "percentage") {
        discount = (subtotal * matchedOffer.discount_value) / 100;
        if (matchedOffer.max_discount_amount) {
          discount = Math.min(discount, matchedOffer.max_discount_amount);
        }
      } else if (matchedOffer.discount_type === "fixed_amount") {
        discount = matchedOffer.discount_value;
      } else if (matchedOffer.discount_type === "free_shipping") {
        shipping = 0;
      }
    }

    const taxable = Math.max(0, subtotal - discount);
    const tax = (taxable * Number(taxRate || 0)) / 100;
    const total = taxable + tax + shipping;
    return { subtotal, discount, tax, shipping, total, matchedOffer };
  }, [lineItems, products, offers, offerCode, shippingFee, taxRate]);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!customerId) {
      toast({ title: "Please select a customer", type: "error" });
      return;
    }
    const validItems = lineItems.filter((li) => li.product_id && li.quantity > 0);
    if (validItems.length === 0) {
      toast({ title: "Add at least one resin product", type: "error" });
      return;
    }

    // Check real stock availability
    for (const li of validItems) {
      const prod = products.find((p) => p.id === li.product_id);
      if (!prod) continue;
      if (!prod.is_custom_order && prod.stock_quantity < li.quantity) {
        toast({
          title: `Insufficient stock for ${prod.name}`,
          description: `Available: ${prod.stock_quantity}, Requested: ${li.quantity}`,
          type: "error",
        });
        return;
      }
    }

    const supabase = createClient();
    const orderNumber = `ARV-${Date.now().toString().slice(-6)}`;

    const { data: orderRow, error: ordErr } = await supabase
      .from("orders")
      .insert({
        order_number: orderNumber,
        customer_id: customerId,
        lead_id: leadId || null,
        offer_id: pricing.matchedOffer?.id || null,
        offer_code: pricing.matchedOffer?.code || null,
        status: "pending",
        payment_status: "unpaid",
        payment_method: paymentMethod,
        subtotal: pricing.subtotal,
        discount_amount: pricing.discount,
        tax_amount: pricing.tax,
        shipping_fee: pricing.shipping,
        total_amount: pricing.total,
        shipping_address: shippingAddress.trim() || null,
        custom_notes: customNotes.trim() || null,
      })
      .select("*")
      .single();

    if (ordErr || !orderRow) {
      toast({ title: "Order creation failed", description: ordErr?.message, type: "error" });
      return;
    }

    for (const li of validItems) {
      const prod = products.find((p) => p.id === li.product_id)!;
      await supabase.from("order_items").insert({
        order_id: orderRow.id,
        product_id: prod.id,
        product_name: prod.name,
        product_sku: prod.sku,
        quantity: li.quantity,
        unit_price: prod.price,
        line_total: Number(prod.price) * li.quantity,
        customization_details: li.customization_details || null,
      });

      const nextStock = Math.max(0, prod.stock_quantity - li.quantity);
      await supabase
        .from("products")
        .update({ stock_quantity: nextStock })
        .eq("id", prod.id);
      await supabase.from("inventory_logs").insert({
        product_id: prod.id,
        change_amount: -li.quantity,
        previous_quantity: prod.stock_quantity,
        new_quantity: nextStock,
        reason: "order_placed",
        reference_order_id: orderRow.id,
        notes: `Order ${orderNumber}`,
      });
    }

    if (pricing.matchedOffer) {
      await supabase
        .from("cart_offers")
        .update({ usage_count: pricing.matchedOffer.usage_count + 1 })
        .eq("id", pricing.matchedOffer.id);
    }

    if (leadId) {
      await supabase
        .from("sales_leads")
        .update({ stage: "won", converted_order_id: orderRow.id })
        .eq("id", leadId);
    }

    await supabase.from("activity_logs").insert({
      entity_type: "order",
      entity_id: orderRow.id,
      action: "created",
      description: `Created order ${orderNumber} (${formatCurrency(pricing.total)})`,
    });

    toast({ title: `Order ${orderNumber} created`, type: "success" });
    setCreateOpen(false);
    setLineItems([{ product_id: "", quantity: 1, customization_details: "" }]);
    setOfferCode("");
    setCustomNotes("");
    loadData();
  }

  async function handleStatusChange(order: Order, nextStatus: OrderStatus) {
    const supabase = createClient();
    const updates: Record<string, unknown> = { status: nextStatus };
    if (nextStatus === "delivered") updates.completed_at = new Date().toISOString();

    const { error } = await supabase.from("orders").update(updates).eq("id", order.id);
    if (error) {
      toast({ title: "Status update failed", description: error.message, type: "error" });
      return;
    }

    // Restore stock if transitioning into cancelled from non-cancelled
    if (nextStatus === "cancelled" && order.status !== "cancelled" && order.order_items) {
      for (const item of order.order_items) {
        if (!item.product_id) continue;
        const { data: prod } = await supabase
          .from("products")
          .select("stock_quantity")
          .eq("id", item.product_id)
          .single();
        if (prod) {
          const restored = prod.stock_quantity + item.quantity;
          await supabase
            .from("products")
            .update({ stock_quantity: restored })
            .eq("id", item.product_id);
          await supabase.from("inventory_logs").insert({
            product_id: item.product_id,
            change_amount: item.quantity,
            previous_quantity: prod.stock_quantity,
            new_quantity: restored,
            reason: "order_cancelled",
            reference_order_id: order.id,
          });
        }
      }
    }

    toast({ title: `Order ${order.order_number} marked ${nextStatus}`, type: "success" });
    loadData();
  }

  async function handleSaveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!detailOrder) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("orders")
      .update({
        courier_name: detailOrder.courier_name,
        tracking_number: detailOrder.tracking_number,
        payment_status: detailOrder.payment_status,
      })
      .eq("id", detailOrder.id);
    if (error) {
      toast({ title: "Update failed", description: error.message, type: "error" });
      return;
    }
    toast({ title: "Order tracking & payment updated", type: "success" });
    loadData();
  }

  async function sendOrderWhatsAppUpdate(order: Order) {
    if (!order.customer?.phone) return;
    const res = await fetch("/api/whatsapp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: order.customer_id,
        toPhone: order.customer.phone,
        type: "text",
        text: `Hi ${order.customer.full_name}, update on your ARVEL Crafted Living order ${order.order_number}: Current status is "${order.status.replace("_", " ").toUpperCase()}".${
          order.tracking_number ? ` Tracking: ${order.courier_name || ""} ${order.tracking_number}` : ""
        }`,
      }),
    });
    const json = await res.json();
    toast({
      title: res.ok ? "WhatsApp update sent" : json.warning || json.error || "WhatsApp notice",
      type: res.ok ? "success" : "info",
    });
  }

  return (
    <CrmShell
      title="Manage Orders"
      subtitle="Order Creation, Resin Crafting Workflow, Stock Sync & WhatsApp Order Alerts"
      actions={
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> Create Order
        </Button>
      }
    >
      <Card className="p-4 mb-5 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search order # or customer..."
          className="flex-1 min-w-[220px]"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-xl border border-purple-100 bg-white px-3 text-sm"
        >
          <option value="all">All Order Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </Card>

      <Card className="overflow-hidden">
        {paged.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ShoppingBag className="h-6 w-6" />}
              title="No Orders Found"
              description="Create orders from your resin art catalog with automatic stock deduction and Cart Offer validation."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  Create First Order
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-purple-50/70 text-xs font-bold uppercase text-purple-700">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {paged.map((ord) => {
                  const statusMeta = ORDER_STATUSES.find((s) => s.value === ord.status);
                  return (
                    <tr key={ord.id} className="hover:bg-purple-50/30">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{ord.order_number}</p>
                        <p className="text-[11px] text-slate-500">{formatDateTime(ord.order_date)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{ord.customer?.full_name}</p>
                        <p className="text-xs text-slate-500">{ord.customer?.phone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={ord.status}
                          onChange={(e) => handleStatusChange(ord, e.target.value as OrderStatus)}
                          className={`h-8 rounded-full border px-2.5 text-xs font-semibold ${
                            statusMeta?.color || ""
                          }`}
                        >
                          {ORDER_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className="capitalize">{ord.payment_status}</Badge>
                      </td>
                      <td className="px-4 py-3 font-extrabold text-purple-700">
                        {formatCurrency(ord.total_amount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => sendOrderWhatsAppUpdate(ord)}
                            title="Send WhatsApp Status Update"
                          >
                            <MessageCircle className="h-4 w-4 text-purple-600" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDetailOrder(ord)}
                            title="Order Details & Tracking"
                          >
                            <Eye className="h-4 w-4 text-slate-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </Card>

      {/* Create Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Resin Art Order"
        subtitle="Automatically deducts studio stock and applies Cart Offer promo codes."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Customer"
              required
              value={customerId}
              onChange={(e) => {
                const id = e.target.value;
                setCustomerId(id);
                const c = customers.find((x) => x.id === id);
                if (c?.address_line1) setShippingAddress(c.address_line1);
              }}
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.phone})
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Payment Method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            >
              <option value="UPI">UPI</option>
              <option value="Razorpay">Razorpay</option>
              <option value="Stripe">Stripe</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
            </SelectField>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-purple-600">Order Items</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setLineItems([
                    ...lineItems,
                    { product_id: "", quantity: 1, customization_details: "" },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
            {lineItems.map((li, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  required
                  value={li.product_id}
                  onChange={(e) => {
                    const next = [...lineItems];
                    next[idx].product_id = e.target.value;
                    setLineItems(next);
                  }}
                  className="col-span-6 h-10 rounded-xl border border-purple-100 bg-white px-3 text-xs"
                >
                  <option value="">Select resin artwork...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatCurrency(p.price)} · Stock: {p.stock_quantity})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={li.quantity}
                  onChange={(e) => {
                    const next = [...lineItems];
                    next[idx].quantity = Number(e.target.value || 1);
                    setLineItems(next);
                  }}
                  className="col-span-2 h-10 rounded-xl border border-purple-100 px-2.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Color/custom notes"
                  value={li.customization_details}
                  onChange={(e) => {
                    const next = [...lineItems];
                    next[idx].customization_details = e.target.value;
                    setLineItems(next);
                  }}
                  className="col-span-3 h-10 rounded-xl border border-purple-100 px-2.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setLineItems((prev) => prev.filter((_, i) => i !== idx))
                  }
                  disabled={lineItems.length <= 1}
                  className="col-span-1 text-rose-500 disabled:opacity-30 flex justify-center cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField
              label="Cart Offer Code"
              value={offerCode}
              onChange={(e) => setOfferCode(e.target.value)}
              placeholder="e.g. ARVEL10"
            />
            <InputField
              label="Shipping Fee"
              type="number"
              min={0}
              value={shippingFee}
              onChange={(e) => setShippingFee(e.target.value)}
            />
            <InputField
              label="GST / Tax %"
              type="number"
              min={0}
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
            />
          </div>

          <InputField
            label="Shipping Address"
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
          />

          <InputField
            label="Custom Resin / Packaging Notes"
            value={customNotes}
            onChange={(e) => setCustomNotes(e.target.value)}
            placeholder="e.g. Gold leaf rim, gift wrap, or custom curing instructions"
          />

          <div className="rounded-2xl bg-purple-50/70 border border-purple-100 p-4 text-xs space-y-1">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <strong>{formatCurrency(pricing.subtotal)}</strong>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Discount {pricing.matchedOffer ? `(${pricing.matchedOffer.code})` : ""}</span>
              <strong>-{formatCurrency(pricing.discount)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Tax ({taxRate}%)</span>
              <strong>{formatCurrency(pricing.tax)}</strong>
            </div>
            <div className="flex justify-between">
              <span>Shipping</span>
              <strong>{formatCurrency(pricing.shipping)}</strong>
            </div>
            <div className="flex justify-between pt-2 border-t border-purple-200 text-sm font-extrabold text-purple-800">
              <span>Total Amount</span>
              <span>{formatCurrency(pricing.total)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Place Order</Button>
          </div>
        </form>
      </Modal>

      {/* Order Detail & Tracking Modal */}
      <Modal
        open={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={`Order ${detailOrder?.order_number || ""}`}
        subtitle={`Customer: ${detailOrder?.customer?.full_name || ""}`}
      >
        {detailOrder && (
          <form onSubmit={handleSaveTracking} className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-purple-600">Line Items</p>
              {(detailOrder.order_items || []).map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between rounded-xl border border-purple-100 bg-purple-50/30 px-3 py-2 text-xs"
                >
                  <span>
                    <strong>{item.product_name}</strong> × {item.quantity}
                    {item.customization_details ? ` (${item.customization_details})` : ""}
                  </span>
                  <strong>{formatCurrency(item.line_total)}</strong>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SelectField
                label="Payment Status"
                value={detailOrder.payment_status}
                onChange={(e) =>
                  setDetailOrder({
                    ...detailOrder,
                    payment_status: e.target.value as Order["payment_status"],
                  })
                }
              >
                <option value="unpaid">Unpaid</option>
                <option value="partial">Partial</option>
                <option value="paid">Paid</option>
                <option value="refunded">Refunded</option>
              </SelectField>
              <InputField
                label="Courier Partner"
                value={detailOrder.courier_name || ""}
                onChange={(e) =>
                  setDetailOrder({ ...detailOrder, courier_name: e.target.value })
                }
              />
              <InputField
                label="Tracking Number"
                value={detailOrder.tracking_number || ""}
                onChange={(e) =>
                  setDetailOrder({ ...detailOrder, tracking_number: e.target.value })
                }
              />
            </div>

            <div className="flex justify-between items-center pt-2">
              <Button type="button" variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Invoice
              </Button>
              <Button type="submit">Save Updates</Button>
            </div>
          </form>
        )}
      </Modal>
    </CrmShell>
  );
}
