"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BadgePercent, Edit3, Plus, Trash2 } from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  SelectField,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { RESIN_CATEGORIES } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import type { CartOffer } from "@/types/crm";

export default function CartOffersPage() {
  const { toast } = useToast();
  const [offers, setOffers] = useState<CartOffer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CartOffer | null>(null);

  const [form, setForm] = useState({
    title: "",
    code: "",
    description: "",
    discount_type: "percentage" as CartOffer["discount_type"],
    discount_value: "10",
    min_cart_value: "2500",
    max_discount_amount: "",
    usage_limit: "",
    valid_until: "",
    applicable_categories: [] as string[],
    is_active: true,
  });

  const loadOffers = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("cart_offers")
      .select("*")
      .order("created_at", { ascending: false });
    setOffers((data || []) as CartOffer[]);
  }, []);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  function openCreate() {
    setEditing(null);
    setForm({
      title: "",
      code: "",
      description: "",
      discount_type: "percentage",
      discount_value: "10",
      min_cart_value: "2500",
      max_discount_amount: "",
      usage_limit: "",
      valid_until: "",
      applicable_categories: [],
      is_active: true,
    });
    setModalOpen(true);
  }

  function openEdit(o: CartOffer) {
    setEditing(o);
    setForm({
      title: o.title,
      code: o.code,
      description: o.description || "",
      discount_type: o.discount_type,
      discount_value: String(o.discount_value),
      min_cart_value: String(o.min_cart_value),
      max_discount_amount: o.max_discount_amount ? String(o.max_discount_amount) : "",
      usage_limit: o.usage_limit ? String(o.usage_limit) : "",
      valid_until: o.valid_until ? o.valid_until.slice(0, 10) : "",
      applicable_categories: o.applicable_categories || [],
      is_active: o.is_active,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const payload = {
      title: form.title.trim(),
      code: form.code.trim().toUpperCase(),
      description: form.description.trim() || null,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value || 0),
      min_cart_value: Number(form.min_cart_value || 0),
      max_discount_amount: form.max_discount_amount ? Number(form.max_discount_amount) : null,
      usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
      valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
      applicable_categories: form.applicable_categories,
      is_active: form.is_active,
    };

    const { error } = editing
      ? await supabase.from("cart_offers").update(payload).eq("id", editing.id)
      : await supabase.from("cart_offers").insert(payload);

    if (error) {
      toast({ title: "Save failed", description: error.message, type: "error" });
      return;
    }
    toast({ title: editing ? "Cart offer updated" : "Cart offer created", type: "success" });
    setModalOpen(false);
    loadOffers();
  }

  async function toggleActive(o: CartOffer) {
    const supabase = createClient();
    await supabase.from("cart_offers").update({ is_active: !o.is_active }).eq("id", o.id);
    loadOffers();
  }

  async function handleDelete(o: CartOffer) {
    const supabase = createClient();
    await supabase.from("cart_offers").delete().eq("id", o.id);
    loadOffers();
  }

  return (
    <CrmShell
      title="Cart Offers & Discounts"
      subtitle="Promotional Promo Codes, Cart Thresholds & Redemption Tracking"
      actions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> Create Cart Offer
        </Button>
      }
    >
      {offers.length === 0 ? (
        <EmptyState
          icon={<BadgePercent className="h-6 w-6" />}
          title="No Cart Offers Created"
          description="Create promo codes like ARVEL10 or FREESHIP that automatically apply during order checkout."
          action={
            <Button size="sm" onClick={openCreate}>
              Create First Offer
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {offers.map((o) => (
            <Card key={o.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-block rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-3 py-1 font-mono text-xs font-extrabold text-white">
                    {o.code}
                  </span>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{o.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => toggleActive(o)}
                  className="cursor-pointer"
                >
                  <Badge
                    className={
                      o.is_active
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }
                  >
                    {o.is_active ? "Active" : "Paused"}
                  </Badge>
                </button>
              </div>

              <p className="text-xs text-slate-600">{o.description || "Studio promotional offer"}</p>

              <div className="rounded-xl bg-purple-50/60 border border-purple-100 p-3 text-xs space-y-1">
                <p>
                  Benefit:{" "}
                  <strong className="text-purple-700">
                    {o.discount_type === "percentage"
                      ? `${o.discount_value}% OFF`
                      : o.discount_type === "fixed_amount"
                      ? `${formatCurrency(o.discount_value)} OFF`
                      : "Free Shipping"}
                  </strong>
                </p>
                <p>Min Cart Value: {formatCurrency(o.min_cart_value)}</p>
                <p>
                  Redemptions: <strong>{o.usage_count}</strong>
                  {o.usage_limit ? ` / ${o.usage_limit}` : " (Unlimited)"}
                </p>
              </div>

              <div className="flex justify-end gap-1 pt-1">
                <Button variant="ghost" size="sm" onClick={() => openEdit(o)}>
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(o)}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Cart Offer" : "Create Cart Offer"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Offer Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Festive Resin Art 15% Off"
            />
            <InputField
              label="Promo Code"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="ARVEL15"
            />
            <SelectField
              label="Discount Type"
              value={form.discount_type}
              onChange={(e) =>
                setForm({
                  ...form,
                  discount_type: e.target.value as CartOffer["discount_type"],
                })
              }
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed_amount">Fixed Amount</option>
              <option value="free_shipping">Free Shipping</option>
            </SelectField>
            <InputField
              label="Discount Value"
              type="number"
              min={0}
              value={form.discount_value}
              onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
            />
            <InputField
              label="Minimum Cart Value"
              type="number"
              min={0}
              value={form.min_cart_value}
              onChange={(e) => setForm({ ...form, min_cart_value: e.target.value })}
            />
            <InputField
              label="Usage Limit (Optional)"
              type="number"
              min={1}
              value={form.usage_limit}
              onChange={(e) => setForm({ ...form, usage_limit: e.target.value })}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Applicable Resin Categories (empty = all)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {RESIN_CATEGORIES.map((cat) => {
                const active = form.applicable_categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        applicable_categories: active
                          ? form.applicable_categories.filter((c) => c !== cat)
                          : [...form.applicable_categories, cat],
                      })
                    }
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                      active
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-purple-50 text-purple-700 border-purple-100"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <InputField
            label="Valid Until (Optional)"
            type="date"
            value={form.valid_until}
            onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? "Save Changes" : "Create Offer"}</Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
