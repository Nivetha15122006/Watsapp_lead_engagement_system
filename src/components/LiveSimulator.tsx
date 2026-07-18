import React, { useState, useEffect } from "react";
import { Zap, Play, Send, RefreshCw, Rocket, Mic, Square, Upload, X, Image as ImageIcon, Music } from "lucide-react";
import { UILanguage, getTranslation } from "../i18n";

interface LiveSimulatorProps {
  onSimulate: (
    phone: string,
    senderName: string,
    text: string,
    mediaSource?: "text" | "voice" | "image",
    mediaAnalysisFailed?: boolean,
    imagePresetId?: string,
    mediaData?: string,
    mediaMimeType?: string
  ) => Promise<void>;
  loading: boolean;
  uiLanguage: UILanguage;
}

const presets = [
  {
    label: "1. Greeting / Warmup (+)",
    phone: "15550199",
    name: "Alex Rivers",
    text: "Hey there! I saw Nexera's online Python course ad on LinkedIn. Do you guys offer 1-on-1 mentorship?",
  },
  {
    label: "2. Pricing Inquiry (++)",
    phone: "15550199",
    name: "Alex Rivers",
    text: "Awesome. How much is the course fee for the AI/ML course? How long is the duration?",
  },
  {
    label: "3. Direct Call Booking (+++)",
    phone: "15550199",
    name: "Alex Rivers",
    text: "That fee works for me. Can we book a free consultation call with an advisor to discuss the syllabus?",
  },
  {
    label: "4. Disinterest / Opt-out (-)",
    phone: "15550422",
    name: "Jordan Blake",
    text: "Please stop sending automated messages, I am not interested. Thanks.",
  },
];

export default function LiveSimulator({ onSimulate, loading, uiLanguage }: LiveSimulatorProps) {
  const t = (key: any) => getTranslation(key, uiLanguage);
  const [phone, setPhone] = useState("15550199");
  const [senderName, setSenderName] = useState("Alex Rivers");
  const [message, setMessage] = useState("");
  const [mediaSource, setMediaSource] = useState<"text" | "voice" | "image">("text");
  const [imagePresetId, setImagePresetId] = useState<string>("python-cert");
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoStep, setDemoStep] = useState<number | null>(null);

  // Custom media upload & recording states
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [uploadedMimeType, setUploadedMimeType] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [useCustomFile, setUseCustomFile] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [timerInterval, setTimerInterval] = useState<any>(null);

  useEffect(() => {
    return () => {
      if (timerInterval) clearInterval(timerInterval);
    };
  }, [timerInterval]);

  const clearUploadedFile = () => {
    setUploadedFile(null);
    setUploadedMimeType(null);
    setUploadedFileName(null);
  };

  const handleMediaSourceChange = (val: "text" | "voice" | "image") => {
    setMediaSource(val);
    setUseCustomFile(false);
    clearUploadedFile();
    stopRecording();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64data = (reader.result as string).split(",")[1];
      setUploadedFile(base64data);
      setUploadedMimeType(file.type);
      setUploadedFileName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunks, { type: "audio/ogg" });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64data = (reader.result as string).split(",")[1];
          setUploadedFile(base64data);
          setUploadedMimeType("audio/ogg");
          setUploadedFileName("RecordedVoice.ogg");
        };
        stream.getTracks().forEach((track) => track.stop());
      };

      recorder.start();
      setMediaRecorder(recorder);
      setIsRecording(true);
      setRecordingDuration(0);
      
      const interval = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
      setTimerInterval(interval);
    } catch (err) {
      alert("Microphone permission denied or not supported in this browser.");
      console.error(err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
      if (timerInterval) {
        clearInterval(timerInterval);
        setTimerInterval(null);
      }
    }
  };

  const handleApplyPreset = (p: typeof presets[0]) => {
    setPhone(p.phone);
    setSenderName(p.name);
    setMessage(p.text);
    handleMediaSourceChange("text");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    if (mediaSource === "text" && !message.trim()) return;
    if (mediaSource === "voice" && !uploadedFile && !message.trim()) return;
    if (mediaSource === "image" && !useCustomFile && !imagePresetId) return;
    if (mediaSource === "image" && useCustomFile && !uploadedFile) return;

    try {
      await onSimulate(
        phone,
        senderName,
        message,
        mediaSource,
        false,
        mediaSource === "image" && !useCustomFile ? imagePresetId : undefined,
        uploadedFile || undefined,
        uploadedMimeType || undefined
      );
      setMessage("");
      clearUploadedFile();
      setUseCustomFile(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRunFullDemo = async () => {
    if (demoRunning) return;
    setDemoRunning(true);
    for (let i = 0; i < presets.length; i++) {
      setDemoStep(i);
      const p = presets[i];
      try {
        await fetch("/api/leads/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: p.phone, senderName: p.name, text: p.text, mediaSource: "text" }),
        });
      } catch (err) {
        console.error(err);
      }
      if (i < presets.length - 1) {
        await new Promise((res) => setTimeout(res, 1400));
      }
    }
    setDemoStep(null);
    setDemoRunning(false);
  };

  return (
    <div id="live-simulator-card" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
      <h2 className="text-sm font-semibold text-slate-800 tracking-tight flex items-center gap-2 mb-3">
        <Zap className="w-4 h-4 text-amber-500 fill-amber-500" />
        {t("liveTester")}
      </h2>
      <p className="text-xs text-slate-500 leading-relaxed mb-4">
        {uiLanguage === "English"
          ? "Simulate real-time messages to evaluate ingestion, intent classification, and warmth trajectory changes instantly."
          : uiLanguage === "Tamil"
          ? "உட்கிரகிப்பு, நோக்கம் வகைப்பாடு மற்றும் வெப்பப் பாதை மாற்றங்களை உடனடியாக மதிப்பிடுவதற்கு நிகழ்நேர செய்திகளை உருவகப்படுத்தவும்."
          : "इनजेशन, इरादा वर्गीकरण और गर्मी प्रक्षेपवक्र परिवर्तनों का तुरंत मूल्यांकन करने के लिए वास्तविक समय के संदेशों का अनुकरण करें।"}
      </p>

      {/* Run Full Demo Button */}
      <button
        id="btn-run-full-demo"
        type="button"
        onClick={handleRunFullDemo}
        disabled={demoRunning}
        className="w-full mb-4 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60 text-white text-xs font-bold py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md"
      >
        {demoRunning ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            {uiLanguage === "English" ? "Running Demo..." : uiLanguage === "Tamil" ? "டெமோ இயங்குகிறது..." : "डेमो चल रहा है..."} Step {(demoStep ?? 0) + 1}/{presets.length}
          </>
        ) : (
          <>
            <Rocket className="w-3.5 h-3.5" />
            🚀 {t("runDemo")}
          </>
        )}
      </button>

      {/* Manual Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {t("simPhone")}
            </label>
            <input
              id="sim-phone-input"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="e.g. 15550199"
              required
              className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-mono"
            />
          </div>
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {t("custName")}
            </label>
            <input
              id="sim-name-input"
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="e.g. Alex Rivers"
              required
              className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-amber-500"
            />
          </div>
        </div>

        {/* Message Type & Input Mode */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {t("msgType")}
            </label>
            <select
              value={mediaSource}
              onChange={(e) => handleMediaSourceChange(e.target.value as any)}
              className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-semibold text-slate-700 cursor-pointer"
            >
              <option value="text">{t("textMsg")}</option>
              <option value="voice">{t("voiceNote")}</option>
              <option value="image">{t("prodImg")}</option>
            </select>
          </div>

          {mediaSource === "image" ? (
            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
                {t("imgInput")}
              </label>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => { setUseCustomFile(false); clearUploadedFile(); }}
                  className={`flex-1 text-[10px] py-1 px-1.5 border rounded-md font-semibold cursor-pointer transition-all ${!useCustomFile ? "bg-slate-800 text-white border-slate-800" : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                >
                  {uiLanguage === "English" ? "Preset" : uiLanguage === "Tamil" ? "முன்னமைவு" : "प्रीसेट"}
                </button>
                <button
                  type="button"
                  onClick={() => { setUseCustomFile(true); }}
                  className={`flex-1 text-[10px] py-1 px-1.5 border rounded-md font-semibold cursor-pointer transition-all ${useCustomFile ? "bg-slate-800 text-white border-slate-800" : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                >
                  {uiLanguage === "English" ? "Upload" : uiLanguage === "Tamil" ? "பதிவேற்று" : "अपलोड"}
                </button>
              </div>
            </div>
          ) : mediaSource === "voice" ? (
            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
                {t("voiceInput")}
              </label>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => { setUseCustomFile(false); clearUploadedFile(); }}
                  className={`flex-1 text-[10px] py-1 px-1.5 border rounded-md font-semibold cursor-pointer transition-all ${!useCustomFile ? "bg-slate-800 text-white border-slate-800" : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                >
                  {uiLanguage === "English" ? "Record" : uiLanguage === "Tamil" ? "பதிவு செய்" : "रिकॉर्ड"}
                </button>
                <button
                  type="button"
                  onClick={() => { setUseCustomFile(true); }}
                  className={`flex-1 text-[10px] py-1 px-1.5 border rounded-md font-semibold cursor-pointer transition-all ${useCustomFile ? "bg-slate-800 text-white border-slate-800" : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"}`}
                >
                  {uiLanguage === "English" ? "Upload" : uiLanguage === "Tamil" ? "பதிவேற்று" : "अपलोड"}
                </button>
              </div>
            </div>
          ) : (
            <div className="opacity-50 pointer-events-none">
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
                {uiLanguage === "English" ? "Media Preset" : uiLanguage === "Tamil" ? "ஊடக முன்னமைவு" : "मीडिया प्रीसेट"}
              </label>
              <input
                type="text"
                disabled
                value="N/A"
                className="w-full text-xs px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-md"
              />
            </div>
          )}
        </div>

        {/* Custom Input detail panels */}
        {mediaSource === "image" && !useCustomFile && (
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {uiLanguage === "English" ? "Select Preset Product Image" : uiLanguage === "Tamil" ? "முன்னமைக்கப்பட்ட தயாரிப்பு படத்தைத் தேர்ந்தெடுக்கவும்" : "प्रीसेट उत्पाद छवि चुनें"}
            </label>
            <select
              value={imagePresetId}
              onChange={(e) => setImagePresetId(e.target.value)}
              className="w-full text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-semibold text-slate-700 cursor-pointer"
            >
              <option value="python-cert">{uiLanguage === "English" ? "Python Certificate" : uiLanguage === "Tamil" ? "பைதான் சான்றிதழ்" : "पायथन प्रमाणपत्र"}</option>
              <option value="ai-roadmap">{uiLanguage === "English" ? "AI & ML Roadmap" : uiLanguage === "Tamil" ? "AI & ML வழிகாட்டி" : "एआई और एमएल रोडमैप"}</option>
              <option value="fullstack-syllabus">{uiLanguage === "English" ? "Full Stack Syllabus" : uiLanguage === "Tamil" ? "முழு ஸ்டாக் பாடத்திட்டம்" : "फुल स्टैक पाठ्यक्रम"}</option>
            </select>
          </div>
        )}

        {mediaSource === "image" && useCustomFile && (
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {uiLanguage === "English" ? "Upload Custom Image" : uiLanguage === "Tamil" ? "தனிப்பயன் படத்தைப் பதிவேற்றவும்" : "कस्टम छवि अपलोड करें"}
            </label>
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer text-xs font-semibold text-slate-600 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {uploadedFileName ? (uiLanguage === "English" ? "Change Image" : uiLanguage === "Tamil" ? "படத்தை மாற்று" : "छवि बदलें") : t("chooseImg")}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {uploadedFileName && (
                <div className="flex items-center gap-1.5 bg-slate-100 px-2 py-1.5 rounded-lg border border-slate-200 max-w-[150px] shrink-0">
                  <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-[10px] text-slate-700 font-semibold truncate" title={uploadedFileName}>
                    {uploadedFileName}
                  </span>
                  <button
                    type="button"
                    onClick={clearUploadedFile}
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {mediaSource === "voice" && !useCustomFile && (
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {uiLanguage === "English" ? "Microphone Voice Recorder" : uiLanguage === "Tamil" ? "ஒலிவாங்கி குரல் ரெக்கார்டர்" : "माइक्रोफ़ोन वॉयस रिकॉर्डर"}
            </label>
            <div className="flex items-center gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  disabled={!!uploadedFile}
                  className={`flex-1 py-2 px-3 border border-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all hover:bg-emerald-50 hover:border-emerald-200 text-slate-700 hover:text-emerald-700 disabled:opacity-50`}
                >
                  <Mic className="w-3.5 h-3.5 text-slate-500" />
                  {t("recordVoice")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="flex-1 py-2 px-3 bg-red-500 hover:bg-red-600 border border-red-500 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all animate-pulse shadow-md"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  {t("stopRecord")} ({recordingDuration}s)
                </button>
              )}
              {uploadedFileName && (
                <div className="flex items-center gap-1.5 bg-emerald-50 px-2 py-1.5 rounded-lg border border-emerald-200 max-w-[150px] shrink-0">
                  <Music className="w-3.5 h-3.5 text-emerald-600 animate-bounce" />
                  <span className="text-[10px] text-emerald-700 font-bold truncate">
                    {uploadedFileName}
                  </span>
                  <button
                    type="button"
                    onClick={clearUploadedFile}
                    className="text-emerald-500 hover:text-red-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {mediaSource === "voice" && useCustomFile && (
          <div>
            <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
              {uiLanguage === "English" ? "Upload Voice Note File" : uiLanguage === "Tamil" ? "குரல் செய்திக் கோப்பைப் பதிவேற்றவும்" : "वॉयस नोट फ़ाइल अपलोड करें"}
            </label>
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer text-xs font-semibold text-slate-600 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                {uploadedFileName ? (uiLanguage === "English" ? "Change Audio" : uiLanguage === "Tamil" ? "ஒலியை மாற்று" : "ऑडियो बदलें") : t("chooseAudio")}
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
              {uploadedFileName && (
                <div className="flex items-center gap-1.5 bg-slate-100 px-2 py-1.5 rounded-lg border border-slate-200 max-w-[150px] shrink-0">
                  <Music className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-[10px] text-slate-700 font-semibold truncate" title={uploadedFileName}>
                    {uploadedFileName}
                  </span>
                  <button
                    type="button"
                    onClick={clearUploadedFile}
                    className="text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Caption or message textarea */}
        <div>
          <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">
            {mediaSource === "voice" ? t("voiceScript") : mediaSource === "image" ? t("imgCaption") : t("testMsg")}
          </label>
          <textarea
            id="sim-message-input"
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              mediaSource === "voice"
                ? uploadedFile
                  ? (uiLanguage === "English" ? "Optional: Provide fallback text if transcription fails..." : uiLanguage === "Tamil" ? "விருப்பத்தேர்வு: டிரான்ஸ்கிரிப்ஷன் தோல்வியுற்றால் மாற்று உரையை வழங்கவும்..." : "वैकल्पिक: यदि ट्रांसक्रिप्शन विफल हो जाता है तो फ़ॉलबैक टेक्स्ट प्रदान करें...")
                  : (uiLanguage === "English" ? "Type the spoken text to simulate voice transcription..." : uiLanguage === "Tamil" ? "குரல் டிரான்ஸ்கிரிப்ஷனை உருவகப்படுத்த பேசும் உரையைத் தட்டச்சு செய்க..." : "आवाज ट्रांसक्रिप्शन का अनुकरण करने के लिए बोले गए पाठ को टाइप करें...")
                : mediaSource === "image"
                ? (uiLanguage === "English" ? "Type an optional caption/question for the image..." : uiLanguage === "Tamil" ? "படத்திற்கான விருப்பத் தலைப்பு/கேள்வியைத் தட்டச்சு செய்க..." : "छवि के लिए एक वैकल्पिक कैप्शन/प्रश्न टाइप करें...")
                : (uiLanguage === "English" ? "Type a realistic message from your customer..." : uiLanguage === "Tamil" ? "உங்கள் வாடிக்கையாளரிடமிருந்து ஒரு யதார்த்தமான செய்தியைத் தட்டச்சு செய்க..." : "अपने ग्राहक से एक यथार्थवादी संदेश टाइप करें...")
            }
            required={mediaSource === "text" || (mediaSource === "voice" && !uploadedFile)}
            className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-amber-500 leading-normal resize-none"
          />
        </div>

        <button
          id="btn-submit-simulation"
          type="submit"
          disabled={
            (mediaSource === "text" && !message.trim()) ||
            (mediaSource === "voice" && !uploadedFile && !message.trim()) ||
            (mediaSource === "image" && useCustomFile && !uploadedFile) ||
            loading ||
            demoRunning ||
            isRecording
          }
          className="w-full bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white text-xs font-bold py-2 px-4 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
        >
          {loading && !demoRunning ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <>
              <Play className="w-3 h-3 fill-white" />
              {t("simulateMsg")}
            </>
          )}
        </button>
      </form>

      {/* Presets */}
      <div className="pt-3 border-t border-slate-100 mt-4">
        <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-2">
          {uiLanguage === "English" ? "Demo Testing Presets" : uiLanguage === "Tamil" ? "டெமோ சோதனை முன்னமைவுகள்" : "डेमो परीक्षण प्रीसेट"}
        </span>
        <div className="space-y-1.5 max-h-[145px] overflow-y-auto pr-1">
          {presets.map((preset, idx) => (
            <button
              id={`preset-btn-${idx}`}
              key={idx}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              className={`w-full text-left text-[10px] p-2 border rounded-lg block truncate font-medium cursor-pointer transition-all hover:border-slate-300 ${
                demoStep === idx && demoRunning
                  ? "bg-violet-50 border-violet-300"
                  : "bg-slate-50 hover:bg-slate-100 border-slate-200"
              }`}
              title={preset.text}
            >
              <span className="font-semibold text-slate-800 block truncate">{preset.label}</span>
              <span className="text-slate-500 italic block truncate mt-0.5">"{preset.text}"</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
