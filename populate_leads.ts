import fetch from "node-fetch";

const prompts = [
  "Hi, I am interested in Full Stack Development. What are the timings?",
  "Do you offer placement assistance for Java developers?",
  "Is the Python course suitable for absolute beginners?",
  "How long does the AI & Machine Learning certification take?",
  "Can you share the syllabus for the Data Science path?",
  "What projects will I build during the Mobile App Development course?",
  "Are classes conducted live online or offline?",
  "Will I get a certificate after completing the Python training?",
  "Do you provide internship opportunities with industry partners?",
  "Is there any scholarship for college students?",
  "I want to enroll in the AI ML course immediately. Where do I pay?",
  "How can I make the payment for the Full Stack course?",
  "Can I pay the course fee in installments?",
  "I am ready to make the payment. Please share UPI details.",
  "Please assign someone to help me complete the enrollment payment.",
  "Hello, is this Nexera Academy?",
  "Hey, I need some career counseling guidance.",
  "Good morning! Can you help me pick the right course?",
  "What courses do you offer for software engineering?",
  "I have 2 years of programming experience, which course is best for me?",
  "Can you please share the list of courses available at Nexera?",
  "I don't know which course to choose. Can you suggest a course path for me?",
  "What online programs are available for college freshers?",
  "I have no prior coding background. Please suggest where I should start and what to choose.",
  "What are the best courses to choose for getting a high paying job?",
  "Suggest a programming course path for a career switch to software developer.",
  "Can you list all the computer science courses you offer?"
];

async function run() {
  console.log("Starting population of 200 sample leads...");
  for (let i = 1; i <= 200; i++) {
    // Generate a unique index offset to avoid overriding previous runs completely
    const idx = 200 + i;
    const sender = `fake_user_${idx}`;
    const message = prompts[Math.floor(Math.random() * prompts.length)];
    
    try {
      const response = await fetch("http://localhost:3099/api/whatsapp/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sender, message })
      });
      if (response.ok) {
        console.log(`[Success] Sent webhook for Sample Lead ${idx}`);
      } else {
        console.error(`[Error] Failed to send webhook for Sample Lead ${idx}: ${response.statusText}`);
      }
    } catch (err) {
      console.error(`[Connection Error] Failed for Sample Lead ${idx}:`, err);
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  console.log("Finished sending 200 webhooks. Server will now process them via llmQueue in background.");
}

run();
