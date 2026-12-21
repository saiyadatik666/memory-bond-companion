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

/**
 * Calm Reminiscence Slideshow ("Yaadein").
 * Uses verified local bundled photography + real family contacts (never broken external neon images),
 * full Hindi/Gujarati/English copy, keyboard arrows/space/escape, large typography, and gentle optional tone.
 */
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
  const isHi = lang === "hi";
  const isGu = lang === "gu";

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [musicOn, setMusicOn] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscNodesRef = useRef<OscillatorNode[]>([]);

  const slides: SlideItem[] = useMemo(() => {
    const items: SlideItem[] = [];
    for (const c of (store.contacts || []).slice(0, 4)) {
      if (c.photo_url) {
        items.push({
          title: c.name,
          subtitle: c.relationship,
          image: c.photo_url,
          note:
            c.voice_memory ||
            (isHi
              ? `${c.name} (${c.relationship}) आपके परिवार का स्नेही हिस्सा हैं।`
              : `${c.name} (${c.relationship}) sends warm wishes today.`),
        });
      }
    }

    const curatedLocalSlides: SlideItem[] = [
      {
        title: isHi ? "रंगाली बिहू उत्सव" : isGu ? "રંગાલી બિહુ ઉત્સવ" : "Rongali Bihu Celebration",
        subtitle: isHi ? "असम की धरोहर" : "Assam Heritage",
        image: "/images/cultural/bihu_dance.jpg",
        note: isHi
          ? "वसंत ऋतु का यह त्योहार ढोल की मधुर थाप, गीत और अपनों की मुस्कान से भरा होता है।"
          : "Spring festival filled with joyful Bihu songs, dhol beats, and family warmth.",
      },
      {
        title: isHi ? "चाय बागानों की सुबह" : isGu ? "ચાના બગીચાની સવાર" : "Morning Tea Gardens",
        subtitle: isHi ? "असम की हरियाली" : "Assam Hills",
        image: "/images/cultural/assam_tea.jpg",
        note: isHi
          ? "सुबह की सुनहरी धूप में हरे-भरे चाय बागानों की शांति मन को हल्का करती है।"
          : "Peaceful green tea gardens bathed in soft morning light.",
      },
      {
        title: isHi ? "दीयों की जगमगाहट" : isGu ? "દીવડાની રોશની" : "Warm Festival Lamps",
        subtitle: isHi ? "भारत की परंपरा" : "India",
        image: "/images/cultural/diwali_lamps.jpg",
        note: isHi
          ? "मिट्टी के दीयों की गर्म रोशनी साथ, शांति और प्यारी यादों का प्रतीक है।"
          : "Glowing clay diyas celebrating togetherness, peace, and cherished stories.",
      },
      {
        title: isHi ? "हिमालय की शांत सुबह" : isGu ? "હિમાલયની શાંત સવાર" : "Calm Himalayan Morning",
        subtitle: isHi ? "सिक्किम" : "Sikkim",
        image: "/images/cultural/sikkim_himalaya.jpg",
        note: isHi
          ? "ऊँचे पर्वतों की शांत हवा और नीला आकाश गहरे सुकून का अनुभव देते हैं।"
          : "Crisp mountain air and serene blue skies bringing quiet peace.",
      },
    ];

    for (const s of curatedLocalSlides) {
      if (items.length < 7) items.push(s);
    }
    return items;
  }, [store.contacts, isHi, isGu]);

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
      gain.gain.value = 0.025;
      gain.connect(ctx.destination);
      const nodes: OscillatorNode[] = [261.63, 392.0].map((f) => {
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
      else if (e.key === "ArrowRight") setIndex((i) => (i + 1) % Math.max(1, slides.length));
      else if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + Math.max(1, slides.length)) % Math.max(1, slides.length));
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopAmbientMusic();
      stopSpeaking();
    };
  }, [isOpen, onClose, slides.length]);

  useEffect(() => {
    if (!isOpen || !playing || slides.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [isOpen, playing, slides.length]);

  if (!isOpen || slides.length === 0) return null;
  const current = slides[index % slides.length]!;

  const readSlideAloud = () => {
    stopSpeaking();
    speakText(`${current.title}. ${current.note}`, speechLocale || (isHi ? "hi-IN" : "en-IN"));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHi ? "यादें स्लाइडशो" : "Yaadein Memory Slideshow"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/85 p-2 sm:p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-[28px] bg-white border-2 border-[#E2EAF5] shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-[#E8EEF5]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-[#0F243E]">
                {isHi ? "यादें स्लाइडशो" : isGu ? "યાદો સ્લાઇડશો" : "Yaadein Memory Slideshow"}
              </h3>
              <p className="text-xs font-semibold text-[#5B728D]">
                {index + 1} / {slides.length} • {isHi ? "शांत यादें व तस्वीरें" : "Calm Reminiscence"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMusic}
              className={`h-10 px-3.5 rounded-full text-xs font-black flex items-center gap-1.5 border cursor-pointer ${
                musicOn
                  ? "bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]"
                  : "bg-[#F4F8FD] border-[#E2EAF5] text-[#486581]"
              }`}
              aria-pressed={musicOn}
            >
              {musicOn ? <Music className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
              <span className="hidden sm:inline">
                {musicOn
                  ? isHi ? "मधुर धुन चालू" : "Tone On"
                  : isHi ? "हल्की धुन" : "Soft Tone"}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isHi ? "बंद करें" : "Close slideshow"}
              className="min-h-10 min-w-10 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] flex items-center justify-center cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Large Photo Frame with portrait-safe object-top positioning */}
        <div className="relative h-72 sm:h-[420px] w-full bg-[#0F243E] overflow-hidden">
          <img
            key={current.image + index}
            src={current.image}
            alt={current.title}
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F243E]/95 via-[#0F243E]/60 to-transparent p-5 sm:p-7 text-white">
            <span className="text-xs font-black uppercase tracking-wider text-amber-200">{current.subtitle}</span>
            <h4 className="text-2xl sm:text-3xl font-black mt-0.5">{current.title}</h4>
            <p className="text-sm sm:text-base font-medium mt-1.5 max-w-2xl leading-relaxed opacity-95">
              {current.note}
            </p>
          </div>
        </div>

        {/* Slide Indicator Dots */}
        <div className="flex items-center justify-center gap-2 py-2.5 bg-[#F8FAFD] border-b border-[#E8EEF5]">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setIndex(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                idx === index % slides.length ? "w-7 bg-[#1E6FD9]" : "w-2.5 bg-[#CBD5E1]"
              }`}
            />
          ))}
        </div>

        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFD]">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIndex((i) => (i - 1 + slides.length) % slides.length)}
              className="h-12 px-4 rounded-2xl font-bold cursor-pointer bg-white"
              aria-label={isHi ? "पिछली तस्वीर" : "Previous memory"}
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="h-12 px-6 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black gap-2 cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
              {playing ? (isHi ? "रोकें" : "Pause") : (isHi ? "चलाएँ" : "Play")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIndex((i) => (i + 1) % slides.length)}
              className="h-12 px-4 rounded-2xl font-bold cursor-pointer bg-white"
              aria-label={isHi ? "अगली तस्वीर" : "Next memory"}
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={readSlideAloud}
            className="h-12 px-5 rounded-2xl border-[#BAE6FD] bg-white text-[#0369A1] font-black gap-2 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            {isHi ? "पढ़कर सुनें" : "Read Aloud"}
          </Button>
        </div>
      </div>
    </div>
  );
}
