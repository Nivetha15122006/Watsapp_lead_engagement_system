import React, { useState, useRef, useEffect } from "react";
import { Send, RefreshCw, Bot, User, Plus, Trash2, Sparkles } from "lucide-react";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}

interface ChatSessionProps {
  companyName: string;
}

export default function ChatSession({ companyName }: ChatSessionProps) {
  const [sessions, setSessions] = useState<{ id: string; title: string; messages: ChatMessage[] }[]>([
    { id: "1", title: "New Chat", messages: [] },
  ]);
  const [activeSessionId, setActiveSessionId] = useState("1");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeSession = sessions.find((s) => s.id === activeSessionId)!;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = { role: "user", text: input.trim(), timestamp: new Date().toISOString() };
    const updatedMessages = [...activeSession.messages, userMsg];

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? { ...s, title: s.messages.length === 0 ? input.trim().slice(0, 30) : s.title, messages: updatedMessages }
          : s
      )
    );
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.text,
          history: updatedMessages.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      const assistantMsg: ChatMessage = {
        role: "assistant",
        text: data.reply || "Sorry, I couldn't generate a response.",
        timestamp: new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, messages: [...updatedMessages, assistantMsg] } : s
        )
      );
    } catch {
      const errMsg: ChatMessage = {
        role: "assistant",
        text: "Connection error. Please try again.",
        timestamp: new Date().toISOString(),
      };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, messages: [...updatedMessages, errMsg] } : s
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleNewChat = () => {
    const id = Date.now().toString();
    setSessions((prev) => [...prev, { id, title: "New Chat", messages: [] }]);
    setActiveSessionId(id);
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const remaining = sessions.filter((s) => s.id !== id);
    if (remaining.length === 0) {
      const newId = Date.now().toString();
      setSessions([{ id: newId, title: "New Chat", messages: [] }]);
      setActiveSessionId(newId);
    } else {
      setSessions(remaining);
      if (activeSessionId === id) setActiveSessionId(remaining[remaining.length - 1].id);
    }
  };

  return (
    <div className="flex h-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
      {/* Sidebar — session list */}
      <div className="w-44 shrink-0 bg-slate-900 flex flex-col">
        <div className="p-3 border-b border-slate-700">
          <div className="flex items-center gap-1.5 mb-3">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[11px] font-black text-white tracking-tight">AI Chat</span>
          </div>
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            New Chat
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {[...sessions].reverse().map((s) => (
            <div
              key={s.id}
              onClick={() => setActiveSessionId(s.id)}
              className={`group flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-all ${
                s.id === activeSessionId ? "bg-slate-700 text-white" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              <span className="text-[10px] font-medium truncate flex-1">{s.title}</span>
              <button
                onClick={(e) => handleDeleteSession(s.id, e)}
                className="opacity-0 group-hover:opacity-100 ml-1 text-slate-500 hover:text-red-400 transition-all cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <div className="p-3 border-t border-slate-700">
          <p className="text-[9px] text-slate-500 leading-relaxed">Powered by {companyName} AI</p>
        </div>
      </div>

      {/* Main chat area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2">
          <Bot className="w-4 h-4 text-emerald-500" />
          <span className="text-xs font-bold text-slate-800">{companyName} AI Assistant</span>
          <span className="ml-auto text-[9px] font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">Online</span>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/30">
          {activeSession.messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center py-12 gap-3">
              <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-emerald-400 to-teal-500 flex items-center justify-center shadow-md">
                <Bot className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-700">How can I help you?</p>
                <p className="text-xs text-slate-400 mt-1">Ask me anything about {companyName}</p>
              </div>
              <div className="grid grid-cols-1 gap-2 mt-2 w-full max-w-xs">
                {["What are your pricing plans?", "Do you have dairy-free options?", "How do I book a demo?"].map((q) => (
                  <button
                    key={q}
                    onClick={() => setInput(q)}
                    className="text-[11px] text-slate-600 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50 px-3 py-2 rounded-lg text-left transition-all cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeSession.messages.map((msg, idx) => (
            <div key={idx} className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${msg.role === "user" ? "bg-slate-800" : "bg-gradient-to-tr from-emerald-400 to-teal-500"}`}>
                {msg.role === "user" ? <User className="w-3.5 h-3.5 text-white" /> : <Bot className="w-3.5 h-3.5 text-white" />}
              </div>
              <div className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                msg.role === "user"
                  ? "bg-slate-800 text-white rounded-tr-none"
                  : "bg-white border border-slate-100 text-slate-800 rounded-tl-none shadow-xs"
              }`}>
                <p className="whitespace-pre-wrap">{msg.text}</p>
                <p className={`text-[9px] mt-1 ${msg.role === "user" ? "text-slate-400" : "text-slate-400"}`}>
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-2.5">
              <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-emerald-400 to-teal-500 flex items-center justify-center shrink-0">
                <Bot className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="bg-white border border-slate-100 rounded-2xl rounded-tl-none px-4 py-3 shadow-xs">
                <div className="flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form onSubmit={handleSend} className="p-3 border-t border-slate-100 bg-white flex gap-2 items-end">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(e as any); } }}
            placeholder={`Message ${companyName} AI...`}
            disabled={loading}
            className="flex-1 text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-none leading-relaxed"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white p-2.5 rounded-xl transition-all cursor-pointer shrink-0"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
