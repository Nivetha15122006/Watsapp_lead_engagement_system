import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";

export const VOICE_FAIL_TEXT = "[Voice note - could not transcribe]";
export const IMAGE_FAIL_TEXT = "[Image - could not analyze]";

let ai: GoogleGenAI | null = null;
function getAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey === "YOUR_GEMINI_API_KEY_HERE") {
    return null;
  }
  if (!ai) {
    ai = new GoogleGenAI({ apiKey });
  }
  return ai;
}

/** Preset sample images for simulator (SVG, lightweight) */
export const IMAGE_PRESET_IDS = ["python-cert", "ai-roadmap", "fullstack-syllabus"] as const;
export type ImagePresetId = (typeof IMAGE_PRESET_IDS)[number];

const PRESET_FALLBACK_DESCRIPTIONS: Record<ImagePresetId, string> = {
  "python-cert":
    "A Python certificate template showing completed courses in fundamentals and data science.",
  "ai-roadmap":
    "An AI and Machine Learning course roadmap displaying path from Python to neural networks.",
  "fullstack-syllabus":
    "A Full Stack Web Development course syllabus outlining Frontend (React) and Backend (Node.js).",
};

const PRESET_DIR = path.join(process.cwd(), "public", "samples");

export function getImagePresetBuffer(presetId: string): { buffer: Buffer; mimeType: string } | null {
  if (!IMAGE_PRESET_IDS.includes(presetId as ImagePresetId)) return null;
  const filePath = path.join(PRESET_DIR, `${presetId}.svg`);
  if (!fs.existsSync(filePath)) return null;
  return { buffer: fs.readFileSync(filePath), mimeType: "image/svg+xml" };
}

export function getImagePresetFallbackDescription(presetId: string): string | null {
  return PRESET_FALLBACK_DESCRIPTIONS[presetId as ImagePresetId] || null;
}

export async function transcribeVoiceNote(
  audioBuffer: Buffer,
  mimeType = "audio/ogg"
): Promise<{ success: boolean; text: string }> {
  const genai = getAI();
  if (!genai) {
    console.warn("[Media] No Gemini API key — voice transcription unavailable.");
    return { success: false, text: VOICE_FAIL_TEXT };
  }

  try {
    const response = await genai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/ogg",
                data: audioBuffer.toString("base64"),
              },
            },
            {
              text:
                "Transcribe this WhatsApp voice note. The speaker may use English, Tamil, Hindi, Telugu, or mixed Tanglish/Hinglish/Teleglish. " +
                "Auto-detect the language. Return ONLY the spoken transcript text — no labels, quotes, or explanation.",
            },
          ],
        },
      ],
    });

    const text = response.text?.trim();
    if (!text || text.length < 2) {
      return { success: false, text: VOICE_FAIL_TEXT };
    }
    return { success: true, text };
  } catch (err) {
    console.error("[Media] Voice transcription failed:", err);
    return { success: false, text: VOICE_FAIL_TEXT };
  }
}

export async function analyzeProductImage(
  imageBuffer: Buffer,
  mimeType: string,
  caption?: string
): Promise<{ success: boolean; text: string }> {
  const genai = getAI();
  const captionPart = caption?.trim()
    ? ` The customer also added this caption: "${caption.trim()}".`
    : "";

  const visionPrompt =
    "Describe what product or item is shown in this image in one short sentence, focused on details relevant to a sales inquiry " +
    "(type of item, color, style, quantity, setting, etc.)." +
    captionPart +
    " Return ONLY the description sentence.";

  if (!genai) {
    const fallback = caption?.trim() || "Customer sent a product image for inquiry.";
    console.warn("[Media] No Gemini API key — using caption/fallback for image.");
    return { success: !!caption?.trim(), text: fallback };
  }

  try {
    const response = await genai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "image/jpeg",
                data: imageBuffer.toString("base64"),
              },
            },
            { text: visionPrompt },
          ],
        },
      ],
    });

    const text = response.text?.trim();
    if (!text || text.length < 5) {
      return { success: false, text: IMAGE_FAIL_TEXT };
    }

    if (caption?.trim()) {
      return { success: true, text: `${text} (Caption: "${caption.trim()}")` };
    }
    return { success: true, text };
  } catch (err) {
    console.error("[Media] Image analysis failed:", err);
    return { success: false, text: IMAGE_FAIL_TEXT };
  }
}
