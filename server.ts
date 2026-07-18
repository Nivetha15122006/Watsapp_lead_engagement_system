import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import {
  getLeads,
  getLeadById,
  saveLead,
  deleteLead,
  getSettings,
  updateSettings,
  getPendingReplies,
  removePendingReply,
  Lead,
  Message,
  connectDb
} from "./server/db.js";
import {
  getWhatsAppStatus,
  connectToWhatsApp,
  disconnectWhatsApp,
  sendWhatsAppMessage,
  processIncomingMessage,
  registerEventCallback
} from "./server/whatsapp.js";
import { getImagePresetFallbackDescription, analyzeProductImage, transcribeVoiceNote } from "./server/media.js";
import { llmQueue } from "./server/ai.js";

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 3099;

app.use(express.json({ limit: "50mb" }));

// List of SSE clients
let sseClients: { res: express.Response }[] = [];

// Server-Sent Events Endpoint for live real-time updates
app.get("/api/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const client = { res };
  sseClients.push(client);

  // Send initial data to new listener
  res.write(`data: ${JSON.stringify({ type: "status", data: getWhatsAppStatus() })}\n\n`);

  req.on("close", () => {
    sseClients = sseClients.filter((c) => c.res !== res);
  });
});

// Helper to broadcast events to all connected browsers
function broadcastToSse(type: string, data: any) {
  const payload = JSON.stringify({ type, data });
  sseClients.forEach((client) => {
    try {
      client.res.write(`data: ${payload}\n\n`);
    } catch (e) {
      // Clean up failed client
    }
  });
}

// Register WhatsApp events to broadcast to front-end SSE
registerEventCallback((event) => {
  broadcastToSse(event.type, event.data);
});

// --- API ROUTES ---

// Get current WhatsApp connection status
app.get("/api/status", (req, res) => {
  res.json(getWhatsAppStatus());
});

// Trigger connection (scan QR flow)
app.post("/api/connect", async (req, res) => {
  connectToWhatsApp();
  res.json({ success: true, message: "WhatsApp connection sequence started." });
});

// Trigger disconnect (un-link device)
app.post("/api/disconnect", async (req, res) => {
  await disconnectWhatsApp();
  res.json({ success: true, message: "WhatsApp disconnected and logged out." });
});

// Get all leads
app.get("/api/leads", async (req, res) => {
  let leads = await getLeads();
  const status = getWhatsAppStatus();
  if (status.status === "connected") {
    leads = leads.filter((l) => !l.id.startsWith("fake_user_") && !l.id.startsWith("1555") && !l.phone.startsWith("+1555"));
  }
  // Sort leads: Hot first, then warming, then cold, and sub-sorted by last interaction
  const sorted = [...leads].sort((a, b) => {
    const scoreDiff = b.score - a.score;
    if (scoreDiff !== 0) return scoreDiff;
    return new Date(b.lastInteraction).getTime() - new Date(a.lastInteraction).getTime();
  });
  res.json(sorted);
});

// Get a specific lead
app.get("/api/leads/:id", async (req, res) => {
  const lead = await getLeadById(req.params.id);
  if (!lead) {
    return res.status(404).json({ error: "Lead not found." });
  }
  res.json(lead);
});

// Get pending replies
app.get("/api/pending-replies", async (req, res) => {
  let replies = await getPendingReplies();
  const status = getWhatsAppStatus();
  if (status.status === "connected") {
    replies = replies.filter((r) => !r.leadId.startsWith("fake_user_") && !r.leadId.startsWith("1555"));
  }
  res.json(replies);
});

// Approve a pending reply (send it)
app.post("/api/pending-replies/:id/approve", async (req, res) => {
  const replies = await getPendingReplies();
  const pending = replies.find((p) => p.id === req.params.id);
  if (!pending) return res.status(404).json({ error: "Pending reply not found." });

  const text = req.body.text || pending.draftMessage;
  const lead = await getLeadById(pending.leadId);
  if (lead) {
    const replyMsg: Message = {
      id: `reply_approved_${Date.now()}`,
      fromMe: true,
      text,
      timestamp: new Date().toISOString(),
    };
    lead.messages.push(replyMsg);
    await saveLead(lead);
    broadcastToSse("lead_update", { leadId: lead.id, lead });
    await sendWhatsAppMessage(pending.leadId, text);
  }
  await removePendingReply(pending.id);
  broadcastToSse("pending_reply_removed", { id: pending.id });
  res.json({ success: true });
});

// Reject a pending reply
app.delete("/api/pending-replies/:id", async (req, res) => {
  await removePendingReply(req.params.id);
  broadcastToSse("pending_reply_removed", { id: req.params.id });
  res.json({ success: true });
});

// Delete a lead and all its data
app.delete("/api/leads/:id", async (req, res) => {
  const lead = await getLeadById(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found." });
  await deleteLead(req.params.id);
  broadcastToSse("lead_deleted", { leadId: req.params.id });
  res.json({ success: true });
});

// Update agent assignment
app.post("/api/leads/:id/assign", async (req, res) => {
  const { assignedTo } = req.body;
  const lead = await getLeadById(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found." });
  lead.assignedTo = assignedTo || undefined;
  await saveLead(lead);
  broadcastToSse("lead_update", { leadId: lead.id, lead });
  res.json({ success: true, lead });
});

// Update lead preferred language
app.post("/api/leads/:id/language", async (req, res) => {
  const { preferredLanguage } = req.body;
  const lead = await getLeadById(req.params.id);
  if (!lead) return res.status(404).json({ error: "Lead not found." });
  lead.preferredLanguage = preferredLanguage || "Auto";
  await saveLead(lead);
  broadcastToSse("lead_update", { leadId: lead.id, lead });
  res.json({ success: true, lead });
});

// Toggle auto-reply state for a specific lead
app.post("/api/leads/:id/toggle-reply", async (req, res) => {
  const lead = await getLeadById(req.params.id);
  if (!lead) {
    return res.status(404).json({ error: "Lead not found." });
  }
  lead.autoReplyEnabled = !lead.autoReplyEnabled;
  await saveLead(lead);
  
  broadcastToSse("lead_update", { leadId: lead.id, lead });
  res.json({ success: true, autoReplyEnabled: lead.autoReplyEnabled, lead });
});

// Manually send an outgoing message to a lead
app.post("/api/leads/:id/message", async (req, res) => {
  const { text } = req.body;
  if (!text || !text.trim()) {
    return res.status(400).json({ error: "Message text is required." });
  }

  const lead = await getLeadById(req.params.id);
  if (!lead) {
    return res.status(404).json({ error: "Lead not found." });
  }

  // Save outgoing message to database
  const manualMsg: Message = {
    id: `msg_manual_${Date.now()}`,
    fromMe: true,
    text,
    timestamp: new Date().toISOString()
  };
  lead.messages.push(manualMsg);
  lead.lastInteraction = new Date().toISOString();
  await saveLead(lead);

  broadcastToSse("lead_update", { leadId: lead.id, lead });

  // Try to send via real WhatsApp if connected
  const sentReal = await sendWhatsAppMessage(lead.id, text);
  
  res.json({
    success: true,
    sentReal,
    message: manualMsg
  });
});

// Real-time WhatsApp webhook route
app.post("/api/whatsapp/webhook", (req, res) => {
  const timestampReceived = new Date().toISOString();
  const { sender, message } = req.body;
  if (!sender || !message) {
    return res.status(400).json({ error: "sender and message are required." });
  }

  // Respond 200 OK immediately
  res.status(200).json({ success: true });

  const jid = sender.includes("@") ? sender : `${sender.replace(/[^0-9a-zA-Z_]/g, "")}@s.whatsapp.net`;
  let name = sender;
  if (sender.startsWith("fake_user_")) {
    name = `Sample Lead ${sender.replace("fake_user_", "")}`;
  }

  // Process asynchronously
  processIncomingMessage(jid, name, message, {
    timestampReceived
  }).catch((err) => {
    console.error("[Webhook Process Error]:", err);
  });
});

// Simulate an incoming WhatsApp message (for instant testing & live zero-dependency demo)
app.post("/api/leads/simulate", async (req, res) => {
  const { phone, senderName, text, mediaSource, mediaAnalysisFailed, imagePresetId, mediaData, mediaMimeType } = req.body;
  if (!phone) {
    return res.status(400).json({ error: "Phone number is required." });
  }

  // Convert raw phone (e.g., 919876543210 or 15551234) into WhatsApp JID
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const jid = `${cleanPhone}@s.whatsapp.net`;
  const name = senderName || `Tester (${cleanPhone})`;

  let resolvedText = text || "";
  let finalMediaSource = mediaSource || "text";
  let finalMediaAnalysisFailed = !!mediaAnalysisFailed;

  try {
    if (mediaData && mediaMimeType) {
      const buffer = Buffer.from(mediaData, "base64");
      if (finalMediaSource === "image") {
        const imageResult = await analyzeProductImage(buffer, mediaMimeType);
        if (imageResult.success) {
          resolvedText = imageResult.text;
          if (text) {
            resolvedText = `${resolvedText} (Caption: "${text}")`;
          }
        } else {
          finalMediaAnalysisFailed = true;
          resolvedText = text || "[Uploaded image - could not analyze]";
        }
      } else if (finalMediaSource === "voice") {
        const voiceResult = await transcribeVoiceNote(buffer, mediaMimeType);
        if (voiceResult.success) {
          resolvedText = voiceResult.text;
        } else {
          finalMediaAnalysisFailed = true;
          resolvedText = text || "[Voice note - could not transcribe]";
        }
      }
    } else if (finalMediaSource === "image" && imagePresetId) {
      const presetDesc = getImagePresetFallbackDescription(imagePresetId);
      resolvedText = presetDesc ? `${presetDesc}${text ? ` (Caption: "${text}")` : ""}` : (text || "");
    }

    const updatedLead = await processIncomingMessage(jid, name, resolvedText, {
      mediaSource: finalMediaSource,
      mediaAnalysisFailed: finalMediaAnalysisFailed,
      imageCaption: finalMediaSource === "image" ? (text || undefined) : undefined
    });

    res.json({
      success: true,
      lead: updatedLead
    });
  } catch (err) {
    console.error("[Simulator] Custom media processing failed:", err);
    res.status(500).json({ error: "Internal error processing custom media." });
  }
});

// Free-form AI chat endpoint (ChatGPT-style)
app.post("/api/chat", async (req, res) => {
  const { message, history } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: "Message is required." });
  }
  const settings = await getSettings();
  const groqKey = process.env.GROQ_API_KEY;
  const faqsText = settings.faqs.map((f: any) => `Q: ${f.question}\nA: ${f.answer}`).join("\n\n");
  const systemPrompt = `You are a helpful AI career counselor for ${settings.companyName}, a company in ${settings.industry}. Business objective: ${settings.objective}.\n\nFAQs:\n${faqsText}\n\nAnswer questions helpfully and concisely. If asked about pricing, products, or services, use the FAQs above.`;

  if (!groqKey) {
    // Fallback: simple keyword reply
    const t = message.toLowerCase();
    let reply = `I'm the AI assistant for ${settings.companyName}. `;
    if (t.includes("price") || t.includes("cost") || t.includes("how much")) {
      const faq = settings.faqs.find((f: any) => f.answer.toLowerCase().includes("price") || f.answer.toLowerCase().includes("$") || f.answer.toLowerCase().includes("₹"));
      reply += faq ? faq.answer : "Please contact us for pricing details.";
    } else if (t.includes("book") || t.includes("demo") || t.includes("schedule")) {
      const faq = settings.faqs.find((f: any) => f.answer.toLowerCase().includes("tasting") || f.answer.toLowerCase().includes("book"));
      reply += faq ? faq.answer : "We'd love to schedule a demo! Please share your availability.";
    } else if (t.includes("dairy") || t.includes("oat") || t.includes("almond") || t.includes("milk")) {
      const faq = settings.faqs.find((f: any) => f.answer.toLowerCase().includes("dairy") || f.answer.toLowerCase().includes("oat"));
      reply += faq ? faq.answer : "Yes, we offer dairy-free options.";
    } else {
      reply += `We specialize in ${settings.industry}. How can I help you today?`;
    }
    return res.json({ reply });
  }

  try {
    const replyText = await llmQueue.add(async () => {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${groqKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: systemPrompt },
            ...(history || []).map((m: any) => ({
              role: m.role === "user" ? "user" : "assistant",
              content: m.text
            })),
            { role: "user", content: message }
          ]
        })
      });
      if (!response.ok) {
        throw new Error(`Groq API error: ${response.statusText}`);
      }
      const resData = await response.json() as any;
      return resData.choices?.[0]?.message?.content || "Sorry, I could not generate a response.";
    });
    res.json({ reply: replyText });
  } catch (err) {
    console.error("Chat API error:", err);
    res.status(500).json({ error: "AI service unavailable.", reply: `I'm the assistant for ${settings.companyName}. How can I help?` });
  }
});

// Get business profile and FAQs
app.get("/api/settings", async (req, res) => {
  res.json(await getSettings());
});

// Update business profile and FAQs
app.post("/api/settings", async (req, res) => {
  const { companyName, industry, objective, faqs } = req.body;
  if (!companyName || !industry || !objective) {
    return res.status(400).json({ error: "Company name, industry, and objective are required." });
  }

  await updateSettings({
    companyName,
    industry,
    objective,
    faqs: faqs || [],
    autoSendEnabled: req.body.autoSendEnabled !== undefined ? req.body.autoSendEnabled : true,
    avgOrderValue: req.body.avgOrderValue ? Number(req.body.avgOrderValue) : 9999,
  });

  res.json({ success: true, message: "Settings updated successfully." });
});

// --- VITE INTERACTION LAYER ---

async function start() {
  try {
    await connectDb();
  } catch (err) {
    console.error("Failed to connect to MongoDB:", err);
  }

  // Auto-connect WhatsApp on startup if credentials exist
  const AUTH_PATH = path.join(process.cwd(), "data", "auth_info_baileys");
  if (fs.existsSync(AUTH_PATH)) {
    console.log("[Server] Found existing WhatsApp session credentials. Auto-connecting...");
    connectToWhatsApp();
  }

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        watch: { ignored: ["**/data/**"] }
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Core Service active and listening on port ${PORT}`);
  });
}

start();
