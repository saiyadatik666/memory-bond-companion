import { useState } from "react";
import { Mic, ShieldAlert } from "lucide-react";
import { motion } from "motion/react";

interface FloatingAssistantBubbleProps {
  onOpenVoice: () => void;
  onOpenSos: () => void;
  disabled?: boolean;
  hideOnMobile?: boolean;
}

export function FloatingAssistantBubble({
  onOpenVoice,
  onOpenSos,
  disabled = false,
  hideOnMobile = false,
}: FloatingAssistantBubbleProps) {
  if (disabled) return null;

  return (
    <div
      className={`${
        hideOnMobile ? "hidden lg:flex" : "flex"
      } fixed right-2 min-[380px]:right-3 sm:right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-4 z-40 flex-col items-center gap-1.5 select-none pointer-events-auto opacity-95 hover:opacity-100`}
      aria-label="Floating Controls"
    >
      {/* 1. SOS Emergency Button */}
      <div className="flex flex-col items-center">
        <motion.button
          type="button"
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={onOpenSos}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-[0_4px_14px_rgba(220,38,38,0.4)] flex items-center justify-center transition-colors cursor-pointer border-2 border-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#DC2626]/30"
          aria-label="Trigger Emergency SOS"
          title="Emergency SOS Help"
        >
          <ShieldAlert className="h-4 w-4 sm:h-5 sm:w-5 drop-shadow-xs" />
        </motion.button>
        <span className="text-[9px] font-black text-[#DC2626] bg-white/95 px-1.5 py-0.5 rounded-full shadow-xs border border-[#FECACA] mt-0.5 tracking-wider uppercase">
          SOS
        </span>
      </div>

      {/* 2. Voice AI Floating Button */}
      <div className="flex flex-col items-center">
        <motion.button
          type="button"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.94 }}
          onClick={onOpenVoice}
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#1E6FD9] hover:bg-[#1858AE] text-white shadow-[0_8px_24px_rgba(30,111,217,0.38)] flex items-center justify-center transition-colors cursor-pointer border-2 border-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E6FD9]/30"
          aria-label="Speak to AI Voice Assistant"
          title="Speak to Voice Assistant"
        >
          <Mic className="h-5 w-5 sm:h-6 sm:w-6 drop-shadow-xs animate-pulse" />
        </motion.button>
        <span className="text-[10px] font-black text-[#1E6FD9] bg-white/95 px-2 py-0.5 rounded-full shadow-xs border border-[#D0E2FF] mt-1 tracking-tight">
          Voice AI
        </span>
      </div>
    </div>
  );
}
