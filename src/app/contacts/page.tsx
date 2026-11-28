"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BellPlus,
  CheckCircle2,
  Edit3,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  ShoppingBag,
  Trash2,
  Users,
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
import { CUSTOMER_LABELS } from "@/lib/constants";
import { formatCurrency, formatDateTime, normalizePhoneE164 } from "@/lib/utils";
import type { Customer, FollowUpReminder, Order } from "@/types/crm";

const PAGE_SIZE = 10;

export default function ContactsPage() {
  const { toast } = useToast();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [labelFilter, setLabelFilter] = useState("all");
  const [page, setPage] = useState(1);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    city: "",
    state: "",
    address_line1: "",
    source: "manual" as Customer["source"],
    whatsapp_opt_in: true,
    labels: [] as string[],
    notes: "",
  });

  // Profile Drawer Modal
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [customerReminders, setCustomerReminders] = useState<FollowUpReminder[]>([]);
  const [remTitle, setRemTitle] = useState("");
  const [remDue, setRemDue] = useState("");

  const loadCustomers = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Failed to load contacts", description: error.message, type: "error" });
      return;
    }
    setCustomers((data || []) as Customer[]);
  }, [toast]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (labelFilter !== "all" && !c.labels.includes(labelFilter)) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        c.full_name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q) ||
        (c.city || "").toLowerCase().includes(q)
      );
    });
  }, [customers, labelFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  function openCreate() {
    setEditing(null);
    setForm({
      full_name: "",
      phone: "",
      email: "",
      city: "",
      state: "",
      address_line1: "",
      source: "manual",
      whatsapp_opt_in: true,
      labels: [],
      notes: "",
    });
    setModalOpen(true);
  }

  function openEdit(c: Customer) {
    setEditing(c);
    setForm({
      full_name: c.full_name,
      phone: c.phone,
      email: c.email || "",
      city: c.city || "",
      state: c.state || "",
      address_line1: c.address_line1 || "",
      source: c.source,
      whatsapp_opt_in: c.whatsapp_opt_in,
      labels: c.labels || [],
      notes: c.notes || "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const { e164, waId } = normalizePhoneE164(form.phone);
    if (!e164) {
      toast({ title: "Valid phone number is required", type: "error" });
      return;
    }

    const payload = {
      full_name: form.full_name.trim(),
      phone: e164,
      whatsapp_wa_id: waId,
      email: form.email.trim() || null,
      city: form.city.trim() || null,
      state: form.state.trim() || null,
      address_line1: form.address_line1.trim() || null,
      source: form.source,
      whatsapp_opt_in: form.whatsapp_opt_in,
      labels: form.labels,
      notes: form.notes.trim() || null,
    };

    if (editing) {
      const { error } = await supabase.from("customers").update(payload).eq("id", editing.id);
      if (error) {
        toast({ title: "Update failed", description: error.message, type: "error" });
        return;
      }
      toast({ title: "Customer updated", type: "success" });
    } else {
      const { error } = await supabase.from("customers").insert(payload);
      if (error) {
        toast({ title: "Creation failed", description: error.message, type: "error" });
        return;
      }
      await supabase.from("activity_logs").insert({
        entity_type: "customer",
        action: "created",
        description: `Added contact ${payload.full_name} (${payload.phone})`,
      });
      toast({ title: "Customer added", type: "success" });
    }

    setModalOpen(false);
    loadCustomers();
  }

  async function handleDelete(c: Customer) {
    if (!confirm(`Delete customer "${c.full_name}"?`)) return;
    const supabase = createClient();
    const { error } = await supabase.from("customers").delete().eq("id", c.id);
    if (error) {
      toast({ title: "Cannot delete customer", description: error.message, type: "error" });
      return;
    }
    toast({ title: "Customer removed", type: "info" });
    loadCustomers();
  }

  async function openProfile(c: Customer) {
    setSelectedCustomer(c);
    const supabase = createClient();
    const [ordRes, remRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .eq("customer_id", c.id)
        .order("order_date", { ascending: false }),
      supabase
        .from("follow_up_reminders")
        .select("*")
        .eq("customer_id", c.id)
        .order("due_at", { ascending: true }),
    ]);
    setCustomerOrders((ordRes.data || []) as Order[]);
    setCustomerReminders((remRes.data || []) as FollowUpReminder[]);
  }

  async function handleAddReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCustomer || !remTitle.trim() || !remDue) return;
    const supabase = createClient();
    const { error } = await supabase.from("follow_up_reminders").insert({
      customer_id: selectedCustomer.id,
      title: remTitle.trim(),
      due_at: new Date(remDue).toISOString(),
      priority: "medium",
    });
    if (error) {
      toast({ title: "Failed to add reminder", description: error.message, type: "error" });
      return;
    }
    setRemTitle("");
    setRemDue("");
    openProfile(selectedCustomer);
  }

  return (
    <CrmShell
      title="Contacts & Customer Profiles"
      subtitle="Customer Database, Purchase History, Labels & Follow-Up Reminders"
      actions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add Contact
        </Button>
      }
    >
      <Card className="p-4 mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search by name, phone, email, city..."
            className="flex-1 min-w-[220px]"
          />
          <select
            value={labelFilter}
            onChange={(e) => {
              setLabelFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-xl border border-purple-100 bg-white px-3 text-sm font-medium text-slate-700"
          >
            <option value="all">All Labels</option>
            {CUSTOMER_LABELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {paged.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="No Contacts Found"
              description="Add resin art buyers, interior designers, or sync leads directly from WhatsApp."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" /> Add First Contact
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-purple-50/70 text-xs font-bold uppercase text-purple-700">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Labels</th>
                  <th className="px-4 py-3">Orders & Spend</th>
                  <th className="px-4 py-3">WhatsApp Opt-In</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {paged.map((c) => (
                  <tr key={c.id} className="hover:bg-purple-50/30">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openProfile(c)}
                        className="text-left font-bold text-slate-900 hover:text-purple-700 cursor-pointer"
                      >
                        {c.full_name}
                      </button>
                      <p className="text-xs text-slate-500">
                        {c.city || "—"} · Source: {c.source}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 space-y-0.5">
                      <p className="flex items-center gap-1.5 font-medium text-slate-800">
                        <Phone className="h-3 w-3 text-purple-500" /> {c.phone}
                      </p>
                      {c.email && (
                        <p className="flex items-center gap-1.5">
                          <Mail className="h-3 w-3 text-purple-400" /> {c.email}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.labels.map((lbl) => (
                          <Badge key={lbl}>{lbl}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-bold text-slate-900">{formatCurrency(c.total_spent)}</p>
                      <p className="text-slate-500">{c.total_orders} orders</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          c.whatsapp_opt_in
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }
                      >
                        {c.whatsapp_opt_in ? "Opted In" : "Opted Out"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link href="/whatsapp">
                          <Button variant="ghost" size="sm" title="WhatsApp Chat">
                            <MessageCircle className="h-4 w-4 text-purple-600" />
                          </Button>
                        </Link>
                        <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                          <Edit3 className="h-4 w-4 text-slate-600" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(c)}>
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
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

      {/* Add/Edit Contact Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Customer Profile" : "Add New Customer"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Full Name"
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
            <InputField
              label="WhatsApp Phone (E.164)"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+919876543210"
            />
            <InputField
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <SelectField
              label="Acquisition Source"
              value={form.source}
              onChange={(e) =>
                setForm({ ...form, source: e.target.value as Customer["source"] })
              }
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="website">Website</option>
              <option value="referral">Referral</option>
              <option value="exhibition">Art Exhibition</option>
              <option value="manual">Manual Entry</option>
            </SelectField>
            <InputField
              label="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <InputField
              label="State"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
          </div>

          <InputField
            label="Shipping Address"
            value={form.address_line1}
            onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
          />

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Labels</span>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOMER_LABELS.map((lbl) => {
                const active = form.labels.includes(lbl);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        labels: active
                          ? form.labels.filter((l) => l !== lbl)
                          : [...form.labels, lbl],
                      })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                      active
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-purple-50 text-purple-700 border-purple-100"
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={form.whatsapp_opt_in}
              onChange={(e) => setForm({ ...form, whatsapp_opt_in: e.target.checked })}
              className="rounded border-purple-300 text-purple-600"
            />
            Customer opted in to receive WhatsApp template broadcasts
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Notes</span>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-xl border border-purple-100 p-3 text-sm"
            />
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? "Save Changes" : "Create Contact"}</Button>
          </div>
        </form>
      </Modal>

      {/* Complete Customer Profile Modal */}
      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer?.full_name || "Customer Profile"}
        subtitle={`${selectedCustomer?.phone || ""} · Lifetime Spend: ${formatCurrency(
          selectedCustomer?.total_spent
        )}`}
        maxWidth="max-w-3xl"
      >
        {selectedCustomer && (
          <div className="space-y-6">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1.5 mb-2">
                <ShoppingBag className="h-3.5 w-3.5" /> Purchase History ({customerOrders.length})
              </h4>
              {customerOrders.length === 0 ? (
                <p className="text-xs text-slate-500">No orders placed by this customer yet.</p>
              ) : (
                <div className="space-y-2">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="flex items-center justify-between rounded-xl border border-purple-100 bg-purple-50/30 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{ord.order_number}</p>
                        <p className="text-slate-500">{formatDateTime(ord.order_date)}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge className="capitalize">{ord.status.replace("_", " ")}</Badge>
                        <span className="font-bold text-purple-700">
                          {formatCurrency(ord.total_amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1.5 mb-2">
                <BellPlus className="h-3.5 w-3.5" /> Follow-Up Reminders
              </h4>
              <form onSubmit={handleAddReminder} className="flex flex-wrap gap-2 mb-3">
                <input
                  type="text"
                  required
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="e.g. Send resin color swatch video"
                  className="h-9 flex-1 min-w-[200px] rounded-xl border border-purple-100 px-3 text-xs"
                />
                <input
                  type="datetime-local"
                  required
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  className="h-9 rounded-xl border border-purple-100 px-3 text-xs"
                />
                <Button type="submit" size="sm">
                  Add Reminder
                </Button>
              </form>
              <div className="space-y-2">
                {customerReminders.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-purple-100 px-3 py-2 text-xs"
                  >
                    <span className={r.is_completed ? "line-through text-slate-400" : "text-slate-800 font-medium"}>
                      {r.title} · {formatDateTime(r.due_at)}
                    </span>
                    {!r.is_completed && (
                      <button
                        type="button"
                        onClick={async () => {
                          const supabase = createClient();
                          await supabase
                            .from("follow_up_reminders")
                            .update({ is_completed: true, completed_at: new Date().toISOString() })
                            .eq("id", r.id);
                          openProfile(selectedCustomer);
                        }}
                        className="text-emerald-600 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Done
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </CrmShell>
  );
}
