import { useEffect, useState } from "react";
import { Home, Clock, Phone, Volume2, ShieldCheck, X, MapPin, ExternalLink, Pencil, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { buildRichFamilyMemoryText } from "@/lib/careLogic";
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
  const isHi = lang === "hi";
  const isGu = lang === "gu";
  const [now, setNow] = useState(() => new Date());
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState(store.profile.home_address || "");

  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    setAddressDraft(store.profile.home_address || "");
    setIsEditingAddress(false);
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
  }, [isOpen, onClose, store.profile.home_address]);

  if (!isOpen) return null;

  const userName = store.profile.full_name || "Friend";
  const savedHomeAddress = store.profile.home_address?.trim() || "";
  const fallbackRegion = store.profile.selected_state || "India";
  const displayAddress =
    savedHomeAddress ||
    (isHi
      ? `${fallbackRegion} — नीचे 'पता जोड़ें' दबाकर अपने घर का पूरा पता सेव करें`
      : `${fallbackRegion} — tap "Edit Address" below to save your exact home address`);

  const mapsQuery = savedHomeAddress || fallbackRegion;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;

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

  const handleSaveAddress = (e: React.FormEvent) => {
    e.preventDefault();
    store.updateProfile({ home_address: addressDraft.trim() });
    setIsEditingAddress(false);
  };

  const speakReassurance = () => {
    stopSpeaking();
    try {
      window.speechSynthesis?.resume?.();
    } catch { /* ignore */ }
    const contactMemory = primaryContact
      ? buildRichFamilyMemoryText(primaryContact, lang)
      : "";
    const msg =
      isHi
        ? `आप सुरक्षित हैं, ${userName}। आज ${dateStr} है और समय ${timeStr} है। आपका घर का पता: ${savedHomeAddress || fallbackRegion}। ${contactMemory}`
        : isGu
          ? `તમે સુરક્ષિત છો, ${userName}. આજે ${dateStr} છે અને સમય ${timeStr} છે. તમારું સરનામું: ${savedHomeAddress || fallbackRegion}. ${contactMemory}`
          : `You are safe, ${userName}. Today is ${dateStr}, and the time is ${timeStr}. Your home address is ${savedHomeAddress || fallbackRegion}. ${contactMemory}`;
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
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl border-2 border-[#86EFAC] bg-white text-[#0F243E] shadow-2xl p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-xl font-black">
                {isHi ? "आप सुरक्षित हैं" : isGu ? "તમે સુરક્ષિત છો" : "You Are Safe"}
              </h3>
              <p className="text-xs font-bold text-[#15803D]">
                {isHi ? "घर का रास्ता व पहचान कार्ड" : "Ghar Ka Rasta • Orientation Card"}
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

        {/* Clickable Home Address -> Opens Directly in Google Maps + Inline Edit */}
        <div className="rounded-2xl bg-[#F8FAFD] border-2 border-[#D0E2FF] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-black text-[#1E6FD9] flex items-center gap-1.5 uppercase tracking-wide">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {isHi ? "घर का पता (क्लिक करें)" : "Home Address"}
            </div>
            <button
              type="button"
              onClick={() => setIsEditingAddress((v) => !v)}
              className="text-xs font-black text-[#0369A1] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {isEditingAddress
                ? isHi ? "रद्द करें" : "Cancel"
                : savedHomeAddress
                  ? isHi ? "पता बदलें" : "Edit Address"
                  : isHi ? "पता जोड़ें" : "Add Address"}
            </button>
          </div>

          {isEditingAddress ? (
            <form onSubmit={handleSaveAddress} className="space-y-2">
              <Input
                value={addressDraft}
                onChange={(e) => setAddressDraft(e.target.value)}
                placeholder={
                  isHi
                    ? "जैसे: 12 शांति नगर, मेहसाणा, गुजरात"
                    : "e.g., 12 Shanti Nagar, Mahesana, Gujarat"
                }
                className="h-11 rounded-xl bg-white border border-[#93C5FD] font-semibold text-sm"
                autoFocus
              />
              <Button
                type="submit"
                className="w-full h-10 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-black text-xs gap-1.5 cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {isHi ? "घर का पता सहेजें" : "Save Home Address"}
              </Button>
            </form>
          ) : (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl bg-white border border-[#E2EAF5] hover:border-[#1E6FD9] hover:bg-[#F0F9FF] p-3 transition-colors group"
            >
              <p className="text-sm sm:text-base font-bold text-[#0F243E] leading-relaxed">
                {displayAddress}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-black text-[#1E6FD9] group-hover:underline">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {isHi ? "Google Maps में घर की लोकेशन खोलें" : "Open Home Location in Google Maps"}
              </div>
            </a>
          )}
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
          {isHi ? "आवाज़ में पढ़ें" : isGu ? "અવાજમાં વાંચો" : "Read Aloud Calmly"}
        </Button>
      </div>
    </div>
  );
}
