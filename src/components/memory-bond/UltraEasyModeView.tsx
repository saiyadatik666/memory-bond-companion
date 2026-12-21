import { useState } from "react";
import { Mic, Pill, Phone, AlertOctagon, LayoutGrid, ShieldCheck } from "lucide-react";
import type { Medicine, MemoryBondStore } from "@/lib/memoryBondStore";
import { MedicinePhotoFlowModal, PillVisualBadge } from "./MedicinePhotoFlowModal";
import { useI18n } from "@/lib/i18n";

export function UltraEasyModeView({
  store,
  onOpenVoice,
  onOpenSos,
  onNavigate,
}: {
  store: MemoryBondStore;
  onOpenVoice: () => void;
  onOpenSos: () => void;
  onNavigate: (tab: string) => void;
}) {
  const { lang } = useI18n();
  const [activePhotoMed, setActivePhotoMed] = useState<Medicine | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);
  const nextMed =
    store.medicines.find(
      (m) =>
        !store.medicineLogs.some(
          (l) => l.medicine_id === m.id && l.status === "taken" && l.taken_at.startsWith(todayStr),
        ),
    ) || store.medicines[0] || null;

  const primaryFamily = store.contacts.find((c) => c.is_emergency) || store.contacts[0] || null;

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-4 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0F243E]">
            {store.profile.full_name?.split(" ")[0] || "Friend"}
          </h1>
          <p className="text-sm font-bold text-[#5B728D]">
            {lang === "hi" ? "आसान मोड • 4 बड़े बटन" : "Ultra Easy Mode • 4 Big Buttons"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => store.updateProfile({ easy_mode: false })}
          className="h-11 px-4 rounded-2xl bg-white border border-[#E2EAF5] text-xs font-black text-[#0F243E] inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <LayoutGrid className="h-4 w-4 text-[#1E6FD9]" /> Full View
        </button>
      </div>

      {/* 4 Massive Senior-Friendly Buttons */}
      <div className="grid grid-cols-1 gap-4">
        {/* 1. Speak AI */}
        <button
          type="button"
          onClick={onOpenVoice}
          className="min-h-[112px] rounded-3xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white p-6 flex items-center gap-5 text-left shadow-lg cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Mic className="h-9 w-9" />
          </div>
          <div>
            <div className="text-2xl font-black">
              {lang === "hi" ? "बोलकर बात करें" : lang === "gu" ? "બોલીને વાત કરો" : "Speak to AI"}
            </div>
            <div className="text-sm font-semibold text-white/90">
              Reminders, questions, next task
            </div>
          </div>
        </button>

        {/* 2. Today's Medicine WITH Photo Preview */}
        <button
          type="button"
          onClick={() => {
            if (nextMed) setActivePhotoMed(nextMed);
            else onNavigate("medicines");
          }}
          className="min-h-[120px] rounded-3xl bg-[#0F766E] hover:bg-[#115E59] text-white p-5 flex items-center gap-4 text-left shadow-lg cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="w-20 h-20 rounded-2xl overflow-hidden bg-white flex items-center justify-center shrink-0 border-2 border-white/60">
            {nextMed?.photo_url ? (
              <img src={nextMed.photo_url} alt={nextMed.name} className="w-full h-full object-cover" />
            ) : nextMed ? (
              <PillVisualBadge color={nextMed.pill_color} shape={nextMed.pill_shape} size="lg" />
            ) : (
              <Pill className="h-9 w-9 text-[#0F766E]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-black">
              {lang === "hi" ? "आज की दवाई" : lang === "gu" ? "આજની દવા" : "Take Medicine"}
            </div>
            <div className="text-sm font-bold text-white/95 truncate">
              {nextMed ? `${nextMed.name} • ${nextMed.quantity_label || nextMed.dosage}` : "Open Medicines"}
            </div>
          </div>
        </button>

        {/* 3. Call Family */}
        {primaryFamily ? (
          <a
            href={`tel:${primaryFamily.phone.replace(/\s+/g, "")}`}
            className="min-h-[112px] rounded-3xl bg-[#16A34A] hover:bg-[#15803D] text-white p-6 flex items-center gap-5 text-left shadow-lg active:scale-[0.99] transition-transform"
          >
            <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Phone className="h-9 w-9" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-black">
                {lang === "hi" ? "परिवार को कॉल" : lang === "gu" ? "પરિવારને કૉલ" : "Call Family"}
              </div>
              <div className="text-sm font-semibold text-white/90 truncate">
                {primaryFamily.name} ({primaryFamily.relationship})
              </div>
            </div>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate("family_tree")}
            className="min-h-[112px] rounded-3xl bg-[#16A34A] hover:bg-[#15803D] text-white p-6 flex items-center gap-5 text-left shadow-lg cursor-pointer"
          >
            <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Phone className="h-9 w-9" />
            </div>
            <div>
              <div className="text-2xl font-black">Call Family</div>
              <div className="text-sm font-semibold text-white/90">View contacts</div>
            </div>
          </button>
        )}

        {/* 4. Emergency SOS */}
        <button
          type="button"
          onClick={onOpenSos}
          className="min-h-[112px] rounded-3xl bg-[#DC2626] hover:bg-[#B91C1C] text-white p-6 flex items-center gap-5 text-left shadow-lg cursor-pointer active:scale-[0.99] transition-transform"
        >
          <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <AlertOctagon className="h-9 w-9" />
          </div>
          <div>
            <div className="text-2xl font-black">Emergency SOS</div>
            <div className="text-sm font-semibold text-white/90">Alert family immediately</div>
          </div>
        </button>
      </div>

      <button
        type="button"
        onClick={() => store.recordCheckIn()}
        className="w-full h-14 rounded-2xl bg-white border-2 border-[#86EFAC] text-[#15803D] font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
      >
        <ShieldCheck className="h-5 w-5" />
        {lang === "hi" ? "मैं ठीक हूँ (चेक-इन)" : "I Am Fine (Daily Check-in)"}
      </button>

      {activePhotoMed && (
        <MedicinePhotoFlowModal
          medicine={activePhotoMed}
          store={store}
          onClose={() => setActivePhotoMed(null)}
        />
      )}
    </div>
  );
}
