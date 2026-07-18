import React from "react";
import { ConnectionStatus } from "../types";
import { Wifi, WifiOff, RefreshCw, LogOut, CheckCircle2 } from "lucide-react";
import { UILanguage, getTranslation } from "../i18n";

interface WhatsAppConnectorProps {
  connection: ConnectionStatus;
  onConnect: () => void;
  onDisconnect: () => void;
  loading: boolean;
  uiLanguage: UILanguage;
}

export default function WhatsAppConnector({
  connection,
  onConnect,
  onDisconnect,
  loading,
  uiLanguage,
}: WhatsAppConnectorProps) {
  const t = (key: any) => getTranslation(key, uiLanguage);

  const getStatusText = () => {
    switch (connection.status) {
      case "connected":
        return uiLanguage === "English" ? "Connected & Monitoring" : uiLanguage === "Tamil" ? "இணைக்கப்பட்டது & கண்காணிக்கப்படுகிறது" : "कनेक्टेड और निगरानी";
      case "connecting":
        return t("connectingStatus");
      case "qr":
        return uiLanguage === "English" ? "Awaiting Device Scan" : uiLanguage === "Tamil" ? "சாதன ஸ்கேனுக்காக காத்திருக்கிறது" : "डिवाइस स्कैन की प्रतीक्षा";
      case "disconnected":
      default:
        return uiLanguage === "English" ? "Offline (Disconnected)" : uiLanguage === "Tamil" ? "ஆஃப்லைன் (துண்டிக்கப்பட்டது)" : "ऑफ़लाइन (डिस्कनेक्टेड)";
    }
  };

  const getStatusColor = () => {
    switch (connection.status) {
      case "connected":
        return "text-emerald-600 bg-emerald-50 border-emerald-200";
      case "connecting":
        return "text-amber-600 bg-amber-50 border-amber-200 animate-pulse";
      case "qr":
        return "text-blue-600 bg-blue-50 border-blue-200";
      case "disconnected":
      default:
        return "text-slate-500 bg-slate-50 border-slate-200";
    }
  };

  return (
    <div id="whatsapp-connector-card" className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-slate-800 tracking-tight flex items-center gap-2">
          {connection.status === "connected" ? (
            <Wifi className="w-4 h-4 text-emerald-500" />
          ) : (
            <WifiOff className="w-4 h-4 text-slate-400" />
          )}
          {uiLanguage === "English" ? "WhatsApp Live Feed" : uiLanguage === "Tamil" ? "வாட்ஸ்அப் நேரடி ஊட்டம்" : "व्हाट्सएप लाइव फीड"}
        </h2>
        <span
          className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${getStatusColor()}`}
        >
          {getStatusText()}
        </span>
      </div>

      {connection.status === "disconnected" && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500 leading-relaxed">
            {uiLanguage === "English"
              ? "Connect a mobile phone via QR scan to intercept live WhatsApp chats, analyze lead conversion trajectories, and initiate smart AI responses."
              : uiLanguage === "Tamil"
              ? "நேரடி வாட்ஸ்அப் அரட்டைகளை இடைமறிக்க, லீட் மாற்று பாதைகளை பகுப்பாய்வு செய்ய மற்றும் புத்திசாலித்தனமான AI பதில்களைத் தொடங்க QR ஸ்கேன் மூலம் மொபைல் தொலைபேசியை இணைக்கவும்."
              : "लाइव व्हाट्सएप चैट को इंटरसेप्ट करने, लीड रूपांतरण प्रक्षेपवक्र का विश्लेषण करने और स्मार्ट एआई प्रतिक्रियाएं शुरू करने के लिए क्यूआर स्कैन के माध्यम से एक मोबाइल फोन कनेक्ट करें।"}
          </p>
          <button
            id="btn-connect-whatsapp"
            onClick={onConnect}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-semibold py-2.5 px-4 rounded-lg transition-colors cursor-pointer"
          >
            {loading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              uiLanguage === "English" ? "Link Real WhatsApp Account" : uiLanguage === "Tamil" ? "உண்மையான வாட்ஸ்அப் கணக்கை இணைக்கவும்" : "वास्तविक व्हाट्सएप खाता लिंक करें"
            )}
          </button>
        </div>
      )}

      {connection.status === "connecting" && (
        <div className="flex flex-col items-center justify-center py-6">
          <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mb-3" />
          <p className="text-xs text-slate-500 font-medium animate-pulse">
            {uiLanguage === "English" ? "Starting multi-device secure session..." : uiLanguage === "Tamil" ? "பல சாதன பாதுகாப்பான அமர்வு தொடங்குகிறது..." : "मल्टी-डिवाइस सुरक्षित सत्र शुरू हो रहा है..."}
          </p>
        </div>
      )}

      {connection.status === "qr" && (
        <div className="flex flex-col items-center">
          <p className="text-xs text-slate-500 mb-4 text-center leading-relaxed">
            {uiLanguage === "English"
              ? "Open WhatsApp on your phone, navigate to Linked Devices, and scan this secure QR code:"
              : uiLanguage === "Tamil"
              ? "உங்கள் தொலைபேசியில் வாட்ஸ்அப்பைத் திறந்து, இணைக்கப்பட்ட சாதனங்களுக்குச் சென்று, இந்த பாதுகாப்பான QR குறியீட்டை ஸ்கேன் செய்யவும்:"
              : "अपने फोन पर व्हाट्सएप खोलें, लिंक्ड डिवाइसेस पर जाएं, और इस सुरक्षित क्यूआर कोड को स्कैन करें:"}
          </p>
          <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg flex items-center justify-center mb-4 relative group">
            {connection.qr ? (
              <img
                src={connection.qr}
                alt="WhatsApp Link QR"
                className="w-44 h-44 object-contain"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-44 h-44 flex items-center justify-center bg-slate-100 rounded text-slate-400 text-xs">
                {uiLanguage === "English" ? "Generating QR..." : uiLanguage === "Tamil" ? "QR குறியீடு உருவாக்கப்படுகிறது..." : "क्यूआर कोड जेनरेट हो रहा है..."}
              </div>
            )}
          </div>
          <button
            id="btn-cancel-qr"
            onClick={onDisconnect}
            className="w-full text-xs font-medium text-slate-500 hover:text-slate-700 py-1.5 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {uiLanguage === "English" ? "Cancel Authentication" : uiLanguage === "Tamil" ? "அங்கீகாரத்தை ரத்துசெய்" : "प्रमाणीकरण रद्द करें"}
          </button>
        </div>
      )}

      {connection.status === "connected" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-100 rounded-lg">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-emerald-900">
                {uiLanguage === "English" ? "Connection Active" : uiLanguage === "Tamil" ? "இணைப்பு செயலில் உள்ளது" : "कनेक्शन सक्रिय"}
              </p>
              <p className="text-[11px] text-emerald-700 leading-none mt-0.5">
                {uiLanguage === "English" ? "Monitoring incoming customer questions." : uiLanguage === "Tamil" ? "உள்வரும் வாடிக்கையாளர் கேள்விகளைக் கண்காணித்தல்." : "आने वाले ग्राहक प्रश्नों की निगरानी करना।"}
              </p>
            </div>
          </div>
          <button
            id="btn-disconnect-whatsapp"
            onClick={onDisconnect}
            className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold py-2 px-4 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {uiLanguage === "English" ? "Disconnect Linked Device" : uiLanguage === "Tamil" ? "இணைக்கப்பட்ட சாதனத்தைத் துண்டிக்கவும்" : "लिंक्ड डिवाइस डिस्कनेक्ट करें"}
          </button>
        </div>
      )}
    </div>
  );
}
