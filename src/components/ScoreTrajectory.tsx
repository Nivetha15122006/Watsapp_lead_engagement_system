import React from "react";
import { Lead } from "../types";
import { TrendingUp, TrendingDown, Minus, Clock, Info, AlertTriangle } from "lucide-react";

interface ScoreTrajectoryProps {
  lead: Lead | null;
}

function getMomentum(lead: Lead): { delta: number; label: string; speed: "fast" | "slow" | "flat" | "dropping" } {
  const history = lead.scoreHistory;
  if (history.length < 2) return { delta: 0, label: "No trend yet", speed: "flat" };
  const last3 = history.slice(-3);
  const delta = last3[last3.length - 1].score - last3[0].score;
  if (delta >= 15) return { delta, label: `+${delta} in last ${last3.length} msgs`, speed: "fast" };
  if (delta > 0) return { delta, label: `+${delta} in last ${last3.length} msgs`, speed: "slow" };
  if (delta === 0) return { delta: 0, label: "No change recently", speed: "flat" };
  return { delta, label: `${delta} in last ${last3.length} msgs`, speed: "dropping" };
}

function isCoolingLead(lead: Lead): boolean {
  if (lead.status === "cold") return false;
  const lastInteraction = new Date(lead.lastInteraction).getTime();
  const minutesSince = (Date.now() - lastInteraction) / 1000 / 60;
  return minutesSince > 30 && (lead.status === "warming" || lead.status === "hot");
}

function Sparkline({ history }: { history: Lead["scoreHistory"] }) {
  if (history.length < 2) return null;
  const scores = history.slice(-8).map((h) => h.score);
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const range = max - min || 1;
  const w = 80, h = 28;
  const points = scores.map((s, i) => {
    const x = (i / (scores.length - 1)) * w;
    const y = h - ((s - min) / range) * h;
    return `${x},${y}`;
  }).join(" ");
  const lastScore = scores[scores.length - 1];
  const color = lastScore >= 75 ? "#f97316" : lastScore >= 40 ? "#f59e0b" : "#60a5fa";
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {scores.map((s, i) => {
        const x = (i / (scores.length - 1)) * w;
        const y = h - ((s - min) / range) * h;
        return <circle key={i} cx={x} cy={y} r="2" fill={color} />;
      })}
    </svg>
  );
}

export default function ScoreTrajectory({ lead }: ScoreTrajectoryProps) {
  if (!lead) {
    return (
      <div id="no-lead-selected-trajectory" className="bg-white border border-slate-200 rounded-xl p-6 text-center shadow-xs">
        <TrendingUp className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <h3 className="text-xs font-semibold text-slate-500">No Lead Metrics</h3>
        <p className="text-[10px] text-slate-400 mt-1">Select a lead to visualize conversion metrics.</p>
      </div>
    );
  }

  const momentum = getMomentum(lead);
  const cooling = isCoolingLead(lead);

  const getScoreColor = (score: number) => {
    if (score >= 75) return "text-orange-600 bg-orange-100 border-orange-200";
    if (score >= 40) return "text-amber-600 bg-amber-100 border-amber-200";
    return "text-blue-600 bg-blue-100 border-blue-200";
  };

  const getProgressColor = (score: number) => {
    if (score >= 75) return "bg-gradient-to-r from-orange-400 to-red-500";
    if (score >= 40) return "bg-gradient-to-r from-amber-400 to-orange-400";
    return "bg-gradient-to-r from-blue-400 to-indigo-500";
  };

  const MomentumIcon = momentum.speed === "fast" || momentum.speed === "slow"
    ? TrendingUp
    : momentum.speed === "dropping"
    ? TrendingDown
    : Minus;

  const momentumColor = momentum.speed === "fast"
    ? "text-emerald-600 bg-emerald-50 border-emerald-200"
    : momentum.speed === "slow"
    ? "text-amber-600 bg-amber-50 border-amber-200"
    : momentum.speed === "dropping"
    ? "text-red-600 bg-red-50 border-red-200"
    : "text-slate-500 bg-slate-50 border-slate-200";

  return (
    <div id="score-trajectory-panel" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs h-full flex flex-col">
      <h2 className="text-sm font-semibold text-slate-800 tracking-tight flex items-center gap-2 mb-4">
        <TrendingUp className="w-4 h-4 text-emerald-500" />
        Lead Momentum Trajectory
      </h2>

      {/* Cooling lead warning */}
      {cooling && (
        <div className="mb-3 flex items-center gap-2 p-2.5 bg-yellow-50 border border-yellow-200 rounded-lg">
          <AlertTriangle className="w-3.5 h-3.5 text-yellow-600 shrink-0" />
          <p className="text-[10px] font-semibold text-yellow-700">⚠️ Cooling Lead — no activity in 30+ mins. Follow up now before this lead goes cold.</p>
        </div>
      )}

      {/* Score + Momentum card */}
      <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 mb-4">
        <div className="flex items-start justify-between mb-2">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Engagement Score</span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-2xl font-black text-slate-800 tracking-tight">{lead.score}%</span>
              {/* Momentum badge — the key differentiator */}
              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${momentumColor}`}>
                <MomentumIcon className="w-3 h-3" />
                {momentum.label}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className={`text-xs font-bold uppercase px-3 py-1 rounded-lg border shadow-3xs ${getScoreColor(lead.score)}`}>
              {lead.status}
            </span>
            <Sparkline history={lead.scoreHistory} />
          </div>
        </div>

        <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden flex shadow-inner border border-slate-100">
          <div className={`h-full transition-all duration-700 ease-out ${getProgressColor(lead.score)}`} style={{ width: `${lead.score}%` }} />
        </div>

        <div className="mt-3 flex items-start gap-1.5 p-2 bg-white rounded-lg border border-slate-100">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
          <p className="text-[10px] text-slate-500 leading-normal font-medium">
            {momentum.speed === "fast"
              ? "🚀 Rapidly accelerating — high buying intent detected. Reach out immediately."
              : momentum.speed === "slow"
              ? "📈 Gradually warming up — keep the conversation going."
              : momentum.speed === "dropping"
              ? "📉 Score declining — lead may be losing interest. Re-engage with an offer."
              : lead.status === "hot"
              ? "Highly warm lead ready for immediate outreach or demo booking."
              : lead.status === "warming"
              ? "Engaged contact showing active interest. Qualify further."
              : "Newly initiated or low-engagement contact."}
          </p>
        </div>
      </div>

      {/* Audit log */}
      <div className="flex-1 overflow-y-auto pr-1">
        <h3 className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-3">
          Scoring Audit Log ({lead.scoreHistory.length})
        </h3>
        <div className="relative border-l border-slate-150 pl-4 ml-2.5 space-y-4">
          {[...lead.scoreHistory].reverse().map((hist, idx) => {
            const reversedHistory = [...lead.scoreHistory].reverse();
            const prevEntry = reversedHistory[idx + 1];
            const scoreChange = prevEntry ? hist.score - prevEntry.score : 0;
            return (
              <div key={idx} className="relative">
                <div className={`absolute -left-6.5 top-0.5 w-4 h-4 rounded-full border-2 bg-white flex items-center justify-center shadow-3xs ${
                  hist.score >= 75 ? "border-orange-500" : hist.score >= 40 ? "border-amber-400" : "border-blue-400"
                }`}>
                  <div className={`w-1.5 h-1.5 rounded-full ${hist.score >= 75 ? "bg-orange-500" : hist.score >= 40 ? "bg-amber-400" : "bg-blue-400"}`} />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800">{hist.intent}</span>
                    <span className="text-[9px] text-slate-400 font-medium flex items-center gap-1 whitespace-nowrap">
                      <Clock className="w-2.5 h-2.5" />
                      {new Date(hist.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-sm bg-slate-100 text-slate-600 border border-slate-200 uppercase tracking-wide">
                      Score: {hist.score}%
                    </span>
                    {scoreChange !== 0 && (
                      <span className={`text-[9px] font-bold px-1 rounded-sm ${scoreChange > 0 ? "text-emerald-600 bg-emerald-50 border border-emerald-100" : "text-red-600 bg-red-50 border border-red-100"}`}>
                        {scoreChange > 0 ? `+${scoreChange}` : scoreChange} pts
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 leading-normal pl-0.5 italic">"{hist.reason}"</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
