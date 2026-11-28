"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Edit3, Plus, Trash2, TrendingUp } from "lucide-react";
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
import { formatCurrency } from "@/lib/utils";
import type { MarketingCampaign } from "@/types/crm";

const CHANNELS: MarketingCampaign["channel"][] = [
  "Meta Click-to-WhatsApp",
  "Instagram Ads",
  "Google Ads",
  "WhatsApp Broadcast",
  "Pinterest",
  "Art Exhibition",
  "Influencer",
];

export default function MarketingAdsPage() {
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MarketingCampaign | null>(null);

  const [form, setForm] = useState({
    name: "",
    channel: "Meta Click-to-WhatsApp" as MarketingCampaign["channel"],
    status: "active" as MarketingCampaign["status"],
    objective: "Lead Generation",
    budget: "25000",
    spent: "0",
    impressions: "0",
    clicks: "0",
    leads_count: "0",
    conversions_count: "0",
    revenue_attributed: "0",
    utm_campaign: "",
    target_audience: "",
    start_date: "",
    end_date: "",
  });

  const loadCampaigns = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("marketing_campaigns")
      .select("*")
      .order("created_at", { ascending: false });
    setCampaigns((data || []) as MarketingCampaign[]);
  }, []);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  const totals = useMemo(() => {
    const totalSpend = campaigns.reduce((s, c) => s + Number(c.spent || 0), 0);
    const totalRevenue = campaigns.reduce((s, c) => s + Number(c.revenue_attributed || 0), 0);
    const totalLeads = campaigns.reduce((s, c) => s + Number(c.leads_count || 0), 0);
    const roas = totalSpend > 0 ? (totalRevenue / totalSpend).toFixed(2) : "0.00";
    return { totalSpend, totalRevenue, totalLeads, roas };
  }, [campaigns]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: "",
      channel: "Meta Click-to-WhatsApp",
      status: "active",
      objective: "Lead Generation",
      budget: "25000",
      spent: "0",
      impressions: "0",
      clicks: "0",
      leads_count: "0",
      conversions_count: "0",
      revenue_attributed: "0",
      utm_campaign: "",
      target_audience: "",
      start_date: "",
      end_date: "",
    });
    setModalOpen(true);
  }

  function openEdit(c: MarketingCampaign) {
    setEditing(c);
    setForm({
      name: c.name,
      channel: c.channel,
      status: c.status,
      objective: c.objective,
      budget: String(c.budget),
      spent: String(c.spent),
      impressions: String(c.impressions),
      clicks: String(c.clicks),
      leads_count: String(c.leads_count),
      conversions_count: String(c.conversions_count),
      revenue_attributed: String(c.revenue_attributed),
      utm_campaign: c.utm_campaign || "",
      target_audience: c.target_audience || "",
      start_date: c.start_date || "",
      end_date: c.end_date || "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const payload = {
      name: form.name.trim(),
      channel: form.channel,
      status: form.status,
      objective: form.objective,
      budget: Number(form.budget || 0),
      spent: Number(form.spent || 0),
      impressions: Number(form.impressions || 0),
      clicks: Number(form.clicks || 0),
      leads_count: Number(form.leads_count || 0),
      conversions_count: Number(form.conversions_count || 0),
      revenue_attributed: Number(form.revenue_attributed || 0),
      utm_campaign: form.utm_campaign.trim() || null,
      target_audience: form.target_audience.trim() || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
    };

    const { error } = editing
      ? await supabase.from("marketing_campaigns").update(payload).eq("id", editing.id)
      : await supabase.from("marketing_campaigns").insert(payload);

    if (error) {
      toast({ title: "Save failed", description: error.message, type: "error" });
      return;
    }
    toast({ title: editing ? "Campaign updated" : "Marketing campaign created", type: "success" });
    setModalOpen(false);
    loadCampaigns();
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    await supabase.from("marketing_campaigns").delete().eq("id", id);
    loadCampaigns();
  }

  return (
    <CrmShell
      title="Marketing & Ads"
      subtitle="Meta Click-to-WhatsApp Ads, Instagram Campaigns, ROI & Attribution"
      actions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> New Ad Campaign
        </Button>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Ad Spend"
          value={formatCurrency(totals.totalSpend)}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label="Attributed Revenue"
          value={formatCurrency(totals.totalRevenue)}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label="Blended ROAS"
          value={`${totals.roas}x`}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label="Campaign Leads"
          value={totals.totalLeads}
          icon={<TrendingUp className="h-5 w-5" />}
        />
      </div>

      <Card className="overflow-hidden">
        {campaigns.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<TrendingUp className="h-6 w-6" />}
              title="No Marketing Campaigns Yet"
              description="Track Meta Click-to-WhatsApp ads, Instagram reels promotions, and art exhibition lead ROI."
              action={
                <Button size="sm" onClick={openCreate}>
                  Launch First Campaign
                </Button>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-purple-50/70 text-xs font-bold uppercase text-purple-700">
                <tr>
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Spend / Budget</th>
                  <th className="px-4 py-3">Leads / Conv.</th>
                  <th className="px-4 py-3">ROAS</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {campaigns.map((c) => {
                  const roas = c.spent > 0 ? (c.revenue_attributed / c.spent).toFixed(2) : "—";
                  return (
                    <tr key={c.id} className="hover:bg-purple-50/30">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">{c.objective}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-purple-700">
                        {c.channel}
                      </td>
                      <td className="px-4 py-3">
                        <Badge className="capitalize">{c.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <strong>{formatCurrency(c.spent)}</strong> / {formatCurrency(c.budget)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {c.leads_count} leads · {c.conversions_count} orders
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700">{roas}x</td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(c.id)}>
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Ad Campaign" : "Create Marketing Campaign"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="Campaign Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <SelectField
              label="Channel"
              value={form.channel}
              onChange={(e) =>
                setForm({ ...form, channel: e.target.value as MarketingCampaign["channel"] })
              }
            >
              {CHANNELS.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Status"
              value={form.status}
              onChange={(e) =>
                setForm({ ...form, status: e.target.value as MarketingCampaign["status"] })
              }
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
            </SelectField>
            <InputField
              label="Objective"
              value={form.objective}
              onChange={(e) => setForm({ ...form, objective: e.target.value })}
            />
            <InputField
              label="Budget"
              type="number"
              min={0}
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
            />
            <InputField
              label="Amount Spent"
              type="number"
              min={0}
              value={form.spent}
              onChange={(e) => setForm({ ...form, spent: e.target.value })}
            />
            <InputField
              label="Leads Generated"
              type="number"
              min={0}
              value={form.leads_count}
              onChange={(e) => setForm({ ...form, leads_count: e.target.value })}
            />
            <InputField
              label="Revenue Attributed"
              type="number"
              min={0}
              value={form.revenue_attributed}
              onChange={(e) => setForm({ ...form, revenue_attributed: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Campaign</Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
