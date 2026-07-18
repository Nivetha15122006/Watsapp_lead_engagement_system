import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
  getContentType,
  extractMessageContent,
} from "@whiskeysockets/baileys";
import pino from "pino";
import qrcode from "qrcode";
import fs from "fs";
import path from "path";
import { getSettings, getLeadById, saveLead, Lead, Message, addPendingReply, PendingReply, getLeads } from "./db.js";
import { analyzeMessageAndGenerateReply } from "./ai.js";
import { transcribeVoiceNote, analyzeProductImage, VOICE_FAIL_TEXT, IMAGE_FAIL_TEXT } from "./media.js";

export interface ProcessMessageOptions {
  mediaSource?: "text" | "voice" | "image";
  mediaAnalysisFailed?: boolean;
  imageCaption?: string;
  timestampReceived?: string;
  timestampLlmStarted?: string;
}

// Silence Pino logger for clean container output
const logger = pino({ level: "silent" });

let sock: any = null;
let currentQr: string | null = null;
let connectionStatus: "connecting" | "qr" | "connected" | "disconnected" = "disconnected";
let onEventCallback: ((event: any) => void) | null = null;

const AUTH_PATH = path.join(process.cwd(), "data", "auth_info_baileys");

export function getWhatsAppStatus() {
  return {
    status: connectionStatus,
    qr: currentQr,
  };
}

export function registerEventCallback(callback: (event: any) => void) {
  onEventCallback = callback;
}

function broadcastEvent(type: string, data: any) {
  if (onEventCallback) {
    onEventCallback({ type, data });
  }
}

export async function connectToWhatsApp() {
  if (sock) {
    console.log("WhatsApp socket already exists, skipping reconnection.");
    return;
  }

  connectionStatus = "connecting";
  currentQr = null;
  broadcastEvent("status", { status: connectionStatus, qr: currentQr });

  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_PATH);

    sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger: logger,
      browser: ["AI Studio Lead Manager", "Chrome", "1.0.0"],
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update: any) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        connectionStatus = "qr";
        try {
          currentQr = await qrcode.toDataURL(qr);
          broadcastEvent("status", { status: connectionStatus, qr: currentQr });
        } catch (err) {
          console.error("Failed to generate QR Data URL:", err);
        }
      }

      if (connection === "close") {
        const shouldReconnect = (lastDisconnect?.error as any)?.output?.statusCode !== DisconnectReason.loggedOut;
        console.log(`Connection closed. Reason: ${lastDisconnect?.error}. Reconnecting: ${shouldReconnect}`);
        
        sock = null;
        currentQr = null;
        
        if (shouldReconnect) {
          connectionStatus = "connecting";
          broadcastEvent("status", { status: connectionStatus, qr: null });
          setTimeout(connectToWhatsApp, 5000);
        } else {
          connectionStatus = "disconnected";
          broadcastEvent("status", { status: connectionStatus, qr: null });
          cleanupSessionFiles();
        }
      } else if (connection === "open") {
        console.log("WhatsApp connection successfully opened!");
        connectionStatus = "connected";
        currentQr = null;
        broadcastEvent("status", { status: connectionStatus, qr: null });
      }
    });

    // Handle incoming messages
    sock.ev.on("messages.upsert", async (m: any) => {
      const msg = m.messages[0];
      if (!msg.message) return; // Not a standard message

      const fromJid = msg.key.remoteJid;
      if (!fromJid || !fromJid.endsWith("@s.whatsapp.net")) return; // Only individual chats, ignore groups/statuses

      const senderName = msg.pushName || "WhatsApp User";
      
      const messageContent = extractMessageContent(msg.message);
      if (!messageContent) return;

      const messageType = getContentType(messageContent);
      let messageText = "";
      let mediaSource: "text" | "voice" | "image" = "text";
      let mediaAnalysisFailed = false;
      let imageCaption = "";

      if (messageType === "conversation" || messageType === "extendedTextMessage") {
        messageText = messageContent.conversation || messageContent.extendedTextMessage?.text || "";
      } else if (messageType === "audioMessage") {
        mediaSource = "voice";
        try {
          console.log("[WhatsApp] Downloading voice note...");
          const buffer = await downloadMediaMessage(msg, "buffer", {});
          const mimeType = messageContent.audioMessage?.mimetype || "audio/ogg";
          const transcription = await transcribeVoiceNote(buffer, mimeType);
          if (transcription.success) {
            messageText = transcription.text;
          } else {
            messageText = transcription.text;
            mediaAnalysisFailed = true;
          }
        } catch (err) {
          console.error("[WhatsApp] Voice note transcription failed:", err);
          messageText = VOICE_FAIL_TEXT;
          mediaAnalysisFailed = true;
        }
      } else if (messageType === "imageMessage") {
        mediaSource = "image";
        imageCaption = messageContent.imageMessage?.caption || "";
        try {
          console.log("[WhatsApp] Downloading product image...");
          const buffer = await downloadMediaMessage(msg, "buffer", {});
          const mimeType = messageContent.imageMessage?.mimetype || "image/jpeg";
          const analysis = await analyzeProductImage(buffer, mimeType, imageCaption);
          if (analysis.success) {
            messageText = analysis.text;
          } else {
            messageText = analysis.text;
            mediaAnalysisFailed = true;
          }
        } catch (err) {
          console.error("[WhatsApp] Product image analysis failed:", err);
          messageText = IMAGE_FAIL_TEXT;
          mediaAnalysisFailed = true;
        }
      } else {
        // Fallback for other message types that might contain text
        messageText = messageContent.conversation || "";
      }

      if (!messageText.trim()) return;

      if (msg.key.fromMe) {
        // Record outgoing messages sent manually from the owner's phone app directly
        console.log(`[WhatsApp] Outgoing message sent from linked phone to ${fromJid}: ${messageText}`);
        const lead = await getLeadById(fromJid);
        if (lead) {
          const outgoingMsg: Message = {
            id: msg.key.id || `reply_phone_${Date.now()}`,
            fromMe: true,
            text: messageText,
            timestamp: new Date().toISOString()
          };
          lead.messages.push(outgoingMsg);
          lead.lastInteraction = new Date().toISOString();
          await saveLead(lead);
          broadcastEvent("lead_update", { leadId: lead.id, lead });
        }
        return;
      }

      console.log(`[WhatsApp] Received message from ${senderName} (${fromJid}) [Type: ${mediaSource}]: ${messageText}`);
      
      // Ingest the real message into our pipeline
      await processIncomingMessage(fromJid, senderName, messageText, {
        mediaSource,
        mediaAnalysisFailed,
        imageCaption: mediaSource === "image" ? imageCaption : undefined
      });
    });

  } catch (error) {
    console.error("Error initializing Baileys connection:", error);
    connectionStatus = "disconnected";
    sock = null;
    broadcastEvent("status", { status: connectionStatus, qr: null });
  }
}

export async function disconnectWhatsApp() {
  connectionStatus = "disconnected";
  currentQr = null;
  if (sock) {
    try {
      await sock.logout();
    } catch (e) {
      console.warn("Baileys logout threw an error, forcing local cleanup:", e);
    }
    sock = null;
  }
  cleanupSessionFiles();
  broadcastEvent("status", { status: connectionStatus, qr: null });
}

function cleanupSessionFiles() {
  if (fs.existsSync(AUTH_PATH)) {
    try {
      fs.rmSync(AUTH_PATH, { recursive: true, force: true });
      console.log("WhatsApp credentials directory deleted successfully.");
    } catch (err) {
      console.error("Error deleting credentials directory:", err);
    }
  }
}

export async function sendWhatsAppMessage(jid: string, text: string) {
  if (connectionStatus !== "connected" || !sock) {
    console.warn(`Cannot send message. WhatsApp is not connected. Message targeted for ${jid}: ${text}`);
    return false;
  }
  try {
    await sock.sendMessage(jid, { text });
    return true;
  } catch (err) {
    console.error(`Failed to send WhatsApp message to ${jid}:`, err);
    return false;
  }
}

/**
 * Core ingestion, scoring, and response pipeline for both real and simulated messages
 */
export async function processIncomingMessage(
  fromJid: string,
  senderName: string,
  text: string,
  options?: ProcessMessageOptions
): Promise<Lead> {
  const settings = await getSettings();
  let lead = await getLeadById(fromJid);

  const phoneFormatted = fromJid.split("@")[0];

  const isNewLead = !lead;
  // If lead doesn't exist, create it
  if (!lead) {
    lead = {
      id: fromJid,
      name: senderName,
      phone: `+${phoneFormatted}`,
      score: 30,
      status: "cold",
      scoreHistory: [
        {
          timestamp: new Date().toISOString(),
          score: 30,
          reason: "System initialization.",
          intent: "New Contact",
          sentiment: "Neutral"
        }
      ],
      messages: [],
      autoReplyEnabled: true,
      lastInteraction: new Date().toISOString()
    };
  }

  // Add the incoming message
  const incomingMsg: Message = {
    id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    fromMe: false,
    text,
    timestamp: new Date().toISOString(),
    mediaSource: options?.mediaSource || "text",
    mediaAnalysisFailed: options?.mediaAnalysisFailed
  };
  lead.messages.push(incomingMsg);

  // Run AI analysis
  const aiResult = await analyzeMessageAndGenerateReply(lead, text, settings, options);

  // Attach metadata to the message
  incomingMsg.intent = aiResult.intent;
  incomingMsg.sentiment = aiResult.sentiment;
  incomingMsg.scoreImpact = aiResult.scoreImpact;

  // Complaint routing: negative sentiment + high urgency → flag for human attention
  const needsAttention = aiResult.sentiment === "Negative" && aiResult.urgency === "High";
  if (needsAttention) {
    lead.needsHumanAttention = true;
  }

  // Payment takeover routing: if the customer intent is a payment inquiry, flag for human takeover
  if (aiResult.intent === "Payment Inquiry") {
    lead.needsHumanAttention = true;
    lead.autoReplyEnabled = false; // Turn AI Off so owner/agent can carry out payment manually
  }

  // Apply trajectory scoring
  const oldScore = lead.score;
  const newScore = Math.max(0, Math.min(100, oldScore + aiResult.scoreImpact));
  lead.score = newScore;
  lead.lastInteraction = new Date().toISOString();

  // Determine warmth category
  if (newScore < 40) {
    lead.status = "cold";
  } else if (newScore < 75) {
    lead.status = "warming";
  } else {
    lead.status = "hot";
    lead.needsHumanAttention = true;
    lead.autoReplyEnabled = false;
  }

  // Log score history if it changed or this is first analysis
  if (aiResult.scoreImpact !== 0 || lead.scoreHistory.length === 1) {
    lead.scoreHistory.push({
      timestamp: new Date().toISOString(),
      score: newScore,
      reason: aiResult.reason,
      intent: aiResult.intent,
      sentiment: aiResult.sentiment
    });
  }

  // Save changes to database
  await saveLead(lead);

  // Broadcast lead list update via SSE
  broadcastEvent("lead_update", { leadId: lead.id, lead });

  // Auto-Assignment logic for HOT/Takeover leads
  if ((lead.status === "hot" || lead.needsHumanAttention) && (!lead.assignedTo || lead.assignedTo === "Unassigned")) {
    const leadId = lead.id;
    setTimeout(async () => {
      try {
        const freshLead = await getLeadById(leadId);
        if (freshLead && (freshLead.status === "hot" || freshLead.needsHumanAttention) && (!freshLead.assignedTo || freshLead.assignedTo === "Unassigned")) {
          const allLeads = await getLeads();
          const staffList = ["Priya", "Ravi", "Meena", "Karthik"];
          const loadCounts: Record<string, number> = {};
          for (const staff of staffList) {
            loadCounts[staff] = 0;
          }
          for (const l of allLeads) {
            if (l.assignedTo && staffList.includes(l.assignedTo)) {
              loadCounts[l.assignedTo]++;
            }
          }
          
          let minStaff = staffList[0];
          let minLoad = loadCounts[minStaff];
          for (const staff of staffList) {
            if (loadCounts[staff] < minLoad) {
              minLoad = loadCounts[staff];
              minStaff = staff;
            }
          }

          freshLead.assignedTo = minStaff;
          await saveLead(freshLead);
          console.log(`[Auto-Assignment] Hot lead ${freshLead.name} (${freshLead.id}) automatically assigned to ${minStaff} (Load: ${minLoad}) after 5s.`);
          broadcastEvent("lead_update", { leadId: freshLead.id, lead: freshLead });
        }
      } catch (err) {
        console.error("Auto-assignment failed:", err);
      }
    }, 5000);
  }

  // Handle Auto-Reply if enabled and not opted out
  const customerOptedOut = aiResult.intent.toLowerCase().includes("opt-out") || aiResult.intent.toLowerCase().includes("unsubscribe");
  if (customerOptedOut) {
    lead.autoReplyEnabled = false;
    await saveLead(lead);
    broadcastEvent("lead_update", { leadId: lead.id, lead });
  }

  if (lead.autoReplyEnabled) {
    setTimeout(async () => {
      const freshLead = await getLeadById(fromJid);
      if (!freshLead || !freshLead.autoReplyEnabled) return;

      const dpdpPrefix = isNewLead
        ? `[Automated Assistant] This is an AI-powered assistant for ${settings.companyName}. Reply STOP anytime to opt out.\n\n`
        : "";
      const replyText = dpdpPrefix + aiResult.suggestedReply;

      // Approval mode: queue instead of sending
      if (!settings.autoSendEnabled) {
        const pending: PendingReply = {
          id: `pending_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          leadId: fromJid,
          leadName: freshLead.name,
          draftMessage: replyText,
          createdAt: new Date().toISOString(),
        };
        await addPendingReply(pending);
        broadcastEvent("pending_reply", { pending });
        console.log(`[Approval Mode] Reply queued for ${fromJid}`);

        if (options?.timestampReceived) {
          const replySent = new Date().toISOString();
          console.log(`[Latency Log] Received: ${options.timestampReceived} | LLM Started: ${options.timestampLlmStarted || ""} | Reply Sent: ${replySent} | Sender: ${fromJid}`);
        }
        return;
      }

      // Add reply to database
      const replyMsg: Message = {
        id: `reply_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        fromMe: true,
        text: replyText,
        timestamp: new Date().toISOString()
      };
      freshLead.messages.push(replyMsg);
      await saveLead(freshLead);

      // Broadcast lead update with reply
      broadcastEvent("lead_update", { leadId: freshLead.id, lead: freshLead });

      // Send the real WhatsApp message if connected
      const sentReal = await sendWhatsAppMessage(fromJid, replyText);
      
      if (options?.timestampReceived) {
        const replySent = new Date().toISOString();
        console.log(`[Latency Log] Received: ${options.timestampReceived} | LLM Started: ${options.timestampLlmStarted || ""} | Reply Sent: ${replySent} | Sender: ${fromJid}`);
      }

      if (sentReal) {
        console.log(`[WhatsApp] Sent real auto-reply to ${fromJid}: ${replyText}`);
      } else {
        console.log(`[Simulator] Auto-reply computed and saved to thread for ${fromJid}: ${replyText}`);
      }
    }, 1500);
  } else {
    if (options?.timestampReceived) {
      const replySent = new Date().toISOString();
      console.log(`[Latency Log] Received: ${options.timestampReceived} | LLM Started: ${options.timestampLlmStarted || ""} | Reply Sent: ${replySent} (Muted) | Sender: ${fromJid}`);
    }
  }

  return lead;
}
