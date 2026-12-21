import { useEffect, useRef, useState } from "react";
import { Wind, Play, Pause, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppReducedMotion } from "@/lib/motionTokens";

const PHASES = [
  { label: "Breathe In Slowly", hi: "धीरे-धीरे साँस अंदर लें", seconds: 4, scale: "scale-125" },
  { label: "Hold Gently", hi: "थोड़ी देर रोकें", seconds: 4, scale: "scale-125" },
  { label: "Breathe Out Slowly", hi: "धीरे-धीरे साँस छोड़ें", seconds: 4, scale: "scale-95" },
];

export function AmbientCalmModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const reducedMotion = useAppReducedMotion();
  const [running, setRunning] = useState(true);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(4);
  const [soundOn, setSoundOn] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  const stopSound = () => {
    try {
      oscRef.current?.stop();
    } catch { /* ignore */ }
    oscRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const toggleSound = () => {
    if (soundOn) {
      stopSound();
      setSoundOn(false);
      return;
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const gain = ctx.createGain();
      gain.gain.value = 0.025;
      gain.connect(ctx.destination);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 220;
      osc.connect(gain);
      osc.start();
      oscRef.current = osc;
      setSoundOn(true);
    } catch {
      setSoundOn(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopSound();
      setSoundOn(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopSound();
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setPhaseIdx((p) => (p + 1) % PHASES.length);
          return 4;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isOpen, running]);

  if (!isOpen) return null;
  const phase = PHASES[phaseIdx]!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Calm Breathing Companion"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#E2EAF5] shadow-2xl p-6 text-center space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center">
              <Wind className="h-5 w-5" />
            </div>
            <h3 className="font-black text-lg text-[#0F243E]">Calm Breathing</h3>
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

        <div className="h-52 flex items-center justify-center">
          <div
            className={`w-36 h-36 rounded-full bg-gradient-to-br from-[#CCFBF1] to-[#E0F2FE] border-4 border-[#0F766E]/40 flex flex-col items-center justify-center shadow-lg ${
              reducedMotion ? "" : `transition-transform duration-[3800ms] ease-in-out ${running ? phase.scale : "scale-100"}`
            }`}
          >
            <span className="text-4xl font-black text-[#0F766E] tabular-nums">{secondsLeft}</span>
            <span className="text-[11px] font-bold text-[#0F243E] mt-1 px-2">{phase.label}</span>
          </div>
        </div>

        <p className="text-base font-bold text-[#0F243E]">{phase.hi}</p>

        <div className="flex items-center justify-center gap-3">
          <Button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="h-12 px-6 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white font-black gap-2 cursor-pointer"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "Pause" : "Resume"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={toggleSound}
            className="h-12 px-5 rounded-2xl font-bold gap-2 cursor-pointer"
          >
            {soundOn ? <Volume2 className="h-4 w-4 text-[#0F766E]" /> : <VolumeX className="h-4 w-4" />}
            {soundOn ? "Mute" : "Soft Tone"}
          </Button>
        </div>
      </div>
    </div>
  );
}
