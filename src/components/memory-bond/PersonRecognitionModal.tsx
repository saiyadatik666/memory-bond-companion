import { useEffect, useRef, useState } from "react";
import {
  Users,
  Volume2,
  Phone,
  Search,
  X,
  Cake,
  ChevronLeft,
  ChevronRight,
  Camera,
  LayoutGrid,
  Maximize2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

/**
 * Senior-Friendly Family Recognition Helper ("Who Is This?" / "ये कौन हैं?").
 * Redesigned with huge, clear portrait hero cards, Spotlight 1-card view, Grid view,
 * natural dignified Indian family introductions, voice readout, direct Call,
 * and instant photo replacement so caregivers never have tiny or wrong images.
 */
export function PersonRecognitionModal({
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

  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"spotlight" | "grid">("spotlight");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSpotlightIndex(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopSpeaking();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const people = (store.contacts || []).filter((c) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.relationship.toLowerCase().includes(q) ||
      (c.voice_memory || "").toLowerCase().includes(q) ||
      (c.notes || "").toLowerCase().includes(q)
    );
  });

  const safeIdx = people.length > 0 ? spotlightIndex % people.length : 0;
  const activePerson = people[safeIdx];

  const getIntroText = (person: (typeof people)[number]) => {
    if (person.voice_memory && person.voice_memory.trim().length > 0) {
      return person.voice_memory;
    }
    if (person.notes && person.notes.trim().length > 0) {
      return person.notes;
    }
    if (isHi) {
      return `यह ${person.name} हैं — आपके परिवार के ${person.relationship}।`;
    }
    if (isGu) {
      return `આ ${person.name} છે — તમારા ${person.relationship}.`;
    }
    return `This is ${person.name}, your ${person.relationship}.`;
  };

  const speakPerson = (person: (typeof people)[number]) => {
    stopSpeaking();
    const intro = getIntroText(person);
    const msg = isHi
      ? `${person.name}। ${intro}`
      : isGu
        ? `${person.name}. ${intro}`
        : `${person.name}, your ${person.relationship}. ${intro}`;
    speakText(msg, speechLocale || (isHi ? "hi-IN" : isGu ? "gu-IN" : "en-IN"));
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadTargetId) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        store.updateContact(uploadTargetId, { photo_url: reader.result });
      }
      setUploadTargetId(null);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const renderPortrait = (person: (typeof people)[number], tall: boolean) => (
    <div
      className={`relative w-full ${
        tall ? "h-72 sm:h-96" : "h-56 sm:h-64"
      } overflow-hidden rounded-3xl bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100 border-2 border-white shadow-inner flex items-center justify-center`}
    >
      {person.photo_url ? (
        <img
          src={person.photo_url}
          alt={`${person.name} — ${person.relationship}`}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 text-[#1E6FD9] px-4 text-center">
          <div className="w-24 h-24 rounded-full bg-white shadow-md flex items-center justify-center text-4xl font-black">
            {person.name.charAt(0).toUpperCase()}
          </div>
          <span className="text-sm font-bold text-[#486581]">
            {isHi ? "कोई फ़ोटो नहीं जोड़ा गया" : "No photo added yet"}
          </span>
        </div>
      )}

      {/* Subtle caregiver quick-photo update button */}
      <button
        type="button"
        onClick={() => {
          setUploadTargetId(person.id);
          fileInputRef.current?.click();
        }}
        className="absolute top-3 right-3 h-10 px-3 rounded-full bg-white/95 hover:bg-white text-[#0F243E] shadow-md border border-[#E2EAF5] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
        aria-label={isHi ? `${person.name} का फ़ोटो बदलें` : `Change photo for ${person.name}`}
      >
        <Camera className="h-3.5 w-3.5 text-[#1E6FD9]" aria-hidden="true" />
        <span>{isHi ? "फ़ोटो बदलें" : "Photo"}</span>
      </button>

      {person.is_emergency && (
        <span className="absolute top-3 left-3 h-8 px-3 rounded-full bg-emerald-600/95 text-white text-[11px] font-black inline-flex items-center gap-1 shadow-md">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {isHi ? "सहायक संपर्क" : "Trusted"}
        </span>
      )}
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? "ये कौन हैं परिवार पहचान" : "Who is this family member helper"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/75 p-2 sm:p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoUpload}
      />

      <div
        className="w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-[28px] border-2 border-[#E2EAF5] bg-[#F8FAFD] text-[#0F243E] shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2EAF5] pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1E6FD9] text-white flex items-center justify-center shadow-sm shrink-0">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-black text-xl sm:text-2xl leading-tight">
                {isHi ? "ये कौन हैं? (परिवार पहचान)" : isGu ? "આ કોણ છે?" : "Who Is This?"}
              </h3>
              <p className="text-xs sm:text-sm font-semibold text-[#5B728D]">
                {isHi
                  ? "बड़े फ़ोटो देखकर परिवार के सदस्यों को आसानी से पहचानें और आवाज़ सुनें।"
                  : "Large clear portraits to help recognize loved ones and call easily."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#D0E2FF] bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode("spotlight")}
                aria-pressed={viewMode === "spotlight"}
                className={`h-9 px-3 rounded-lg text-xs font-black inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === "spotlight" ? "bg-[#1E6FD9] text-white" : "text-[#486581]"
                }`}
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isHi ? "बड़ा कार्ड" : "Large"}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                className={`h-9 px-3 rounded-lg text-xs font-black inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === "grid" ? "bg-[#1E6FD9] text-white" : "text-[#486581]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                {isHi ? "सभी" : "All"}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isHi ? "बंद करें" : "Close"}
              className="min-h-11 min-w-11 rounded-full bg-white border border-[#E2EAF5] hover:bg-slate-100 text-[#486581] flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#5B728D]" aria-hidden="true" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSpotlightIndex(0);
            }}
            placeholder={
              isHi ? "नाम या रिश्ता खोजें (जैसे बेटी, पोता, डॉक्टर)..." : "Search name or relationship..."
            }
            className="h-12 pl-12 rounded-2xl bg-white border-2 border-[#D0E2FF] text-base font-bold"
          />
        </div>

        {people.length === 0 ? (
          <div className="rounded-3xl bg-white border border-dashed border-[#CBD5E1] p-10 text-center text-base font-semibold text-[#5B728D]">
            {isHi ? "कोई मेल खाने वाला सदस्य नहीं मिला।" : "No matching family members found."}
          </div>
        ) : viewMode === "spotlight" && activePerson ? (
          <div className="space-y-4">
            <div className="rounded-[28px] bg-white border-2 border-[#D0E2FF] shadow-lg p-4 sm:p-6 space-y-4">
              {renderPortrait(activePerson, true)}

              <div className="text-center space-y-2 px-1">
                <span className="inline-block text-sm font-black text-[#1E6FD9] bg-[#EBF3FC] border border-[#BFDBFE] px-4 py-1 rounded-full">
                  {activePerson.relationship}
                </span>
                <h4 className="text-3xl sm:text-4xl font-black text-[#0F243E] tracking-tight">
                  {activePerson.name}
                </h4>
                {activePerson.birthday && (
                  <div className="text-xs font-bold text-[#5B728D] inline-flex items-center gap-1.5">
                    <Cake className="h-4 w-4 text-rose-500" aria-hidden="true" /> {activePerson.birthday}
                  </div>
                )}
                <p className="text-base sm:text-lg font-semibold text-[#334E68] leading-relaxed max-w-xl mx-auto pt-1">
                  {getIntroText(activePerson)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => speakPerson(activePerson)}
                  className="h-14 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-base gap-2 shadow-md cursor-pointer"
                >
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                  {isHi ? "परिचय सुनें" : isGu ? "ઓળખ સાંભળો" : "Listen to Introduction"}
                </Button>
                {activePerson.phone ? (
                  <a
                    href={`tel:${activePerson.phone.replace(/\s+/g, "")}`}
                    className="h-14 px-6 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-black text-base inline-flex items-center justify-center gap-2 shadow-md"
                  >
                    <Phone className="h-5 w-5" aria-hidden="true" />
                    {isHi ? `कॉल करें (${activePerson.phone})` : `Call (${activePerson.phone})`}
                  </a>
                ) : (
                  <div className="h-14 rounded-2xl bg-slate-100 text-slate-500 font-bold text-sm flex items-center justify-center">
                    {isHi ? "फ़ोन नंबर नहीं जोड़ा गया" : "No phone saved"}
                  </div>
                )}
              </div>
            </div>

            {/* Big Previous / Next Controls */}
            {people.length > 1 && (
              <div className="flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSpotlightIndex((i) => (i - 1 + people.length) % people.length)}
                  className="h-14 px-5 rounded-2xl bg-white border-2 border-[#CBD5E1] font-black text-base gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  {isHi ? "पिछला" : "Previous"}
                </Button>
                <span className="text-sm font-black text-[#486581]">
                  {safeIdx + 1} / {people.length}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSpotlightIndex((i) => (i + 1) % people.length)}
                  className="h-14 px-5 rounded-2xl bg-white border-2 border-[#CBD5E1] font-black text-base gap-1.5 cursor-pointer"
                >
                  {isHi ? "अगला" : "Next"}
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {people.map((person, idx) => (
              <div
                key={person.id}
                className="rounded-3xl border-2 border-[#E2EAF5] bg-white p-3.5 shadow-sm flex flex-col justify-between gap-3 hover:border-[#1E6FD9] transition-colors"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSpotlightIndex(idx);
                    setViewMode("spotlight");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSpotlightIndex(idx);
                      setViewMode("spotlight");
                    }
                  }}
                  className="cursor-pointer space-y-3 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring rounded-2xl"
                >
                  {renderPortrait(person, false)}
                  <div className="px-1 space-y-1">
                    <h4 className="font-black text-xl text-[#0F243E]">{person.name}</h4>
                    <span className="inline-block text-xs font-black text-[#1E6FD9] bg-[#EBF3FC] px-3 py-0.5 rounded-full">
                      {person.relationship}
                    </span>
                    <p className="text-sm font-medium text-[#486581] leading-relaxed pt-1">
                      {getIntroText(person)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2 px-1 pb-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => speakPerson(person)}
                    className="flex-1 h-12 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                    {isHi ? "सुनें" : "Listen"}
                  </Button>
                  {person.phone && (
                    <a
                      href={`tel:${person.phone.replace(/\s+/g, "")}`}
                      className="h-12 px-5 rounded-2xl bg-[#DCFCE7] text-[#15803D] font-black text-sm inline-flex items-center gap-1.5 hover:bg-[#BBF7D0]"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      {isHi ? "कॉल" : "Call"}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
