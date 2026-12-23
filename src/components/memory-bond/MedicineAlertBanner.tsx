import { useEffect, useState } from "react";
import { Camera, Clock, Volume2, X, AlertTriangle, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Medicine, MemoryBondStore } from "@/lib/memoryBondStore";
import type { MedicineAlertEventDetail } from "@/lib/notificationService";
import { MedicinePhotoFlowModal, PillVisualBadge } from "./MedicinePhotoFlowModal";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

/**
 * Global Lag-Proof Medicine Alert Banner/Modal.
 * Pops up cleanly for 30-min advance reminders, due-time alerts, and overdue escalations
 * WITH the caregiver reference photo, Listen button, Snooze 10 min, and Mandatory Photo Verify flow.
 */
export function MedicineAlertBanner({
  store,
  onNavigate,
}: {
  store: MemoryBondStore;
  onNavigate?: (tab: string) => void;
}) {
  const { speechLocale, lang } = useI18n();
  const isCaregiver = store.profile.role === "caregiver";
  const [activeAlert, setActiveAlert] = useState<MedicineAlertEventDetail | null>(null);
  const [photoFlowMed, setPhotoFlowMed] = useState<Medicine | null>(null);

  useEffect(() => {
    const handler = (ev: Event) => {
      const custom = ev as CustomEvent<MedicineAlertEventDetail>;
      if (custom.detail?.medicine) {
        setActiveAlert(custom.detail);
      }
    };
    window.addEventListener("mb_medicine_alert", handler);
    return () => window.removeEventListener("mb_medicine_alert", handler);
  }, []);

  if (!activeAlert && !photoFlowMed) return null;

  // Resolve the exact senior name for caregiver review notices
  const alertSeniorName =
    activeAlert?.medicine.senior_name ||
    store.assignedSeniors.find((s) => s.id === activeAlert?.medicine.senior_id)?.name ||
    store.assignedSeniors.find((s) => s.id === store.selectedSeniorId)?.name ||
    store.profile.full_name ||
    "Senior";

  // CRITICAL SAFETY SEPARATION:
  // Caregivers NEVER receive a patient-facing "Take Medicine & Send Photo" intake popup.
  // They receive a compact, non-intake Review notice naming the exact senior.
  if (isCaregiver && activeAlert) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label={`Caregiver review alert for ${alertSeniorName}`}
        className="fixed top-16 sm:top-20 right-3 left-3 sm:left-auto sm:w-96 z-50 rounded-2xl border-2 border-[#BFDBFE] bg-white shadow-xl p-4 space-y-2.5 text-[#0F243E]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EBF3FC] text-[#1E6FD9] flex items-center justify-center shrink-0">
              {activeAlert.phase === "overdue" ? (
                <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
              ) : (
                <Bell className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider text-[#1E6FD9]">
                Caregiver Review • {alertSeniorName}
              </div>
              <div className="text-sm font-black text-[#0F243E] truncate">
                {activeAlert.medicine.name} ({activeAlert.scheduledTime})
              </div>
              <p className="text-xs font-medium text-[#5B728D]">
                {activeAlert.phase === "overdue"
                  ? `${alertSeniorName}'s scheduled dose is overdue.`
                  : activeAlert.phase === "pre_30m"
                    ? `${alertSeniorName}'s dose is due in ${Math.abs(activeAlert.minutesDelta)} min.`
                    : `${alertSeniorName}'s dose is now due for confirmation.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveAlert(null)}
            aria-label="Dismiss review notice"
            className="p-1.5 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setActiveAlert(null)}
            className="h-9 rounded-xl text-xs font-bold cursor-pointer"
          >
            Dismiss
          </Button>
          {onNavigate && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (activeAlert.medicine.senior_id) {
                  store.setSelectedSeniorId(activeAlert.medicine.senior_id);
                }
                setActiveAlert(null);
                onNavigate("alerts");
              }}
              className="h-9 rounded-xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white text-xs font-black cursor-pointer"
            >
              Review Alert
            </Button>
          )}
        </div>
      </div>
    );
  }

  const handleSnooze = () => {
    if (!activeAlert) return;
    const saved = activeAlert;
    setActiveAlert(null);
    stopSpeaking();
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent<MedicineAlertEventDetail>("mb_medicine_alert", { detail: saved }));
    }, 10 * 60 * 1000);
  };

  const handleListen = () => {
    if (!activeAlert) return;
    const { medicine, phase, scheduledTime, minutesDelta } = activeAlert;
    const qty = medicine.quantity_label || medicine.dosage;
    const prefix =
      phase === "pre_30m"
        ? lang === "hi"
          ? `${Math.abs(minutesDelta)} मिनट में दवाई का समय है।`
          : `In ${Math.abs(minutesDelta)} minutes, medicine reminder.`
        : phase === "overdue"
          ? lang === "hi"
            ? `आपकी दवाई का समय निकल गया है।`
            : `Your medicine dose is overdue.`
          : lang === "hi"
            ? `अब दवाई लेने का समय हो गया है।`
            : `It is time for your medicine now.`;
    speakText(
      `${prefix} ${medicine.name}. ${medicine.pill_color || ""} ${medicine.pill_shape || medicine.unit}. Quantity: ${qty}. Scheduled at ${scheduledTime}.`,
      speechLocale || "en-IN",
    );
  };

  return (
    <>
      {activeAlert && !photoFlowMed && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={`Medicine reminder for ${activeAlert.medicine.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-[#BAE6FD] bg-white text-[#0F243E] shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    activeAlert.phase === "overdue"
                      ? "bg-[#FEE2E2] text-[#DC2626]"
                      : activeAlert.phase === "pre_30m"
                        ? "bg-[#E0F2FE] text-[#0369A1]"
                        : "bg-[#DCFCE7] text-[#15803D]"
                  }`}
                >
                  {activeAlert.phase === "overdue" ? (
                    <AlertTriangle className="h-6 w-6" />
                  ) : (
                    <Bell className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <span
                    className={`inline-block text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                      activeAlert.phase === "overdue"
                        ? "bg-[#FEE2E2] text-[#DC2626]"
                        : activeAlert.phase === "pre_30m"
                          ? "bg-[#E0F2FE] text-[#0369A1]"
                          : "bg-[#DCFCE7] text-[#15803D]"
                    }`}
                  >
                    {activeAlert.phase === "pre_30m"
                      ? `30-Min Advance (${Math.abs(activeAlert.minutesDelta)} min left)`
                      : activeAlert.phase === "overdue"
                        ? `Overdue (+${activeAlert.minutesDelta} min)`
                        : "Time to Take Now"}
                  </span>
                  <h3 className="text-xl font-black text-[#0F243E] mt-1">
                    {activeAlert.medicine.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setActiveAlert(null);
                }}
                aria-label="Dismiss reminder"
                className="p-2 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Caregiver Reference Photo */}
            {activeAlert.medicine.photo_url ? (
              <div className="w-full aspect-[16/10] rounded-2xl overflow-hidden border border-[#E2EAF5] bg-[#F8FAFD]">
                <img
                  src={activeAlert.medicine.photo_url}
                  alt={`Reference photo of ${activeAlert.medicine.name}`}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F4F8FD] border border-[#E2EAF5] p-4 flex items-center gap-4">
                <PillVisualBadge
                  color={activeAlert.medicine.pill_color}
                  shape={activeAlert.medicine.pill_shape}
                  size="lg"
                />
                <div className="space-y-0.5 text-sm">
                  <div className="font-black text-[#0F243E]">
                    {activeAlert.medicine.pill_color || "Standard"}{" "}
                    {activeAlert.medicine.pill_shape || activeAlert.medicine.unit}
                  </div>
                  <div className="text-xs font-bold text-[#0369A1]">
                    Take: {activeAlert.medicine.quantity_label || activeAlert.medicine.dosage}
                  </div>
                  <div className="text-xs font-semibold text-[#5B728D] flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> Scheduled: {activeAlert.scheduledTime}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#486581] bg-[#F8FAFD] rounded-2xl px-3.5 py-2.5 border border-[#E2EAF5]">
              <span>Qty: {activeAlert.medicine.quantity_label || activeAlert.medicine.dosage}</span>
              <span className="flex items-center gap-1 text-[#0369A1]">
                <Clock className="h-3.5 w-3.5" /> {activeAlert.scheduledTime}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                onClick={() => {
                  const med = activeAlert.medicine;
                  stopSpeaking();
                  setActiveAlert(null);
                  setPhotoFlowMed(med);
                }}
                className="w-full h-14 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-black text-base gap-2 cursor-pointer"
              >
                <Camera className="h-5 w-5" />
                {lang === "hi" ? "दवाई लें और फोटो भेजें" : "Take Medicine & Send Photo"}
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleListen}
                  className="h-11 rounded-2xl border-[#BAE6FD] text-[#0369A1] font-black text-xs gap-1.5 cursor-pointer"
                >
                  <Volume2 className="h-4 w-4" /> Listen
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSnooze}
                  className="h-11 rounded-2xl font-bold text-xs cursor-pointer"
                >
                  Snooze 10 Min
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {photoFlowMed && (
        <MedicinePhotoFlowModal
          medicine={photoFlowMed}
          store={store}
          onClose={() => setPhotoFlowMed(null)}
        />
      )}
    </>
  );
}
