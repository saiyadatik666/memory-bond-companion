import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Volume2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  X,
  CheckCircle2,
  XCircle,
  Wind,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FitnessActivity } from "@/lib/fitnessLibrary";
import { PoseVisual } from "./PoseVisual";
import { useI18n } from "@/lib/i18n";

/**
 * Interactive Step-by-Step Photo Learning + Common Mistakes (Correct vs Incorrect).
 * Supports mobile swipe gestures, Prev/Next buttons, image zoom, Web Speech API
 * voice guidance with language/speed/pause/resume/repeat & text fallback.
 */
export function FitnessStepModal({
  activity,
  initialStepIndex = 0,
  onClose,
  onStartPractice,
}: {
  activity: FitnessActivity;
  initialStepIndex?: number;
  onClose: () => void;
  onStartPractice: () => void;
}) {
  const { lang } = useI18n();
  const [stepIdx, setStepIdx] = useState(initialStepIndex);
  const [tab, setTab] = useState<"steps" | "mistakes">("steps");
  const [zoomed, setZoomed] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en" | "hi" | "gu">(
    lang === "hi" ? "hi" : lang === "gu" ? "gu" : "en",
  );
  const [voiceSpeed, setVoiceSpeed] = useState<number>(0.85);
  const [voiceState, setVoiceState] = useState<"idle" | "speaking" | "paused">("idle");
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

  const isHi = voiceLang === "hi";
  const isGu = voiceLang === "gu";
  const step = activity.steps[stepIdx % activity.steps.length]!;

  const stopSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceState("idle");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomed) setZoomed(false);
        else onClose();
      } else if (e.key === "ArrowRight" && tab === "steps") {
        setStepIdx((i) => Math.min(activity.steps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" && tab === "steps") {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopSpeech();
    };
  }, [activity.steps.length, onClose, tab, zoomed]);

  const speakStep = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setTtsNotice("Voice playback is unavailable in this browser. Read the step text below.");
      return;
    }
    stopSpeech();
    setTtsNotice(null);
    const title = isHi ? step.titleHi : isGu ? step.titleGu : step.title;
    const body = isHi ? step.instructionHi : isGu ? step.instructionGu : step.instruction;
    const breath = isHi ? step.breathingCueHi : step.breathingCue;
    const u = new SpeechSynthesisUtterance(`${title}. ${body}. ${breath || ""}`);
    u.lang = voiceLang === "hi" ? "hi-IN" : voiceLang === "gu" ? "gu-IN" : "en-IN";
    u.rate = voiceSpeed;
    u.onstart = () => setVoiceState("speaking");
    u.onend = () => setVoiceState("idle");
    u.onerror = () => {
      setVoiceState("idle");
      setTtsNotice("Selected language voice unavailable on this device — showing text guide.");
    };
    window.speechSynthesis.speak(u);
  };

  const togglePauseResume = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (voiceState === "speaking") {
      window.speechSynthesis.pause();
      setVoiceState("paused");
    } else if (voiceState === "paused") {
      window.speechSynthesis.resume();
      setVoiceState("speaking");
    } else {
      speakStep();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activity.name} step-by-step tutorial`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/75 p-2 sm:p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-[28px] bg-white border-2 border-emerald-200 shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 pb-3">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F243E]">
              {isHi ? activity.nameHi : isGu ? activity.nameGu : activity.name}
            </h3>
            <p className="text-xs font-semibold text-[#486581]">
              {isHi ? "चित्र सहित सीखें — मोबाइल पर स्वाइप करें" : "Visual guide — swipe left/right on mobile"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-emerald-50 border border-emerald-200 p-1">
              <button
                type="button"
                onClick={() => setTab("steps")}
                aria-pressed={tab === "steps"}
                className={`h-9 px-3 rounded-lg text-xs font-black cursor-pointer ${
                  tab === "steps" ? "bg-emerald-600 text-white" : "text-[#0F243E]"
                }`}
              >
                {isHi ? "कदम" : "Steps"}
              </button>
              <button
                type="button"
                onClick={() => setTab("mistakes")}
                aria-pressed={tab === "mistakes"}
                className={`h-9 px-3 rounded-lg text-xs font-black cursor-pointer ${
                  tab === "mistakes" ? "bg-emerald-600 text-white" : "text-[#0F243E]"
                }`}
              >
                {isHi ? "सामान्य गलतियाँ" : "Common Mistakes"}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tutorial"
              className="min-h-10 min-w-10 rounded-full bg-emerald-50 hover:bg-emerald-100 flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {tab === "steps" ? (
          <div
            className="space-y-4"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const diff = touchStartX.current - endX;
              if (diff > 45 && stepIdx < activity.steps.length - 1) setStepIdx(stepIdx + 1);
              if (diff < -45 && stepIdx > 0) setStepIdx(stepIdx - 1);
              touchStartX.current = null;
            }}
          >
            {/* Big Step Demonstration with Zoom */}
            <div className="relative aspect-[16/9] w-full rounded-3xl overflow-hidden border-2 border-emerald-200 bg-emerald-50">
              <PoseVisual
                activityId={activity.id}
                stepNumber={step.stepNumber}
                photoUrl={step.image}
                alt={step.title}
                className="w-full h-full"
                showLabel
              />
              <span className="absolute top-3 left-3 px-3.5 py-1 rounded-full bg-emerald-700 text-white text-xs font-black shadow-sm">
                Step {step.stepNumber} of {activity.steps.length}
              </span>
              <button
                type="button"
                onClick={() => setZoomed(true)}
                aria-label="Zoom demonstration"
                className="absolute top-3 right-3 h-10 px-3 rounded-full bg-white/95 hover:bg-white border border-emerald-200 text-xs font-black text-[#0F243E] inline-flex items-center gap-1 cursor-pointer shadow-sm"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" /> Zoom
              </button>
            </div>

            {/* Step Instructions + Breathing Cue */}
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 sm:p-5 space-y-2">
              <h4 className="text-xl font-black text-[#0F243E]">
                {isHi ? step.titleHi : isGu ? step.titleGu : step.title}
              </h4>
              <p className="text-base font-semibold text-[#334E68] leading-relaxed">
                {isHi ? step.instructionHi : isGu ? step.instructionGu : step.instruction}
              </p>
              {(step.breathingCue || step.breathingCueHi) && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-teal-300 text-xs font-black text-teal-900">
                  <Wind className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                  {isHi ? step.breathingCueHi || step.breathingCue : step.breathingCue}
                </div>
              )}
            </div>

            {/* AI Voice Guidance Controls (EN / HI / GU + Speed + Pause/Resume/Repeat) */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" onClick={speakStep} className="min-h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 cursor-pointer">
                  <Volume2 className="h-4 w-4" aria-hidden="true" /> {isHi ? "सुनें" : "Listen"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={togglePauseResume} className="min-h-10 rounded-xl font-bold gap-1 cursor-pointer bg-white">
                  {voiceState === "speaking" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {voiceState === "speaking" ? "Pause" : "Resume"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={speakStep} className="min-h-10 rounded-xl font-bold gap-1 cursor-pointer bg-white">
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Repeat
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["en", "hi", "gu"] as const).map((lc) => (
                  <button
                    key={lc}
                    type="button"
                    onClick={() => setVoiceLang(lc)}
                    className={`min-h-8 px-2.5 rounded-lg text-xs font-black border cursor-pointer ${
                      voiceLang === lc ? "bg-[#0F243E] text-white border-[#0F243E]" : "bg-white text-[#0F243E] border-slate-300"
                    }`}
                  >
                    {lc === "en" ? "EN" : lc === "hi" ? "हिन्दी" : "ગુજરાતી"}
                  </button>
                ))}
                <select
                  aria-label="Voice speed"
                  value={voiceSpeed}
                  onChange={(e) => setVoiceSpeed(Number(e.target.value))}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold"
                >
                  <option value={0.7}>0.7x</option>
                  <option value={0.85}>0.85x</option>
                  <option value={1}>1x</option>
                </select>
              </div>
            </div>

            {ttsNotice && (
              <p className="text-xs font-semibold text-amber-800">{ttsNotice}</p>
            )}

            {/* Step Dots + Prev / Next */}
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="min-h-12 px-5 rounded-2xl font-bold gap-1 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" /> {isHi ? "पिछला" : "Previous"}
              </Button>
              <div className="flex items-center gap-1.5">
                {activity.steps.map((s, i) => (
                  <button
                    key={s.stepNumber}
                    type="button"
                    onClick={() => setStepIdx(i)}
                    aria-label={`Step ${s.stepNumber}`}
                    className={`h-2.5 rounded-full transition-all cursor-pointer ${
                      i === stepIdx ? "w-7 bg-emerald-600" : "w-2.5 bg-emerald-200"
                    }`}
                  />
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={stepIdx >= activity.steps.length - 1}
                onClick={() => setStepIdx((i) => Math.min(activity.steps.length - 1, i + 1))}
                className="min-h-12 px-5 rounded-2xl font-bold gap-1 cursor-pointer"
              >
                {isHi ? "अगला" : "Next"} <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : (
          /* COMMON MISTAKES: Side-by-side Correct ✓ vs Incorrect ✗ */
          <div className="space-y-4">
            <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
              {isHi
                ? "ध्यान दें: सही मुद्रा को हमेशा किसी योग्य प्रशिक्षक या डॉक्टर से जाँच लें।"
                : "Educational comparison only — confirm proper posture with a qualified instructor or doctor."}
            </p>
            {activity.commonMistakes.map((m, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-black text-sm">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>{isHi ? "सही मुद्रा" : "Correct Posture"}</span>
                  </div>
                  <h5 className="font-black text-base text-[#0F243E]">
                    {isHi ? m.correctTitleHi : m.correctTitle}
                  </h5>
                  <p className="text-sm font-medium text-[#334E68]">
                    {isHi ? m.correctDescHi : m.correctDesc}
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/70 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-rose-800 font-black text-sm">
                    <XCircle className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
                    <span>{isHi ? "इससे बचें (गलत मुद्रा)" : "Common Mistake"}</span>
                  </div>
                  <h5 className="font-black text-base text-[#0F243E]">
                    {isHi ? m.incorrectTitleHi : m.incorrectTitle}
                  </h5>
                  <p className="text-sm font-medium text-[#334E68]">
                    {isHi ? m.incorrectDescHi : m.incorrectDesc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-emerald-100">
          <Button
            onClick={() => {
              onClose();
              onStartPractice();
            }}
            className="min-h-12 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
          >
            {isHi ? "गाइडेड अभ्यास शुरू करें →" : "Start Guided Practice →"}
          </Button>
        </div>
      </div>

      {/* Image Zoom Overlay */}
      {zoomed && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setZoomed(false)}
        >
          <div className="w-full max-w-4xl aspect-[16/9] rounded-3xl overflow-hidden bg-white relative" onClick={(e) => e.stopPropagation()}>
            <PoseVisual activityId={activity.id} stepNumber={step.stepNumber} photoUrl={step.image} alt={step.title} className="w-full h-full" />
            <button
              type="button"
              onClick={() => setZoomed(false)}
              aria-label="Close zoom"
              className="absolute top-3 right-3 h-11 w-11 rounded-full bg-white text-black flex items-center justify-center cursor-pointer shadow-md"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
