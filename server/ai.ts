import PQueue from "p-queue";
import { Lead, BusinessSettings } from "./db.js";

export const llmQueue = new PQueue({ concurrency: 20 });

// Lazily initialized so dotenv has time to load before SDK reads the key
function getAI(): any {
  // Using custom fetch implementation now
  return {};
}

export interface AIAnalysisResult {
  intent: string;
  sentiment: "Positive" | "Neutral" | "Negative";
  urgency: "High" | "Medium" | "Low";
  scoreImpact: number; // between -30 and +30
  reason: string;
  suggestedReply: string;
}

export interface AnalysisContext {
  mediaSource?: "text" | "voice" | "image";
  imageCaption?: string;
  timestampLlmStarted?: string;
}

export async function analyzeMessageAndGenerateReply(
  lead: Lead,
  newMessageText: string,
  settings: BusinessSettings,
  context?: AnalysisContext
): Promise<AIAnalysisResult> {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey || apiKey === "MY_GROQ_API_KEY" || apiKey === "YOUR_GROQ_API_KEY_HERE") {
    console.warn("GROQ_API_KEY is not set or is a placeholder. Using fallback logic.");
    return generateFallbackAnalysis(lead, newMessageText, settings);
  }

  // Build the conversation history string
  const recentMessages = lead.messages.slice(-5);
  const historyText = recentMessages
    .map((m) => `${m.fromMe ? "Assistant" : "Customer"}: ${m.text}`)
    .join("\n");

  const faqsText = settings.faqs
    .map((f) => `Q: ${f.question}\nA: ${f.answer}`)
    .join("\n\n");

  const languageConstraint = lead.preferredLanguage && lead.preferredLanguage !== "Auto"
    ? `\n\nCRITICAL LANGUAGE CONSTRAINT: The customer's preferred language is locked to strictly "${lead.preferredLanguage}". You MUST write the "suggestedReply" in "${lead.preferredLanguage}" using its correct native writing script (e.g. Tamil script for Tamil, Hindi Devanagari script for Hindi, English text for English). Do not auto-detect or translate into other dialects; write the reply strictly in "${lead.preferredLanguage}".`
    : "";

  const systemInstruction = `You are the business owner and career advisor for ${settings.companyName} (${settings.industry}). Objective: ${settings.objective}.
FAQs:
${faqsText}

Analyze user message:
1. "intent": Determine intent (pricing, demo, Payment Inquiry, course suggestion).
2. "sentiment": Positive/Neutral/Negative.
3. "urgency": High/Medium/Low.
4. "scoreImpact": -30 to +30. High interest or Payment Inquiry is +30.
5. "reason": Concise reason for score.
6. "suggestedReply": Motivated, professional reply. Act like the OG owner. Answer questions using FAQs. Encourage booking a free counseling session.
   - Payment Intent: If customer wants to enroll/make payment, set intent "Payment Inquiry", scoreImpact +30, and suggestedReply: "A team member will take over this chat immediately to proceed further with the registration and payment details."
   - Match language/script/dialect (Tamil, Hinglish, English, etc.) of user. Keep it brief.${languageConstraint}

Return JSON strictly matching schema:
{"intent": "...", "sentiment": "Positive|Neutral|Negative", "urgency": "High|Medium|Low", "scoreImpact": 0, "reason": "...", "suggestedReply": "..."}`;

  const mediaNote =
    context?.mediaSource === "voice"
      ? "\nNote: This message was transcribed from a WhatsApp voice note. Interpret spoken/casual phrasing naturally."
      : context?.mediaSource === "image"
        ? `\nNote: This message text is an AI-generated description of a product image the customer sent.${
            context.imageCaption ? ` Original caption: "${context.imageCaption}".` : ""
          } Reference specific visual details (color, style, item type) in your suggestedReply when relevant.`
        : "";

  const prompt = `Recent Conversation History:
${historyText || "None (this is the first message)"}

New Incoming Customer Message:
"${newMessageText}"${mediaNote}

Analyze this new message, score it, and write the auto-reply response. Remember, output MUST strictly match the requested JSON schema.`;

  let attempts = 3;
  let delay = 1500;
  let resultText = "";

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      resultText = await llmQueue.add(async () => {
        if (context) {
          context.timestampLlmStarted = new Date().toISOString();
        }
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [
              { role: "system", content: systemInstruction },
              { role: "user", content: prompt }
            ],
            response_format: { type: "json_object" }
          })
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Groq API error (${response.status}): ${errorText}`);
        }

        const resData = await response.json() as any;
        return resData.choices?.[0]?.message?.content;
      });

      if (resultText) break; // Success!
    } catch (err: any) {
      console.warn(`[Groq API Attempt ${attempt} Failed]:`, err.message || err);
      if (attempt < attempts) {
        const waitTime = delay * attempt;
        console.log(`[Retry Control] Rate limit or spike detected. Waiting ${waitTime}ms before retry...`);
        await new Promise((resolve) => setTimeout(resolve, waitTime));
      } else {
        console.error("All 3 Groq API attempts failed. Falling back to local scoring rules.");
        return generateFallbackAnalysis(lead, newMessageText, settings);
      }
    }
  }

  try {
    const parsed = JSON.parse(resultText);
    return {
      intent: parsed.intent || "General Inquiry",
      sentiment: parsed.sentiment || "Neutral",
      urgency: parsed.urgency || "Medium",
      scoreImpact: typeof parsed.scoreImpact === "number" ? parsed.scoreImpact : 0,
      reason: parsed.reason || "",
      suggestedReply: parsed.suggestedReply || ""
    };
  } catch (error) {
    console.error("JSON parsing of Groq reply failed:", error);
    return generateFallbackAnalysis(lead, newMessageText, settings);
  }
}

function generateFallbackAnalysis(
  lead: Lead,
  newMessageText: string,
  settings: BusinessSettings
): AIAnalysisResult {
  const text = newMessageText.toLowerCase();

  // Tamil / Tanglish keyword detection
  const isTamil =
    /[\u0B80-\u0BFF]/.test(newMessageText) ||
    text.includes("enna") || text.includes("evlo") || text.includes("vilaiy") ||
    text.includes("vennum") || text.includes("sollunga") || text.includes("irukka") ||
    text.includes("pesalam") || text.includes("nalla");

  let intent = "General Inquiry";
  let sentiment: "Positive" | "Neutral" | "Negative" = "Neutral";
  let urgency: "High" | "Medium" | "Low" = "Medium";
  let scoreImpact = 5;
  let reason = "Received a response from the lead.";
  let suggestedReply = "";

  // 1. Check opt out / stop
  if (text.includes("stop") || text.includes("opt out") || text.includes("unsubscribe") || text.includes("leave me alone") || text.includes("no thanks")) {
    intent = "Opt-out / Unsubscribe";
    sentiment = "Negative";
    urgency = "Low";
    scoreImpact = -25;
    reason = "Customer requested to opt out or stop messages.";
    suggestedReply = `I understand completely. I have disabled automated replies for this conversation. A human agent will be notified, and we will not message you further unless requested. Thank you.`;
  }
  // 2. Check payment / buy / checkout / enrollment interest
  else if (text.includes("pay") || text.includes("payment") || text.includes("buy") || text.includes("purchase") || text.includes("upi") || text.includes("gpay") || text.includes("paytm") || text.includes("willing to take") || text.includes("take the course") || text.includes("join the course") || text.includes("enroll")) {
    intent = "Payment Inquiry";
    sentiment = "Positive";
    urgency = "High";
    scoreImpact = 30;
    reason = "Customer is willing to take the course and ready for payment/enrollment.";
    suggestedReply = `Thank you for your interest! A person from our team will take over this chat immediately to proceed further with the registration and payment details.`;
  }
  // 3. Check Placement / Job assistance queries
  else if (text.includes("placement") || text.includes("job") || text.includes("interview") || text.includes("resume") || text.includes("hire") || text.includes("aptitude") || text.includes("career mentoring")) {
    intent = "Placement Inquiry";
    sentiment = "Positive";
    urgency = "High";
    scoreImpact = 20;
    reason = "Customer is asking about placement assistance or job guidance.";
    suggestedReply = isTamil
      ? `ஆம், எங்களிடம் வேலைவாய்ப்பு வழிகாட்டுதல் (placement guidance), ரெஸ்யூம் தயாரிப்பு, மாதிரி நேர்காணல்கள், மற்றும் தகுதி பயிற்சி ஆகியவை உள்ளன. நீங்கள் ஒரு இலவச ஆலோசனை அமர்வை பதிவு செய்ய விரும்புகிறீர்களா?`
      : `Yes! We provide complete placement guidance, resume preparation, mock interviews, aptitude training, and career mentoring to help our students land job opportunities. Would you like to book a free career mapping call with our counselor to check out our placement partners?`;
  }
  // 4. Check Internship offers
  else if (text.includes("internship") || text.includes("intern") || text.includes("stipend") || text.includes("work opportunity")) {
    intent = "Internship Inquiry";
    sentiment = "Positive";
    urgency = "High";
    scoreImpact = 20;
    reason = "Customer is asking about internship opportunities.";
    suggestedReply = `Regarding internships: Yes, selected students receive internship opportunities based on performance and course completion. It's a great way to gain hands-on industrial experience! Are you interested in an internship in a specific domain?`;
  }
  // 5. Check course fees / pricing
  else if (text.includes("price") || text.includes("pricing") || text.includes("cost") || text.includes("how much") || text.includes("fee") || text.includes("evlo") || text.includes("vilaiy")) {
    intent = "Pricing Inquiry";
    sentiment = "Positive";
    urgency = "High";
    scoreImpact = 15;
    reason = "Customer asked about pricing or course fees.";
    suggestedReply = `Our career-track course fees start at ₹9,999. This includes lifetime syllabus access, 1-on-1 mentor guidance, and real-time project reviews. Would you like to schedule a quick call to check if you are eligible for our student scholarships?`;
  }
  // 6. Check duration
  else if (text.includes("duration") || text.includes("how long") || text.includes("month") || text.includes("week") || text.includes("time to complete")) {
    intent = "General Inquiry";
    sentiment = "Neutral";
    urgency = "Medium";
    scoreImpact = 10;
    reason = "Customer is asking about course duration.";
    suggestedReply = `The course duration varies from 2 to 6 months depending on the specific learning path you select. All paths are flexible and designed for both college students and working professionals. Which learning path are you looking to join?`;
  }
  // 7. Check online or offline class structure
  else if (text.includes("online") || text.includes("offline") || text.includes("classroom") || text.includes("live class") || text.includes("venue")) {
    intent = "General Inquiry";
    sentiment = "Neutral";
    urgency = "Medium";
    scoreImpact = 10;
    reason = "Customer is asking about class modes (online vs offline).";
    suggestedReply = `We provide both online live interactive classes and offline classroom training, depending on the course you select. This ensures you can learn at your own convenience. Would you prefer online or offline classes?`;
  }
  // 8. Check certification
  else if (text.includes("certificate") || text.includes("certification") || text.includes("certify")) {
    intent = "General Inquiry";
    sentiment = "Neutral";
    urgency = "Medium";
    scoreImpact = 10;
    reason = "Customer is asking about certificates.";
    suggestedReply = `Yes, you will receive a verified course completion certificate from Nexera Academy after successfully completing your learning program and industry-level projects. Shall I share a sample certificate?`;
  }
  // 9. Check beginner friendliness
  else if (text.includes("beginner") || text.includes("fresher") || text.includes("scratch") || text.includes("no coding") || text.includes("background")) {
    intent = "General Inquiry";
    sentiment = "Neutral";
    urgency = "Medium";
    scoreImpact = 10;
    reason = "Customer is asking if beginners can join.";
    suggestedReply = `Absolutely! All our learning tracks start directly from the programming fundamentals and move step-by-step into advanced concepts. You do not need any prior coding background to join. What domain are you interested in starting with?`;
  }
  // 10. Check real-time projects
  else if (text.includes("project") || text.includes("real-time") || text.includes("practical") || text.includes("hands-on")) {
    intent = "General Inquiry";
    sentiment = "Positive";
    urgency = "High";
    scoreImpact = 15;
    reason = "Customer is asking about practical projects.";
    suggestedReply = `Yes! Practical training is key. Every student works on real-time, industry-level projects to gain direct hands-on experience that you can display on your resume. Would you like to see some project samples built by our past students?`;
  }
  // 11. Check course suggestion/recommendation
  else if (text.includes("suggest") || text.includes("recommend") || text.includes("which course") || text.includes("what course") || text.includes("choose")) {
    intent = "Course/Syllabus Inquiry";
    sentiment = "Positive";
    urgency = "High";
    scoreImpact = 15;
    reason = "Customer is seeking course recommendations.";
    
    if (text.includes("ai") || text.includes("ml") || text.includes("machine learning") || text.includes("deep learning") || text.includes("aiml")) {
      suggestedReply = `Hi! Since you are interested in the AI/ML domain, I highly recommend our **AI & Machine Learning** program. It starts from Python basics, moves to statistics and ML models, and covers deep learning with TensorFlow. It includes real-time projects. Would you like to check the course brochure?`;
    } else if (text.includes("data science") || text.includes("data analytics") || text.includes("analytics")) {
      suggestedReply = `Hi! I highly recommend our **Data Science** program. It covers Python programming, exploratory data analysis, SQL databases, and predictive modeling. Would you like to see the syllabus details?`;
    } else if (text.includes("full stack") || text.includes("fullstack") || text.includes("web")) {
      suggestedReply = `Hi! I recommend our **Full Stack Web Development** program. It covers HTML, CSS, JavaScript, React for front-end, and Node.js with SQL/NoSQL databases for back-end. You will build and deploy multiple web apps. Shall we book a call to discuss it?`;
    } else if (text.includes("python")) {
      suggestedReply = `Hi! Our **Python Programming** track is the best starting point. It covers core syntax, data structures, and script development—essential for AI, web, and automation. Would you like to start with this?`;
    } else if (text.includes("java")) {
      suggestedReply = `Hi! We recommend our **Java Programming** course. It focuses on OOPs, collections, multithreading, and JDBC, which is great for enterprise software engineering. Would you like details on this?`;
    } else {
      suggestedReply = `Hello! We offer specialized programs in **AI/ML**, **Data Science**, **Full Stack Web Development**, **Python**, and **Java**. Tell me a bit about your career goal (e.g. Placement, Internship, Skill Development) so I can suggest the perfect track!`;
    }
  }
  // 11b. Check list of courses available
  else if (text.includes("list") || text.includes("available") || text.includes("what courses") || text.includes("which courses") || text.includes("program")) {
    intent = "Course/Syllabus Inquiry";
    sentiment = "Neutral";
    urgency = "Medium";
    scoreImpact = 12;
    reason = "Customer is inquiring about the list of available courses.";
    suggestedReply = `At Nexera Academy, we offer the following computer science courses:
1. **AI & Machine Learning** (Python, Scikit-Learn, TensorFlow, Deep Learning)
2. **Data Science** (Data Analysis, SQL, Statistics, Predictive Modeling)
3. **Full Stack Web Development** (HTML/CSS, JavaScript, React, Node.js, Databases)
4. **Python Programming** (Fundamentals, OOPs, Scripting - Beginner friendly)
5. **Java Programming** (Core Java, Enterprise Software Engineering)

If you aren't sure which one to pick, tell me your career goal (Placement, Internship, Career Switch, or Skill Development) or current programming experience, and I'd be happy to suggest the perfect path!`;
  }
  // 12. Check specific course details / syllabus inquiries (like target domain aiml)
  else if (text.includes("ai") || text.includes("ml") || text.includes("python") || text.includes("cloud") || text.includes("stack") || text.includes("course") || text.includes("topic") || text.includes("syllabus") || text.includes("aiml") || text.includes("java") || text.includes("data science")) {
    intent = "Course/Syllabus Inquiry";
    sentiment = "Neutral";
    urgency = "Medium";
    scoreImpact = 10;
    reason = "Customer is asking about specific course details or syllabus.";

    if (text.includes("ai") || text.includes("ml") || text.includes("aiml")) {
      suggestedReply = `Our **AI & Machine Learning** program covers Python basics, data visualization, math for ML, supervised/unsupervised learning models, deep learning with TensorFlow, and deploying ML models in production. Would you like to schedule a free session with a mentor to review the syllabus?`;
    } else if (text.includes("full stack") || text.includes("fullstack") || text.includes("web")) {
      suggestedReply = `Our **Full Stack Web Development** course covers React for interactive frontends, Node.js and Express for secure API backends, and SQL/NoSQL databases for storage. Would you like to receive the curriculum PDF?`;
    } else if (text.includes("python")) {
      suggestedReply = `Our **Python Programming** course covers programming fundamentals, file operations, object-oriented concepts, and basic data analysis tools (Pandas, NumPy). It is highly beginner-friendly. Would you like to check it out?`;
    } else if (text.includes("java")) {
      suggestedReply = `Our **Java Programming** course covers Core Java, OOP principles, collection framework, multi-threading, JDBC database connectivity, and data structures. It is ideal for enterprise software development. Shall we discuss it?`;
    } else if (text.includes("data science")) {
      suggestedReply = `Our **Data Science** course covers Python, statistics, SQL, data cleansing, and predictive analysis. It is tailored to make you a job-ready data analyst. Would you like to connect with our academic advisor?`;
    } else {
      suggestedReply = `We offer courses in **AI/ML**, **Data Science**, **Full Stack Web Development**, **Python**, and **Java**. Which specific program's syllabus details would you like to receive?`;
    }
  }
  // 13. Check greetings
  else if (text.includes("hi") || text.includes("hello") || text.includes("hey") || text.includes("good morning")) {
    intent = "Greeting";
    sentiment = "Neutral";
    urgency = "Low";
    scoreImpact = 2;
    reason = "Lead initiated contact with a friendly greeting.";
    suggestedReply = isTamil
      ? `வணக்கம்! நான் Nexera அகாடமியின் AI தொழில் ஆலோசகர். உங்களுக்கு எந்த படிப்பில் ஆர்வம் உள்ளது (AI/ML, Data Science, Python, Full Stack)?`
      : `Hello! I'm your AI career counselor at Nexera Academy. I would love to help you! Which technology are you interested in (AI/ML, Data Science, Full Stack, Python, or Java)? Tell me your career goal so we can map out your path!`;
  }
  // 14. Default fallback
  else {
    suggestedReply = `Hello! I'm your AI career counselor at Nexera Academy. We offer specialized training in AI/ML, Data Science, Full Stack, Python, and Java with placement guidance and internships. Could you tell me a bit about your current programming experience (Beginner, Intermediate, or Advanced) so I can help?`;
  }

  return { intent, sentiment, urgency, scoreImpact, reason, suggestedReply };
}
