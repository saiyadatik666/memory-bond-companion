import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { staggerContainerVariants, staggerItemVariants, useAppReducedMotion } from "@/lib/motionTokens";
import {
  Brain,
  Pill,
  Droplet,
  Calendar,
  Mic,
  Volume2,
  CheckCircle2,
  Check,
  ChevronRight,
  WifiOff,
  AlertTriangle,
  AlertOctagon,
  Users,
  Clock,
  Sparkles,
  ArrowRight,
  Plus,
  Phone,
  MessageSquare,
  Heart,
  ShieldCheck,
  BookOpen,
  Camera,
  Home,
  Wind,
  Play,
  Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore, Medicine } from "@/lib/memoryBondStore";
import { useI18n } from "@/lib/i18n";
import { getLocalDateKey, getMedicineSlotStatuses, getMedicineStockMetrics } from "@/lib/careLogic";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { MedicinePhotoFlowModal, PillVisualBadge } from "./MedicinePhotoFlowModal";
import { YaadeinSlideshowModal } from "./YaadeinSlideshowModal";
import { PersonRecognitionModal } from "./PersonRecognitionModal";
import { OrientationCardModal } from "./OrientationCardModal";
import { AmbientCalmModal } from "./AmbientCalmModal";

const MOOD_OPTIONS = [
  { id: "happy", emoji: "😊", label: "Happy" },
  { id: "good", emoji: "🙂", label: "Good" },
  { id: "okay", emoji: "😐", label: "Okay" },
  { id: "worried", emoji: "😟", label: "Worried" },
  { id: "sad", emoji: "😢", label: "Sad" },
];

export function SeniorHome({
  store,
  onNavigate,
  onOpenSos,
  onOpenVoiceAssistant,
}: {
  store: MemoryBondStore;
  onNavigate: (tab: string) => void;
  onOpenSos: () => void;
  onOpenVoiceAssistant: () => void;
}) {
  const { t, speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const [hour, setHour] = useState<number>(9);
  const [justDrankWater, setJustDrankWater] = useState<boolean>(false);
  const [moodSavedToast, setMoodSavedToast] = useState<string | null>(null);
  const [activePhotoMed, setActivePhotoMed] = useState<Medicine | null>(null);
  const [isYaadeinOpen, setIsYaadeinOpen] = useState(false);
  const [isWhoIsThisOpen, setIsWhoIsThisOpen] = useState(false);
  const [isOrientationOpen, setIsOrientationOpen] = useState(false);
  const [isCalmOpen, setIsCalmOpen] = useState(false);
  const [checkInDone, setCheckInDone] = useState(false);
  const [refillRequested, setRefillRequested] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setHour(now.getHours());
    };
    updateTime();
    const timer = setInterval(updateTime, 60000);
    return () => clearInterval(timer);
  }, []);

  const greeting = (() => {
    if (hour < 12) return t("goodMorning") || "Good Morning";
    if (hour < 17) return t("goodAfternoon") || "Good Afternoon";
    return t("goodEvening") || "Good Evening";
  })();

  const rawName = store.profile.full_name?.trim() || "";
  const displayName = rawName.split(" ")[0] || t("friend") || "Friend";

  // Calculate routine completion safely without division by zero (local date key!)
  const todayStr = getLocalDateKey();
  const routinesDone = store.routines.filter((r) => r.done_date === todayStr).length;
  const totalRoutines = Math.max(1, store.routines.length);
  const routinePercent = Math.min(100, Math.round((routinesDone / totalRoutines) * 100));

  // Per-scheduled-dose selection (prevents duplicate taken on same slot while supporting multiple daily doses!)
  const pendingMedicine = store.medicines.find(
    (med) => !getMedicineSlotStatuses(med, store.medicineLogs).allSlotsTaken
  );
  const nextMedicine = pendingMedicine || store.medicines[0] || null;
  const nextMedSummary = nextMedicine
    ? getMedicineSlotStatuses(nextMedicine, store.medicineLogs)
    : null;
  const isMedTakenToday = nextMedSummary ? nextMedSummary.allSlotsTaken : false;
  const nextMedMetrics = nextMedicine ? getMedicineStockMetrics(nextMedicine) : null;

  const speakWelcome = () => {
    stopSpeaking();
    speakText(
      `${greeting}, ${displayName}! Ready for today's activities? Today's memory match activity is waiting for you.`,
      speechLocale || "en-IN"
    );
  };

  const handleAddWater = () => {
    store.addHydrationGlass();
    setJustDrankWater(true);
    setTimeout(() => setJustDrankWater(false), 2000);
  };

  const handleSelectMood = (moodId: string) => {
    store.setTodaysMood(moodId);
    const selected = MOOD_OPTIONS.find((m) => m.id === moodId);
    setMoodSavedToast(`Feeling ${selected?.label} ${selected?.emoji}.`);
    setTimeout(() => setMoodSavedToast(null), 3000);
  };

  const handleTakeNextMedicine = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!nextMedicine || isMedTakenToday) return;
    // Mandatory photo verification flow before ticking Taken!
    setActivePhotoMed(nextMedicine);
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-5 sm:space-y-6 pb-12 sm:pb-16 select-none box-border">
      {/* ===================================================================== */}
      {/* 1. COMPACT OFFLINE SYNC STRIP (Section 27: Unobtrusive Indicator)     */}
      {/* ===================================================================== */}
      {(!store.isOnline || store.offlineModeForced) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-3.5 py-2 flex items-center justify-between text-xs text-amber-950 font-bold shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <span>📶</span>
            <span>Offline mode active — changes will sync automatically when you're online.</span>
          </div>
          {store.syncQueue.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[11px] font-black shrink-0">
              {store.syncQueue.length} pending
            </span>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. GREETING HEADER (Section 4 & 6: "Good morning, Meena ❤️")          */}
      {/* ===================================================================== */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="pt-1 pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-[#0F243E] tracking-tight flex items-center gap-2 flex-wrap">
            <span>{greeting}, {displayName}</span>
            <span className="text-rose-500 inline-block">❤️</span>
          </h1>
          <p className="text-sm sm:text-base font-bold text-[#5B728D] mt-0.5">
            Ready for today's activities?
          </p>
        </div>

        {/* Read aloud voice trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={speakWelcome}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F4F8FD] hover:bg-[#EBF3FC] text-[#1E6FD9] border border-[#D0E2FF] text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
            title="Read greeting aloud"
            aria-label="Read greeting aloud"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Read Aloud</span>
          </button>

          <span className="text-[11px] font-semibold text-[#829AB1] hidden sm:inline">
            Caregiver connected
          </span>
        </div>
      </motion.div>

      {/* ===================================================================== */}
      {/* 3. PRIMARY ACTION: 🧠 TODAY'S MEMORY ACTIVITY (Section 6 & 32 HERO)   */}
      {/* ===================================================================== */}
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2 }}
        className="rounded-3xl bg-gradient-to-br from-[#FAF5FF] via-white to-[#F3E8FF]/60 border-2 border-purple-200/90 p-5 sm:p-6 shadow-[0_4px_20px_-4px_rgba(147,51,234,0.08)] space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-purple-700 bg-purple-100/90 px-3 py-1 rounded-full border border-purple-200">
              {isHi ? "आज का मेमोरी अभ्यास" : "Today's Memory Activity"}
            </span>
            <span className="text-xs font-bold text-[#627D98]">• {isHi ? "वैकल्पिक • कोई टाइमर नहीं" : "Optional • No Timer"}</span>
          </div>
          <span className="text-xs font-black text-purple-600 bg-white px-2.5 py-0.5 rounded-full border border-purple-100 shadow-2xs">
            {isHi ? `स्तर ${store.gameSessions[0]?.level || 1}` : `Gentle Lvl ${store.gameSessions[0]?.level || 1}`}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-purple-600 text-white flex items-center justify-center text-3xl shrink-0 shadow-md shadow-purple-600/25">
            🧠
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl font-black text-[#0F243E] tracking-tight">
              {isHi ? "मेमोरी कार्ड मिलान" : "Memory Match"}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#5B728D] mt-0.5">
              {isHi ? "सीधे कार्ड जोड़ी खेल खोलें — शांत गति से, कोई दबाव नहीं" : "Jump straight into matching familiar pairs at your own pace"}
            </p>
          </div>
        </div>

        <Button
          size="lg"
          onClick={() => onNavigate("games:card_match")}
          className="w-full h-12 sm:h-14 rounded-2xl font-black text-base bg-purple-600 hover:bg-purple-700 active:scale-98 text-white shadow-md shadow-purple-600/25 gap-2 cursor-pointer transition-all"
        >
          <span>{isHi ? "मेमोरी मैच शुरू करें" : "Start Memory Match"}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </motion.div>

      {/* ===================================================================== */}
      {/* 4. NEXT CARE TASK: 💊 MEDICINE REMINDER (Section 6, 7, 8 COMPACT)     */}
      {/* ===================================================================== */}
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2 }}
        className="rounded-3xl bg-white border-2 border-teal-200/90 p-5 sm:p-6 shadow-[0_4px_20px_-4px_rgba(13,148,136,0.06)] space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xl">💊</span>
            <h3 className="text-base sm:text-lg font-black text-[#0F243E]">Next Medicine</h3>
          </div>
          {isMedTakenToday ? (
            <span className="text-xs font-black text-emerald-700 bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-full flex items-center gap-1">
              <Check className="h-3.5 w-3.5 stroke-[3]" /> Taken
            </span>
          ) : (
            <span className="text-xs font-black text-teal-800 bg-teal-100 px-2.5 py-0.5 rounded-full">
              Scheduled
            </span>
          )}
        </div>

        {/* Medicine Photo ABOVE Name + Pill Visual Cue + Listen */}
        {nextMedicine ? (
          <div className="rounded-2xl bg-[#F4F8FD] border border-[#E2EAF5] p-3.5 space-y-3">
            {nextMedicine.photo_url ? (
              <div className="w-full h-40 rounded-xl overflow-hidden border border-white bg-white shadow-xs">
                <img
                  src={nextMedicine.photo_url}
                  alt={`Reference photo of ${nextMedicine.name}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="flex items-center gap-3 bg-white rounded-xl border border-[#E2EAF5] p-3">
                <PillVisualBadge color={nextMedicine.pill_color} shape={nextMedicine.pill_shape} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-[#0369A1]">
                    {(nextMedicine.pill_color || "Standard")} {nextMedicine.pill_shape || nextMedicine.unit}
                  </div>
                  <div className="text-[11px] font-semibold text-[#5B728D]">
                    {nextMedicine.visual_cue || "Tap Take Medicine to send wrapper photo"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      `${nextMedicine.name}. ${nextMedicine.pill_color || ""} ${nextMedicine.pill_shape || nextMedicine.unit}. ${nextMedicine.quantity_label || nextMedicine.dosage}. Time ${nextMedicine.times?.[0] || ""}.`,
                      speechLocale || "en-IN",
                    )
                  }
                  aria-label="Listen to medicine details"
                  className="h-10 px-3 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] text-xs font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Volume2 className="h-4 w-4" /> Listen
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="font-black text-base text-[#0F243E] truncate">{nextMedicine.name}</div>
                <div className="text-xs font-bold text-[#0F766E] truncate">
                  {nextMedicine.quantity_label || nextMedicine.dosage}
                </div>
              </div>
              <div className="text-xs font-extrabold text-teal-800 bg-white px-3 py-1.5 rounded-xl border border-teal-200 shadow-2xs shrink-0">
                {nextMedSummary?.nextPendingSlot || nextMedicine.times?.[0] || (isHi ? "निर्धारित" : "Scheduled")}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-2xl bg-[#F4F8FD] border border-[#E2EAF5] text-sm font-semibold text-[#5B728D]">
            {isHi ? "अभी कोई दवा नहीं जोड़ी गई है।" : "No medicines scheduled yet. Add them in Medicines."}
          </div>
        )}

        {/* Action Buttons: strictly stacked vertically on narrow screens, zero overflow */}
        <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
          {nextMedicine && (
            <Button
              size="lg"
              onClick={handleTakeNextMedicine}
              disabled={isMedTakenToday}
              className={`w-full sm:flex-1 h-12 rounded-2xl font-black text-sm sm:text-base gap-2 cursor-pointer transition-all shadow-xs ${
                isMedTakenToday
                  ? "bg-emerald-600 text-white opacity-90 cursor-default"
                  : "bg-teal-600 hover:bg-teal-700 active:scale-98 text-white shadow-teal-600/20"
              }`}
            >
              {isMedTakenToday ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{isHi ? "आज की सभी खुराक ली जा चुकीं" : "All Today's Doses Taken"}</span>
                </>
              ) : (
                <>
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isHi
                      ? `दवा लें (${nextMedSummary?.nextPendingSlot || "अभी"})`
                      : `Take Medicine (${nextMedSummary?.nextPendingSlot || "Now"})`}
                  </span>
                </>
              )}
            </Button>
          )}

          {nextMedicine && nextMedMetrics?.isLowStock && (
            <Button
              variant="outline"
              onClick={() => {
                store.requestMedicineRefill(nextMedicine.id);
                setRefillRequested(true);
                setTimeout(() => setRefillRequested(false), 3000);
              }}
              className="w-full sm:w-auto h-12 px-4 rounded-2xl font-black text-xs border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 gap-1.5 cursor-pointer"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {refillRequested
                ? isHi ? "स्थानीय अनुरोध दर्ज" : "Saved Locally"
                : isHi ? "रिफिल अनुरोध" : "Request Refill"}
            </Button>
          )}

          <Button
            variant="outline"
            onClick={() => onNavigate("medicines")}
            className="w-full sm:w-auto h-12 px-4 rounded-2xl font-bold text-xs sm:text-sm text-[#486581] hover:text-[#0F243E] border-[#E2EAF5] cursor-pointer"
          >
            View Schedule
          </Button>
        </div>
      </motion.div>

      {/* ===================================================================== */}
      {/* 5. TODAY'S PROGRESS: 💧 HYDRATION & 🧩 ROUTINE (Section 6, 9, 10)     */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* HYDRATION CARD (Compact 5 / 8 glasses with droplets) */}
        <div className="rounded-3xl bg-white border border-sky-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xl">💧</span>
              <h3 className="text-base font-black text-[#0F243E]">Hydration</h3>
            </div>
            <span className="text-sm font-black text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
              {store.hydrationGlasses} / {store.hydrationTarget} glasses
            </span>
          </div>

          {/* Visual 8-glass indicators */}
          <div className="grid grid-cols-8 gap-1.5 py-1">
            {Array.from({ length: store.hydrationTarget }).map((_, idx) => {
              const filled = idx < store.hydrationGlasses;
              return (
                <div
                  key={idx}
                  className={`h-8 rounded-lg flex items-center justify-center transition-all ${
                    filled
                      ? "bg-sky-500 text-white shadow-2xs"
                      : "bg-sky-50 border border-sky-200 text-sky-300"
                  }`}
                >
                  <Droplet className={`h-4 w-4 ${filled ? "fill-white" : ""}`} />
                </div>
              );
            })}
          </div>

          <Button
            size="sm"
            onClick={handleAddWater}
            className="w-full h-11 rounded-xl font-black text-xs sm:text-sm bg-sky-600 hover:bg-sky-700 active:scale-98 text-white shadow-xs gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{isHi ? "1 गिलास पानी जोड़ें" : "Add Water"}</span>
          </Button>
        </div>

        {/* ACTIVITIES CARD (Compact 3 / 5 completed) */}
        <div className="rounded-3xl bg-white border border-amber-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xl">🧩</span>
              <h3 className="text-base font-black text-[#0F243E]">Activities</h3>
            </div>
            <span className="text-sm font-black text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
              {routinesDone} / {totalRoutines} done
            </span>
          </div>

          {/* Progress bar */}
          <div className="space-y-1 py-1">
            <div className="w-full bg-amber-100 rounded-full h-2.5 overflow-hidden">
              <div
                className="bg-amber-500 h-2.5 rounded-full transition-all duration-500"
                style={{ width: `${routinePercent}%` }}
              />
            </div>
            <div className="text-[11px] font-semibold text-[#5B728D] flex justify-between">
              <span>Daily Routine</span>
              <span>{routinePercent}% Completed</span>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate("routine")}
            className="w-full h-11 rounded-xl font-black text-xs sm:text-sm text-amber-900 border-amber-300 hover:bg-amber-50 active:scale-98 shadow-xs cursor-pointer"
          >
            View Routine →
          </Button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MEMORY & COMFORT HUB (Yaadein, Ye Kaun Hain?, Ghar Ka Rasta, Calm Breathing, Yoga) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base sm:text-lg font-black text-[#0F243E]">
            {isHi ? "यादें, परिवार, योग व सुरक्षा" : "Memory, Yoga, Safety & Comfort"}
          </h3>
          <button
            type="button"
            onClick={() => {
              store.recordCheckIn();
              setCheckInDone(true);
              setTimeout(() => setCheckInDone(false), 3000);
            }}
            className="h-10 px-4 rounded-full bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {checkInDone
              ? isHi ? "चेक-इन दर्ज!" : "Checked In!"
              : isHi ? "मैं ठीक हूँ (चेक-इन)" : "I Am Fine (Check-In)"}
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={() => setIsYaadeinOpen(true)}
            className="p-4 rounded-2xl bg-white border border-[#E2EAF5] hover:border-[#F59E0B] text-left shadow-2xs cursor-pointer flex flex-col gap-2 min-h-[104px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-[#0F243E]">
                {isHi ? "यादें स्लाइडशो" : "Yaadein Slideshow"}
              </div>
              <div className="text-[11px] font-semibold text-[#5B728D]">
                {isHi ? "तस्वीरें व मधुर धुन" : "Photos & soft tone"}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsWhoIsThisOpen(true)}
            className="p-4 rounded-2xl bg-white border border-[#E2EAF5] hover:border-[#1E6FD9] text-left shadow-2xs cursor-pointer flex flex-col gap-2 min-h-[104px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EBF3FC] text-[#1E6FD9] flex items-center justify-center">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-[#0F243E]">
                {isHi ? "ये कौन हैं?" : "Who Is This?"}
              </div>
              <div className="text-[11px] font-semibold text-[#5B728D]">
                {isHi ? "बड़े फ़ोटो से पहचानें" : "Large family photos"}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("yoga")}
            className="p-4 rounded-2xl bg-white border border-[#E2EAF5] hover:border-[#059669] text-left shadow-2xs cursor-pointer flex flex-col gap-2 min-h-[104px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#059669] flex items-center justify-center text-xl" aria-hidden="true">
              🧘
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-[#0F243E]">
                {isHi ? "योग व हल्का व्यायाम" : "Yoga & Movement"}
              </div>
              <div className="text-[11px] font-semibold text-[#5B728D]">
                {isHi ? "सूर्य नमस्कार व स्ट्रेच" : "Caregiver-guided reps"}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsOrientationOpen(true)}
            className="p-4 rounded-2xl bg-white border border-[#E2EAF5] hover:border-[#16A34A] text-left shadow-2xs cursor-pointer flex flex-col gap-2 min-h-[104px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center">
              <Home className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-[#0F243E]">
                {isHi ? "घर का रास्ता" : "Home Guide"}
              </div>
              <div className="text-[11px] font-semibold text-[#5B728D]">
                {isHi ? "तारीख, पता व कॉल" : "Date, address & call"}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsCalmOpen(true)}
            className="p-4 rounded-2xl bg-white border border-[#E2EAF5] hover:border-[#0F766E] text-left shadow-2xs cursor-pointer flex flex-col gap-2 min-h-[104px]"
          >
            <div className="w-10 h-10 rounded-xl bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center">
              <Wind className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-[#0F243E]">
                {isHi ? "शांत श्वास" : "Calm Breathing"}
              </div>
              <div className="text-[11px] font-semibold text-[#5B728D]">
                {isHi ? "नींद से पहले आराम" : "Relax before sleep"}
              </div>
            </div>
          </button>
        </div>

        {/* Latest Family Voice Postcards */}
        {(store.voicePostcards || []).length > 0 && (
          <div className="rounded-3xl border border-[#BAE6FD] bg-[#F0F9FF] p-4 sm:p-5 space-y-2.5">
            <div className="text-xs font-black uppercase tracking-wider text-[#0369A1]">
              {isHi ? "परिवार के संदेश" : "Family Voice Postcards"}
            </div>
            {(store.voicePostcards || []).slice(0, 2).map((vp) => (
              <div
                key={vp.id}
                className="rounded-2xl bg-white border border-[#E2EAF5] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black text-[#0F243E]">
                    {vp.from_name} <span className="text-xs font-semibold text-[#5B728D]">({vp.relationship})</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#486581] mt-0.5">{vp.message_text}</p>
                </div>
                {vp.audio_data_url ? (
                  <audio controls src={vp.audio_data_url} className="h-9 max-w-[190px]" />
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      store.markVoicePostcardListened(vp.id);
                      speakText(`${vp.from_name} says: ${vp.message_text}`, speechLocale || "en-IN");
                    }}
                    className="h-11 px-4 rounded-xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-xs gap-1.5 cursor-pointer shrink-0"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {isHi ? "संदेश सुनें" : "Play Wish"}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. MOOD CHECK-IN (Section 8: How are you feeling today? ❤️)           */}
      {/* ===================================================================== */}
      <div className="rounded-3xl bg-white border border-[#E2EAF5] p-4 sm:p-5 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-black text-[#0F243E] flex items-center gap-1.5">
            <span>How are you feeling today?</span>
            <span className="text-rose-500">❤️</span>
          </h3>
          {moodSavedToast && (
            <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 animate-in fade-in">
              {moodSavedToast}
            </span>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {MOOD_OPTIONS.map((opt) => {
            const isSelected = store.todaysMood === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectMood(opt.id)}
                className={`p-2 sm:p-3 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1 active:scale-95 min-h-[64px] sm:min-h-[72px] ${
                  isSelected
                    ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/40 shadow-xs"
                    : "bg-[#F8FAFD] border-[#E2EAF5] hover:bg-[#F0F5FB]"
                }`}
              >
                <span className="text-2xl sm:text-3xl">{opt.emoji}</span>
                <span
                  className={`text-[11px] sm:text-xs font-bold truncate ${
                    isSelected ? "text-amber-950 font-black" : "text-[#5B728D]"
                  }`}
                >
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 6. QUICK ACCESS (Play Games, My Reminders, Family, Cultural Hub)      */}
      {/* ===================================================================== */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div>
            <h3 className="text-base sm:text-lg font-black text-[#0F243E] tracking-tight flex items-center gap-1.5">
              <span>Quick Access</span>
              <Sparkles className="h-4 w-4 text-amber-500" />
            </h3>
            <p className="text-xs sm:text-sm font-semibold text-[#5B728D]">
              Your most important daily activities
            </p>
          </div>
        </div>

        {/* 2x2 Grid on Mobile, 4-in-a-row on Desktop */}
        <motion.div
          variants={staggerContainerVariants}
          initial="hidden"
          animate="show"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5"
        >
          {/* Card 1: 🧠 Play Games */}
          <motion.button
            variants={staggerItemVariants}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onNavigate("games")}
            className="group p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl bg-white border-2 border-[#E2EAF5] hover:border-primary hover:bg-primary/5 text-left transition-all cursor-pointer shadow-2xs hover:shadow-xs flex flex-col justify-between min-h-[100px] sm:min-h-[110px]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-xl group-hover:scale-105 transition-transform shrink-0">
                🎮
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-primary/10 text-primary hidden sm:inline">
                  {t("play") || "Play"}
                </span>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
            </div>
            <div className="mt-2 min-w-0">
              <div className="text-xs sm:text-sm font-black text-foreground group-hover:text-primary truncate">
                {t("games") || "Memory Games"}
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-muted-foreground truncate">
                12 Calm Activities
              </div>
            </div>
          </motion.button>

          {/* Card 2: 💊 My Reminders */}
          <motion.button
            variants={staggerItemVariants}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onNavigate("reminders")}
            className="group p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl bg-white border border-[#E2EAF5] hover:border-teal-300 hover:bg-teal-50/30 text-left transition-all cursor-pointer shadow-2xs hover:shadow-xs flex flex-col justify-between min-h-[96px] sm:min-h-[104px]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center text-lg sm:text-xl group-hover:scale-105 transition-transform shrink-0">
                💊
              </div>
              <ChevronRight className="h-4 w-4 text-[#829AB1]/60 group-hover:text-teal-600 group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>
            <div className="mt-2 min-w-0">
              <div className="text-xs sm:text-sm font-black text-[#0F243E] group-hover:text-teal-900 truncate">
                My Reminders
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-[#5B728D] truncate">
                Medicines & tasks
              </div>
            </div>
          </motion.button>

          {/* Card 3: ❤️ Family */}
          <motion.button
            variants={staggerItemVariants}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => onNavigate("family_tree")}
            className="group p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl bg-white border border-[#E2EAF5] hover:border-rose-300 hover:bg-rose-50/30 text-left transition-all cursor-pointer shadow-2xs hover:shadow-xs flex flex-col justify-between min-h-[96px] sm:min-h-[104px]"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center text-lg sm:text-xl group-hover:scale-105 transition-transform shrink-0">
                ❤️
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 hidden sm:inline">
                  Priya ❤️
                </span>
                <ChevronRight className="h-4 w-4 text-[#829AB1]/60 group-hover:text-rose-600 group-hover:translate-x-0.5 transition-all" />
              </div>
            </div>
            <div className="mt-2 min-w-0">
              <div className="text-xs sm:text-sm font-black text-[#0F243E] group-hover:text-rose-900 truncate">
                Family
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-[#5B728D] truncate">
                Connect with loved ones
              </div>
            </div>
          </motion.button>

          {/* Card 4: 🌍 Cultural Hub */}
          {(() => {
            const userInterests = store.profile?.interests || [];
            let culturalSuggestion = "Culture, stories & traditions";
            let culturalBadge = "Explore";
            if (userInterests.includes("stories")) {
              culturalSuggestion = "Folk stories & inspiring tales";
              culturalBadge = "Stories ✨";
            } else if (userInterests.includes("music")) {
              culturalSuggestion = "Traditional songs & bhajans";
              culturalBadge = "Music 🎵";
            } else if (userInterests.includes("culture")) {
              culturalSuggestion = "Heritage & sacred traditions";
              culturalBadge = "Heritage 🛕";
            } else if (userInterests.includes("cooking")) {
              culturalSuggestion = "Traditional tastes & recipes";
              culturalBadge = "Taste 🍲";
            }

            return (
              <motion.button
                variants={staggerItemVariants}
                whileHover={{ y: -3, scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => onNavigate("cultural")}
                className="group p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl bg-white border-2 border-[#E2EAF5] hover:border-amber-400 hover:bg-amber-50/20 text-left transition-all cursor-pointer shadow-2xs hover:shadow-xs flex flex-col justify-between min-h-[100px] sm:min-h-[110px]"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-xl group-hover:scale-105 transition-transform shrink-0">
                    🌍
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 hidden sm:inline">
                      {culturalBadge}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-amber-700 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
                <div className="mt-2 min-w-0">
                  <div className="text-xs sm:text-sm font-black text-foreground group-hover:text-amber-900 truncate">
                    {t("culturalHub") || "Cultural Hub"}
                  </div>
                  <div className="text-[10px] sm:text-xs font-semibold text-muted-foreground truncate">
                    {culturalSuggestion}
                  </div>
                </div>
              </motion.button>
            );
          })()}
        </motion.div>
      </div>

        {/* 🛣️ Road & Travel Help — India-focused Live System */}
        <div className="w-full p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-sky-50 via-white to-blue-50/50 border-2 border-sky-200 shadow-xs space-y-3.5 mt-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center text-2xl shrink-0 shadow-md">
                🛣️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-base sm:text-lg font-black text-[#0F243E]">
                    ROAD & TRAVEL HELP
                  </h4>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">
                    India Live
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[#5B728D] mt-0.5">
                  Check your road, route and weather before you travel.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate("ner_logistics")}
              className="rounded-xl font-black text-xs text-sky-700 border-sky-300 hover:bg-sky-50 shrink-0 cursor-pointer"
            >
              Open Map →
            </Button>
          </div>

          {/* Genuine Action Buttons (Requirement 20) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onNavigate("ner_logistics");
                setTimeout(() => {
                  window.dispatchEvent(
                    new CustomEvent("mb_voice_travel_action", { detail: { action: "road" } })
                  );
                }, 300);
              }}
              className="p-2.5 sm:p-3 rounded-2xl bg-white border border-sky-200 hover:border-sky-400 hover:bg-sky-50 text-left transition-all cursor-pointer flex flex-col justify-between shadow-2xs active:scale-95"
            >
              <span className="text-lg">🛣️</span>
              <div className="mt-1.5">
                <span className="text-xs font-black text-[#0F243E] block">CHECK ROAD</span>
                <span className="text-[10px] font-semibold text-[#5B728D]">Verified alerts</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onNavigate("ner_logistics");
                setTimeout(() => {
                  window.dispatchEvent(
                    new CustomEvent("mb_voice_travel_action", { detail: { action: "weather" } })
                  );
                }, 300);
              }}
              className="p-2.5 sm:p-3 rounded-2xl bg-white border border-sky-200 hover:border-sky-400 hover:bg-sky-50 text-left transition-all cursor-pointer flex flex-col justify-between shadow-2xs active:scale-95"
            >
              <span className="text-lg">🌦️</span>
              <div className="mt-1.5">
                <span className="text-xs font-black text-[#0F243E] block">CHECK WEATHER</span>
                <span className="text-[10px] font-semibold text-[#5B728D]">Live conditions</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onNavigate("ner_logistics");
                setTimeout(() => {
                  window.dispatchEvent(
                    new CustomEvent("mb_voice_travel_action", { detail: { action: "hospital" } })
                  );
                }, 300);
              }}
              className="p-2.5 sm:p-3 rounded-2xl bg-white border border-rose-200 hover:border-rose-400 hover:bg-rose-50 text-left transition-all cursor-pointer flex flex-col justify-between shadow-2xs active:scale-95"
            >
              <span className="text-lg">🏥</span>
              <div className="mt-1.5">
                <span className="text-xs font-black text-rose-950 block">FIND HOSPITAL</span>
                <span className="text-[10px] font-semibold text-rose-800">Nearest medical</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                onNavigate("ner_logistics");
                setTimeout(() => {
                  window.dispatchEvent(
                    new CustomEvent("mb_voice_travel_action", { detail: { action: "route" } })
                  );
                }, 300);
              }}
              className="p-2.5 sm:p-3 rounded-2xl bg-white border border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50 text-left transition-all cursor-pointer flex flex-col justify-between shadow-2xs active:scale-95"
            >
              <span className="text-lg">🧭</span>
              <div className="mt-1.5">
                <span className="text-xs font-black text-indigo-950 block">PLAN ROUTE</span>
                <span className="text-[10px] font-semibold text-indigo-800">Driving navigation</span>
              </div>
            </button>
          </div>
        </div>

      {/* Companion Feature Modals */}
      {activePhotoMed && (
        <MedicinePhotoFlowModal
          medicine={activePhotoMed}
          store={store}
          onClose={() => setActivePhotoMed(null)}
        />
      )}
      <YaadeinSlideshowModal
        isOpen={isYaadeinOpen}
        onClose={() => setIsYaadeinOpen(false)}
        store={store}
      />
      <PersonRecognitionModal
        isOpen={isWhoIsThisOpen}
        onClose={() => setIsWhoIsThisOpen(false)}
        store={store}
      />
      <OrientationCardModal
        isOpen={isOrientationOpen}
        onClose={() => setIsOrientationOpen(false)}
        store={store}
      />
      <AmbientCalmModal
        isOpen={isCalmOpen}
        onClose={() => setIsCalmOpen(false)}
      />
    </div>
  );
}
