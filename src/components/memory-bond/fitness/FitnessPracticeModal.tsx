import { useEffect, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  SkipBack,
  CheckCircle2,
  Square,
  Volume2,
  Minus,
  Plus,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FitnessActivity } from "@/lib/fitnessLibrary";
import { PoseVisual } from "./PoseVisual";
import { useI18n } from "@/lib/i18n";

/**
 * Distraction-Free Guided Practice Mode.
 * Allows users to practice at their own calm pace with:
 * - Large exercise visual + Current & Upcoming step
 * - Optional countdown timer (OFF by default) + Rest timer
 * - Manual repetition counter (- / +1)
 * - Voice guidance, Pause/Resume, Restart, Skip, Finish Exercise, Stop Exercise
 */
export function FitnessPracticeModal({
  activity,
  onComplete,
  onClose,
}: {
  activity: FitnessActivity;
  onComplete: (repsCompleted: number, minutesElapsed: number) => void;
  onClose: () => void;
}) {
  const { lang } = useI18n();
  const isHi = lang === "hi";
  const isGu = lang === "gu";

  const [stepIdx, setStepIdx] = useState(0);
  const [reps, setReps] = useState(0);
  const [timerOn, setTimerOn] = useState(false); // Optional — OFF by default!
  const [autoVoice, setAutoVoice] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [restSeconds, setRestSeconds] = useState(0);
  const [paused, setPaused] = useState(false);
  const [startMs] = useState(() => Date.now());

  const step = activity.steps[stepIdx % activity.steps.length]!;
  const upcomingStep = activity.steps[(stepIdx + 1) % activity.steps.length];

  const speakStep = (targetStep: typeof step) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    try {
      window.speechSynthesis.resume();
    } catch { /* ignore */ }
    const u = new SpeechSynthesisUtterance(
      isHi
        ? `${targetStep.titleHi}। ${targetStep.instructionHi}`
        : isGu
          ? `${targetStep.titleGu}. ${targetStep.instructionGu}`
          : `${targetStep.title}. ${targetStep.instruction}`,
    );
    u.lang = isHi ? "hi-IN" : isGu ? "gu-IN" : "en-IN";
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  };

  const speakCurrent = () => speakStep(step);

  useEffect(() => {
    if (autoVoice) {
      speakStep(step);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIdx, autoVoice]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [onClose]);

  // Optional step timer & rest timer
  useEffect(() => {
    if (paused) return;
    if (restSeconds > 0) {
      const rt = setTimeout(() => setRestSeconds((r) => r - 1), 1000);
      return () => clearTimeout(rt);
    }
    if (!timerOn) return;
    if (secondsLeft <= 0) {
      setStepIdx((i) => (i + 1) % activity.steps.length);
      setSecondsLeft(30);
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [paused, timerOn, secondsLeft, restSeconds, activity.steps.length]);

  const elapsedMinutes = Math.max(1, Math.round((Date.now() - startMs) / 60000));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Guided practice: ${activity.name}`}
      className="fixed inset-0 z-50 bg-[#F0FDF4] flex flex-col overflow-y-auto"
    >
      {/* Clean Distraction-Free Header */}
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-emerald-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
            {isHi ? "शांत अभ्यास मोड" : "Guided Practice Mode"}
          </span>
          <h2 className="text-lg sm:text-xl font-black text-[#0F243E]">
            {isHi ? activity.nameHi : activity.name}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoVoice((v) => !v)}
            aria-pressed={autoVoice}
            className={`min-h-10 px-3 rounded-xl text-xs font-black border inline-flex items-center gap-1 cursor-pointer ${
              autoVoice ? "bg-emerald-600 text-white border-emerald-600" : "bg-emerald-50 border-emerald-300 text-emerald-900"
            }`}
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            {autoVoice ? (isHi ? "ऑटो आवाज़ चालू" : "Auto-Voice On") : (isHi ? "ऑटो आवाज़" : "Auto-Voice")}
          </button>
          <button
            type="button"
            onClick={() => setTimerOn((v) => !v)}
            aria-pressed={timerOn}
            className={`min-h-10 px-3 rounded-xl text-xs font-black border inline-flex items-center gap-1 cursor-pointer ${
              timerOn ? "bg-amber-100 border-amber-400 text-amber-950" : "bg-emerald-50 border-emerald-300 text-emerald-900"
            }`}
          >
            <Timer className="h-4 w-4" aria-hidden="true" />
            {timerOn ? `${secondsLeft}s` : isHi ? "कोई टाइमर नहीं" : "No Timer"}
          </button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onClose}
            className="min-h-10 rounded-xl font-black gap-1 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            {isHi ? "बंद करें" : "Stop Exercise"}
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-6 space-y-5">
        {restSeconds > 0 && (
          <div role="status" className="rounded-2xl bg-sky-50 border-2 border-sky-300 p-4 text-center font-black text-sky-900 text-lg">
            {isHi ? `विश्राम समय: ${restSeconds} सेकंड… आराम से साँस लें` : `Rest Timer: ${restSeconds}s — breathe gently`}
          </div>
        )}

        {/* Huge Demonstration Visual */}
        <div className="aspect-[16/9] w-full rounded-[28px] overflow-hidden border-2 border-emerald-300 bg-white shadow-lg">
          <PoseVisual
            activityId={activity.id}
            stepNumber={step.stepNumber}
            photoUrl={step.image}
            alt={step.title}
            className="w-full h-full"
            showLabel
          />
        </div>

        {/* Current Step */}
        <div className="rounded-3xl bg-white border-2 border-emerald-200 p-5 shadow-sm space-y-2 text-center">
          <span className="inline-block px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black">
            Step {step.stepNumber} of {activity.steps.length}
          </span>
          <h3 className="text-2xl font-black text-[#0F243E]">
            {isHi ? step.titleHi : step.title}
          </h3>
          <p className="text-base sm:text-lg font-semibold text-[#334E68] max-w-xl mx-auto">
            {isHi ? step.instructionHi : step.instruction}
          </p>
          <Button type="button" variant="outline" onClick={speakCurrent} className="min-h-11 rounded-2xl border-emerald-300 text-emerald-800 font-black gap-2 mt-1 cursor-pointer">
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            {isHi ? "निर्देश सुनें" : "Listen Instruction"}
          </Button>
        </div>

        {/* Upcoming Step Preview */}
        {upcomingStep && activity.steps.length > 1 && (
          <div className="rounded-2xl bg-emerald-100/60 border border-emerald-200 px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-bold text-[#0F243E]">
            <span>
              {isHi ? "अगला कदम:" : "Up next:"}{" "}
              {isHi ? upcomingStep.titleHi : upcomingStep.title}
            </span>
            <span className="text-emerald-800">Step {upcomingStep.stepNumber}</span>
          </div>
        )}

        {/* Manual Repetition Counter */}
        <div className="rounded-3xl bg-white border-2 border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="text-xs font-black uppercase text-[#5B728D]">
              {isHi ? "आपकी गिनती (मैन्युअल)" : "Repetition Counter"}
            </div>
            <div className="text-2xl font-black text-[#0F243E]">
              {reps} / {activity.targetCount} {activity.unit}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => setReps((r) => Math.max(0, r - 1))} className="min-h-12 min-w-12 rounded-2xl font-black cursor-pointer" aria-label="Decrease repetition">
              <Minus className="h-5 w-5" />
            </Button>
            <Button type="button" onClick={() => setReps((r) => r + 1)} className="min-h-12 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black gap-1.5 cursor-pointer">
              <Plus className="h-5 w-5" /> +1 Done
            </Button>
            <Button type="button" variant="outline" onClick={() => setRestSeconds(20)} className="min-h-12 px-4 rounded-2xl font-bold text-xs cursor-pointer">
              Rest 20s
            </Button>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pb-6">
          <Button type="button" variant="outline" onClick={() => setStepIdx((i) => (i - 1 + activity.steps.length) % activity.steps.length)} className="min-h-12 px-4 rounded-2xl bg-white font-bold gap-1.5 cursor-pointer">
            <SkipBack className="h-4 w-4" /> {isHi ? "पिछला कदम" : "Prev Step"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setPaused((p) => !p)} className="min-h-12 px-5 rounded-2xl bg-white font-bold gap-1.5 cursor-pointer">
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {paused ? (isHi ? "जारी रखें" : "Resume") : (isHi ? "रोकें" : "Pause")}
          </Button>
          <Button type="button" variant="outline" onClick={() => { setStepIdx(0); setReps(0); setSecondsLeft(30); setRestSeconds(0); }} className="min-h-12 px-5 rounded-2xl bg-white font-bold gap-1.5 cursor-pointer">
            <RotateCcw className="h-4 w-4" /> {isHi ? "फिर से" : "Restart"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setStepIdx((i) => (i + 1) % activity.steps.length)} className="min-h-12 px-4 rounded-2xl bg-white font-bold gap-1.5 cursor-pointer">
            <SkipForward className="h-4 w-4" /> {isHi ? "अगला कदम" : "Next Step"}
          </Button>
          <Button
            type="button"
            onClick={() => onComplete(Math.max(reps, 1), elapsedMinutes)}
            className="min-h-12 px-7 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black gap-2 shadow-md cursor-pointer"
          >
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            {isHi ? "अभ्यास पूर्ण करें" : "Finish Exercise"}
          </Button>
        </div>
      </div>
    </div>
  );
}
