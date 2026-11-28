"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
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
  SelectField,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { CUSTOMER_LABELS } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import type { BroadcastCampaign, Customer, WhatsAppTemplate } from "@/types/crm";

export default function BroadcastPage() {
  const { toast } = useToast();
  const [campaigns, setCampaigns] = useState<BroadcastCampaign[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [syncingTemplates, setSyncingTemplates] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  // Campaign form
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [targetLabels, setTargetLabels] = useState<string[]>([]);
  const [varValues, setVarValues] = useState<string[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);

  // Local template registration form (for preparing templates to submit to Meta)
  const [tplName, setTplName] = useState("");
  const [tplCategory, setTplCategory] = useState<"MARKETING" | "UTILITY">("MARKETING");
  const [tplBody, setTplBody] = useState(
    "Hello {{1}}, discover ARVEL's newest handcrafted epoxy resin collection!"
  );

  const loadData = useCallback(async () => {
    const supabase = createClient();
    const [campRes, tplRes, custRes] = await Promise.all([
      supabase.from("broadcast_campaigns").select("*").order("created_at", { ascending: false }),
      supabase.from("whatsapp_templates").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("*").eq("whatsapp_opt_in", true),
    ]);
    if (campRes.data) setCampaigns(campRes.data as BroadcastCampaign[]);
    if (tplRes.data) setTemplates(tplRes.data as WhatsAppTemplate[]);
    if (custRes.data) setCustomers(custRes.data as Customer[]);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const eligibleAudienceCount = useMemo(() => {
    if (targetLabels.length === 0) return customers.length;
    return customers.filter((c) => targetLabels.some((lbl) => c.labels.includes(lbl))).length;
  }, [customers, targetLabels]);

  const approvedTemplates = useMemo(
    () => templates.filter((t) => t.status === "APPROVED"),
    [templates]
  );

  async function handleSyncFromMeta() {
    setSyncingTemplates(true);
    try {
      const res = await fetch("/api/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_meta" }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Meta Template Sync Notice", description: json.error, type: "error" });
        return;
      }
      toast({ title: `Synced ${json.syncedCount} Meta templates`, type: "success" });
      loadData();
    } finally {
      setSyncingTemplates(false);
    }
  }

  async function handleSaveLocalTemplate(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const normalized = tplName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_");
    const vars = tplBody.match(/\{\{\d+\}\}/g) || [];
    const { error } = await supabase.from("whatsapp_templates").upsert(
      {
        name: normalized,
        language: "en",
        category: tplCategory,
        status: "PENDING",
        body_text: tplBody,
        variable_count: vars.length,
      },
      { onConflict: "name,language" }
    );
    if (error) {
      toast({ title: "Failed to save template", description: error.message, type: "error" });
      return;
    }
    toast({
      title: "Template saved as PENDING",
      description: "Submit & approve this template in Meta WhatsApp Manager, then click Sync from Meta.",
      type: "info",
    });
    setTemplateModalOpen(false);
    setTplName("");
    loadData();
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;

    const supabase = createClient();
    const { data, error } = await supabase
      .from("broadcast_campaigns")
      .insert({
        name: name.trim(),
        template_id: tpl.id,
        template_name: tpl.name,
        target_labels: targetLabels,
        status: "draft",
        total_recipients: eligibleAudienceCount,
        variable_values: varValues,
      })
      .select("*")
      .single();

    if (error || !data) {
      toast({ title: "Could not create campaign", description: error?.message, type: "error" });
      return;
    }

    toast({ title: "Broadcast campaign created", type: "success" });
    setModalOpen(false);
    setName("");
    setTemplateId("");
    setTargetLabels([]);
    setVarValues([]);
    loadData();
  }

  async function handleDispatchBroadcast(campaignId: string) {
    setSendingId(campaignId);
    try {
      const res = await fetch("/api/broadcast/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Broadcast dispatch error", description: json.error, type: "error" });
      } else {
        toast({
          title: "Broadcast processed",
          description: `Sent: ${json.sentCount} · Failed: ${json.failedCount}`,
          type: json.failedCount > 0 ? "info" : "success",
        });
      }
      loadData();
    } finally {
      setSendingId(null);
    }
  }

  return (
    <CrmShell
      title="WhatsApp Broadcasts"
      subtitle="Compliant Meta Template Campaigns · Opt-In Audience Filtering"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleSyncFromMeta} disabled={syncingTemplates}>
            <RefreshCw className={`h-3.5 w-3.5 ${syncingTemplates ? "animate-spin" : ""}`} />
            Sync Meta Templates
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setTemplateModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Draft Template
          </Button>
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Megaphone className="h-3.5 w-3.5" /> New Broadcast
          </Button>
        </div>
      }
    >
      {/* Compliance Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
        <Card className="p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Opted-In Contacts</p>
            <p className="text-xl font-bold text-slate-900">{customers.length}</p>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Approved Meta Templates</p>
            <p className="text-xl font-bold text-slate-900">{approvedTemplates.length}</p>
          </div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Compliance Mode</p>
            <p className="text-sm font-bold text-slate-900">Official Cloud API Only</p>
          </div>
        </Card>
      </div>

      {/* Broadcast Campaigns */}
      <Card className="mb-6 overflow-hidden">
        <div className="border-b border-purple-100 px-5 py-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Broadcast Campaigns</h2>
          <Badge>{campaigns.length} Campaigns</Badge>
        </div>
        {campaigns.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Megaphone className="h-6 w-6" />}
              title="No Broadcast Campaigns Yet"
              description="Sync your approved WhatsApp templates from Meta WABA and launch targeted resin art collection announcements to opted-in customers."
              action={
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  Create First Broadcast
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
                  <th className="px-4 py-3">Template</th>
                  <th className="px-4 py-3">Audience Labels</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Delivery Metrics</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-purple-50/30">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">{formatDateTime(c.created_at)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-purple-700">{c.template_name}</td>
                    <td className="px-4 py-3">
                      {c.target_labels.length === 0 ? (
                        <Badge>All Opt-In</Badge>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {c.target_labels.map((l) => (
                            <Badge key={l}>{l}</Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className="capitalize">{c.status.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      Target: <strong>{c.total_recipients}</strong> · Sent:{" "}
                      <strong>{c.sent_count}</strong> · Failed:{" "}
                      <strong className="text-rose-600">{c.failed_count}</strong>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.status === "draft" && (
                        <Button
                          size="sm"
                          disabled={sendingId === c.id}
                          onClick={() => handleDispatchBroadcast(c.id)}
                        >
                          <Send className="h-3.5 w-3.5" />
                          {sendingId === c.id ? "Sending..." : "Send Broadcast"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Templates Library */}
      <Card className="overflow-hidden">
        <div className="border-b border-purple-100 px-5 py-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">WhatsApp Message Templates</h2>
          <span className="text-xs text-slate-500">Only APPROVED templates can be dispatched</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-5">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl border border-purple-100 bg-purple-50/30 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs font-bold text-slate-900 truncate">{tpl.name}</p>
                <Badge
                  className={
                    tpl.status === "APPROVED"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }
                >
                  {tpl.status}
                </Badge>
              </div>
              <p className="text-[11px] font-semibold text-purple-600">
                {tpl.category} · {tpl.language}
              </p>
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-white rounded-xl p-3 border border-purple-100/70">
                {tpl.body_text}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {/* New Broadcast Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Compliant WhatsApp Broadcast"
        subtitle="Targets only customers with whatsapp_opt_in = true using an approved Meta template."
      >
        <form onSubmit={handleCreateCampaign} className="space-y-4">
          <InputField
            label="Campaign Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Festive Geode Resin Collection Launch"
          />

          <SelectField
            label="Approved WhatsApp Template"
            required
            value={templateId}
            onChange={(e) => {
              const id = e.target.value;
              setTemplateId(id);
              const t = templates.find((item) => item.id === id);
              setVarValues(Array(t?.variable_count || 0).fill("{{customer_name}}"));
            }}
          >
            <option value="">Select approved template...</option>
            {approvedTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.category})
              </option>
            ))}
          </SelectField>

          {approvedTemplates.length === 0 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
              No APPROVED templates synced yet. Approve a template in Meta Business Manager and click{" "}
              <strong>Sync Meta Templates</strong>.
            </p>
          )}

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Filter by Customer Labels (Leave empty for all {customers.length} opted-in contacts)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CUSTOMER_LABELS.map((lbl) => {
                const active = targetLabels.includes(lbl);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setTargetLabels((prev) =>
                        prev.includes(lbl) ? prev.filter((x) => x !== lbl) : [...prev, lbl]
                      )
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
            <p className="mt-2 text-xs font-semibold text-purple-700">
              Eligible Recipients: {eligibleAudienceCount}
            </p>
          </div>

          {varValues.map((val, idx) => (
            <InputField
              key={idx}
              label={`Template Variable {{${idx + 1}}} (supports {{customer_name}})`}
              value={val}
              onChange={(e) => {
                const next = [...varValues];
                next[idx] = e.target.value;
                setVarValues(next);
              }}
              required
            />
          ))}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!templateId}>
              Save Campaign
            </Button>
          </div>
        </form>
      </Modal>

      {/* Draft Template Modal */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Draft WhatsApp Template"
        subtitle="Prepare template copy locally; approve in Meta Business Manager before sending."
      >
        <form onSubmit={handleSaveLocalTemplate} className="space-y-4">
          <InputField
            label="Template Slug (lowercase & underscores)"
            required
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="arvel_custom_quote_ready"
          />
          <SelectField
            label="Category"
            value={tplCategory}
            onChange={(e) => setTplCategory(e.target.value as "MARKETING" | "UTILITY")}
          >
            <option value="MARKETING">MARKETING</option>
            <option value="UTILITY">UTILITY</option>
          </SelectField>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Body Copy</span>
            <textarea
              rows={4}
              required
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              className="w-full rounded-xl border border-purple-100 p-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Draft Template</Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
