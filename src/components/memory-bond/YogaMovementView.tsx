import { useMemo, useState } from "react";
import {
  Play,
  Images,
  Volume2,
  Plus,
  ShieldAlert,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Clock,
  Leaf,
  AlertTriangle,
  History,
  Flame,
  Minus,
  ExternalLink,
  Dumbbell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryBondStore, YogaExercise } from "@/lib/memoryBondStore";
import { getLocalDateKey } from "@/lib/careLogic";
import {
  getWeeklyPracticeSummary,
  loadFitnessProgress,
  saveFitnessProgress,
  type FitnessActivity,
  type FitnessCategory,
  type FitnessProgressState,
  FITNESS_CATEGORIES,
  FITNESS_LIBRARY,
} from "@/lib/fitnessLibrary";
import {
  playNotificationSong,
  requestNotificationPermission,
  sendDeviceNotification,
} from "@/lib/notificationService";
import { PoseVisual } from "./fitness/PoseVisual";
import { FitnessVideoModal } from "./fitness/FitnessVideoModal";
import { FitnessStepModal } from "./fitness/FitnessStepModal";
import { FitnessPracticeModal } from "./fitness/FitnessPracticeModal";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

/**
 * Memory Bond — Flagship "Learn & Practice" Redesign.
 * Soft mint & white aesthetic matching reference screenshot:
 * - Working 8-category filter bar
 * - 2-column desktop / 1-column mobile cards with Video | Step-by-step photos toggle
 * - 3-column numbered step thumbnail strip with emerald active border & caption bar
 * - Interactive Video Modal, Step-by-Step Photo + Common Mistakes Modal, Distraction-Free Practice Mode
 * - Daily goal, 7-day weekly progress bar chart, Continue Where You Left Off, Activity History
 * - Preserves Caregiver "Assign Custom Exercise" workflow & store.yogaExercises
 * - Generous pb-36 bottom clearance so floating SOS/Voice AI buttons never overlap controls
 */
export function YogaMovementView({ store }: { store: MemoryBondStore }) {
  const { speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const isGu = lang === "gu";
  const isCaregiver = store.profile.role !== "senior";
  const userId = store.profile.id || "default";
  const todayKey = getLocalDateKey();

  const [selectedCategory, setSelectedCategory] = useState<FitnessCategory>("all");
  const [cardMode, setCardMode] = useState<Record<string, "video" | "photos">>({});
  const [activeStepByCard, setActiveStepByCard] = useState<Record<string, number>>({});
  const [videoModalActivity, setVideoModalActivity] = useState<FitnessActivity | null>(null);
  const [stepModalState, setStepModalState] = useState<{ activity: FitnessActivity; stepIndex: number } | null>(null);
  const [practiceActivity, setPracticeActivity] = useState<FitnessActivity | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const [progress, setProgress] = useState<FitnessProgressState>(() => loadFitnessProgress(userId));

  // Caregiver Assign Custom Exercise modal state (preserved from previous version)
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<YogaExercise["category"]>("yoga");
  const [targetCount, setTargetCount] = useState("3");
  const [unit, setUnit] = useState<YogaExercise["unit"]>("rounds");
  const [preferredTime, setPreferredTime] = useState("07:30");
  const [instructions, setInstructions] = useState("");
  const [safetyNote, setSafetyNote] = useState("");

  const persistProgress = (next: FitnessProgressState) => {
    setProgress(next);
    saveFitnessProgress(next, userId);
  };

  const filteredActivities = useMemo(() => {
    if (selectedCategory === "all") return FITNESS_LIBRARY;
    return FITNESS_LIBRARY.filter((a) => a.categories.includes(selectedCategory));
  }, [selectedCategory]);

  // Any custom caregiver-assigned exercises NOT matching the built-in catalog IDs
  const catalogIds = useMemo(() => new Set(FITNESS_LIBRARY.map((a) => a.id)), []);
  const customAssignedExercises = useMemo(
    () => (store.yogaExercises || []).filter((ex) => !catalogIds.has(ex.id)),
    [store.yogaExercises, catalogIds],
  );

  // Sync completion counts from store.yogaExercises + local practice history
  const todayHistory = useMemo(
    () => progress.history.filter((h) => h.dateKey === todayKey),
    [progress.history, todayKey],
  );
  const todayMinutes = useMemo(
    () => todayHistory.reduce((sum, h) => sum + (h.minutes || 0), 0),
    [todayHistory],
  );
  const completedIdsToday = useMemo(() => {
    const s = new Set<string>();
    for (const h of todayHistory) s.add(h.activityId);
    for (const ex of store.yogaExercises || []) {
      if (ex.completed_date === todayKey && (ex.completed_count || 0) >= ex.target_count) {
        s.add(ex.id);
      }
    }
    return s;
  }, [todayHistory, store.yogaExercises, todayKey]);

  const weeklySummary = useMemo(
    () => getWeeklyPracticeSummary(progress.history),
    [progress.history],
  );
  const maxWeeklyCount = Math.max(1, ...weeklySummary.map((d) => d.count));

  const lastActivity = useMemo(
    () => FITNESS_LIBRARY.find((a) => a.id === progress.lastActivityId) || null,
    [progress.lastActivityId],
  );

  const getActivityTitle = (act: FitnessActivity) =>
    isHi ? act.nameHi : isGu ? act.nameGu : act.name;

  const getStepTitle = (act: FitnessActivity, idx: number) => {
    const step = act.steps[idx % act.steps.length]!;
    return isHi ? step.titleHi : isGu ? step.titleGu : step.title;
  };

  const getStepInstruction = (act: FitnessActivity, idx: number) => {
    const step = act.steps[idx % act.steps.length]!;
    return isHi ? step.instructionHi : isGu ? step.instructionGu : step.instruction;
  };

  const getTodayRepProgress = (act: FitnessActivity) => {
    const matched = (store.yogaExercises || []).find((ex) => ex.id === act.id);
    const storeCount = matched && matched.completed_date === todayKey ? matched.completed_count || 0 : 0;
    const historyCount = todayHistory
      .filter((h) => h.activityId === act.id)
      .reduce((sum, h) => sum + (h.repsCompleted || 0), 0);
    return Math.max(storeCount, historyCount);
  };

  const handleOpenPractice = (act: FitnessActivity) => {
    persistProgress({ ...progress, lastActivityId: act.id });
    setPracticeActivity(act);
  };

  const handleCompletePractice = (act: FitnessActivity, repsCompleted: number, minutesElapsed: number) => {
    // Save in local history (watching video NEVER calls this!)
    const entry = {
      id: `fit-${Date.now()}`,
      activityId: act.id,
      activityName: act.name,
      minutes: minutesElapsed,
      repsCompleted,
      dateKey: todayKey,
      completedAt: new Date().toISOString(),
    };
    persistProgress({
      ...progress,
      lastActivityId: act.id,
      history: [entry, ...progress.history].slice(0, 60),
    });

    // Also advance store.yogaExercises if linked so Caregiver dashboard & SeniorHome reflect completion
    const matched = (store.yogaExercises || []).find((ex) => ex.id === act.id);
    if (matched) {
      for (let i = 0; i < Math.min(repsCompleted, matched.target_count); i++) {
        store.incrementYogaProgress(matched.id);
      }
    }

    setPracticeActivity(null);
  };

  const handleSaveCustomVideoUrl = (activityId: string, url: string) => {
    const nextUrls = { ...progress.customVideoUrls };
    if (url) nextUrls[activityId] = url;
    else delete nextUrls[activityId];
    persistProgress({ ...progress, customVideoUrls: nextUrls });
  };

  const handleListenCard = (act: FitnessActivity) => {
    stopSpeaking();
    const idx = activeStepByCard[act.id] ?? 0;
    const msg = `${getActivityTitle(act)}. ${getStepTitle(act, idx)}. ${getStepInstruction(act, idx)}`;
    speakText(msg, speechLocale || (isHi ? "hi-IN" : isGu ? "gu-IN" : "en-IN"));
  };

  const handleAssignCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const count = Math.max(1, Number(targetCount) || 1);
    store.addYogaExercise({
      name: name.trim(),
      name_hi: name.trim(),
      category,
      target_count: count,
      unit,
      preferred_time: preferredTime,
      instructions: instructions.trim() || "Move slowly and breathe deeply at your own comfort.",
      instructions_hi: instructions.trim() || "धीरे-धीरे और गहरी साँस लेते हुए अपने आराम के अनुसार करें।",
      safety_note: safetyNote.trim() || "Stop immediately if dizzy, short of breath, or uncomfortable.",
      safety_note_hi: safetyNote.trim() || "चक्कर आने या असुविधा होने पर तुरंत रुक जाएँ।",
      assigned_by: store.profile.full_name || "Caregiver",
    });
    setName("");
    setTargetCount("3");
    setInstructions("");
    setSafetyNote("");
    setIsAddOpen(false);
  };

  const formatUnit = (u: "rounds" | "reps" | "minutes") =>
    u === "rounds"
      ? isHi ? "राउंड" : isGu ? "રાઉન્ડ" : "rounds"
      : u === "minutes"
        ? isHi ? "मिनट" : isGu ? "મિનિટ" : "min"
        : isHi ? "बार" : isGu ? "વાર" : "reps";

  const goalPct = Math.min(100, Math.round((completedIdsToday.size / Math.max(1, progress.dailyGoal)) * 100));

  return (
    <div className="w-full max-w-[1200px] mx-auto px-3 sm:px-6 pb-36 box-border">
      {/* Aesthetic Soft Mint & White Wellness Canvas */}
      <div className="rounded-[28px] sm:rounded-[34px] bg-gradient-to-b from-[#E8FAF1] via-[#F5FCF9] to-white border border-emerald-100/90 p-4 sm:p-8 shadow-[0_12px_40px_-16px_rgba(4,120,87,0.12)] space-y-6">
        {/* Centered Flagship Hero Header */}
        <header className="text-center space-y-2 relative pt-1">
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight text-[#0F243E]">
            {isHi ? "सीखें और अभ्यास करें" : isGu ? "શીખો અને અભ્યાસ કરો" : "Learn & Practice"}
          </h2>
          <p className="text-sm sm:text-lg font-semibold text-[#334E68] max-w-xl mx-auto">
            {isHi
              ? "पहले डेमो देखें, फिर अपनी सहज गति से साथ-साथ अभ्यास करें।"
              : isGu
                ? "પહેલા ડેમો જુઓ, પછી તમારી સરળ ગતિએ અભ્યાસ કરો."
                : "Watch a demo, then follow along at your pace."}
          </p>

          {/* 8 Working Category Filter Pills */}
          <div
            role="tablist"
            aria-label={isHi ? "अभ्यास श्रेणियाँ" : "Activity categories"}
            className="flex flex-wrap items-center justify-center gap-2 pt-3"
          >
            {FITNESS_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`min-h-10 px-4 sm:px-5 rounded-full text-xs sm:text-sm font-black transition-all cursor-pointer border ${
                    active
                      ? "bg-[#047857] text-white border-[#047857] shadow-sm"
                      : "bg-[#E6F7F0] text-[#0F243E] border-emerald-200/70 hover:bg-[#D1FAE5]"
                  }`}
                >
                  {isHi ? cat.labelHi : isGu ? cat.labelGu : cat.labelEn}
                </button>
              );
            })}
          </div>
        </header>

        {/* Daily Progress, 7-Day Weekly Chart, Continue Where Left Off & Caregiver Assign */}
        <section
          aria-label={isHi ? "दैनिक प्रगति" : "Daily progress tracker"}
          className="rounded-[24px] bg-white border border-emerald-100 shadow-xs p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
        >
          {/* Today Goal */}
          <div className="lg:col-span-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-800 inline-flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                {isHi ? "आज का लक्ष्य" : "Today's Goal"}
              </span>
              <div className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 rounded-full px-1 py-0.5">
                <button
                  type="button"
                  onClick={() => persistProgress({ ...progress, dailyGoal: Math.max(1, progress.dailyGoal - 1) })}
                  aria-label="Decrease daily goal"
                  className="h-6 w-6 rounded-full hover:bg-emerald-200/60 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="text-xs font-black px-1.5 text-[#0F243E]">{progress.dailyGoal}</span>
                <button
                  type="button"
                  onClick={() => persistProgress({ ...progress, dailyGoal: Math.min(10, progress.dailyGoal + 1) })}
                  aria-label="Increase daily goal"
                  className="h-6 w-6 rounded-full hover:bg-emerald-200/60 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black text-[#0F243E]">
                {completedIdsToday.size} / {progress.dailyGoal}{" "}
                <span className="text-xs font-bold text-[#5B728D]">
                  {isHi ? "पूर्ण" : "done"}
                </span>
              </div>
              <div className="text-xs font-extrabold text-emerald-700">
                {todayMinutes} {isHi ? "मिनट आज" : "min today"}
              </div>
            </div>
            <div className="w-full h-2.5 rounded-full bg-emerald-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#047857] transition-all duration-300"
                style={{ width: `${goalPct}%` }}
              />
            </div>
          </div>

          {/* 7-Day Weekly Bar Chart */}
          <div className="lg:col-span-4 space-y-1.5 lg:border-x lg:border-emerald-100 lg:px-4">
            <div className="text-xs font-black uppercase tracking-wider text-[#486581]">
              {isHi ? "पिछले 7 दिन" : "Weekly Practice (7 days)"}
            </div>
            <div className="grid grid-cols-7 gap-1.5 items-end h-14 pt-1">
              {weeklySummary.map((d) => {
                const hPct = d.count > 0 ? Math.max(24, Math.round((d.count / maxWeeklyCount) * 100)) : 12;
                const isToday = d.dateKey === todayKey;
                return (
                  <div
                    key={d.dateKey}
                    className="flex flex-col items-center justify-end h-full gap-1"
                    title={`${d.label}: ${d.count} sessions (${d.minutes} min)`}
                  >
                    <div className="w-full h-9 flex items-end justify-center">
                      <div
                        className={`w-full max-w-[20px] rounded-t-md transition-all ${
                          d.count > 0
                            ? "bg-[#059669]"
                            : isToday
                              ? "bg-emerald-200"
                              : "bg-slate-200"
                        }`}
                        style={{ height: `${hPct}%` }}
                      />
                    </div>
                    <span className={`text-[10px] font-bold leading-none ${isToday ? "text-emerald-800" : "text-[#5B728D]"}`}>
                      {d.label.slice(0, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Actions: Continue, History, Assign */}
          <div className="lg:col-span-4 flex flex-wrap items-center justify-start lg:justify-end gap-2">
            {lastActivity && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleOpenPractice(lastActivity)}
                className="min-h-10 rounded-full border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 font-black text-xs gap-1.5 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {isHi ? "जारी रखें:" : "Continue:"} {getActivityTitle(lastActivity)}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await requestNotificationPermission();
                playNotificationSong("yoga", "morning_flute");
                sendDeviceNotification(
                  isHi ? "योग अलर्ट तैयार है!" : "Yoga Reminder Active!",
                  {
                    body: isHi
                      ? "हर रोज़ आपके योग के समय ऐसी ही शांत बांसुरी की धुन के साथ मोबाइल नोटिफिकेशन आएगा।"
                      : "Daily Yoga reminders will alert your phone with this calm morning flute melody.",
                    icon: "/images/yoga/surya_step1.jpg",
                    soundChime: false,
                  }
                );
              }}
              className="min-h-10 rounded-full border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-950 font-black text-xs gap-1.5 cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isHi ? "योग अलर्ट व धुन टेस्ट" : "Yoga Alert & Song"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowHistory((v) => !v)}
              className="min-h-10 rounded-full border-slate-200 bg-white font-bold text-xs gap-1.5 cursor-pointer"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              {isHi ? `इतिहास (${progress.history.length})` : `History (${progress.history.length})`}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsAddOpen(true)}
              className="min-h-10 rounded-full bg-[#0F243E] hover:bg-[#1E3A5F] text-white font-black text-xs gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {isHi
                ? isCaregiver ? "अभ्यास सेट करें" : "नया जोड़ें"
                : isCaregiver ? "Assign Exercise" : "Add Exercise"}
            </Button>
          </div>
        </section>

        {/* Collapsible Activity History */}
        {showHistory && (
          <div className="rounded-[22px] bg-white border border-emerald-200 p-4 space-y-2.5">
            <h3 className="text-sm font-black text-[#0F243E]">
              {isHi ? "हाल के पूर्ण अभ्यास" : "Recent Completed Sessions"}
            </h3>
            {progress.history.length === 0 ? (
              <p className="text-xs font-semibold text-[#5B728D]">
                {isHi
                  ? "अभी कोई सत्र पूरा नहीं हुआ। वीडियो देखने से सत्र अपने आप पूरा नहीं होता — 'Start Practice' पूरा करके सेव करें।"
                  : "No sessions recorded yet. Watching a video never auto-completes — finish Guided Practice to record progress."}
              </p>
            ) : (
              <div className="divide-y divide-emerald-100 max-h-48 overflow-y-auto">
                {progress.history.slice(0, 12).map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between text-xs font-semibold text-[#334E68]">
                    <div>
                      <span className="font-black text-[#0F243E]">{h.activityName}</span>{" "}
                      <span className="text-[#5B728D]">• {h.dateKey}</span>
                    </div>
                    <span className="font-black text-emerald-800">
                      {h.repsCompleted} done • {h.minutes} min
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Flagship 2-Column Interactive Exercise Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredActivities.map((act) => {
            const mode = cardMode[act.id] ?? "photos";
            const activeStepIdx = activeStepByCard[act.id] ?? 0;
            const safeStepIdx = activeStepIdx % act.steps.length;
            const activeStep = act.steps[safeStepIdx]!;
            const doneReps = getTodayRepProgress(act);
            const isCompleteToday = doneReps >= act.targetCount || completedIdsToday.has(act.id);
            const repPct = Math.min(100, Math.round((doneReps / Math.max(1, act.targetCount)) * 100));
            const customUrl = progress.customVideoUrls[act.id];
            const hasEmbeddableVideo = Boolean(act.verifiedYoutubeId || customUrl);

            return (
              <article
                key={act.id}
                className="rounded-[24px] bg-white border border-emerald-100/90 shadow-[0_8px_28px_-10px_rgba(15,36,62,0.12)] hover:shadow-[0_14px_34px_-12px_rgba(4,120,87,0.18)] transition-shadow p-4 sm:p-5 flex flex-col gap-4"
              >
                {/* 1. Large 16:9 Preview Visual + Play Overlay + Duration Badge */}
                <div className="relative aspect-[16/9] w-full rounded-[20px] overflow-hidden border border-emerald-100 bg-emerald-50 group">
                  <PoseVisual
                    activityId={act.id}
                    stepNumber={mode === "photos" ? activeStep.stepNumber : 1}
                    photoUrl={mode === "photos" ? activeStep.image : act.previewImage}
                    alt={getActivityTitle(act)}
                    className="w-full h-full"
                    showLabel
                  />

                  {/* Center Circular Play Button */}
                  <button
                    type="button"
                    onClick={() => setVideoModalActivity(act)}
                    aria-label={`Play ${getActivityTitle(act)} video demonstration`}
                    className="absolute inset-0 m-auto w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/95 hover:bg-white shadow-lg flex items-center justify-center text-[#047857] hover:scale-105 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40"
                  >
                    <Play className="h-6 w-6 sm:h-7 sm:w-7 fill-[#047857] ml-0.5" aria-hidden="true" />
                  </button>

                  {/* Duration Pill (Bottom-Right) */}
                  <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#0F243E]/85 text-white text-xs font-black tracking-wide">
                    {act.videoDuration}
                  </span>

                  {/* Completed Check Pill (Top-Right) */}
                  {isCompleteToday && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#047857] text-white text-[11px] font-black inline-flex items-center gap-1 shadow-sm">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {isHi ? "पूर्ण" : "Done"}
                    </span>
                  )}
                </div>

                {/* 2. Title + Difficulty Badge + Equipment Metadata */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xl sm:text-2xl font-black text-[#0F243E] tracking-tight">
                      {getActivityTitle(act)}
                    </h3>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E6F7F0] text-[#047857] border border-emerald-200/80 text-xs font-black shrink-0">
                      <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                      {act.difficulty === "Beginner"
                        ? isHi ? "शुरुआती" : isGu ? "શરૂઆત" : "Beginner"
                        : isHi ? "हल्का अभ्यास" : isGu ? "હળવો અભ્યાસ" : "Gentle"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#486581]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      {act.estimatedMinutes} {isHi ? "मिनट" : "min"} • {act.targetCount} {formatUnit(act.unit)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Dumbbell className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      {isHi ? act.equipmentHi : act.equipment}
                    </span>
                  </div>
                </div>

                {/* 3. Segmented Toggle: Video | Step-by-step photos */}
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Learning mode">
                  <button
                    type="button"
                    onClick={() => setCardMode((prev) => ({ ...prev, [act.id]: "video" }))}
                    aria-pressed={mode === "video"}
                    className={`min-h-11 rounded-xl border text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mode === "video"
                        ? "bg-[#E6F7F0] border-[#059669]/50 text-[#065F46] shadow-2xs"
                        : "bg-slate-50 border-slate-200 text-[#334E68] hover:bg-emerald-50/50"
                    }`}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {isHi ? "वीडियो" : "Video"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardMode((prev) => ({ ...prev, [act.id]: "photos" }))}
                    aria-pressed={mode === "photos"}
                    className={`min-h-11 rounded-xl border text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mode === "photos"
                        ? "bg-[#E6F7F0] border-[#059669]/50 text-[#065F46] shadow-2xs"
                        : "bg-slate-50 border-slate-200 text-[#334E68] hover:bg-emerald-50/50"
                    }`}
                  >
                    <Images className="h-4 w-4" aria-hidden="true" />
                    {isHi ? "चरण-दर-चरण फ़ोटो" : "Step-by-step photos"}
                  </button>
                </div>

                {/* 4. Mode Content: 3-Column Numbered Step Strip OR Video Learning Summary */}
                {mode === "photos" ? (
                  <div className="space-y-2.5">
                    <div
                      className={`grid gap-2.5 ${
                        act.steps.length === 1
                          ? "grid-cols-1 max-w-[200px]"
                          : act.steps.length === 2
                            ? "grid-cols-2"
                            : "grid-cols-3"
                      }`}
                    >
                      {act.steps.slice(0, 3).map((step, idx) => {
                        const isActive = idx === safeStepIdx;
                        return (
                          <button
                            key={step.stepNumber}
                            type="button"
                            onClick={() => setActiveStepByCard((prev) => ({ ...prev, [act.id]: idx }))}
                            onDoubleClick={() => setStepModalState({ activity: act, stepIndex: idx })}
                            aria-pressed={isActive}
                            aria-label={`Step ${step.stepNumber}: ${isHi ? step.titleHi : step.title}`}
                            className={`relative aspect-[16/11] rounded-2xl overflow-hidden border-2 transition-all cursor-pointer text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400/40 ${
                              isActive
                                ? "border-[#047857] ring-2 ring-[#047857]/20 shadow-sm"
                                : "border-slate-200 hover:border-emerald-300 opacity-90 hover:opacity-100"
                            }`}
                          >
                            <PoseVisual
                              activityId={act.id}
                              stepNumber={step.stepNumber}
                              photoUrl={step.image}
                              alt={step.title}
                              className="w-full h-full"
                            />
                            <span
                              className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center shadow-xs ${
                                isActive
                                  ? "bg-[#047857] text-white"
                                  : "bg-white/95 text-[#0F243E] border border-emerald-200"
                              }`}
                            >
                              {step.stepNumber}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Active Step Caption Row + Open Full Guide / Common Mistakes */}
                    <div className="flex items-start justify-between gap-2 text-xs sm:text-sm pt-0.5">
                      <button
                        type="button"
                        onClick={() => setStepModalState({ activity: act, stepIndex: safeStepIdx })}
                        className="text-left flex-1 min-w-0 hover:underline cursor-pointer"
                      >
                        <span className="font-black text-[#047857]">
                          {isHi ? `कदम ${activeStep.stepNumber} / ${act.steps.length}` : `Step ${activeStep.stepNumber} of ${act.steps.length}`}
                        </span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">|</span>
                        <span className="font-semibold text-[#334E68]">
                          {getStepTitle(act, safeStepIdx)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStepModalState({ activity: act, stepIndex: safeStepIdx })}
                        className="shrink-0 text-[11px] font-black text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-full cursor-pointer inline-flex items-center gap-1"
                      >
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {isHi ? "गलतियाँ" : "Mistakes"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#F4FCF8] border border-emerald-200 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${
                          hasEmbeddableVideo
                            ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                            : "bg-amber-50 text-amber-900 border-amber-200"
                        }`}
                      >
                        {hasEmbeddableVideo
                          ? isHi ? "प्रमाणित वीडियो तैयार" : "Verified Video Ready"
                          : isHi ? "YouTube खोज / कस्टम लिंक" : "Search / Caregiver Link Ready"}
                      </span>
                      <span className="text-[11px] font-bold text-[#486581]">
                        0.5x • 0.75x • 1x • CC
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#334E68]">
                      {hasEmbeddableVideo
                        ? act.videoSourceLabel || (isHi ? "केयरगिवर द्वारा जोड़ा गया वीडियो लिंक।" : "Caregiver-approved video attached.")
                        : isHi
                          ? "प्रमाणित एम्बेडेड वीडियो अभी संलग्न नहीं है — YouTube खोज खोलें या अपना अनुमोदित लिंक जोड़ें।"
                          : "No embedded video attached yet — open verified YouTube search or add an approved URL."}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setVideoModalActivity(act)}
                      className="w-full min-h-10 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-300 text-[#065F46] font-black text-xs gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      {isHi ? "इंटरैक्टिव वीडियो प्लेयर खोलें" : "Open Interactive Video Player"}
                    </Button>
                  </div>
                )}

                {/* 5. Primary Action Row: Outline Listen | Solid Emerald Start Practice */}
                <div className="grid grid-cols-12 gap-2.5 pt-1 mt-auto">
                  <button
                    type="button"
                    onClick={() => handleListenCard(act)}
                    className="col-span-5 min-h-12 rounded-full border-2 border-[#059669]/40 bg-white hover:bg-emerald-50 text-[#0F243E] font-black text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4 text-[#047857]" aria-hidden="true" />
                    {isHi ? "सुनें" : "Listen"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPractice(act)}
                    className="col-span-7 min-h-12 rounded-full bg-[#047857] hover:bg-[#065F46] active:scale-[0.99] text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-white" aria-hidden="true" />
                    {isHi ? "अभ्यास शुरू करें" : "Start Practice"}
                  </button>
                </div>

                {/* 6. Quick +1 Done / Reset & Daily Completion Progress Bar */}
                <div className="space-y-2 pt-1 border-t border-emerald-100/80">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#486581]">
                    <span>{isHi ? "आज की प्रगति" : "Daily progress"}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-[#0F243E]">
                        {doneReps} / {act.targetCount} {formatUnit(act.unit)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCompletePractice(act, 1, 1)}
                        disabled={isCompleteToday}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border cursor-pointer ${
                          isCompleteToday
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : "bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300"
                        }`}
                      >
                        {isCompleteToday ? (isHi ? "✓ पूर्ण" : "✓ Done") : "+1"}
                      </button>
                      {doneReps > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = (store.yogaExercises || []).find((ex) => ex.id === act.id);
                            if (matched) store.resetYogaExerciseToday(matched.id);
                            persistProgress({
                              ...progress,
                              history: progress.history.filter(
                                (h) => !(h.activityId === act.id && h.dateKey === todayKey)
                              ),
                            });
                          }}
                          aria-label={isHi ? "आज की गिनती रीसेट करें" : "Reset today's count"}
                          className="p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#059669] transition-all duration-300"
                      style={{ width: `${repPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-medium text-amber-800/90 leading-snug pt-0.5">
                    {isHi ? act.safetyNoteHi : act.safetyNote}
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Empty filter safeguard */}
        {filteredActivities.length === 0 && (
          <div className="rounded-3xl bg-white border border-emerald-100 p-8 text-center space-y-3">
            <p className="text-base font-bold text-[#334E68]">
              {isHi ? "इस श्रेणी में अभी कोई अभ्यास नहीं है।" : "No activities found in this category yet."}
            </p>
            <Button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className="rounded-full bg-[#047857] text-white font-black cursor-pointer"
            >
              {isHi ? "सभी अभ्यास देखें" : "Show All Activities"}
            </Button>
          </div>
        )}

        {/* Preserved Custom Caregiver-Assigned Exercises Section */}
        {customAssignedExercises.length > 0 && (
          <section className="space-y-3 pt-2">
            <h3 className="text-xl font-black text-[#0F243E]">
              {isHi ? "केयरगिवर द्वारा जोड़े गए अभ्यास" : "Assigned by Caregiver / Family"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customAssignedExercises.map((ex) => {
                const countToday = ex.completed_date === todayKey ? ex.completed_count || 0 : 0;
                const isDone = countToday >= ex.target_count;
                const pct = Math.min(100, Math.round((countToday / Math.max(1, ex.target_count)) * 100));
                return (
                  <div
                    key={ex.id}
                    className={`rounded-[22px] border-2 bg-white p-5 space-y-3 shadow-xs ${
                      isDone ? "border-emerald-400" : "border-emerald-100"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-lg font-black text-[#0F243E]">
                          {isHi ? ex.name_hi || ex.name : ex.name}
                        </h4>
                        <div className="text-xs font-bold text-emerald-700">
                          {ex.target_count} {formatUnit(ex.unit)} • {ex.preferred_time}
                          {ex.assigned_by ? ` • ${ex.assigned_by}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => store.deleteYogaExercise(ex.id)}
                        className="min-h-10 min-w-10 rounded-xl text-destructive hover:bg-destructive/10 flex items-center justify-center cursor-pointer"
                        aria-label={`Remove ${ex.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-xs font-medium text-[#334E68] bg-[#F4FCF8] border border-emerald-100 rounded-xl p-3">
                      {isHi ? ex.instructions_hi || ex.instructions : ex.instructions}
                    </p>
                    <div className="w-full h-2.5 rounded-full bg-emerald-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#059669]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        disabled={isDone}
                        onClick={() => store.incrementYogaProgress(ex.id)}
                        className="flex-1 min-h-11 rounded-full bg-[#047857] hover:bg-[#065F46] text-white font-black text-xs cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4 mr-1" aria-hidden="true" />
                        {isDone ? "Done Today!" : `+1 ${formatUnit(ex.unit)} Done`}
                      </Button>
                      {countToday > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => store.resetYogaExerciseToday(ex.id)}
                          className="min-h-11 px-3 rounded-full cursor-pointer"
                          aria-label="Reset count"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          speakText(
                            `${isHi ? ex.name_hi || ex.name : ex.name}. ${isHi ? ex.instructions_hi || ex.instructions : ex.instructions}`,
                            speechLocale || (isHi ? "hi-IN" : "en-IN"),
                          )
                        }
                        className="min-h-11 px-4 rounded-full font-bold text-xs gap-1 cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" /> {isHi ? "सुनें" : "Listen"}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Calm Bottom Safety & Disclaimer Strip */}
        <footer className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 sm:p-4 flex items-start gap-3 text-xs font-semibold text-amber-950">
          <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            {isHi
              ? "सुरक्षा सूचना: यह खंड केवल सामान्य हल्की कसरत व सीखने की सहायता के लिए है — चिकित्सीय सलाह नहीं। कुछ अभ्यास चित्र उदाहरण के लिए हैं; चक्कर, दर्द या साँस फूलने पर तुरंत रुकें और डॉक्टर से परामर्श लें।"
              : "Safety notice: For gentle daily wellness learning only — not medical advice. Some step images are illustrative guides; always confirm posture with a qualified instructor or doctor, and stop immediately if dizzy, in pain, or short of breath."}
          </p>
        </footer>
      </div>

      {/* Interactive Video Modal */}
      {videoModalActivity && (
        <FitnessVideoModal
          activity={videoModalActivity}
          customVideoUrl={progress.customVideoUrls[videoModalActivity.id]}
          onSaveCustomVideoUrl={handleSaveCustomVideoUrl}
          onClose={() => setVideoModalActivity(null)}
          onStartPractice={() => handleOpenPractice(videoModalActivity)}
        />
      )}

      {/* Step-by-Step Photo Learning + Common Mistakes Modal */}
      {stepModalState && (
        <FitnessStepModal
          activity={stepModalState.activity}
          initialStepIndex={stepModalState.stepIndex}
          onClose={() => setStepModalState(null)}
          onStartPractice={() => handleOpenPractice(stepModalState.activity)}
        />
      )}

      {/* Distraction-Free Guided Practice Mode */}
      {practiceActivity && (
        <FitnessPracticeModal
          activity={practiceActivity}
          onComplete={(reps, mins) => handleCompletePractice(practiceActivity, reps, mins)}
          onClose={() => setPracticeActivity(null)}
        />
      )}

      {/* Preserved Caregiver Assign / Add Exercise Modal */}
      {isAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? "नया योग या व्यायाम सेट करें" : "Assign Yoga or Exercise"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setIsAddOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 border-emerald-200 bg-white p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-black text-[#0F243E]">
              {isHi ? "नया योग / हल्का व्यायाम सेट करें" : "Assign Yoga or Gentle Exercise"}
            </h3>
            <form onSubmit={handleAssignCustom} className="space-y-3.5">
              <div>
                <Label htmlFor="yoga-name">{isHi ? "अभ्यास का नाम *" : "Exercise Name *"}</Label>
                <Input
                  id="yoga-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isHi ? "जैसे: प्रातः स्ट्रेच, कुर्सी योग" : "e.g., Morning Stretch, Seated Arm Lift"}
                  className="mt-1 min-h-11 rounded-xl font-bold"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="yoga-cat">{isHi ? "प्रकार" : "Category"}</Label>
                  <select
                    id="yoga-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as YogaExercise["category"])}
                    className="w-full h-11 rounded-xl border border-input bg-background px-2 text-xs font-bold mt-1"
                  >
                    <option value="yoga">Yoga</option>
                    <option value="breathing">Breathing</option>
                    <option value="chair_gym">Chair Gym</option>
                    <option value="walk">Walk</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="yoga-count">{isHi ? "कितनी बार *" : "Target *"}</Label>
                  <Input
                    id="yoga-count"
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={targetCount}
                    onChange={(e) => setTargetCount(e.target.value)}
                    className="mt-1 min-h-11 rounded-xl font-mono font-bold"
                  />
                </div>
                <div>
                  <Label htmlFor="yoga-unit">{isHi ? "इकाई" : "Unit"}</Label>
                  <select
                    id="yoga-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as YogaExercise["unit"])}
                    className="w-full h-11 rounded-xl border border-input bg-background px-2 text-xs font-bold mt-1"
                  >
                    <option value="rounds">Rounds</option>
                    <option value="reps">Reps</option>
                    <option value="minutes">Minutes</option>
                  </select>
                </div>
              </div>

              <div>
                <Label htmlFor="yoga-time">{isHi ? "सुझाया गया समय" : "Preferred Time"}</Label>
                <Input
                  id="yoga-time"
                  type="time"
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  className="mt-1 min-h-11 rounded-xl font-mono"
                />
              </div>

              <div>
                <Label htmlFor="yoga-inst">{isHi ? "आसान निर्देश" : "Gentle Instructions"}</Label>
                <Textarea
                  id="yoga-inst"
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={isHi ? "आराम से बैठकर या खड़े होकर..." : "Slow steps for senior comfort..."}
                  className="mt-1 rounded-xl"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddOpen(false)}
                  className="flex-1 min-h-11 rounded-xl font-bold cursor-pointer"
                >
                  {isHi ? "रद्द करें" : "Cancel"}
                </Button>
                <Button
                  type="submit"
                  className="flex-1 min-h-11 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-black cursor-pointer"
                >
                  {isHi ? "अभ्यास सहेजें" : "Save Exercise"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
