import { useState } from "react";
import {
  Plus,
  Volume2,
  CheckCircle2,
  RotateCcw,
  Trash2,
  Clock,
  ShieldAlert,
  Heart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryBondStore, YogaExercise } from "@/lib/memoryBondStore";
import { getLocalDateKey } from "@/lib/careLogic";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

function PostureIllustration({ category }: { category: YogaExercise["category"] }) {
  if (category === "breathing") {
    return (
      <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#CCFBF1" />
        <circle cx="40" cy="24" r="8" fill="#0F766E" />
        <path d="M24 58 C24 44 56 44 56 58 Z" fill="#0F766E" />
        <path d="M18 36 Q28 28 32 36" stroke="#14B8A6" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M48 36 Q52 28 62 36" stroke="#14B8A6" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (category === "chair_gym") {
    return (
      <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#DBEAFE" />
        <rect x="24" y="42" width="32" height="5" rx="2" fill="#1D4ED8" />
        <rect x="26" y="47" width="4" height="18" rx="2" fill="#1D4ED8" />
        <rect x="50" y="47" width="4" height="18" rx="2" fill="#1D4ED8" />
        <circle cx="40" cy="22" r="7" fill="#1E40AF" />
        <path d="M32 31 L22 24 M48 31 L58 24" stroke="#1E40AF" strokeWidth="4" strokeLinecap="round" />
        <rect x="33" y="30" width="14" height="14" rx="4" fill="#1E40AF" />
      </svg>
    );
  }
  if (category === "walk") {
    return (
      <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#FEF3C7" />
        <circle cx="40" cy="20" r="7" fill="#B45309" />
        <path d="M40 27 L38 44 L29 60 M38 44 L50 59 M30 35 L49 35" stroke="#B45309" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0" aria-hidden="true">
      <circle cx="40" cy="40" r="36" fill="#DCFCE7" />
      <circle cx="40" cy="20" r="7" fill="#15803D" />
      <path d="M26 32 Q40 16 54 32" stroke="#15803D" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M30 56 C30 40 50 40 50 56 Z" fill="#15803D" />
      <path d="M20 60 L60 60" stroke="#16A34A" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Caregiver-Assignable Gentle Yoga & Senior Movement Companion.
 * Allows caregivers to assign exercises (e.g., Surya Namaskar 3 rounds, Anulom Vilom 5 min,
 * seated chair stretches) and lets seniors track comfortable reps at their own pace with voice guide.
 */
export function YogaMovementView({ store }: { store: MemoryBondStore }) {
  const { speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const isCaregiver = store.profile.role !== "senior";
  const todayKey = getLocalDateKey();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<YogaExercise["category"]>("yoga");
  const [targetCount, setTargetCount] = useState("3");
  const [unit, setUnit] = useState<YogaExercise["unit"]>("rounds");
  const [preferredTime, setPreferredTime] = useState("07:30");
  const [instructions, setInstructions] = useState("");
  const [safetyNote, setSafetyNote] = useState("");

  const exercises = store.yogaExercises || [];
  const completedToday = exercises.filter(
    (ex) => ex.completed_date === todayKey && (ex.completed_count || 0) >= ex.target_count
  ).length;

  const handleAssign = (e: React.FormEvent) => {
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

  const speakExercise = (ex: YogaExercise) => {
    stopSpeaking();
    const title = isHi ? ex.name_hi || ex.name : ex.name;
    const inst = isHi ? ex.instructions_hi || ex.instructions : ex.instructions;
    const unitText =
      ex.unit === "rounds"
        ? isHi ? "राउंड" : "rounds"
        : ex.unit === "minutes"
          ? isHi ? "मिनट" : "minutes"
          : isHi ? "बार" : "reps";
    const msg = `${title}. ${ex.target_count} ${unitText}. ${inst}`;
    speakText(msg, speechLocale || (isHi ? "hi-IN" : "en-IN"));
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6 box-border">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-emerald-50 via-teal-50/40 to-white border-2 border-emerald-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-800 bg-white border border-emerald-200 px-3 py-1 rounded-full">
            <Heart className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            {isHi ? "हल्की कसरत व दैनिक ऊर्जा" : "Gentle Daily Movement"}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#0F243E]">
            {isHi ? "योग और हल्का व्यायाम" : "Yoga & Gentle Movement"}
          </h2>
          <p className="text-sm sm:text-base font-medium text-[#486581]">
            {isHi
              ? `आज ${completedToday} / ${exercises.length} अभ्यास पूर्ण। कोई जल्दबाज़ी नहीं — अपने आराम से करें।`
              : `${completedToday} / ${exercises.length} completed today. Move gently at your own calm pace.`}
          </p>
        </div>

        <Button
          onClick={() => setIsAddOpen(true)}
          className="h-12 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black gap-2 cursor-pointer shadow-sm"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {isHi
            ? isCaregiver ? "सीनियर के लिए योग सेट करें" : "नया योग / अभ्यास जोड़ें"
            : isCaregiver ? "Assign Yoga / Exercise" : "Add Exercise"}
        </Button>
      </div>

      {/* Safety Notice */}
      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs sm:text-sm font-semibold text-amber-950">
        <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          {isHi
            ? "सुरक्षा सूचना: यह केवल सामान्य हल्के व्यायाम सहायता के लिए है, चिकित्सीय सलाह नहीं। चक्कर, दर्द या साँस फूलने पर तुरंत रुक जाएँ और डॉक्टर/परिवार से बात करें।"
            : "Safety note: For gentle daily wellness only — not medical therapy. Stop immediately if dizzy, in pain, or short of breath, and consult a doctor before starting new exercises."}
        </p>
      </div>

      {/* Exercise Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {exercises.map((ex) => {
          const countToday = ex.completed_date === todayKey ? ex.completed_count || 0 : 0;
          const isDone = countToday >= ex.target_count;
          const pct = Math.min(100, Math.round((countToday / Math.max(1, ex.target_count)) * 100));
          const displayUnit =
            ex.unit === "rounds"
              ? isHi ? "राउंड" : "rounds"
              : ex.unit === "minutes"
                ? isHi ? "मिनट" : "min"
                : isHi ? "बार" : "reps";

          return (
            <div
              key={ex.id}
              className={`rounded-3xl border-2 p-5 sm:p-6 bg-white shadow-sm space-y-4 transition-all ${
                isDone ? "border-emerald-400 bg-emerald-50/20" : "border-[#E2EAF5]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <PostureIllustration category={ex.category} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-black text-[#0F243E]">
                        {isHi ? ex.name_hi || ex.name : ex.name}
                      </h3>
                      {isDone && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-black">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {isHi ? "पूर्ण" : "Done"}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#059669] mt-1">
                      <span>
                        {isHi ? "लक्ष्य:" : "Goal:"} {ex.target_count} {displayUnit}
                      </span>
                      <span aria-hidden="true">•</span>
                      <span className="inline-flex items-center gap-1 text-[#5B728D]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {ex.preferred_time}
                      </span>
                    </div>
                    {ex.assigned_by && (
                      <div className="text-[11px] font-semibold text-[#5B728D] mt-0.5">
                        {isHi ? `सेट किया गया: ${ex.assigned_by}` : `Assigned by: ${ex.assigned_by}`}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => store.deleteYogaExercise(ex.id)}
                  className="min-h-10 min-w-10 rounded-xl text-destructive hover:bg-destructive/10 flex items-center justify-center cursor-pointer"
                  aria-label={isHi ? `${ex.name} हटाएँ` : `Remove ${ex.name}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-sm font-medium text-[#334E68] leading-relaxed bg-[#F8FAFD] border border-[#E2EAF5] rounded-2xl p-3.5">
                {isHi ? ex.instructions_hi || ex.instructions : ex.instructions}
              </p>

              <p className="text-xs font-semibold text-amber-800">
                {isHi ? ex.safety_note_hi || ex.safety_note : ex.safety_note}
              </p>

              {/* Gentle Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black text-[#0F243E]">
                  <span>{isHi ? "आज की प्रगति" : "Today's progress"}</span>
                  <span>
                    {countToday} / {ex.target_count} {displayUnit}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-emerald-100 overflow-hidden">
                  <div
                    className="h-3 rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  onClick={() => store.incrementYogaProgress(ex.id)}
                  disabled={isDone}
                  className={`flex-1 min-h-12 rounded-2xl font-black text-sm gap-1.5 cursor-pointer ${
                    isDone
                      ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white"
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {isDone
                    ? isHi ? "आज का लक्ष्य पूर्ण!" : "All Done for Today!"
                    : isHi ? `+1 ${displayUnit} पूरा हुआ` : `+1 ${displayUnit} Done`}
                </Button>

                {countToday > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => store.resetYogaExerciseToday(ex.id)}
                    className="min-h-12 px-3 rounded-2xl cursor-pointer"
                    aria-label={isHi ? "रीसेट करें" : "Reset today's count"}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => speakExercise(ex)}
                  className="min-h-12 px-4 rounded-2xl font-bold text-xs gap-1.5 border-[#BAE6FD] text-[#0369A1] cursor-pointer"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  {isHi ? "सुनें" : "Listen"}
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Assign / Add Exercise Modal */}
      {isAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? "नया योग या व्यायाम सेट करें" : "Assign Yoga or Exercise"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setIsAddOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 border-[#E2EAF5] bg-white p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-black text-[#0F243E]">
              {isHi ? "नया योग / हल्का व्यायाम सेट करें" : "Assign Yoga or Gentle Exercise"}
            </h3>
            <form onSubmit={handleAssign} className="space-y-3.5">
              <div>
                <Label htmlFor="yoga-name">{isHi ? "अभ्यास का नाम *" : "Exercise Name *"}</Label>
                <Input
                  id="yoga-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isHi ? "जैसे: सूर्य नमस्कार, अनुलोम-विलोम" : "e.g., Surya Namaskar, Chair Stretch"}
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
                  className="flex-1 min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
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
