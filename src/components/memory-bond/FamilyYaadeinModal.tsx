import { useState } from "react";
import { Heart, Users, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { YaadeinSlideshowModal } from "./YaadeinSlideshowModal";
import { PersonRecognitionModal } from "./PersonRecognitionModal";

interface FamilyYaadeinModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: MemoryBondStore;
  initialTab?: "slideshow" | "faces";
}

/**
 * Unified "Family & Yaadein" experience combining Calm Memory Slideshow
 * and Family Face Recognition ("Who Is This?") into one senior-friendly modal.
 */
export function FamilyYaadeinModal({
  isOpen,
  onClose,
  store,
  initialTab = "slideshow",
}: FamilyYaadeinModalProps) {
  const { lang } = useI18n();
  const [activeTab, setActiveTab] = useState<"slideshow" | "faces">(initialTab);

  if (!isOpen) return null;

  const isHi = lang === "hi";
  const isGu = lang === "gu";

  return (
    <div className="fixed inset-0 z-50">
      {/* Floating Mode Switcher Bar at top of unified modal */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur-md border-2 border-[#DCE6F2] shadow-lg p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("slideshow")}
          className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-black inline-flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === "slideshow"
              ? "bg-[#1E6FD9] text-white shadow-xs"
              : "text-[#486581] hover:bg-[#F4F8FD]"
          }`}
        >
          <Heart className="h-4 w-4" aria-hidden="true" />
          <span>{isHi ? "यादें स्लाइडशो" : isGu ? "યાદો સ્લાઇડશો" : "Memory Slideshow"}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("faces")}
          className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-black inline-flex items-center gap-1.5 transition-all cursor-pointer ${
            activeTab === "faces"
              ? "bg-[#1E6FD9] text-white shadow-xs"
              : "text-[#486581] hover:bg-[#F4F8FD]"
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>{isHi ? "ये कौन हैं?" : isGu ? "આ કોણ છે?" : "Who Is This?"}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={isHi ? "बंद करें" : "Close Family & Yaadein"}
          className="min-h-[40px] min-w-[40px] rounded-full text-[#5B728D] hover:bg-[#F4F8FD] flex items-center justify-center cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {activeTab === "slideshow" ? (
        <YaadeinSlideshowModal isOpen={true} onClose={onClose} store={store} />
      ) : (
        <PersonRecognitionModal isOpen={true} onClose={onClose} store={store} />
      )}
    </div>
  );
}
