import React from "react";
import { Lead, BusinessSettings } from "../types";
import { BarChart2, TrendingUp, DollarSign, Flame, Thermometer, Snowflake, AlertTriangle } from "lucide-react";

interface InsightsPanelProps {
  leads: Lead[];
  settings: BusinessSettings | null;
}

export default function InsightsPanel({ leads, settings }: InsightsPanelProps) {
  const avgOrderValue = settings?.avgOrderValue ?? 2500;
  const total = leads.length;
  const hot = leads.filter((l) => l.status === "hot").length;
  const warming = leads.filter((l) => l.status === "warming").length;
  const cold = leads.filter((l) => l.status === "cold").length;
  const urgent = leads.filter((l) => l.needsHumanAttention).length;
  const conversionRate = total > 0 ? Math.round((hot / total) * 100) : 0;
  const estimatedPipeline = hot * avgOrderValue;

  if (leads.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center shadow-xs h-full flex flex-col items-center justify-center">
        <BarChart2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-xs font-semibold text-slate-500">No data yet</p>
        <p className="text-[10px] text-slate-400 mt-1">Simulate messages to see aggregate insights.</p>
      </div>
    );
  }

  // Aggregate intent counts
  const intentCounts: Record<string, number> = {};
  leads.forEach((lead) => {
    lead.messages.filter((m) => !m.fromMe && m.intent).forEach((m) => {
      const key = m.intent!;
      intentCounts[key] = (intentCounts[key] || 0) + 1;
    });
  });
  const totalIntentMsgs = Object.values(intentCounts).reduce((a, b) => a + b, 0);
  const topIntents = Object.entries(intentCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

  // Sentiment breakdown
  const allSentiments = leads.flatMap((l) => l.messages.filter((m) => !m.fromMe && m.sentiment).map((m) => m.sentiment!));
  const posCount = allSentiments.filter((s) => s === "Positive").length;
  const negCount = allSentiments.filter((s) => s === "Negative").length;
  const neuCount = allSentiments.filter((s) => s === "Neutral").length;
  const sentTotal = allSentiments.length || 1;
  const avgScore = Math.round(leads.reduce((sum, l) => sum + l.score, 0) / total);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs h-full overflow-y-auto flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-slate-800 tracking-tight flex items-center gap-2">
        <BarChart2 className="w-4 h-4 text-emerald-500" />
        Aggregate Insights
      </h2>

      {/* ROI Summary Stats */}
      <div className="grid grid-cols-2 gap-2">
        {[
          { label: "Total Leads", value: total, color: "text-slate-800", bg: "bg-slate-50 border-slate-200" },
          { label: "Hot Leads", value: hot, color: "text-orange-700", bg: "bg-orange-50 border-orange-200" },
          { label: "Conversion Rate", value: `${conversionRate}%`, color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200" },
          { label: "Urgent / Complaints", value: urgent, color: "text-red-700", bg: "bg-red-50 border-red-200" },
        ].map((stat) => (
          <div key={stat.label} className={`${stat.bg} border rounded-xl p-3 text-center`}>
            <p className={`text-xl font-black ${stat.color}`}>{stat.value}</p>
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* ROI / Pipeline Value */}
      <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <DollarSign className="w-4 h-4 text-emerald-600" />
          <span className="text-xs font-bold text-emerald-800">Estimated Pipeline Value</span>
        </div>
        <p className="text-2xl font-black text-emerald-700">₹{estimatedPipeline.toLocaleString("en-IN")}</p>
        <p className="text-[10px] text-emerald-600 mt-0.5">{hot} hot lead{hot !== 1 ? "s" : ""} × ₹{avgOrderValue.toLocaleString("en-IN")} avg order value</p>
        <p className="text-[9px] text-emerald-500 mt-1">Set avg order value in AI Rules → Business Profile</p>
      </div>

      {/* Lead funnel */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Hot", count: hot, icon: <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-400" />, bg: "bg-orange-50 border-orange-200", text: "text-orange-700" },
          { label: "Warming", count: warming, icon: <Thermometer className="w-3.5 h-3.5 text-amber-500" />, bg: "bg-amber-50 border-amber-200", text: "text-amber-700" },
          { label: "Cold", count: cold, icon: <Snowflake className="w-3.5 h-3.5 text-blue-400" />, bg: "bg-blue-50 border-blue-200", text: "text-blue-700" },
        ].map((item) => (
          <div key={item.label} className={`${item.bg} border rounded-xl p-3 text-center`}>
            <div className="flex justify-center mb-1">{item.icon}</div>
            <p className={`text-lg font-black ${item.text}`}>{item.count}</p>
            <p className={`text-[9px] font-bold uppercase tracking-wider ${item.text}`}>{item.label}</p>
            <p className="text-[9px] text-slate-400 mt-0.5">{total > 0 ? Math.round((item.count / total) * 100) : 0}%</p>
          </div>
        ))}
      </div>

      {/* Avg score */}
      <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-slate-500" />
          <span className="text-xs font-semibold text-slate-700">Avg Engagement Score</span>
        </div>
        <span className="text-sm font-black text-slate-800">{avgScore}%</span>
      </div>

      {/* Sentiment breakdown */}
      <div>
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Sentiment Breakdown</p>
        <div className="space-y-1.5">
          {[
            { label: "Positive 😊", count: posCount, color: "bg-emerald-400" },
            { label: "Neutral 😐", count: neuCount, color: "bg-slate-300" },
            { label: "Negative 😠", count: negCount, color: "bg-red-400" },
          ].map((s) => (
            <div key={s.label} className="flex items-center gap-2">
              <span className="text-[10px] text-slate-600 w-20 shrink-0">{s.label}</span>
              <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full ${s.color} rounded-full transition-all`} style={{ width: `${Math.round((s.count / sentTotal) * 100)}%` }} />
              </div>
              <span className="text-[9px] font-bold text-slate-500 w-6 text-right">{Math.round((s.count / sentTotal) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Top intents */}
      {topIntents.length > 0 && (
        <div>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Top Customer Intents</p>
          <div className="space-y-1.5">
            {topIntents.map(([intent, count]) => (
              <div key={intent} className="flex items-center gap-2">
                <span className="text-[10px] text-slate-600 flex-1 truncate" title={intent}>{intent}</span>
                <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${Math.round((count / totalIntentMsgs) * 100)}%` }} />
                </div>
                <span className="text-[9px] font-bold text-slate-500 w-8 text-right">{Math.round((count / totalIntentMsgs) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pricing comparison */}
      <div className="bg-slate-800 text-white rounded-xl p-4">
        <p className="text-[10px] font-black uppercase tracking-wider text-slate-300 mb-2">💰 Business Model</p>
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Competitors (Wati/respond.io)</span>
            <span className="font-bold text-red-400">₹2,500–5,000/mo</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-300 font-semibold">Our pricing</span>
            <span className="font-black text-emerald-400">₹500–1,500/mo</span>
          </div>
        </div>
        <p className="text-[9px] text-slate-400 mt-2">Near-zero infra cost (local LLM fallback + flat-file DB) = profitable at 3× lower price.</p>
      </div>
    </div>
  );
}
