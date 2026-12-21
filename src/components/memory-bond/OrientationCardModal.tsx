import { useEffect, useState } from "react";
import { Home, Clock, Phone, Volume2, ShieldCheck, X, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

export function OrientationCardModal({
  isOpen,
  onClose,
  store,
}: {
  isOpen: boolean;
  onClose: () => void;
  store: MemoryBondStore;
}) {
  const { speechLocale, lang } = useI18n();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
      stopSpeaking();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const userName = store.profile.full_name || "Friend";
  const address =
    store.profile.home_address?.trim() ||
    `${store.profile.selected_state || "India"} (Add your full home address in Settings)`;
  const primaryContact =
    store.contacts.find((c) => c.is_emergency) || store.contacts[0] || null;

  const dateStr = now.toLocaleDateString(speechLocale || "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const timeStr = now.toLocaleTimeString(speechLocale || "en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const speakReassurance = () => {
    stopSpeaking();
    const msg =
      lang === "hi"
        ? `आप सुरक्षित हैं, ${userName}। आज ${dateStr} है और समय ${timeStr} है। आपका पता: ${address}। ${primaryContact ? `मदद के लिए ${primaryContact.name} (${primaryContact.relationship}) से बात कर सकते हैं।` : ""}`
        : lang === "gu"
          ? `તમે સુરક્ષિત છો, ${userName}. આજે ${dateStr} છે અને સમય ${timeStr} છે. તમારું સરનામું: ${address}.`
          : `You are safe, ${userName}. Today is ${dateStr}, and the time is ${timeStr}. Your home address is ${address}. ${primaryContact ? `You can call ${primaryContact.name}, your ${primaryContact.relationship}, anytime.` : ""}`;
    speakText(msg, speechLocale || "en-IN");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Home Orientation and Safety Card"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/75 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border-2 border-[#86EFAC] bg-white text-[#0F243E] shadow-2xl p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-xl font-black">
                {lang === "hi" ? "आप सुरक्षित हैं" : lang === "gu" ? "તમે સુરક્ષિત છો" : "You Are Safe"}
              </h3>
              <p className="text-xs font-bold text-[#15803D]">
                {lang === "hi" ? "घर का रास्ता व पहचान कार्ड" : "Ghar Ka Rasta • Orientation Card"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-4 space-y-1 text-center">
          <div className="text-sm font-bold text-[#0369A1]">{dateStr}</div>
          <div className="text-3xl font-black text-[#0F243E] tabular-nums flex items-center justify-center gap-2">
            <Clock className="h-6 w-6 text-[#1E6FD9]" />
            {timeStr}
          </div>
          <div className="text-base font-black text-[#0F243E] pt-1">{userName}</div>
        </div>

        <div className="rounded-2xl bg-[#F8FAFD] border border-[#E2EAF5] p-4 space-y-1.5">
          <div className="text-xs font-black text-[#5B728D] flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-[#1E6FD9]" /> Home Address
          </div>
          <p className="text-sm sm:text-base font-bold text-[#0F243E] leading-relaxed">{address}</p>
        </div>

        {primaryContact && (
          <div className="rounded-2xl bg-[#DCFCE7]/60 border border-[#86EFAC] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl overflow-hidden bg-white border border-[#86EFAC] shrink-0 flex items-center justify-center">
                {primaryContact.photo_url ? (
                  <img src={primaryContact.photo_url} alt={primaryContact.name} className="w-full h-full object-cover object-top" />
                ) : (
                  <Home className="h-5 w-5 text-[#15803D]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="font-black text-base text-[#0F243E] truncate">{primaryContact.name}</div>
                <div className="text-xs font-bold text-[#15803D]">{primaryContact.relationship}</div>
              </div>
            </div>
            <a
              href={`tel:${primaryContact.phone.replace(/\s+/g, "")}`}
              className="h-12 px-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-black text-sm inline-flex items-center gap-1.5 shrink-0"
            >
              <Phone className="h-4 w-4" /> Call
            </a>
          </div>
        )}

        <Button
          type="button"
          onClick={speakReassurance}
          className="w-full h-14 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-base gap-2 cursor-pointer"
        >
          <Volume2 className="h-5 w-5" />
          {lang === "hi" ? "आवाज़ में पढ़ें" : lang === "gu" ? "અવાજમાં વાંચો" : "Read Aloud Calmly"}
        </Button>
      </div>
    </div>
  );
}
