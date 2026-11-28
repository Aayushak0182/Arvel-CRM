"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Crown, Save, Upload } from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import { Button, Card, InputField } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import type { BrandSettings } from "@/types/crm";

export default function BrandManagementPage() {
  const { toast } = useToast();
  const [brandId, setBrandId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    brand_name: "ARVEL – Crafted Living",
    tagline: "Handcrafted Resin Art & Bespoke Living Surfaces",
    logo_url: "",
    studio_address: "",
    city: "",
    state: "",
    country: "India",
    postal_code: "",
    support_email: "",
    support_phone: "",
    website_url: "",
    gst_number: "",
    currency: "INR",
    invoice_prefix: "ARV",
    whatsapp_signature: "— ARVEL Crafted Living Studio",
    instagram: "",
    pinterest: "",
    facebook: "",
  });

  const loadBrand = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.from("brand_settings").select("*").limit(1).maybeSingle();
    if (data) {
      const b = data as BrandSettings;
      setBrandId(b.id);
      setForm({
        brand_name: b.brand_name || "ARVEL – Crafted Living",
        tagline: b.tagline || "",
        logo_url: b.logo_url || "",
        studio_address: b.studio_address || "",
        city: b.city || "",
        state: b.state || "",
        country: b.country || "India",
        postal_code: b.postal_code || "",
        support_email: b.support_email || "",
        support_phone: b.support_phone || "",
        website_url: b.website_url || "",
        gst_number: b.gst_number || "",
        currency: b.currency || "INR",
        invoice_prefix: b.invoice_prefix || "ARV",
        whatsapp_signature: b.whatsapp_signature || "",
        instagram: b.social_links?.instagram || "",
        pinterest: b.social_links?.pinterest || "",
        facebook: b.social_links?.facebook || "",
      });
    }
  }, []);

  useEffect(() => {
    loadBrand();
  }, [loadBrand]);

  async function handleLogoUpload(file: File) {
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const path = `brand/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("arvel-media").upload(path, file);
      if (error) {
        toast({ title: "Logo upload failed", description: error.message, type: "error" });
        return;
      }
      const { data } = supabase.storage.from("arvel-media").getPublicUrl(path);
      setForm((prev) => ({ ...prev, logo_url: data.publicUrl }));
      toast({ title: "Brand logo uploaded", type: "success" });
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        brand_name: form.brand_name.trim(),
        tagline: form.tagline.trim(),
        logo_url: form.logo_url.trim() || null,
        studio_address: form.studio_address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        country: form.country.trim() || "India",
        postal_code: form.postal_code.trim() || null,
        support_email: form.support_email.trim() || null,
        support_phone: form.support_phone.trim() || null,
        website_url: form.website_url.trim() || null,
        gst_number: form.gst_number.trim() || null,
        currency: form.currency.trim() || "INR",
        invoice_prefix: form.invoice_prefix.trim() || "ARV",
        whatsapp_signature: form.whatsapp_signature.trim(),
        social_links: {
          instagram: form.instagram.trim(),
          pinterest: form.pinterest.trim(),
          facebook: form.facebook.trim(),
        },
      };

      const res = brandId
        ? await supabase.from("brand_settings").update(payload).eq("id", brandId).select("*").single()
        : await supabase.from("brand_settings").insert(payload).select("*").single();

      if (res.error) {
        toast({ title: "Could not save brand settings", description: res.error.message, type: "error" });
        return;
      }
      if (res.data) setBrandId(res.data.id);
      toast({ title: "ARVEL brand settings saved", type: "success" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <CrmShell
      title="Brand Management"
      subtitle="Studio Identity, Logo, GST / Invoice Prefix & Official WhatsApp Signature"
    >
      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Crown className="h-4 w-4 text-purple-600" /> Studio Identity Preview
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 p-6 text-white text-center space-y-2 shadow-lg shadow-purple-500/20">
            {form.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.logo_url}
                alt="ARVEL logo"
                className="h-16 w-16 mx-auto rounded-2xl object-cover bg-white p-1"
              />
            ) : (
              <div className="h-16 w-16 mx-auto rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center text-2xl font-extrabold">
                A
              </div>
            )}
            <h3 className="text-lg font-extrabold">{form.brand_name}</h3>
            <p className="text-xs text-purple-100">{form.tagline}</p>
          </div>

          <label className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-purple-200 bg-purple-50 text-xs font-semibold text-purple-700 cursor-pointer hover:bg-purple-100">
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading logo..." : "Upload Studio Logo"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleLogoUpload(f);
              }}
            />
          </label>
          <InputField
            label="Logo Image URL"
            value={form.logo_url}
            onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
          />
        </Card>

        <Card className="lg:col-span-8 p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              label="Brand Name"
              required
              value={form.brand_name}
              onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
            />
            <InputField
              label="Brand Tagline"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            />
            <InputField
              label="Support Email"
              type="email"
              value={form.support_email}
              onChange={(e) => setForm({ ...form, support_email: e.target.value })}
            />
            <InputField
              label="Official WhatsApp / Studio Phone"
              value={form.support_phone}
              onChange={(e) => setForm({ ...form, support_phone: e.target.value })}
            />
            <InputField
              label="GST / Tax Registration Number"
              value={form.gst_number}
              onChange={(e) => setForm({ ...form, gst_number: e.target.value })}
            />
            <InputField
              label="Invoice Prefix"
              value={form.invoice_prefix}
              onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
            />
            <InputField
              label="Currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
            />
            <InputField
              label="Website URL"
              value={form.website_url}
              onChange={(e) => setForm({ ...form, website_url: e.target.value })}
            />
            <InputField
              label="Studio Address"
              value={form.studio_address}
              onChange={(e) => setForm({ ...form, studio_address: e.target.value })}
              className="sm:col-span-2"
            />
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
            <InputField
              label="WhatsApp Message Signature"
              value={form.whatsapp_signature}
              onChange={(e) => setForm({ ...form, whatsapp_signature: e.target.value })}
              className="sm:col-span-2"
            />
            <InputField
              label="Instagram Handle / URL"
              value={form.instagram}
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
            />
            <InputField
              label="Pinterest URL"
              value={form.pinterest}
              onChange={(e) => setForm({ ...form, pinterest: e.target.value })}
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Brand Settings"}
            </Button>
          </div>
        </Card>
      </form>
    </CrmShell>
  );
}
