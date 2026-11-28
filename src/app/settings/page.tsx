"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Save, ShieldCheck, Users } from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import { Badge, Button, Card, InputField } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { ROLE_LABELS, ROLE_PERMISSIONS } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import type { ActivityLog, Profile, UserRole } from "@/types/crm";

export default function SettingsPage() {
  const { toast } = useToast();
  const [me, setMe] = useState<Profile | null>(null);
  const [team, setTeam] = useState<Profile[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [waStatus, setWaStatus] = useState<string>("Checking...");

  const loadSettings = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const [teamRes, logsRes] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: true }),
      supabase
        .from("activity_logs")
        .select("*, actor:profiles(id, full_name, role)")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (teamRes.data) {
      const list = teamRes.data as Profile[];
      setTeam(list);
      const mine = list.find((p) => p.id === user?.id) || list[0] || null;
      if (mine) {
        setMe(mine);
        setFullName(mine.full_name);
        setPhone(mine.phone || "");
      }
    }
    if (logsRes.data) setLogs(logsRes.data as ActivityLog[]);

    const coexRes = await fetch("/api/whatsapp/coexistence").catch(() => null);
    if (coexRes?.ok) {
      const json = await coexRes.json();
      setWaStatus(json.liveCheck?.reason || "Configured");
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: fullName.trim(), phone: phone.trim() || null })
      .eq("id", me.id);
    if (error) {
      toast({ title: "Profile update failed", description: error.message, type: "error" });
      return;
    }
    toast({ title: "Profile updated", type: "success" });
    loadSettings();
  }

  async function handleUpdateRole(profileId: string, role: UserRole) {
    const res = await fetch("/api/team/role", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileId, role }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast({ title: "Role update blocked", description: json.error, type: "error" });
      return;
    }
    toast({ title: "Team role updated", type: "success" });
    loadSettings();
  }

  return (
    <CrmShell
      title="Studio Settings & RBAC"
      subtitle="Account Preferences, Role-Based Access Control, Meta API Status & Audit Logs"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
        <Card className="lg:col-span-5 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">My Profile</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <InputField
              label="Full Name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <InputField label="Email" value={me?.email || ""} disabled />
            <InputField
              label="Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <div className="rounded-xl bg-purple-50/70 border border-purple-100 p-3 text-xs">
              <p className="font-bold text-purple-800 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" /> Role:{" "}
                {me ? ROLE_LABELS[me.role] : "Studio Admin (Direct Workspace)"}
              </p>
              {me && (
                <p className="mt-1 text-slate-600">
                  Permissions: {ROLE_PERMISSIONS[me.role].join(", ")}
                </p>
              )}
            </div>
            <Button type="submit" size="sm">
              <Save className="h-4 w-4" /> Save Profile
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-purple-600" /> Team Members & RBAC
            </h2>
            <Badge>{team.length} Members</Badge>
          </div>
          <div className="space-y-2.5">
            {team.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-100 bg-purple-50/30 p-3"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{member.full_name}</p>
                  <p className="text-[11px] text-slate-500">{member.email}</p>
                </div>
                <select
                  value={member.role}
                  onChange={(e) => handleUpdateRole(member.id, e.target.value as UserRole)}
                  className="h-8 rounded-xl border border-purple-100 bg-white px-2.5 text-xs font-semibold"
                >
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            New team members who register via the login screen appear here automatically; Studio Admins can promote or scope their roles.
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Meta WhatsApp API Diagnostics</h2>
            <Button variant="ghost" size="sm" onClick={loadSettings}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed rounded-xl bg-purple-50/70 border border-purple-100 p-3">
            {waStatus}
          </p>
          <p className="text-[11px] text-slate-500">
            API tokens (`WHATSAPP_ACCESS_TOKEN`, `META_APP_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`) are stored exclusively in server-side environment variables and never exposed to browser clients.
          </p>
        </Card>

        <Card className="lg:col-span-7 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Recent Activity Audit Log</h2>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit events recorded yet.</p>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-purple-50 px-3 py-2 text-xs"
                >
                  <span className="text-slate-800">{log.description}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {formatDateTime(log.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </CrmShell>
  );
}
