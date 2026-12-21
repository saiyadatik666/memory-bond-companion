import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, ChevronLeft, ChevronRight, Volume2, VolumeX, X, Music, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

interface SlideItem {
  title: string;
  subtitle: string;
  image: string;
  note: string;
}

export function YaadeinSlideshowModal({
  isOpen,
  onClose,
  store,
}: {
  isOpen: boolean;
  onClose: () => void;
  store: MemoryBondStore;
}) {
  const { speechLocale, lang } = useI18n();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [musicOn, setMusicOn] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscNodesRef = useRef<OscillatorNode[]>([]);

  const slides: SlideItem[] = useMemo(() => {
    const items: SlideItem[] = [];
    for (const c of (store.contacts || []).slice(0, 3)) {
      if (c.photo_url) {
        items.push({
          title: c.name,
          subtitle: c.relationship,
          image: c.photo_url,
          note: c.voice_memory || `${c.name} (${c.relationship}) sends warm love today.`,
        });
      }
    }
    for (const j of (store.journal || []).slice(0, 3)) {
      items.push({
        title: j.title,
        subtitle: j.entry_date,
        image: j.media_url || "/images/family_memory_hero.jpg",
        note: j.body,
      });
    }
    const culturalDefaults: SlideItem[] = [
      {
        title: "Rongali Bihu Celebration",
        subtitle: "Assam Heritage",
        image: "/images/cultural/bihu_dance.jpg",
        note: "Spring festival filled with joyful Bihu songs, dhol beats, and family warmth.",
      },
      {
        title: "Morning Tea Gardens",
        subtitle: "Assam Hills",
        image: "/images/cultural/assam_tea.jpg",
        note: "Peaceful green tea gardens bathed in soft morning light.",
      },
      {
        title: "Warm Festival Lamps",
        subtitle: "India",
        image: "/images/cultural/diwali_lamps.jpg",
        note: "Glowing clay diyas celebrating togetherness, peace, and cherished stories.",
      },
    ];
    for (const d of culturalDefaults) {
      if (items.length < 6) items.push(d);
    }
    return items;
  }, [store.contacts, store.journal]);

  const stopAmbientMusic = () => {
    for (const osc of oscNodesRef.current) {
      try {
        osc.stop();
      } catch { /* already stopped */ }
    }
    oscNodesRef.current = [];
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const toggleMusic = () => {
    if (musicOn) {
      stopAmbientMusic();
      setMusicOn(false);
      return;
    }
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const gain = ctx.createGain();
      gain.gain.value = 0.03;
      gain.connect(ctx.destination);
      // Warm calm fifth drone (C4 + G4)
      const freqs = [261.63, 392.0];
      const nodes: OscillatorNode[] = freqs.map((f) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        osc.connect(gain);
        osc.start();
        return osc;
      });
      oscNodesRef.current = nodes;
      setMusicOn(true);
    } catch {
      setMusicOn(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopAmbientMusic();
      stopSpeaking();
      setMusicOn(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopAmbientMusic();
      stopSpeaking();
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !playing || slides.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [isOpen, playing, slides.length]);

  if (!isOpen || slides.length === 0) return null;
  const current = slides[index % slides.length]!;

  const readSlideAloud = () => {
    stopSpeaking();
    speakText(`${current.title}. ${current.note}`, speechLocale || "en-IN");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Yaadein Evening Audio Slideshow"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/85 p-3 sm:p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white border border-[#E2EAF5] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E8EEF5]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-[#0F243E]">
                {lang === "hi" ? "यादें स्लाइडशो" : lang === "gu" ? "યાદો સ્લાઇડશો" : "Yaadein Memory Slideshow"}
              </h3>
              <p className="text-xs font-semibold text-[#5B728D]">
                {index + 1} / {slides.length} • Calm Reminiscence
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMusic}
              className={`h-10 px-3 rounded-full text-xs font-black flex items-center gap-1.5 border cursor-pointer ${
                musicOn
                  ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                  : "bg-[#F4F8FD] border-[#E2EAF5] text-[#486581]"
              }`}
              aria-label="Toggle calm background tone"
            >
              {musicOn ? <Music className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden sm:inline">{musicOn ? "Tone On" : "Soft Tone"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close slideshow"
              className="p-2 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative aspect-[16/10] w-full bg-[#0F243E]">
          <img
            src={current.image}
            alt={current.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F243E]/90 via-[#0F243E]/45 to-transparent p-5 sm:p-6 text-white">
            <span className="text-xs font-bold opacity-90">{current.subtitle}</span>
            <h4 className="text-2xl font-black mt-0.5">{current.title}</h4>
            <p className="text-sm font-medium mt-1.5 max-w-xl leading-relaxed opacity-95">
              {current.note}
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFD]">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
              className="h-12 px-4 rounded-2xl font-bold cursor-pointer"
              aria-label="Previous memory"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="h-12 px-6 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black gap-2 cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIndex((i) => (i + 1) % slides.length)}
              className="h-12 px-4 rounded-2xl font-bold cursor-pointer"
              aria-label="Next memory"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={readSlideAloud}
            className="h-12 px-5 rounded-2xl border-[#BAE6FD] bg-white text-[#0369A1] font-black gap-2 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" /> Read Aloud
          </Button>
        </div>
      </div>
    </div>
  );
}
