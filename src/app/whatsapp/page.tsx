"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Clock,
  FileText,
  Info,
  Mic,
  Paperclip,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Square,
  StickyNote,
  Tag,
  UserCheck,
  Video as VideoIcon,
  Image as ImageIcon,
  ExternalLink,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { CrmShell } from "@/components/layout/CrmShell";
import { Badge, Button, Card, EmptyState, InputField, Modal, SearchInput } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/ToastProvider";
import { createClient } from "@/lib/supabase/client";
import { CUSTOMER_LABELS } from "@/lib/constants";
import { cn, formatDateTime, formatShortTime, isWithin24HourWindow } from "@/lib/utils";
import type {
  Customer,
  Profile,
  WhatsAppConnection,
  WhatsAppConversation,
  WhatsAppInternalNote,
  WhatsAppMessage,
  WhatsAppTemplate,
} from "@/types/crm";

export default function WhatsAppInboxPage() {
  const { toast } = useToast();
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [notes, setNotes] = useState<WhatsAppInternalNote[]>([]);
  const [team, setTeam] = useState<Profile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [connection, setConnection] = useState<WhatsAppConnection | null>(null);
  const [coexistenceReason, setCoexistenceReason] = useState<string>("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<"all" | "open" | "unread" | "mine">("all");
  const [textInput, setTextInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Modals
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState("");
  const [newChatName, setNewChatName] = useState("");
  const [newChatCustomerId, setNewChatCustomerId] = useState("");
  const [newChatMessage, setNewChatMessage] = useState("");

  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [templateVars, setTemplateVars] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId]
  );

  const loadInboxData = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) setCurrentUserId(user.id);

    const [convRes, teamRes, custRes, tplRes] = await Promise.all([
      supabase
        .from("whatsapp_conversations")
        .select("*, customer:customers(*), assignee:profiles(id, full_name, role)")
        .order("last_message_at", { ascending: false }),
      supabase.from("profiles").select("*").eq("is_active", true).order("full_name"),
      supabase.from("customers").select("*").order("full_name").limit(200),
      supabase.from("whatsapp_templates").select("*").order("name"),
    ]);

    if (convRes.data) {
      const list = convRes.data as WhatsAppConversation[];
      setConversations(list);
      setSelectedId((prev) => prev || list[0]?.id || null);
    }
    if (teamRes.data) setTeam(teamRes.data as Profile[]);
    if (custRes.data) setCustomers(custRes.data as Customer[]);
    if (tplRes.data) setTemplates(tplRes.data as WhatsAppTemplate[]);

    const coexRes = await fetch("/api/whatsapp/coexistence").catch(() => null);
    if (coexRes?.ok) {
      const json = await coexRes.json();
      setConnection(json.connection || null);
      setCoexistenceReason(json.liveCheck?.reason || "");
    }
  }, []);

  const loadConversationThread = useCallback(async (conversationId: string) => {
    const supabase = createClient();
    const [msgRes, noteRes] = await Promise.all([
      supabase
        .from("whatsapp_messages")
        .select("*")
        .eq("conversation_id", conversationId)
        .order("timestamp", { ascending: true }),
      supabase
        .from("whatsapp_internal_notes")
        .select("*, author:profiles(id, full_name, role)")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false }),
    ]);

    if (msgRes.data) setMessages(msgRes.data as WhatsAppMessage[]);
    if (noteRes.data) setNotes(noteRes.data as WhatsAppInternalNote[]);

    // Clear unread count when opened
    await supabase
      .from("whatsapp_conversations")
      .update({ unread_count: 0 })
      .eq("id", conversationId);
  }, []);

  useEffect(() => {
    loadInboxData();
    const params = new URLSearchParams(window.location.search);
    const convParam = params.get("conversation");
    if (convParam) setSelectedId(convParam);
  }, [loadInboxData]);

  useEffect(() => {
    if (!selectedId) return;
    loadConversationThread(selectedId);
  }, [selectedId, loadConversationThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Real-time Supabase subscriptions for live chat & coexistence mobile echoes
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("arvel-whatsapp-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_conversations" },
        () => loadInboxData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_messages" },
        (payload) => {
          const row = payload.new as WhatsAppMessage | undefined;
          if (row && row.conversation_id === selectedId) {
            loadConversationThread(selectedId);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_internal_notes" },
        (payload) => {
          const row = payload.new as WhatsAppInternalNote | undefined;
          if (row && row.conversation_id === selectedId) {
            loadConversationThread(selectedId);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedId, loadInboxData, loadConversationThread]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (filterTab === "open" && conv.status !== "open") return false;
      if (filterTab === "unread" && conv.unread_count <= 0) return false;
      if (filterTab === "mine" && conv.assigned_to !== currentUserId) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        conv.customer?.full_name?.toLowerCase().includes(q) ||
        conv.customer?.phone?.toLowerCase().includes(q) ||
        conv.last_message_preview?.toLowerCase().includes(q) ||
        conv.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [conversations, filterTab, search, currentUserId]);

  const windowOpen = useMemo(() => {
    if (!selectedConv) return false;
    if (!selectedConv.last_customer_message_at) return true; // Fresh outbound/check
    return isWithin24HourWindow(selectedConv.last_customer_message_at);
  }, [selectedConv]);

  async function handleSendText(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedConv || !textInput.trim() || sending) return;

    setSending(true);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedConv.id,
          customerId: selectedConv.customer_id,
          toPhone: selectedConv.customer?.phone || selectedConv.wa_id,
          type: "text",
          text: textInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === "WINDOW_CLOSED") {
          setTemplateModalOpen(true);
        }
        toast({
          title: json.warning || json.error || "Message queued locally with Meta warning",
          description: json.errorCode ? `Meta Code: ${json.errorCode}` : undefined,
          type: res.status === 502 ? "info" : "error",
        });
      } else {
        setTextInput("");
      }
      await loadConversationThread(selectedConv.id);
      await loadInboxData();
    } finally {
      setSending(false);
    }
  }

  async function handleFileSelect(file: File) {
    if (!selectedConv) return;
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const uploadRes = await fetch("/api/whatsapp/media", { method: "POST", body: fd });
      const uploadJson = await uploadRes.json();

      if (!uploadRes.ok) {
        toast({ title: "Media upload failed", description: uploadJson.error, type: "error" });
        return;
      }

      const mime = file.type;
      const msgType: "image" | "video" | "audio" | "document" = mime.startsWith("image/")
        ? "image"
        : mime.startsWith("video/")
        ? "video"
        : mime.startsWith("audio/")
        ? "audio"
        : "document";

      const sendRes = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedConv.id,
          customerId: selectedConv.customer_id,
          toPhone: selectedConv.customer?.phone || selectedConv.wa_id,
          type: msgType,
          mediaId: uploadJson.mediaId || undefined,
          mediaUrl: uploadJson.publicUrl || undefined,
          mediaMimeType: uploadJson.mimeType,
          mediaFilename: uploadJson.filename,
          text: textInput.trim() || undefined,
        }),
      });
      const sendJson = await sendRes.json();
      if (!sendRes.ok) {
        toast({
          title: sendJson.warning || sendJson.error || "Media message notice",
          type: sendRes.status === 502 ? "info" : "error",
        });
      } else {
        setTextInput("");
      }
      await loadConversationThread(selectedConv.id);
    } finally {
      setUploadingMedia(false);
    }
  }

  async function toggleVoiceRecording() {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/ogg" });
        const voiceFile = new File([blob], `voice-${Date.now()}.ogg`, { type: "audio/ogg" });
        await handleFileSelect(voiceFile);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      toast({
        title: "Microphone access denied",
        description: "Allow browser microphone access to record WhatsApp voice messages.",
        type: "error",
      });
    }
  }

  async function handleSendTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv) return;
    const tpl = templates.find((t) => t.id === selectedTemplateId);
    if (!tpl) return;

    setSending(true);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedConv.id,
          customerId: selectedConv.customer_id,
          toPhone: selectedConv.customer?.phone || selectedConv.wa_id,
          type: "template",
          templateName: tpl.name,
          templateLanguage: tpl.language,
          templateVariables: templateVars,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: json.warning || json.error || "Template send failed", type: "error" });
      } else {
        toast({ title: `Template "${tpl.name}" sent`, type: "success" });
        setTemplateModalOpen(false);
      }
      await loadConversationThread(selectedConv.id);
    } finally {
      setSending(false);
    }
  }

  async function handleCreateNewChat(e: React.FormEvent) {
    e.preventDefault();
    const chosenCustomer = customers.find((c) => c.id === newChatCustomerId);
    const phone = chosenCustomer?.phone || newChatPhone.trim();
    if (!phone) {
      toast({ title: "Phone number is required", type: "error" });
      return;
    }

    setSending(true);
    try {
      const supabase = createClient();
      let customerId = chosenCustomer?.id;
      if (!customerId && newChatName.trim()) {
        const cleanDigits = phone.replace(/\D/g, "");
        const waId = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
        const { data: created } = await supabase
          .from("customers")
          .upsert(
            {
              full_name: newChatName.trim(),
              phone: `+${waId}`,
              whatsapp_wa_id: waId,
              source: "whatsapp",
            },
            { onConflict: "phone" }
          )
          .select("id")
          .single();
        customerId = created?.id;
      }

      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          toPhone: phone,
          type: "text",
          text: newChatMessage.trim() || "Hello from ARVEL – Crafted Living Studio!",
        }),
      });
      const json = await res.json();
      if (json.message?.conversation_id) {
        setSelectedId(json.message.conversation_id);
      }
      setNewChatOpen(false);
      setNewChatPhone("");
      setNewChatName("");
      setNewChatCustomerId("");
      setNewChatMessage("");
      await loadInboxData();
    } finally {
      setSending(false);
    }
  }

  async function handleAssignConversation(agentId: string) {
    if (!selectedConv) return;
    const supabase = createClient();
    await supabase
      .from("whatsapp_conversations")
      .update({ assigned_to: agentId || null })
      .eq("id", selectedConv.id);
    toast({ title: "Conversation assignment updated", type: "success" });
    loadInboxData();
  }

  async function handleUpdateStatus(status: WhatsAppConversation["status"]) {
    if (!selectedConv) return;
    const supabase = createClient();
    await supabase.from("whatsapp_conversations").update({ status }).eq("id", selectedConv.id);
    loadInboxData();
  }

  async function handleToggleLabel(label: string) {
    if (!selectedConv) return;
    const supabase = createClient();
    const exists = selectedConv.labels.includes(label);
    const next = exists
      ? selectedConv.labels.filter((l) => l !== label)
      : [...selectedConv.labels, label];

    await Promise.all([
      supabase.from("whatsapp_conversations").update({ labels: next }).eq("id", selectedConv.id),
      supabase.from("customers").update({ labels: next }).eq("id", selectedConv.customer_id),
    ]);
    loadInboxData();
  }

  async function handleAddInternalNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv || !noteInput.trim()) return;
    const supabase = createClient();
    const { error } = await supabase.from("whatsapp_internal_notes").insert({
      conversation_id: selectedConv.id,
      author_id: currentUserId,
      note: noteInput.trim(),
    });
    if (error) {
      toast({ title: "Could not save note", description: error.message, type: "error" });
      return;
    }
    setNoteInput("");
    loadConversationThread(selectedConv.id);
  }

  const renderStatusTick = (msg: WhatsAppMessage) => {
    if (msg.direction === "inbound") return null;
    if (msg.status === "read") return <CheckCheck className="h-3.5 w-3.5 text-violet-300" />;
    if (msg.status === "delivered") return <CheckCheck className="h-3.5 w-3.5 text-white/75" />;
    if (msg.status === "sent") return <Check className="h-3.5 w-3.5 text-white/75" />;
    if (msg.status === "failed") return <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />;
    return <Clock className="h-3.5 w-3.5 text-white/60" />;
  };

  return (
    <CrmShell
      title="WhatsApp Business Inbox"
      subtitle="Official Meta Cloud API + WhatsApp Business App Coexistence Synchronization"
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadInboxData}>
            <RefreshCw className="h-3.5 w-3.5" /> Sync
          </Button>
          <Button size="sm" onClick={() => setNewChatOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> New Chat
          </Button>
        </div>
      }
    >
      {/* Coexistence Status & Eligibility Banner */}
      <Card className="mb-4 p-3.5 bg-gradient-to-r from-violet-50/90 via-purple-50/60 to-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold text-slate-900">
                  WhatsApp Business App Coexistence:{" "}
                  <span className="text-purple-700">
                    {connection?.coexistence_status === "connected_coexistence"
                      ? "Active (Mobile + CRM Synchronized)"
                      : connection?.connection_mode === "cloud_api_dedicated"
                      ? "Cloud API Connected (Coexistence Onboarding Required)"
                      : "Pending Meta Coexistence Setup"}
                  </span>
                </p>
                {connection?.display_phone_number && (
                  <Badge>{connection.display_phone_number}</Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                {coexistenceReason ||
                  "Connect your existing WhatsApp Business mobile number via Official Meta Embedded Signup to mirror mobile replies (smb_message_echoes) and CRM messages in real time without QR scraping."}
              </p>
            </div>
          </div>
          <Link href="/onboarding#whatsapp-coexistence">
            <Button variant="secondary" size="sm">
              Coexistence Setup <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </Card>

      {/* 3-Pane WhatsApp Interface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[640px]">
        {/* Left Pane: Conversations */}
        <Card className="lg:col-span-4 xl:col-span-3 flex flex-col overflow-hidden h-[660px]">
          <div className="p-3 border-b border-purple-100 space-y-2.5">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, phone, label..."
            />
            <div className="flex gap-1 bg-purple-50/80 p-1 rounded-xl">
              {(["all", "open", "unread", "mine"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterTab(tab)}
                  className={cn(
                    "flex-1 rounded-lg py-1 text-[11px] font-semibold capitalize transition-all cursor-pointer",
                    filterTab === tab
                      ? "bg-white text-purple-700 shadow-xs"
                      : "text-slate-500 hover:text-purple-700"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-purple-50">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No WhatsApp conversations match your filter. Start a new chat or receive an inbound message via webhook.
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const active = conv.id === selectedId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={cn(
                      "w-full text-left p-3.5 flex items-start gap-3 transition-colors cursor-pointer",
                      active ? "bg-purple-50/90" : "hover:bg-purple-50/40"
                    )}
                  >
                    <div className="relative h-10 w-10 shrink-0 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 text-white font-bold text-sm flex items-center justify-center overflow-hidden">
                      {conv.customer?.profile_pic_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={conv.customer.profile_pic_url}
                          alt={conv.customer.full_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        conv.customer?.full_name?.charAt(0)?.toUpperCase() || "W"
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {conv.customer?.full_name || conv.wa_id}
                        </p>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatShortTime(conv.last_message_at)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="text-xs text-slate-500 truncate">
                          {conv.last_message_preview || "No messages yet"}
                        </p>
                        {conv.unread_count > 0 && (
                          <span className="rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {conv.unread_count}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                        {conv.coexistence_origin === "mobile_app_echo" && (
                          <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                            Mobile Sync
                          </span>
                        )}
                        {conv.labels.slice(0, 2).map((lbl) => (
                          <span
                            key={lbl}
                            className="rounded-md bg-purple-100/80 px-1.5 py-0.5 text-[9px] font-semibold text-purple-700"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Center Pane: Live Chat Thread */}
        <Card className="lg:col-span-5 xl:col-span-6 flex flex-col overflow-hidden h-[660px]">
          {!selectedConv ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                icon={<MessageCircle className="h-6 w-6" />}
                title="Select a WhatsApp Conversation"
                description="Choose an existing conversation on the left or click New Chat to message a customer via Meta WhatsApp Cloud API."
                action={
                  <Button size="sm" onClick={() => setNewChatOpen(true)}>
                    <Plus className="h-4 w-4" /> Start New Chat
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 px-4 py-3 bg-gradient-to-r from-purple-50/60 to-white">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-10 w-10 rounded-full bg-gradient-to-br from-violet-600 to-purple-600 text-white font-bold flex items-center justify-center shrink-0">
                    {selectedConv.customer?.full_name?.charAt(0)?.toUpperCase() || "C"}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {selectedConv.customer?.full_name}
                    </p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Phone className="h-3 w-3 text-purple-500" />
                      {selectedConv.customer?.phone || selectedConv.wa_id}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    className={
                      windowOpen
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }
                  >
                    {windowOpen ? "24h Window Open" : "Template Required"}
                  </Badge>
                  <select
                    value={selectedConv.status}
                    onChange={(e) =>
                      handleUpdateStatus(e.target.value as WhatsAppConversation["status"])
                    }
                    className="h-8 rounded-xl border border-purple-100 bg-white px-2.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="open">Open</option>
                    <option value="pending">Pending</option>
                    <option value="resolved">Resolved</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              {/* Message Timeline */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[radial-gradient(#e9d5ff_0.75px,transparent_0.75px)] [background-size:16px_16px] bg-purple-50/20">
                {messages.map((msg) => {
                  const isOutbound = msg.direction === "outbound";
                  return (
                    <div
                      key={msg.id}
                      className={cn("flex flex-col", isOutbound ? "items-end" : "items-start")}
                    >
                      <div
                        className={cn(
                          "max-w-[82%] rounded-2xl px-3.5 py-2.5 shadow-xs text-sm",
                          isOutbound
                            ? "bg-gradient-to-br from-violet-600 to-purple-600 text-white rounded-br-sm"
                            : "bg-white border border-purple-100 text-slate-800 rounded-bl-sm"
                        )}
                      >
                        {msg.origin_device === "mobile_whatsapp_business_app" && (
                          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-purple-200 flex items-center gap-1">
                            <Smartphone className="h-3 w-3" /> Sent from Mobile WA Business App
                          </p>
                        )}

                        {msg.message_type === "image" && msg.media_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={msg.media_url}
                            alt={msg.body || "WhatsApp image"}
                            className="mb-2 max-h-60 rounded-xl object-cover"
                          />
                        )}

                        {msg.message_type === "video" && msg.media_url && (
                          <video
                            controls
                            src={msg.media_url}
                            className="mb-2 max-h-60 rounded-xl w-full"
                          />
                        )}

                        {msg.message_type === "audio" && msg.media_url && (
                          <audio controls src={msg.media_url} className="mb-2 max-w-full" />
                        )}

                        {msg.message_type === "document" && msg.media_url && (
                          <a
                            href={msg.media_url}
                            target="_blank"
                            rel="noreferrer"
                            className={cn(
                              "mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold",
                              isOutbound
                                ? "bg-white/15 text-white hover:bg-white/25"
                                : "bg-purple-50 text-purple-700 hover:bg-purple-100"
                            )}
                          >
                            <FileText className="h-4 w-4 shrink-0" />
                            <span className="truncate">{msg.media_filename || "Document"}</span>
                          </a>
                        )}

                        {msg.body && <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>}

                        {msg.status === "failed" && msg.error_message && (
                          <p className="mt-1.5 rounded-lg bg-rose-950/30 px-2 py-1 text-[11px] text-rose-100">
                            Delivery note: {msg.error_message}
                          </p>
                        )}

                        <div
                          className={cn(
                            "mt-1 flex items-center justify-end gap-1 text-[10px]",
                            isOutbound ? "text-purple-100" : "text-slate-400"
                          )}
                        >
                          <span>{formatShortTime(msg.timestamp)}</span>
                          {renderStatusTick(msg)}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendText}
                className="border-t border-purple-100 bg-white p-3 space-y-2"
              >
                {!windowOpen && (
                  <div className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                    <span className="flex items-center gap-1.5">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      24-hour customer service window closed. Use an approved template.
                    </span>
                    <button
                      type="button"
                      onClick={() => setTemplateModalOpen(true)}
                      className="font-bold text-purple-700 underline cursor-pointer"
                    >
                      Pick Template
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileSelect(f);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={uploadingMedia}
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach Image, Video, or Document"
                  >
                    <Paperclip className="h-4 w-4 text-purple-600" />
                  </Button>
                  <Button
                    type="button"
                    variant={recording ? "danger" : "ghost"}
                    size="sm"
                    onClick={toggleVoiceRecording}
                    title={recording ? "Stop & send voice note" : "Record voice message"}
                  >
                    {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4 text-purple-600" />}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setTemplateModalOpen(true)}
                    title="Send Approved WhatsApp Template"
                  >
                    <Sparkles className="h-4 w-4 text-purple-600" />
                  </Button>

                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={
                      uploadingMedia
                        ? "Uploading media..."
                        : recording
                        ? "Recording voice message..."
                        : "Type a WhatsApp reply..."
                    }
                    className="h-10 flex-1 rounded-xl border border-purple-100 bg-purple-50/40 px-3.5 text-sm text-slate-900 focus:border-purple-400 focus:bg-white focus:outline-none"
                  />
                  <Button type="submit" disabled={sending || !textInput.trim()}>
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 px-1">
                  <span className="inline-flex items-center gap-1"><ImageIcon className="h-3 w-3" /> Images</span>
                  <span className="inline-flex items-center gap-1"><VideoIcon className="h-3 w-3" /> Video</span>
                  <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" /> Docs</span>
                  <span className="inline-flex items-center gap-1"><Mic className="h-3 w-3" /> Voice</span>
                </div>
              </form>
            </>
          )}
        </Card>

        {/* Right Pane: Assignment, Labels & Internal Notes */}
        <Card className="lg:col-span-3 flex flex-col overflow-hidden h-[660px]">
          {!selectedConv ? (
            <div className="p-5 text-xs text-slate-500">
              Select a conversation to manage assignment, customer labels, and internal notes.
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Assign Agent */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1.5 mb-2">
                  <UserCheck className="h-3.5 w-3.5" /> Assign Conversation
                </p>
                <select
                  value={selectedConv.assigned_to || ""}
                  onChange={(e) => handleAssignConversation(e.target.value)}
                  className="h-10 w-full rounded-xl border border-purple-100 bg-white px-3 text-xs font-semibold text-slate-800"
                >
                  <option value="">Unassigned</option>
                  {team.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name} ({member.role})
                    </option>
                  ))}
                </select>
              </div>

              {/* Customer Labels */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1.5 mb-2">
                  <Tag className="h-3.5 w-3.5" /> Customer Labels
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOMER_LABELS.map((lbl) => {
                    const active = selectedConv.labels.includes(lbl);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => handleToggleLabel(lbl)}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-all cursor-pointer",
                          active
                            ? "bg-purple-600 text-white border-purple-600"
                            : "bg-purple-50/70 text-purple-700 border-purple-100 hover:bg-purple-100"
                        )}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick CRM Links */}
              <div className="rounded-2xl border border-purple-100 bg-purple-50/50 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-900">Customer Snapshot</p>
                <div className="text-xs text-slate-600 space-y-1">
                  <p>Orders: <strong>{selectedConv.customer?.total_orders ?? 0}</strong></p>
                  <p>Opt-in Status: <strong>{selectedConv.customer?.whatsapp_opt_in ? "Opted In" : "Opted Out"}</strong></p>
                </div>
                <div className="flex gap-2 pt-1">
                  <Link href="/contacts" className="flex-1">
                    <Button variant="outline" size="sm" className="w-full">
                      Profile
                    </Button>
                  </Link>
                  <Link href="/orders" className="flex-1">
                    <Button variant="secondary" size="sm" className="w-full">
                      New Order
                    </Button>
                  </Link>
                </div>
              </div>

              {/* Internal Notes */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1.5 mb-2">
                  <StickyNote className="h-3.5 w-3.5" /> Internal Studio Notes
                </p>
                <form onSubmit={handleAddInternalNote} className="space-y-2 mb-3">
                  <textarea
                    rows={2}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add resin specs, custom size request, or team note..."
                    className="w-full rounded-xl border border-amber-200 bg-amber-50/50 p-2.5 text-xs text-slate-800 focus:border-purple-400 focus:outline-none"
                  />
                  <Button type="submit" variant="secondary" size="sm" className="w-full">
                    Save Internal Note
                  </Button>
                </form>
                <div className="space-y-2">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-xs"
                    >
                      <p className="text-slate-800 leading-relaxed">{n.note}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {n.author?.full_name || "Studio Team"} · {formatDateTime(n.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* New Chat Modal */}
      <Modal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="Start New WhatsApp Conversation"
        subtitle="Select an existing contact or enter a WhatsApp phone number."
      >
        <form onSubmit={handleCreateNewChat} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Existing Customer (Optional)
            </span>
            <select
              value={newChatCustomerId}
              onChange={(e) => setNewChatCustomerId(e.target.value)}
              className="h-10 w-full rounded-xl border border-purple-100 bg-white px-3 text-sm"
            >
              <option value="">-- Enter new phone number --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.phone})
                </option>
              ))}
            </select>
          </label>

          {!newChatCustomerId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label="Customer Name"
                value={newChatName}
                onChange={(e) => setNewChatName(e.target.value)}
                placeholder="e.g. Aarav Mehta"
              />
              <InputField
                label="WhatsApp Phone (E.164)"
                value={newChatPhone}
                onChange={(e) => setNewChatPhone(e.target.value)}
                placeholder="+919876543210"
                required={!newChatCustomerId}
              />
            </div>
          )}

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Opening Message
            </span>
            <textarea
              rows={3}
              value={newChatMessage}
              onChange={(e) => setNewChatMessage(e.target.value)}
              placeholder="Hello from ARVEL – Crafted Living! Sharing your resin art consultation..."
              className="w-full rounded-xl border border-purple-100 p-3 text-sm focus:border-purple-400 focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setNewChatOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending}>
              {sending ? "Sending..." : "Start WhatsApp Chat"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Template Picker Modal */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Send Approved WhatsApp Template"
        subtitle="Required for outreach outside the 24-hour customer care window."
      >
        <form onSubmit={handleSendTemplate} className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Template</span>
            <select
              required
              value={selectedTemplateId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedTemplateId(id);
                const t = templates.find((item) => item.id === id);
                setTemplateVars(Array(t?.variable_count || 0).fill(""));
              }}
              className="h-10 w-full rounded-xl border border-purple-100 bg-white px-3 text-sm"
            >
              <option value="">Select an approved template...</option>
              {templates
                .filter((t) => t.status === "APPROVED")
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.category} · {t.language})
                  </option>
                ))}
            </select>
          </label>

          {selectedTemplateId && (
            <>
              <div className="rounded-xl bg-purple-50/70 border border-purple-100 p-3 text-xs text-slate-700 whitespace-pre-wrap">
                {templates.find((t) => t.id === selectedTemplateId)?.body_text}
              </div>
              {templateVars.map((val, idx) => (
                <InputField
                  key={idx}
                  label={`Variable {{${idx + 1}}}`}
                  value={val}
                  onChange={(e) => {
                    const next = [...templateVars];
                    next[idx] = e.target.value;
                    setTemplateVars(next);
                  }}
                  required
                />
              ))}
            </>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTemplateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending || !selectedTemplateId}>
              Send Template
            </Button>
          </div>
        </form>
      </Modal>
    </CrmShell>
  );
}
