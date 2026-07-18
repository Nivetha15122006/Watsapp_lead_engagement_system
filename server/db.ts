import { MongoClient, Db } from "mongodb";
import fs from "fs";
import path from "path";

export interface Message {
  id: string;
  fromMe: boolean;
  text: string;
  timestamp: string;
  intent?: string;
  sentiment?: string;
  scoreImpact?: number;
  /** Original input type before text conversion (voice/image pipeline) */
  mediaSource?: "text" | "voice" | "image";
  /** True when STT or vision analysis failed */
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

export interface DatabaseSchema {
  leads: Lead[];
  businessSettings: BusinessSettings;
  pendingReplies: PendingReply[];
}

const DEFAULT_SETTINGS: BusinessSettings = {
  companyName: "Nexera Academy",
  industry: "Computer Science Education & Career Counseling",
  objective: "Act as an AI Career Counselor: understand student goals (Placement, Internship, Higher Studies, Skill Development, Career Switch), recommend suitable courses (AI/ML, Data Science, Full Stack, Web Dev, Mobile, Python, Java), suggest learning paths, answer FAQs, collect background details (experience level, target start date), and encourage booking a free counseling session.",
  autoSendEnabled: true,
  avgOrderValue: 9999,
  defaultLanguage: "Auto",
  faqs: [
    {
      question: "Do you provide placement assistance?",
      answer: "Yes. We provide placement guidance, resume preparation, mock interviews, aptitude training, and career mentoring."
    },
    {
      question: "Will I receive a certificate?",
      answer: "Yes. Students receive a course completion certificate after successfully completing the program."
    },
    {
      question: "Are classes online or offline?",
      answer: "We provide both online live classes and offline classroom training depending on the selected course."
    },
    {
      question: "Do you provide internships?",
      answer: "Yes. Selected students receive internship opportunities based on performance and course completion."
    },
    {
      question: "How long are the courses?",
      answer: "Course duration varies from 2 to 6 months depending on the learning path."
    },
    {
      question: "Can beginners join?",
      answer: "Yes. Our courses start from fundamentals and gradually move to advanced topics."
    },
    {
      question: "Do you provide real-time projects?",
      answer: "Yes. Every student works on industry-level projects to gain practical experience."
    }
  ]
};

// JSON Local Fallback Helpers
const DB_PATH = path.join(process.cwd(), "data", "database.json");

function ensureLocalDbExists() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initialData = {
      leads: [],
      businessSettings: DEFAULT_SETTINGS,
      pendingReplies: []
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initialData, null, 2), "utf-8");
  }
}

function readLocalDb() {
  ensureLocalDbExists();
  try {
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    const db = JSON.parse(raw);
    if (!db.pendingReplies) db.pendingReplies = [];
    if (db.businessSettings.autoSendEnabled === undefined) db.businessSettings.autoSendEnabled = true;
    if (db.businessSettings.avgOrderValue === undefined) db.businessSettings.avgOrderValue = 9999;
    if (db.businessSettings.defaultLanguage === undefined) db.businessSettings.defaultLanguage = "Auto";
    return db;
  } catch (err) {
    return { leads: [], businessSettings: DEFAULT_SETTINGS, pendingReplies: [] };
  }
}

function writeLocalDb(data: any) {
  ensureLocalDbExists();
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {}
}

const uri = process.env.MONGODB_URI || "mongodb+srv://leadapp_user:konguhack2026@leadengagementcluster.zaavsjm.mongodb.net/?appName=LeadEngagementCluster";
let client: MongoClient | null = null;
let db: Db | null = null;
let useLocalFallback = false;
let isConnecting = false;

export async function connectDb(): Promise<Db | null> {
  if (useLocalFallback) return null;
  if (db) return db;
  if (isConnecting) return null;
  
  isConnecting = true;
  try {
    console.log("[MongoDB] Attempting connection to Atlas cluster...");
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 4000 });
    await client.connect();
    db = client.db("lead_engagement");
    console.log("[MongoDB] Connected successfully to Atlas cluster!");
    
    // Initialize settings collection with defaults if empty
    const settingsColl = db.collection("settings");
    const count = await settingsColl.countDocuments();
    if (count === 0) {
      await settingsColl.insertOne({
        _id: "global_settings" as any,
        ...DEFAULT_SETTINGS
      });
      console.log("[MongoDB] Default settings initialized");
    }
    useLocalFallback = false;
    return db;
  } catch (err) {
    console.warn("[MongoDB] Connection failed or IP not whitelisted. Falling back to local JSON database storage.");
    useLocalFallback = true;
    db = null;
    return null;
  } finally {
    isConnecting = false;
  }
}

export async function getLeads(): Promise<Lead[]> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    return readLocalDb().leads;
  }
  try {
    return (await database.collection<Lead>("leads").find({}).toArray());
  } catch (e) {
    return readLocalDb().leads;
  }
}

export async function saveLead(lead: Lead): Promise<void> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    const data = readLocalDb();
    const idx = data.leads.findIndex((l: any) => l.id === lead.id);
    if (idx > -1) data.leads[idx] = lead;
    else data.leads.push(lead);
    writeLocalDb(data);
    return;
  }
  try {
    await database.collection<Lead>("leads").updateOne(
      { id: lead.id },
      { $set: lead },
      { upsert: true }
    );
  } catch (e) {
    const data = readLocalDb();
    const idx = data.leads.findIndex((l: any) => l.id === lead.id);
    if (idx > -1) data.leads[idx] = lead;
    else data.leads.push(lead);
    writeLocalDb(data);
  }
}

export async function getLeadById(id: string): Promise<Lead | undefined> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    return readLocalDb().leads.find((l: any) => l.id === id);
  }
  try {
    const lead = await database.collection<Lead>("leads").findOne({ id });
    return lead || undefined;
  } catch (e) {
    return readLocalDb().leads.find((l: any) => l.id === id);
  }
}

export async function deleteLead(id: string): Promise<void> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    const data = readLocalDb();
    data.leads = data.leads.filter((l: any) => l.id !== id);
    data.pendingReplies = data.pendingReplies.filter((p: any) => p.leadId !== id);
    writeLocalDb(data);
    return;
  }
  try {
    await database.collection<Lead>("leads").deleteOne({ id });
    await database.collection("pendingReplies").deleteMany({ leadId: id });
  } catch (e) {
    const data = readLocalDb();
    data.leads = data.leads.filter((l: any) => l.id !== id);
    data.pendingReplies = data.pendingReplies.filter((p: any) => p.leadId !== id);
    writeLocalDb(data);
  }
}

export async function getPendingReplies(): Promise<PendingReply[]> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    return readLocalDb().pendingReplies;
  }
  try {
    return (await database.collection<PendingReply>("pendingReplies").find({}).toArray());
  } catch (e) {
    return readLocalDb().pendingReplies;
  }
}

export async function addPendingReply(reply: PendingReply): Promise<void> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    const data = readLocalDb();
    data.pendingReplies.push(reply);
    writeLocalDb(data);
    return;
  }
  try {
    await database.collection<PendingReply>("pendingReplies").insertOne(reply);
  } catch (e) {
    const data = readLocalDb();
    data.pendingReplies.push(reply);
    writeLocalDb(data);
  }
}

export async function removePendingReply(id: string): Promise<void> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    const data = readLocalDb();
    data.pendingReplies = data.pendingReplies.filter((p: any) => p.id !== id);
    writeLocalDb(data);
    return;
  }
  try {
    await database.collection("pendingReplies").deleteOne({ id });
  } catch (e) {
    const data = readLocalDb();
    data.pendingReplies = data.pendingReplies.filter((p: any) => p.id !== id);
    writeLocalDb(data);
  }
}

export async function getSettings(): Promise<BusinessSettings> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    return readLocalDb().businessSettings;
  }
  try {
    const doc = await database.collection("settings").findOne({ _id: "global_settings" as any });
    if (doc) {
      const { _id, ...settings } = doc;
      return settings as BusinessSettings;
    }
    return DEFAULT_SETTINGS;
  } catch (e) {
    return readLocalDb().businessSettings;
  }
}

export async function updateSettings(settings: BusinessSettings): Promise<void> {
  const database = await connectDb();
  if (useLocalFallback || !database) {
    const data = readLocalDb();
    data.businessSettings = settings;
    writeLocalDb(data);
    return;
  }
  try {
    await database.collection("settings").updateOne(
      { _id: "global_settings" as any },
      { $set: settings },
      { upsert: true }
    );
  } catch (e) {
    const data = readLocalDb();
    data.businessSettings = settings;
    writeLocalDb(data);
  }
}
