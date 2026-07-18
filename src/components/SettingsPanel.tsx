import React, { useState } from "react";
import { BusinessSettings } from "../types";
import { Settings, Save, HelpCircle, Plus, Trash2, RefreshCw, CheckCircle2 } from "lucide-react";

interface SettingsPanelProps {
  settings: BusinessSettings;
  onSaveSettings: (settings: BusinessSettings) => Promise<void>;
  saving: boolean;
}

export default function SettingsPanel({
  settings,
  onSaveSettings,
  saving,
}: SettingsPanelProps) {
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [industry, setIndustry] = useState(settings.industry);
  const [objective, setObjective] = useState(settings.objective);
  const [faqs, setFaqs] = useState(settings.faqs);
  const [autoSendEnabled, setAutoSendEnabled] = useState(settings.autoSendEnabled ?? true);
  const [avgOrderValue, setAvgOrderValue] = useState(settings.avgOrderValue ?? 2500);
  const [saved, setSaved] = useState(false);

  const handleAddFaq = () => {
    setFaqs([...faqs, { question: "", answer: "" }]);
  };

  const handleRemoveFaq = (index: number) => {
    setFaqs(faqs.filter((_, idx) => idx !== index));
  };

  const handleFaqChange = (index: number, field: "question" | "answer", value: string) => {
    const updated = [...faqs];
    updated[index][field] = value;
    setFaqs(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    try {
      await onSaveSettings({
        companyName,
        industry,
        objective,
        faqs: faqs.filter((f) => f.question.trim() && f.answer.trim()),
        autoSendEnabled,
        avgOrderValue,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div id="settings-panel-card" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs h-full overflow-y-auto">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
        <h2 className="text-sm font-semibold text-slate-800 tracking-tight flex items-center gap-2">
          <Settings className="w-4 h-4 text-emerald-500" />
          Business Profile & AI Knowledge
        </h2>
        {saved && (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 animate-fade-in">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Saved!
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Company profile */}
        {/* Approval mode + Avg order value */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">Auto-Send Replies</p>
              <p className="text-[9px] text-slate-400 mt-0.5">Off = queue for approval first</p>
            </div>
            <button
              type="button"
              onClick={() => setAutoSendEnabled((v) => !v)}
              className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${autoSendEnabled ? "bg-emerald-500" : "bg-slate-300"}`}
            >
              <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${autoSendEnabled ? "translate-x-5" : "translate-x-0.5"}`} />
            </button>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Avg Order Value (₹)</label>
            <input
              type="number"
              value={avgOrderValue}
              onChange={(e) => setAvgOrderValue(Number(e.target.value))}
              className="w-full text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Company Name
            </label>
            <input
              id="settings-company-name"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Nexera"
              required
              className="w-full text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Industry Vertical
            </label>
            <input
              id="settings-industry"
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. Online Computer Science Education"
              required
              className="w-full text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
            Qualifying AI Conversational Objective
          </label>
          <textarea
            id="settings-objective"
            rows={2}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            placeholder="What should the AI guide the lead to do? (e.g., Guide students on CS online courses, answer queries about fees/duration/syllabus, and schedule consultation calls)"
            required
            className="w-full text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:bg-white leading-relaxed resize-none"
          />
        </div>

        {/* FAQs */}
        <div className="pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
              Frequently Asked Questions (FAQs)
            </h3>
            <button
              id="btn-add-faq"
              type="button"
              onClick={handleAddFaq}
              className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded-md border border-emerald-100 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3 h-3" />
              Add Rule
            </button>
          </div>

          <p className="text-[10px] text-slate-400 leading-normal mb-3">
            Define explicit Q&A templates. When a customer asks a question matching these, Gemini will pull exact facts to answer, preserving brand safety.
          </p>

          <div className="space-y-3 max-h-[190px] overflow-y-auto pr-1">
            {faqs.map((faq, idx) => (
              <div
                key={idx}
                className="p-3 bg-slate-50 border border-slate-150 rounded-lg relative space-y-2 group"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                    #{idx + 1}
                  </span>
                  <input
                    id={`faq-q-${idx}`}
                    type="text"
                    value={faq.question}
                    onChange={(e) => handleFaqChange(idx, "question", e.target.value)}
                    placeholder="Frequently Asked Question"
                    className="flex-1 text-[11px] font-semibold px-2 py-1 border border-slate-200 bg-white rounded-md focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
                  />
                  <button
                    id={`btn-remove-faq-${idx}`}
                    type="button"
                    onClick={() => handleRemoveFaq(idx)}
                    className="text-slate-400 hover:text-red-500 p-1 hover:bg-red-50 rounded transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  id={`faq-a-${idx}`}
                  rows={2}
                  value={faq.answer}
                  onChange={(e) => handleFaqChange(idx, "answer", e.target.value)}
                  placeholder="AI Answer Fact (keep it concise)"
                  className="w-full text-[11px] p-2 border border-slate-200 bg-white rounded-md focus:outline-hidden focus:ring-1 focus:ring-emerald-500 leading-relaxed resize-none"
                />
              </div>
            ))}
            {faqs.length === 0 && (
              <div className="text-center py-6 border-2 border-dashed border-slate-250 rounded-lg">
                <p className="text-[10px] font-medium text-slate-400">No custom FAQs defined.</p>
                <button
                  type="button"
                  onClick={handleAddFaq}
                  className="text-[10px] font-bold text-emerald-600 hover:underline mt-1 cursor-pointer"
                >
                  Create your first Q&A rule
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Submit */}
        <button
          id="btn-save-settings"
          type="submit"
          disabled={saving}
          className="w-full bg-slate-800 hover:bg-slate-900 disabled:bg-slate-700 text-white text-xs font-bold py-2.5 px-4 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-3xs"
        >
          {saving ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              Save AI Instructions
            </>
          )}
        </button>
      </form>
    </div>
  );
}
