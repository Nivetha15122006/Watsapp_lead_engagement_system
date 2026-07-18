export interface Message {
  id: string;
  fromMe: boolean;
  text: string;
  timestamp: string;
  intent?: string;
  sentiment?: "Positive" | "Neutral" | "Negative";
  scoreImpact?: number;
  mediaSource?: "text" | "voice" | "image";
  mediaAnalysisFailed?: boolean;
}

export interface ScoreHistory {
  timestamp: string;
  score: number;
  reason: string;
  intent: string;
  sentiment: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  score: number;
  status: "cold" | "warming" | "hot";
  scoreHistory: ScoreHistory[];
  messages: Message[];
  autoReplyEnabled: boolean;
  lastInteraction: string;
  needsHumanAttention?: boolean;
  assignedTo?: string;
  preferredLanguage?: "Auto" | "English" | "Tamil" | "Hindi";
}

export interface PendingReply {
  id: string;
  leadId: string;
  leadName: string;
  draftMessage: string;
  createdAt: string;
}

export interface BusinessSettings {
  companyName: string;
  industry: string;
  objective: string;
  faqs: { question: string; answer: string }[];
  autoSendEnabled: boolean;
  avgOrderValue: number;
  defaultLanguage?: "Auto" | "English" | "Tamil" | "Hindi";
}

export interface ConnectionStatus {
  status: "connecting" | "qr" | "connected" | "disconnected";
  qr: string | null;
}
