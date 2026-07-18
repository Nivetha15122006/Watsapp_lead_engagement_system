import React, { useState, useEffect, useRef } from "react";
import { Lead, ConnectionStatus, BusinessSettings, PendingReply } from "./types";
import LeadList from "./components/LeadList";
import ConversationView from "./components/ConversationView";
import ScoreTrajectory from "./components/ScoreTrajectory";
import SettingsPanel from "./components/SettingsPanel";
import WhatsAppConnector from "./components/WhatsAppConnector";
import LiveSimulator from "./components/LiveSimulator";
import InsightsPanel from "./components/InsightsPanel";
import ChatSession from "./components/ChatSession";
import PendingReplies from "./components/PendingReplies";
import { Sparkles, Settings, TrendingUp, X, Flame, BarChart2, MessageCircle, Clock, Globe } from "lucide-react";
import { UILanguage, getTranslation } from "./i18n";

export default function App() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [connection, setConnection] = useState<ConnectionStatus>({ status: "disconnected", qr: null });
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<"metrics" | "insights" | "chat" | "settings" | "approvals">("metrics");
  const [pendingReplies, setPendingReplies] = useState<PendingReply[]>([]);
  const [uiLanguage, setUiLanguage] = useState<UILanguage>(
    (localStorage.getItem("uiLanguage") as UILanguage) || "English"
  );
  const t = (key: any) => getTranslation(key, uiLanguage);
  const rightPanelRef = useRef<HTMLElement>(null);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; name: string; score: number }[]>([]);
  const hotLeadsRef = useRef<Set<string>>(new Set());

  const addToast = (name: string, score: number) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, name, score }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  };

  useEffect(() => {
    async function loadInitialData() {
      try {
        const [leadsRes, statusRes, settingsRes, pendingRes] = await Promise.all([
          fetch("/api/leads"), fetch("/api/status"), fetch("/api/settings"), fetch("/api/pending-replies"),
        ]);
        if (leadsRes.ok) {
          const leadsData = await leadsRes.json();
          setLeads(leadsData);
          if (leadsData.length > 0) setActiveLeadId(leadsData[0].id);
        }
        setLoadingLeads(false);
        if (statusRes.ok) setConnection(await statusRes.json());
        if (settingsRes.ok) setSettings(await settingsRes.json());
        if (pendingRes.ok) setPendingReplies(await pendingRes.json());
        setLoadingSettings(false);
      } catch (err) {
        console.error("Error loading initial data:", err);
        setLoadingLeads(false);
        setLoadingSettings(false);
      }
    }
    loadInitialData();
  }, []);

  // Re-fetch lists whenever connection status changes (to apply server-side simulation filtering)
  useEffect(() => {
    async function updateLists() {
      try {
        const [leadsRes, pendingRes] = await Promise.all([
          fetch("/api/leads"), fetch("/api/pending-replies")
        ]);
        if (leadsRes.ok) {
          const leadsData = await leadsRes.json();
          setLeads(leadsData);
          if (connection.status === "connected" && activeLeadId?.startsWith("fake_user_")) {
            const firstReal = leadsData.find((l: any) => !l.id.startsWith("fake_user_"));
            setActiveLeadId(firstReal ? firstReal.id : null);
          } else if (leadsData.length > 0 && !activeLeadId) {
            setActiveLeadId(leadsData[0].id);
          }
        }
        if (pendingRes.ok) {
          setPendingReplies(await pendingRes.json());
        }
      } catch (err) {
        console.error("Error updating lists on status change:", err);
      }
    }
    updateLists();
  }, [connection.status]);

  useEffect(() => {
    const eventSource = new EventSource("/api/events");
    eventSource.onmessage = (event) => {
      try {
        const { type, data } = JSON.parse(event.data);
        if (type === "status") {
          setConnection(data);
        } else if (type === "lead_update") {
          const { leadId, lead } = data;
          
          // Ignore simulated lead updates when WhatsApp is connected
          if (connection.status === "connected" && (leadId.startsWith("fake_user_") || leadId.startsWith("1555"))) {
            return;
          }

          if (lead.status === "hot" && !hotLeadsRef.current.has(leadId)) {
            hotLeadsRef.current.add(leadId);
            addToast(lead.name, lead.score);
          } else if (lead.status !== "hot") {
            hotLeadsRef.current.delete(leadId);
          }
          setLeads((prevLeads) => {
            const index = prevLeads.findIndex((l) => l.id === leadId);
            if (index > -1) {
              const updated = [...prevLeads];
              updated[index] = lead;
              return updated;
            }
            return [lead, ...prevLeads];
          });
        } else if (type === "pending_reply") {
          // Ignore simulated pending replies when WhatsApp is connected
          if (connection.status === "connected" && (data.pending.leadId.startsWith("fake_user_") || data.pending.leadId.startsWith("1555"))) {
            return;
          }
          setPendingReplies((prev) => {
            if (prev.some((r) => r.id === data.pending.id)) return prev;
            return [...prev, data.pending];
          });
        } else if (type === "pending_reply_removed") {
          setPendingReplies((prev) => prev.filter((r) => r.id !== data.id));
        } else if (type === "lead_deleted") {
          const { leadId } = data;
          setLeads((prev) => prev.filter((l) => l.id !== leadId));
          setPendingReplies((prev) => prev.filter((r) => r.leadId !== leadId));
          setActiveLeadId((prevActive) => (prevActive === leadId ? null : prevActive));
        }
      } catch (e) { console.error("SSE parse error:", e); }
    };
    eventSource.onerror = () => console.warn("SSE disconnected, retrying...");
    return () => eventSource.close();
  }, [connection.status, activeLeadId]);

  const handleConnectWhatsApp = async () => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/connect", { method: "POST" });
      if (res.ok) setConnection((prev) => ({ ...prev, status: "connecting" }));
    } catch (e) { console.error(e); } finally { setActionLoading(false); }
  };

  const handleDisconnectWhatsApp = async () => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/disconnect", { method: "POST" });
      if (res.ok) setConnection({ status: "disconnected", qr: null });
    } catch (e) { console.error(e); } finally { setActionLoading(false); }
  };

  const handleSendMessage = async (text: string) => {
    if (!activeLeadId) return;
    try {
      await fetch(`/api/leads/${activeLeadId}/message`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
      });
    } catch (e) { console.error(e); }
  };

  const handleToggleAutoReply = async () => {
    if (!activeLeadId) return;
    try { await fetch(`/api/leads/${activeLeadId}/toggle-reply`, { method: "POST" }); }
    catch (e) { console.error(e); }
  };

  const handleDeleteLead = async (id: string) => {
    try {
      const res = await fetch(`/api/leads/${id}`, { method: "DELETE" });
      if (res.ok) {
        setLeads((prev) => prev.filter((l) => l.id !== id));
        if (activeLeadId === id) setActiveLeadId(null);
      }
    } catch (e) { console.error(e); }
  };

  const handleAssignAgent = async (id: string, agent: string) => {
    try {
      const res = await fetch(`/api/leads/${id}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedTo: agent }),
      });
      if (res.ok) {
        const data = await res.json();
        setLeads((prevLeads) => prevLeads.map((l) => (l.id === id ? data.lead : l)));
      }
    } catch (e) { console.error(e); }
  };

  const handleSetLeadLanguage = async (id: string, language: string) => {
    try {
      const res = await fetch(`/api/leads/${id}/language`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredLanguage: language }),
      });
      if (res.ok) {
        const data = await res.json();
        setLeads((prevLeads) => prevLeads.map((l) => (l.id === id ? data.lead : l)));
      }
    } catch (e) { console.error(e); }
  };

  const handleApproveReply = async (id: string, text: string) => {
    try {
      await fetch(`/api/pending-replies/${id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
    } catch (e) { console.error(e); }
  };

  const handleRejectReply = async (id: string) => {
    try {
      await fetch(`/api/pending-replies/${id}`, { method: "DELETE" });
    } catch (e) { console.error(e); }
  };

  const handleSimulateMessage = async (
    phone: string,
    senderName: string,
    text: string,
    mediaSource?: "text" | "voice" | "image",
    mediaAnalysisFailed?: boolean,
    imagePresetId?: string,
    mediaData?: string,
    mediaMimeType?: string
  ) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/leads/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, senderName, text, mediaSource, mediaAnalysisFailed, imagePresetId, mediaData, mediaMimeType }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.lead) setActiveLeadId(data.lead.id);
      }
    } catch (e) { console.error(e); } finally { setActionLoading(false); }
  };

  const handleSaveSettings = async (newSettings: BusinessSettings) => {
    setActionLoading(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newSettings),
      });
      if (res.ok) setSettings(newSettings);
    } catch (e) { console.error(e); } finally { setActionLoading(false); }
  };

  const handleSetGlobalLanguage = async (lang: string) => {
    if (!settings) return;
    await handleSaveSettings({
      ...settings,
      defaultLanguage: lang as any,
    });
  };

  const activeLead = leads.find((l) => l.id === activeLeadId) || null;

  const handleTabChange = (tab: typeof rightTab) => {
    setRightTab(tab);
    setTimeout(() => {
      rightPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const navBtn = (tab: typeof rightTab, icon: React.ReactNode, label: string) => (
    <button
      onClick={() => handleTabChange(tab)}
      className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs ${
        rightTab === tab ? "bg-slate-100 text-slate-900 border-white" : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white"
      }`}
    >
      {icon}{label}
    </button>
  );

  return (
    <div id="app-root-container" className="min-h-screen bg-slate-100 text-slate-800 font-sans flex flex-col antialiased">
      {/* Hot Lead Toasts */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div key={toast.id} className="flex items-center gap-3 bg-orange-500 text-white px-4 py-3 rounded-xl shadow-xl border border-orange-400 pointer-events-auto animate-pulse">
            <Flame className="w-5 h-5 fill-white shrink-0" />
            <div>
              <p className="text-xs font-black">🔥 HOT LEAD ALERT!</p>
              <p className="text-[11px] font-medium opacity-90">{toast.name} just hit {toast.score}% — ready to convert!</p>
            </div>
            <button onClick={() => setToasts((p) => p.filter((t) => t.id !== toast.id))} className="ml-1 opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Header */}
      <header className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-3">
          <div className="bg-gradient-to-tr from-emerald-400 to-teal-500 p-2 rounded-lg shadow-sm">
            <Sparkles className="w-5 h-5 text-slate-900" />
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight">{t("title")}</h1>
            <p className="text-[10px] text-slate-400 font-medium">{t("subtitle")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Global Language Selector (UI + Default AI Language) */}
          <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 px-2 py-1.5 rounded-lg text-xs font-semibold mr-1">
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={uiLanguage}
              onChange={async (e) => {
                const lang = e.target.value as UILanguage;
                setUiLanguage(lang);
                localStorage.setItem("uiLanguage", lang);
                if (settings) {
                  await handleSaveSettings({
                    ...settings,
                    defaultLanguage: lang
                  });
                }
              }}
              className="bg-transparent text-slate-100 font-bold focus:outline-none cursor-pointer text-[11px]"
            >
              <option value="English" className="bg-slate-900 text-white">English</option>
              <option value="Tamil" className="bg-slate-900 text-white">Tamil (தமிழ்)</option>
              <option value="Hindi" className="bg-slate-900 text-white">Hindi (हिन्दी)</option>
            </select>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold mr-1">
            <span className={`w-2 h-2 rounded-full ${connection.status === "connected" ? "bg-emerald-400 animate-pulse" : connection.status === "connecting" ? "bg-amber-400 animate-pulse" : "bg-slate-500"}`} />
            <span className="text-slate-300">{t("connection")}:</span>
            <span className="capitalize text-slate-100">{connection.status}</span>
          </div>
          {navBtn("metrics", <TrendingUp className="w-3.5 h-3.5" />, t("telemetry"))}
          {navBtn(
            "approvals",
            <Clock className="w-3.5 h-3.5" />,
            `${t("approvals")}${pendingReplies.length > 0 ? ` (${pendingReplies.length})` : ""}`
          )}
          {navBtn("insights", <BarChart2 className="w-3.5 h-3.5" />, t("insights"))}
          {navBtn("chat", <MessageCircle className="w-3.5 h-3.5" />, t("aiChat"))}
          {navBtn("settings", <Settings className="w-3.5 h-3.5" />, t("aiRules"))}
        </div>
      </header>

      {/* Main Layout */}
      <main className="flex-1 p-4 overflow-hidden min-h-0">
        <div className="w-full h-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-3 flex flex-col gap-4 h-full min-h-0">
            <div className="flex-1 min-h-0">
              <LeadList leads={leads} activeLeadId={activeLeadId} onSelectLead={setActiveLeadId} uiLanguage={uiLanguage} />
            </div>
            <div className="shrink-0">
              <WhatsAppConnector connection={connection} onConnect={handleConnectWhatsApp} onDisconnect={handleDisconnectWhatsApp} loading={actionLoading} uiLanguage={uiLanguage} />
            </div>
          </section>

          <section className="lg:col-span-5 h-full min-h-0">
            <ConversationView
              lead={activeLead}
              onSendMessage={handleSendMessage}
              onToggleAutoReply={handleToggleAutoReply}
              onDeleteLead={handleDeleteLead}
              onAssignAgent={handleAssignAgent}
              onSetLanguage={handleSetLeadLanguage}
              sending={actionLoading}
              uiLanguage={uiLanguage}
            />
          </section>

          <section ref={rightPanelRef} className="lg:col-span-4 h-full min-h-0 flex flex-col gap-4">
            {rightTab === "metrics" && (
              <>
                <div className="flex-1 min-h-0">
                  <ScoreTrajectory lead={activeLead} />
                </div>
                <div className="shrink-0">
                  <LiveSimulator onSimulate={handleSimulateMessage} loading={actionLoading} uiLanguage={uiLanguage} />
                </div>
              </>
            )}
            {rightTab === "insights" && (
              <div className="flex-1 min-h-0">
                <InsightsPanel leads={leads} settings={settings} />
              </div>
            )}
            {rightTab === "chat" && (
              <div className="flex-1 min-h-0">
                <ChatSession companyName={settings?.companyName || "Nexera"} />
              </div>
            )}
            {rightTab === "settings" && (
              <div className="flex-1 min-h-0">
                {settings && <SettingsPanel settings={settings} onSaveSettings={handleSaveSettings} saving={actionLoading} />}
              </div>
            )}
            {rightTab === "approvals" && (
              <div className="flex-1 min-h-0">
                <PendingReplies
                  replies={pendingReplies}
                  onApprove={handleApproveReply}
                  onReject={handleRejectReply}
                  uiLanguage={uiLanguage}
                />
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
