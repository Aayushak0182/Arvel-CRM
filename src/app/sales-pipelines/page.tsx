"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Kanban, Plus, Trash2 } from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  SearchInput,
  SelectField,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { LEAD_STAGES } from "@/lib/constants";
import { formatCurrency } from "@/lib/utils";
import type { Customer, LeadStage, MarketingCampaign, SalesLead } from "@/types/crm";

export default function SalesPipelinesPage() {
  const { toast } = useToast();
  const [leads, setLeads] = useState<SalesLead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: "",
    customer_id: "",
    campaign_id: "",
    stage: "new_inquiry" as LeadStage,
    estimated_value: "15000",
    resin_interest: "",
    priority: "medium" as SalesLead["priority"],
    expected_close_date: "",
    notes: "",
  });

  const loadPipeline = useCallback(async () => {
    const supabase = createClient();
    const [leadRes, custRes, campRes] = await Promise.all([
      supabase
        .from("sales_leads")
        .select("*, customer:customers(id, full_name, phone, labels)")
        .order("updated_at", { ascending: false }),
      supabase.from("customers").select("*").order("full_name"),
      supabase.from("marketing_campaigns").select("*").order("name"),
    ]);
    if (leadRes.data) setLeads(leadRes.data as SalesLead[]);
    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (campRes.data) setCampaigns(campRes.data as MarketingCampaign[]);
  }, []);

  useEffect(() => {
    loadPipeline();
  }, [loadPipeline]);

  const filteredLeads = useMemo(() => {
    if (!search.trim()) return leads;
    const q = search.toLowerCase();
    return leads.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        (l.resin_interest || "").toLowerCase().includes(q) ||
        (l.customer?.full_name || "").toLowerCase().includes(q)
    );
  }, [leads, search]);

  const totalPipelineValue = useMemo(
    () =>
      filteredLeads
        .filter((l) => l.stage !== "lost")
        .reduce((sum, l) => sum + Number(l.estimated_value || 0), 0),
    [filteredLeads]
  );

  async function handleCreateLead(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    const stageMeta = LEAD_STAGES.find((s) => s.value === form.stage);
    const { error } = await supabase.from("sales_leads").insert({
      title: form.title.trim(),
      customer_id: form.customer_id || null,
      campaign_id: form.campaign_id || null,
      stage: form.stage,
      estimated_value: Number(form.estimated_value || 0),
      probability: stageMeta?.probability ?? 20,
      resin_interest: form.resin_interest.trim() || null,
      priority: form.priority,
      expected_close_date: form.expected_close_date || null,
      notes: form.notes.trim() || null,
    });
    if (error) {
      toast({ title: "Could not create lead", description: error.message, type: "error" });
      return;
    }
    toast({ title: "Lead added to pipeline", type: "success" });
    setModalOpen(false);
    setForm({
      title: "",
      customer_id: "",
      campaign_id: "",
      stage: "new_inquiry",
      estimated_value: "15000",
      resin_interest: "",
      priority: "medium",
      expected_close_date: "",
      notes: "",
    });
    loadPipeline();
  }

  async function handleMoveStage(leadId: string, nextStage: LeadStage) {
    const supabase = createClient();
    const stageMeta = LEAD_STAGES.find((s) => s.value === nextStage);
    const { error } = await supabase
      .from("sales_leads")
      .update({ stage: nextStage, probability: stageMeta?.probability ?? 50 })
      .eq("id", leadId);
    if (error) {
      toast({ title: "Stage update failed", description: error.message, type: "error" });
      return;
    }
    toast({ title: `Moved to ${stageMeta?.label}`, type: "success" });
    loadPipeline();
  }

  async function handleDeleteLead(id: string) {
    const supabase = createClient();
    await supabase.from("sales_leads").delete().eq("id", id);
    loadPipeline();
  }

  return (
    <CrmShell
      title="Sales Pipelines"
      subtitle={`Resin Art Lead Qualification & Deal Conversion · Pipeline Value: ${formatCurrency(
        totalPipelineValue
      )}`}
      actions={
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> New Lead
        </Button>
      }
    >
      <Card className="p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search resin inquiries, customer names..."
          className="w-full sm:w-80"
        />
        <Badge>{filteredLeads.length} Active Deals</Badge>
      </Card>

      {leads.length === 0 ? (
        <EmptyState
          icon={<Kanban className="h-6 w-6" />}
          title="No Leads in Sales Pipeline"
          description="Track custom epoxy river table quotes, geode art inquiries, and WhatsApp leads from first inquiry to won order."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Create First Lead
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
          {LEAD_STAGES.map((stage) => {
            const stageLeads = filteredLeads.filter((l) => l.stage === stage.value);
            const stageValue = stageLeads.reduce((s, l) => s + Number(l.estimated_value || 0), 0);

            return (
              <Card key={stage.value} className={`p-3.5 border-t-4 ${stage.accent} flex flex-col`}>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-900">{stage.label}</p>
                    <p className="text-[11px] font-semibold text-purple-600">
                      {formatCurrency(stageValue)}
                    </p>
                  </div>
                  <Badge>{stageLeads.length}</Badge>
                </div>

                <div className="space-y-2.5 flex-1">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="rounded-2xl border border-purple-100 bg-purple-50/40 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 leading-snug">
                          {lead.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleDeleteLead(lead.id)}
                          className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {lead.customer && (
                        <p className="text-[11px] text-slate-600 font-medium">
                          {lead.customer.full_name}
                        </p>
                      )}
                      {lead.resin_interest && (
                        <p className="text-[11px] text-purple-700 bg-white rounded-lg px-2 py-1 border border-purple-100">
                          {lead.resin_interest}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="font-extrabold text-slate-900">
                          {formatCurrency(lead.estimated_value)}
                        </span>
                        <span className="text-[10px] uppercase font-bold text-purple-600">
                          {lead.priority}
                        </span>
                      </div>

                      <select
                        value={lead.stage}
                        onChange={(e) => handleMoveStage(lead.id, e.target.value as LeadStage)}
                        className="h-8 w-full rounded-xl border border-purple-100 bg-white px-2 text-[11px] font-semibold text-slate-700"
                      >
                        {LEAD_STAGES.map((s) => (
                          <option key={s.value} value={s.value}>
                            Move: {s.label}
                          </option>
                        ))}
                      </select>

                      {lead.stage === "won" && (
                        <Link
                          href={`/orders?customerId=${lead.customer_id || ""}&leadId=${lead.id}`}
                          className="inline-flex w-full items-center justify-center gap-1 rounded-xl bg-emerald-600 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          Convert to Order <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Resin Art Lead"
      >
        <form onSubmit={handleCreateLead} className="space-y-4">
          <InputField
            label="Deal / Inquiry Title"
            required
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. Custom 8-Seater Emerald River Table"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="Customer"
              value={form.customer_id}
              onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.phone})
                </option>
              ))}
            </SelectField>
            <SelectField
              label="Marketing Campaign Attribution"
              value={form.campaign_id}
              onChange={(e) => setForm({ ...form, campaign_id: e.target.value })}
            >
              <option value="">Direct / Organic</option>
              {campaigns.map((camp) => (
                <option key={camp.id} value={camp.id}>
                  {camp.name}
                </option>
              ))}
            </SelectField>
            <InputField
              label="Estimated Value"
              type="number"
              min={0}
              required
              value={form.estimated_value}
              onChange={(e) => setForm({ ...form, estimated_value: e.target.value })}
            />
            <SelectField
              label="Priority"
              value={form.priority}
              onChange={(e) =>
                setForm({ ...form, priority: e.target.value as SalesLead["priority"] })
              }
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </SelectField>
          </div>

          <InputField
            label="Resin Art Interest / Custom Dimensions"
            value={form.resin_interest}
            onChange={(e) => setForm({ ...form, resin_interest: e.target.value })}
            placeholder="e.g. Amethyst Geode 36x48 with 24k gold trim"
          />

          <InputField
            label="Expected Close Date"
            type="date"
            value={form.expected_close_date}
            onChange={(e) => setForm({ ...form, expected_close_date: e.target.value })}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Lead</Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
