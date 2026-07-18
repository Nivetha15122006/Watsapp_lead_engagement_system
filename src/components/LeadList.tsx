import React, { useState } from "react";
import { Lead } from "../types";
import { Search, Flame, Thermometer, Snowflake, MessageSquare, Download, TrendingUp, TrendingDown, Minus, AlertTriangle } from "lucide-react";
import { UILanguage, getTranslation } from "../i18n";

interface LeadListProps {
  leads: Lead[];
  activeLeadId: string | null;
  onSelectLead: (id: string) => void;
  uiLanguage: UILanguage;
}

function getScoreTrend(lead: Lead): { delta: number; direction: "up" | "down" | "flat" } {
  const h = lead.scoreHistory;
  if (h.length < 2) return { delta: 0, direction: "flat" };
  const last = h[h.length - 1].score;
  const prev = h[Math.max(0, h.length - 4)].score;
  const delta = last - prev;
  return { delta, direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat" };
}

export default function LeadList({ leads, activeLeadId, onSelectLead, uiLanguage }: LeadListProps) {
  const t = (key: any) => getTranslation(key, uiLanguage);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "hot" | "warming" | "cold">("all");

  const getWarmthIcon = (status: "cold" | "warming" | "hot") => {
    switch (status) {
      case "hot": return <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />;
      case "warming": return <Thermometer className="w-3.5 h-3.5 text-amber-500" />;
      default: return <Snowflake className="w-3.5 h-3.5 text-blue-400" />;
    }
  };

  const getStatusBadgeColor = (status: "cold" | "warming" | "hot") => {
    switch (status) {
      case "hot": return "bg-orange-50 text-orange-700 border-orange-200";
      case "warming": return "bg-amber-50 text-amber-700 border-amber-200";
      default: return "bg-blue-50 text-blue-700 border-blue-200";
    }
  };

  const filteredLeads = leads.filter((lead) => {
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      lead.name.toLowerCase().includes(query) ||
      lead.phone.includes(query) ||
      lead.status.toLowerCase().includes(query);
    const matchesStatus = statusFilter === "all" || lead.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getLatestMsg = (lead: Lead) => {
    if (lead.messages.length === 0) return "No messages yet";
    const last = lead.messages[lead.messages.length - 1];
    return last.text.length > 42 ? `${last.text.substring(0, 42)}...` : last.text;
  };

  const formatTime = (isoString: string) => {
    try {
      return new Date(isoString).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch { return ""; }
  };

  const handleExportCSV = () => {
    const rows = [
      ["Name", "Phone", "Status", "Score", "Assigned Agent", "Needs Attention", "Last Message", "Last Interaction", "Total Messages"],
      ...leads.map((lead) => {
        const lastMsg = lead.messages.length > 0 ? lead.messages[lead.messages.length - 1].text.replace(/"/g, '""') : "";
        return [
          lead.name, lead.phone, lead.status, lead.score,
          lead.assignedTo || "Unassigned",
          lead.needsHumanAttention ? "Yes" : "No",
          `"${lastMsg}"`,
          new Date(lead.lastInteraction).toLocaleString(),
          lead.messages.length,
        ];
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div id="lead-list-sidebar" className="flex flex-col h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
      <div className="p-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-800 tracking-tight flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-500" />
            {uiLanguage === "English" ? "Conversations" : uiLanguage === "Tamil" ? "உரையாடல்கள்" : "बातचीत"} ({filteredLeads.length})
          </h3>
          <button
            id="btn-export-csv"
            onClick={handleExportCSV}
            disabled={leads.length === 0}
            className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3 h-3" />
            {t("exportCsv")}
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            id="lead-search-input"
            type="text"
            placeholder={t("searchLeads")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(["all", "hot", "warming", "cold"] as const).map((filter) => (
            <button
              id={`filter-pill-${filter}`}
              key={filter}
              onClick={() => setStatusFilter(filter)}
              className={`text-[10px] font-semibold px-2.5 py-1 rounded-md border capitalize transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === filter
                  ? "bg-slate-800 text-white border-slate-800 shadow-xs"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {t(filter)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {filteredLeads.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <span className="text-2xl mb-1">💬</span>
            <p className="text-xs font-medium text-slate-400">No active conversations</p>
            <p className="text-[10px] text-slate-300 mt-1 max-w-[180px]">Use the testing panel on the right to simulate live incoming traffic!</p>
          </div>
        ) : (
          filteredLeads.map((lead) => {
            const isSelected = lead.id === activeLeadId;
            const trend = getScoreTrend(lead);
            const TrendIcon = trend.direction === "up" ? TrendingUp : trend.direction === "down" ? TrendingDown : Minus;
            const trendColor = trend.direction === "up" ? "text-emerald-600" : trend.direction === "down" ? "text-red-500" : "text-slate-400";
            return (
              <div
                id={`lead-item-${lead.id.replace(/[^a-zA-Z0-9]/g, "")}`}
                key={lead.id}
                onClick={() => onSelectLead(lead.id)}
                className={`p-3.5 transition-all cursor-pointer flex items-start gap-3 border-l-4 rounded-r-lg ${
                  isSelected 
                    ? "bg-emerald-50/50 border-l-emerald-600 shadow-sm" 
                    : "border-l-transparent hover:bg-slate-50/50"
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-semibold text-slate-800 truncate">{lead.name}</span>
                    <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap">{formatTime(lead.lastInteraction)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                    <span className="text-[10px] text-slate-500 font-mono">{lead.phone}</span>
                    <span className="text-slate-300">•</span>
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-sm border flex items-center gap-0.5 ${getStatusBadgeColor(lead.status)}`}>
                      {getWarmthIcon(lead.status)}
                      <span className="uppercase">{lead.status}</span>
                    </span>
                    {lead.needsHumanAttention && (
                      lead.messages.length > 0 && lead.messages[lead.messages.length - 1].intent === "Payment Inquiry" ? (
                        <span className="flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded-sm bg-indigo-100 text-indigo-700 border border-indigo-300">
                          💳 {t("payment")}
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded-sm bg-red-100 text-red-700 border border-red-300">
                          <AlertTriangle className="w-2.5 h-2.5" /> {t("urgent")}
                        </span>
                      )
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate leading-relaxed">{getLatestMsg(lead)}</p>
                  {lead.assignedTo && lead.assignedTo !== "Unassigned" && (
                    <span className="mt-1 inline-block text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded-md">
                      {uiLanguage === "English"
                        ? `${lead.assignedTo} will take over`
                        : uiLanguage === "Tamil"
                        ? `${lead.assignedTo} பொறுப்பேற்பார்`
                        : `${lead.assignedTo} कार्यभार संभालेंगे`}
                    </span>
                  )}
                </div>
                {/* Score + trend */}
                <div className="flex flex-col items-end shrink-0 justify-center h-full self-center gap-0.5">
                  <div className="flex items-center justify-center w-8 h-8 rounded-full border border-slate-100 bg-slate-50 text-slate-800 shadow-2xs">
                    <span className="text-xs font-bold font-mono">{lead.score}</span>
                  </div>
                  <div className={`flex items-center gap-0.5 text-[9px] font-bold ${trendColor}`}>
                    <TrendIcon className="w-2.5 h-2.5" />
                    {trend.delta !== 0 ? (trend.delta > 0 ? `+${trend.delta}` : trend.delta) : "—"}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
