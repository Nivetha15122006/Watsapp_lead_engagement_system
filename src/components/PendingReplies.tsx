import React, { useState } from "react";
import { PendingReply } from "../types";
import { Clock, CheckCircle2, XCircle, Edit3, Send, RefreshCw } from "lucide-react";
import { UILanguage, getTranslation } from "../i18n";

interface PendingRepliesProps {
  replies: PendingReply[];
  onApprove: (id: string, text: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
  uiLanguage: UILanguage;
}

export default function PendingReplies({ replies, onApprove, onReject, uiLanguage }: PendingRepliesProps) {
  const t = (key: any) => getTranslation(key, uiLanguage);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleApprove = async (reply: PendingReply) => {
    setLoadingId(reply.id);
    try {
      await onApprove(reply.id, editingId === reply.id ? editText : reply.draftMessage);
      setEditingId(null);
    } finally {
      setLoadingId(null);
    }
  };

  const handleReject = async (id: string) => {
    setLoadingId(id);
    try {
      await onReject(id);
    } finally {
      setLoadingId(null);
    }
  };

  const startEdit = (reply: PendingReply) => {
    setEditingId(reply.id);
    setEditText(reply.draftMessage);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs h-full overflow-y-auto flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 text-amber-500" />
        <h2 className="text-sm font-semibold text-slate-800 tracking-tight">{t("pendingApprovals")}</h2>
        {replies.length > 0 && (
          <span className="ml-auto text-[10px] font-black bg-amber-100 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">
            {replies.length} {uiLanguage === "English" ? "waiting" : uiLanguage === "Tamil" ? "காத்திருக்கிறது" : "प्रतीक्षा में"}
          </span>
        )}
      </div>

      {replies.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
          <CheckCircle2 className="w-8 h-8 text-slate-200 mb-2" />
          <p className="text-xs font-semibold text-slate-400">
            {uiLanguage === "English" ? "All clear!" : uiLanguage === "Tamil" ? "எல்லாம் தெளிவாக உள்ளது!" : "सब साफ़ है!"}
          </p>
          <p className="text-[10px] text-slate-300 mt-1">
            {uiLanguage === "English" ? "No replies waiting for approval." : uiLanguage === "Tamil" ? "அங்கீகாரத்திற்காக எந்த பதிலும் காத்திருக்கவில்லை." : "अनुमोदन की प्रतीक्षा में कोई प्रतिक्रिया नहीं है।"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {replies.map((reply) => (
            <div key={reply.id} className="border border-amber-200 bg-amber-50/50 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{reply.leadName}</span>
                <span className="text-[9px] text-slate-400 font-medium">
                  {new Date(reply.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>

              {editingId === reply.id ? (
                <textarea
                  rows={3}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="w-full text-xs p-2.5 border border-amber-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-amber-400 leading-relaxed resize-none"
                />
              ) : (
                <p className="text-[11px] text-slate-600 leading-relaxed bg-white border border-slate-100 rounded-lg p-2.5">
                  {reply.draftMessage}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleApprove(reply)}
                  disabled={loadingId === reply.id}
                  className="flex-1 flex items-center justify-center gap-1.5 text-[11px] font-bold py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loadingId === reply.id ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  {editingId === reply.id
                    ? (uiLanguage === "English" ? "Send Edited" : uiLanguage === "Tamil" ? "திருத்தப்பட்டதை அனுப்பு" : "संपादित भेजें")
                    : (uiLanguage === "English" ? "Approve & Send" : uiLanguage === "Tamil" ? "அங்கீகரித்து அனுப்பு" : "स्वीकार करें और भेजें")}
                </button>

                {editingId !== reply.id ? (
                  <button
                    onClick={() => startEdit(reply)}
                    className="flex items-center gap-1 text-[11px] font-bold py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    {uiLanguage === "English" ? "Edit" : uiLanguage === "Tamil" ? "திருத்து" : "संपादित करें"}
                  </button>
                ) : (
                  <button
                    onClick={() => setEditingId(null)}
                    className="flex items-center gap-1 text-[11px] font-bold py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                  >
                    {uiLanguage === "English" ? "Cancel" : uiLanguage === "Tamil" ? "ரத்துசெய்" : "ரद्द करें"}
                  </button>
                )}

                <button
                  onClick={() => handleReject(reply.id)}
                  disabled={loadingId === reply.id}
                  className="flex items-center gap-1 text-[11px] font-bold py-1.5 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="w-3 h-3" />
                  {uiLanguage === "English" ? "Reject" : uiLanguage === "Tamil" ? "நிராகரி" : "अस्वीकार करें"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
