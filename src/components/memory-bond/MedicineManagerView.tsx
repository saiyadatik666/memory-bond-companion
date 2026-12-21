import { useState } from "react";
import {
  Pill,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  UserCheck,
  RefreshCw,
  Trash2,
  FileText,
  AlertCircle,
  XCircle,
  SkipForward,
  History,
  Camera,
  Eye,
  X,
  Volume2,
  Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryBondStore, Medicine } from "@/lib/memoryBondStore";
import { useI18n } from "@/lib/i18n";
import { speakText } from "@/lib/voiceParser";
import { motion } from "motion/react";
import { useAppReducedMotion } from "@/lib/motionTokens";
import { MedicinePhotoFlowModal, PillVisualBadge } from "./MedicinePhotoFlowModal";
import { dispatchMedicineAlertEvent } from "@/lib/notificationService";
import {
  formatDeliveryStatusLabel,
  getLowStockBannerSummary,
  getMedicineSlotStatuses,
  getMedicineStockMetrics,
  getMissedDoseAudit,
  validateNewMedicineInput,
} from "@/lib/careLogic";
import { WifiOff } from "lucide-react";

export function MedicineManagerView({ store }: { store: MemoryBondStore }) {
  const { t, speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const shouldReduceMotion = useAppReducedMotion(store.profile?.reduced_motion);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [refillMedId, setRefillMedId] = useState<string | null>(null);
  const [refillAmount, setRefillAmount] = useState<number>(30);
  const [refillNote, setRefillNote] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"prescriptions" | "history">("prescriptions");

  // Photo Confirmation State (Mandatory Wrapper Photo Flow)
  const [photoModalState, setPhotoModalState] = useState<{ med: Medicine; slot?: string } | null>(null);
  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null);
  const [refillSentId, setRefillSentId] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // New Medicine Form State — NO misleading real-looking prescription defaults!
  const [name, setName] = useState<string>("");
  const [dosage, setDosage] = useState<string>("");
  const [unit, setUnit] = useState<string>("tablet");
  const [stock, setStock] = useState<string>("");
  const [dailyUsage, setDailyUsage] = useState<string>("");
  const [refillThreshold, setRefillThreshold] = useState<string>("5");
  const [warnDays, setWarnDays] = useState<string>("3");
  const [timesStr, setTimesStr] = useState<string>("");
  const [instructions, setInstructions] = useState<string>("");
  const [doctor, setDoctor] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [newMedPhotoUrl, setNewMedPhotoUrl] = useState<string | undefined>(undefined);
  const [pillColor, setPillColor] = useState<string>("White");
  const [pillShape, setPillShape] = useState<Medicine["pill_shape"]>("round");
  const [quantityLabel, setQuantityLabel] = useState<string>("");
  const [visualCue, setVisualCue] = useState<string>("");
  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>({});

  const isOffline = store.offlineModeForced || !store.isOnline;

  const handleSaveMedicine = (e: React.FormEvent) => {
    e.preventDefault();
    const numericStock = stock === "" ? NaN : Number(stock);
    const numericDaily = dailyUsage === "" ? NaN : Number(dailyUsage);
    const validation = validateNewMedicineInput({
      name,
      dosage,
      timesStr,
      stock: numericStock,
      dailyUsage: numericDaily,
    });
    if (!validation.valid) {
      setFormErrors(validation.errors);
      return;
    }
    setFormErrors({});

    store.addMedicine({
      name: name.trim(),
      dosage: dosage.trim(),
      unit: unit.trim() || "tablet",
      stock: numericStock,
      daily_usage: numericDaily,
      refill_threshold: refillThreshold === "" ? 0 : Math.max(0, Number(refillThreshold)),
      warn_days: warnDays === "" ? 3 : Math.max(1, Number(warnDays)),
      times: validation.parsedTimes,
      frequency: "daily",
      start_date: new Date().toISOString().slice(0, 10),
      end_date: null,
      instructions: instructions.trim(),
      doctor: doctor.trim(),
      notes: notes.trim(),
      photo_url: newMedPhotoUrl,
      pill_color: pillColor,
      pill_shape: pillShape,
      quantity_label: quantityLabel.trim() || dosage.trim(),
      visual_cue: visualCue.trim(),
    });

    setIsAddModalOpen(false);
    setName("");
    setDosage("");
    setStock("");
    setDailyUsage("");
    setRefillThreshold("5");
    setTimesStr("");
    setInstructions("");
    setDoctor("");
    setNotes("");
    setNewMedPhotoUrl(undefined);
    setPillColor("White");
    setPillShape("round");
    setQuantityLabel("");
    setVisualCue("");
  };

  const handleUploadCardPhoto = (medId: string, file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        store.updateMedicine(medId, { photo_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSpeakMedicineCard = (med: Medicine) => {
    speakText(
      `${med.name}. ${med.pill_color || ""} ${med.pill_shape || med.unit}. Quantity: ${med.quantity_label || med.dosage}. Time: ${med.times.join(", ")}. ${med.visual_cue || med.instructions || ""}`,
      speechLocale || "en-IN",
    );
  };

  const handleExecuteRefill = () => {
    if (refillMedId) {
      store.refillMedicine(refillMedId, Number(refillAmount), refillNote);
      setRefillMedId(null);
      setRefillNote("");
    }
  };

  const handleMarkDose = (
    id: string,
    medName: string,
    status: "taken" | "missed" | "skipped",
    slotTime?: string,
    photoUrl?: string
  ) => {
    const res = store.markMedicineStatus(id, status, slotTime, photoUrl);
    if (!res?.recorded && res?.reason === "already_taken_for_slot") {
      setStatusFeedback(
        isHi
          ? `${medName} (${slotTime}) आज पहले ही 'ली गई' दर्ज है।`
          : `${medName} (${slotTime}) is already recorded as taken today.`,
      );
      return;
    }
    setStatusFeedback(null);
    if (status === "taken") {
      speakText(`${t("taken") || "Recorded as taken"}: ${medName}`, speechLocale);
    } else if (status === "missed") {
      speakText(
        isHi
          ? `${medName} छूटी हुई दर्ज की गई। यह स्थानीय रूप से सेव है।`
          : `${medName} marked as missed locally.`,
        speechLocale
      );
    }
  };

  // Single source of truth for low-stock medicines & missed-dose audit
  const lowStockMeds = store.medicines.filter((m) => getMedicineStockMetrics(m).isLowStock);
  const lowStockBanner = getLowStockBannerSummary(lowStockMeds, lang);
  const missedAudit = getMissedDoseAudit(store.medicines, store.medicineLogs);

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6 box-border">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-sky-50/80 via-white to-white dark:from-card dark:via-card dark:to-card border border-sky-100 dark:border-border p-6 shadow-xs">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground flex items-center gap-3">
            <Pill className="h-8 w-8 text-primary" aria-hidden="true" />
            {isHi ? `${t("medicines")} एवं रिफिल प्रबंधन` : `${t("medicines") || "Smart Medicine & Refill Manager"}`}
          </h2>
          <p className="text-muted-foreground mt-1 text-base">
            {isHi
              ? "हर समय की खुराक, सटीक स्टॉक दिन और स्थानीय रिफिल अलर्ट देखें।"
              : "Track each scheduled dose, accurate days of supply, and local refill reminders."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="inline-flex rounded-2xl border border-border bg-card p-1 shadow-xs flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab("prescriptions")}
              className={`min-h-10 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "prescriptions"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isHi ? `दवाइयाँ (${store.medicines.length})` : `Prescriptions (${store.medicines.length})`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`min-h-10 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "history"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <History className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              {isHi ? `इतिहास व ऑडिट (${store.medicineLogs.length})` : `History & Audit (${store.medicineLogs.length})`}
            </button>
          </div>

          <Button onClick={() => setIsAddModalOpen(true)} className="gap-2 font-bold text-xs sm:text-base h-11 sm:h-12 px-4 sm:px-5 rounded-2xl cursor-pointer">
            <Plus className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            {isHi ? "नई दवा जोड़ें" : "Add Medicine"}
          </Button>
        </div>
      </div>

      {/* Clear Offline & Truthful Delivery Status Banner */}
      {isOffline && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 text-sm font-semibold"
        >
          <WifiOff className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            {isHi
              ? "आप अभी ऑफ़लाइन हैं। दर्ज की गई खुराक व रिफिल अनुरोध इस डिवाइस पर कतार में सहेजे जा रहे हैं और दूरस्थ केयरगिवर को अभी नहीं भेजे गए हैं।"
              : "You are offline. Doses and refill requests are queued locally on this device and have not been sent to a caregiver device."}
          </div>
        </div>
      )}

      {statusFeedback && (
        <div role="status" className="rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-900">
          {statusFeedback}
        </div>
      )}

      {/* Statutory Non-Diagnostic Disclaimer */}
      <div className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/10 p-4 text-foreground text-sm">
        <AlertCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <span className="font-bold">{isHi ? "चिकित्सीय सूचना: " : "Medical Disclaimer: "}</span>
          {isHi
            ? "मेमोरी बॉन्ड केवल दैनिक अनुस्मारक व साथी ऐप है। यह निदान या दवा नहीं लिखता। खुराक हमेशा डॉक्टर की पर्ची से मिलाकर ही दर्ज करें।"
            : "Memory Bond is a daily companion and reminder assistant. It does not diagnose conditions or prescribe medication. Always enter dosages directly from a doctor's prescription."}
        </div>
      </div>

      {/* Dynamic Accurate Refill Reminder Banner (single source of truth) */}
      {lowStockMeds.length > 0 && (
        <div
          role="status"
          className="rounded-3xl border-2 border-amber-500/40 bg-amber-50/80 dark:bg-amber-950/20 p-5 sm:p-6 space-y-3 shadow-xs"
        >
          <div className="flex items-center gap-3 text-amber-900 dark:text-amber-200 font-black text-base sm:text-lg">
            <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0" aria-hidden="true" />
            <span>{lowStockBanner.headline}</span>
          </div>
          <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-300 font-semibold">
            {lowStockBanner.subline}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            {lowStockMeds.map((med) => {
              const metrics = getMedicineStockMetrics(med);
              return (
                <div
                  key={med.id}
                  className="flex flex-wrap items-center gap-2 rounded-2xl bg-card border border-amber-300 px-3.5 py-2 shadow-xs text-sm font-bold text-foreground"
                >
                  <span>{med.name}</span>
                  <span className="text-amber-800 font-semibold text-xs">
                    ({metrics.stock} {med.unit}s • {isHi ? metrics.supplyLabelHi : metrics.supplyLabelEn})
                  </span>
                  <Button
                    size="sm"
                    onClick={() => setRefillMedId(med.id)}
                    className="min-h-9 text-xs font-bold rounded-xl px-3 ml-1 bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                  >
                    {isHi ? "रिफिल जोड़ें" : "Refill Now"}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 1: Active Prescriptions with Per-Scheduled-Dose Status & Duplicate Guard */}
      {activeTab === "prescriptions" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {store.medicines.map((med) => {
            const metrics = getMedicineStockMetrics(med);
            const doseSummary = getMedicineSlotStatuses(med, store.medicineLogs);
            const isLow = metrics.isLowStock;
            const targetSlot = doseSummary.nextPendingSlot;

            return (
              <motion.div
                key={med.id}
                whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
                transition={{ duration: 0.2 }}
                className={`rounded-3xl border-2 bg-card p-6 shadow-sm space-y-4 transition-all ${
                  isLow ? "border-amber-400/60 bg-amber-50/20" : "border-border hover:border-primary/50"
                }`}
              >
                {/* Caregiver Reference Photo & Pill Shape Cue ABOVE Medicine Name (large & clear for seniors) */}
                <div className="rounded-2xl border border-[#E2EAF5] bg-[#F4F8FD] p-3 space-y-2.5">
                  {med.photo_url ? (
                    <div className="relative w-full h-40 sm:h-44 rounded-2xl overflow-hidden border-2 border-white bg-white shadow-sm">
                      <img
                        src={med.photo_url}
                        alt={`Reference photo of ${med.name}`}
                        className="w-full h-full object-cover"
                      />
                      {med.photo_url.includes("_example.") && (
                        <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-white/95 border border-amber-300 text-[10px] font-black text-amber-900 shadow-xs">
                          {isHi ? "उदाहरण फ़ोटो — असली पत्ता जोड़ें" : "Example photo — replace with actual strip"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSpeakMedicineCard(med)}
                        aria-label={`Read details for ${med.name}`}
                        className="absolute bottom-2 right-2 h-9 px-3 rounded-full bg-white/95 hover:bg-white border border-[#BAE6FD] text-[#0369A1] text-xs font-black inline-flex items-center gap-1 cursor-pointer shadow-sm"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> {isHi ? "सुनें" : "Listen"}
                      </button>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {!med.photo_url && (
                        <div className="w-12 h-12 rounded-xl bg-white border border-[#E2EAF5] flex items-center justify-center shrink-0">
                          <PillVisualBadge color={med.pill_color} shape={med.pill_shape} size="md" />
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-black text-[#0F243E] truncate">
                          {med.pill_color || "Standard"} {med.pill_shape || med.unit}
                        </div>
                        <div className="text-[11px] font-bold text-[#0369A1] truncate">
                          Qty: {med.quantity_label || med.dosage}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-[11px] font-black text-[#1E6FD9] hover:bg-sky-50 cursor-pointer">
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        {med.photo_url ? (isHi ? "फ़ोटो बदलें" : "Change Photo") : (isHi ? "फ़ोटो जोड़ें" : "Add Photo")}
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handleUploadCardPhoto(med.id, e.target.files?.[0])}
                        />
                      </label>
                      {!med.photo_url && (
                        <button
                          type="button"
                          onClick={() => handleSpeakMedicineCard(med)}
                          aria-label={`Read details for ${med.name}`}
                          className="h-9 px-3 rounded-xl bg-white border border-[#BAE6FD] text-[#0369A1] text-xs font-black inline-flex items-center gap-1 cursor-pointer hover:bg-[#E0F2FE]"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> {isHi ? "सुनें" : "Listen"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Header with Visual Status State */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xl font-bold text-foreground">{med.name}</h3>
                      {doseSummary.allSlotsTaken ? (
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200 flex items-center gap-1">
                          ✓ {isHi ? "आज की सभी खुराक ली गईं" : "All Today's Doses Taken"}
                        </span>
                      ) : doseSummary.hasOverdueUnlogged ? (
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
                          ! {isHi ? "बकाया खुराक" : "Past Due Dose"}
                        </span>
                      ) : isLow ? (
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                          ⚠ {isHi ? `कम स्टॉक (${metrics.supplyLabelHi})` : `Low Stock (${metrics.supplyLabelEn})`}
                        </span>
                      ) : (
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1">
                          ○ {isHi ? "आगामी" : "Upcoming"}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-primary">{med.dosage}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-2xl font-black ${isLow ? "text-amber-700" : "text-foreground"}`}>
                      {metrics.stock} <span className="text-sm font-normal text-muted-foreground">{med.unit}s</span>
                    </div>
                    <div className="text-xs text-muted-foreground font-semibold">
                      {isHi ? metrics.supplyLabelHi : metrics.supplyLabelEn}
                    </div>
                  </div>
                </div>

                {metrics.scheduleMismatch && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                    {isHi
                      ? `ध्यान दें: खुराक संख्या (${metrics.scheduleSlotCount}/दिन) और दर्ज दैनिक उपयोग (${metrics.declaredDailyUsage}/दिन) अलग हैं। अनुमान ${metrics.effectiveDailyUsage}/दिन के अनुसार दिखाया गया है।`
                      : `Schedule note: ${metrics.scheduleSlotCount} daily times listed vs ${metrics.declaredDailyUsage}/day entered. Days remaining uses ${metrics.effectiveDailyUsage}/day safely.`}
                  </div>
                )}

                {/* Per-Scheduled-Dose Status Chips */}
                <div className="flex flex-wrap gap-2" aria-label={isHi ? "आज की निर्धारित खुराकें" : "Today's scheduled doses"}>
                  {doseSummary.slots.map((slot) => (
                    <span
                      key={slot.slotTime}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${
                        slot.status === "taken"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                          : slot.status === "overdue"
                            ? "bg-rose-50 text-rose-800 border-rose-300"
                            : slot.status === "due_now"
                              ? "bg-sky-50 text-sky-800 border-sky-300"
                              : slot.status === "missed"
                                ? "bg-amber-50 text-amber-900 border-amber-300"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {slot.slotTime} •{" "}
                      {slot.status === "taken"
                        ? isHi ? "ली गई" : "Taken"
                        : slot.status === "overdue"
                          ? isHi ? "समय बीत गया" : "Past Due"
                          : slot.status === "due_now"
                            ? isHi ? "अभी समय" : "Due Now"
                            : slot.status === "missed"
                              ? isHi ? "छूटी" : "Missed"
                              : slot.status === "skipped"
                                ? isHi ? "छोड़ी" : "Skipped"
                                : isHi ? "आगामी" : "Upcoming"}
                    </span>
                  ))}
                </div>

                {/* Instructions */}
                {med.instructions && (
                  <div className="rounded-2xl bg-secondary/40 p-3 text-sm text-foreground flex items-start gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{med.instructions}</span>
                  </div>
                )}

                {/* Schedule Times & Doctor */}
                <div className="grid grid-cols-2 gap-2 text-xs font-medium text-muted-foreground pt-1">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{isHi ? "समय" : "Times"}: {med.times.join(", ")}</span>
                  </div>
                  {med.doctor && (
                    <div className="flex items-center gap-1.5 truncate">
                      <UserCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span className="truncate">{med.doctor}</span>
                    </div>
                  )}
                </div>

                {/* Action Buttons: Prevent duplicate completion when ALL today's doses are Taken */}
                <div className="pt-3 border-t border-border/80 space-y-2">
                  {doseSummary.allSlotsTaken ? (
                    <div
                      role="status"
                      className="w-full rounded-2xl border-2 border-emerald-300 bg-emerald-50 text-emerald-900 font-black px-4 py-3 text-xs sm:text-sm flex items-center justify-center gap-2 min-h-12"
                    >
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>
                        {isHi
                          ? `आज की सभी निर्धारित खुराक (${med.times.join(", ")}) ली जा चुकी हैं`
                          : `All today's scheduled doses (${med.times.join(", ")}) marked taken`}
                      </span>
                    </div>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        onClick={() => setPhotoModalState({ med, slot: targetSlot || undefined })}
                        disabled={metrics.isOutOfStock}
                        className="w-full bg-[#16A34A] hover:bg-[#15803D] text-white font-black rounded-2xl gap-2 h-12 text-xs sm:text-sm shadow-xs cursor-pointer"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        {metrics.isOutOfStock
                          ? isHi ? "स्टॉक समाप्त — पहले रिफिल जोड़ें" : "Out of Stock — Add Refill First"
                          : isHi
                            ? `दवा लें (${targetSlot || "अभी"}) — फोटो भेजें`
                            : `Take Medicine (${targetSlot || "Now"}) — Send Photo`}
                      </Button>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleMarkDose(med.id, med.name, "missed", targetSlot || undefined)}
                          className="border-destructive/40 text-destructive hover:bg-destructive/10 font-bold rounded-xl gap-1 min-h-10 text-xs cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> {t("markMissed") || "Missed"}
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleMarkDose(med.id, med.name, "skipped", targetSlot || undefined)}
                          className="hover:bg-secondary font-semibold rounded-xl gap-1 min-h-10 text-xs text-muted-foreground cursor-pointer"
                        >
                          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" /> {t("markSkipped") || "Skip"}
                        </Button>
                      </div>
                    </>
                  )}

                  {/* Refill & Request Refill & Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        dispatchMedicineAlertEvent({
                          medicine: med,
                          phase: "pre_30m",
                          scheduledTime: targetSlot || med.times?.[0] || "14:00",
                          minutesDelta: -30,
                        })
                      }
                      className="min-h-9 inline-flex items-center gap-1 font-bold text-[#0369A1] hover:underline cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {isHi ? "30-मिनट डेमो अलर्ट" : "Test 30-Min Alert"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefillMedId(med.id)}
                      className="min-h-9 inline-flex items-center gap-1 font-bold text-primary hover:underline cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> {isHi ? "+ रिफिल जोड़ें" : "+ Add Refill Supply"}
                    </button>
                    {isLow && (
                      <button
                        type="button"
                        onClick={() => {
                          store.requestMedicineRefill(med.id);
                          setRefillSentId(med.id);
                          setTimeout(() => setRefillSentId(null), 4000);
                        }}
                        className="min-h-9 inline-flex items-center gap-1 font-black text-[#B45309] hover:underline cursor-pointer"
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        {refillSentId === med.id
                          ? isHi ? "स्थानीय अनुरोध दर्ज (अप्रमाणित पुश)" : "Saved Locally (No Remote Push)"
                          : isHi ? "रिफिल अनुरोध करें" : "Request Refill"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => store.deleteMedicine(med.id)}
                      className="min-h-9 text-destructive hover:underline cursor-pointer"
                    >
                      {isHi ? "हटाएँ" : "Remove"}
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Missed-Dose Audit & Medicine Intake History */}
      {activeTab === "history" && (
        <div className="space-y-6">
          {/* Missed-Dose Audit Card */}
          <div className="rounded-3xl border-2 border-amber-300/80 bg-amber-50/40 p-6 space-y-3">
            <h3 className="text-lg font-extrabold text-amber-950 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
              {isHi ? `आज का छूटी हुई खुराक ऑडिट (${missedAudit.length})` : `Today's Missed-Dose Audit (${missedAudit.length})`}
            </h3>
            {missedAudit.length === 0 ? (
              <p className="text-sm font-semibold text-emerald-800">
                {isHi ? "आज अभी तक कोई बकाया या छूटी हुई खुराक नहीं है।" : "No overdue unlogged, missed, or skipped doses so far today."}
              </p>
            ) : (
              <div className="space-y-2">
                {missedAudit.map((item) => (
                  <div
                    key={item.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card border border-amber-300 p-3 text-sm"
                  >
                    <div>
                      <span className="font-bold text-foreground">{item.medicineName}</span>{" "}
                      <span className="text-muted-foreground">({item.dosage} • {item.slotTime})</span>
                    </div>
                    <span className="text-xs font-black px-2.5 py-1 rounded-full bg-rose-100 text-rose-800">
                      {item.auditType === "unlogged_overdue"
                        ? isHi ? "समय बीत गया — दर्ज नहीं" : "Past Due — Unlogged"
                        : item.auditType === "logged_missed"
                          ? isHi ? "छूटी दर्ज" : "Logged Missed"
                          : isHi ? "छोड़ी गई" : "Logged Skipped"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl border-2 border-border bg-card p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h3 className="text-xl font-bold text-foreground">
                  {isHi ? "खुराक इतिहास और डिलीवरी स्थिति" : "Intake History & Delivery Receipt Status"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {isHi
                    ? "हर रिकॉर्ड के साथ वास्तविक स्थानीय/ऑफ़लाइन स्थिति दिखती है।"
                    : "Each entry shows truthful local/offline save status without unverified delivery claims."}
                </p>
              </div>
              <span className="text-xs font-bold text-muted-foreground">
                {isHi ? `कुल रिकॉर्ड: ${store.medicineLogs.length}` : `Total Logged: ${store.medicineLogs.length}`}
              </span>
            </div>

            {store.medicineLogs.length === 0 ? (
              <div className="text-center py-10 text-muted-foreground">
                {isHi ? "अभी तक कोई खुराक इतिहास नहीं है।" : "No dose history recorded yet."}
              </div>
            ) : (
              <div className="space-y-3">
                {store.medicineLogs.map((log) => {
                  const med = store.medicines.find((m) => m.id === log.medicine_id);
                  return (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-secondary/30 border border-border"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                            log.status === "taken"
                              ? "bg-success/20 text-success"
                              : log.status === "missed"
                              ? "bg-destructive/20 text-destructive"
                              : "bg-warning/20 text-warning"
                          }`}
                        >
                          {log.status === "taken" ? (
                            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                          ) : log.status === "missed" ? (
                            <XCircle className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <SkipForward className="h-5 w-5" aria-hidden="true" />
                          )}
                        </div>
                        <div>
                          <h4 className="font-bold text-foreground text-base">
                            {med ? med.name : "Medicine"} ({med?.dosage || "Dose"})
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            {isHi ? "निर्धारित समय" : "Scheduled"}: {log.scheduled_time || "—"} {log.dose_date ? `• ${log.dose_date}` : ""}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                            {formatDeliveryStatusLabel(log.delivery_status, !isOffline, lang)}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase ${
                            log.status === "taken"
                              ? "bg-success/15 text-success"
                              : log.status === "missed"
                              ? "bg-destructive/15 text-destructive"
                              : "bg-warning/15 text-warning"
                          }`}
                        >
                          {log.status}
                        </span>
                        <div className="text-xs text-muted-foreground mt-0.5 font-mono">
                          {new Date(log.taken_at).toLocaleString(isHi ? "hi-IN" : "en-IN", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </div>
                        {log.photo_url && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setViewingProofUrl(log.photo_url!)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline mt-1 bg-primary/10 px-2 py-0.5 rounded-md cursor-pointer"
                            >
                              <Camera className="h-3 w-3" aria-hidden="true" /> {isHi ? "फोटो प्रमाण देखें" : "View Taken Photo"}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Refill Dialog Modal */}
      {refillMedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-xl space-y-5 animate-in zoom-in-95">
            <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
              <RefreshCw className="h-5 w-5 text-primary" /> Log Medicine Refill
            </h3>
            <p className="text-sm text-muted-foreground">
              Add new supply to update inventory and resolve 2–3 day low-stock warnings.
            </p>

            <div className="space-y-4">
              <div>
                <Label>Quantity to Add (tablets / units)</Label>
                <div className="flex gap-2 mt-1 mb-2">
                  {[10, 20, 30, 60].map((amt) => (
                    <Button
                      key={amt}
                      type="button"
                      variant={refillAmount === amt ? "default" : "outline"}
                      onClick={() => setRefillAmount(amt)}
                      className="flex-1 font-bold rounded-xl"
                    >
                      +{amt}
                    </Button>
                  ))}
                </div>
                <Input
                  type="number"
                  value={refillAmount}
                  onChange={(e) => setRefillAmount(Math.max(1, Number(e.target.value)))}
                  className="rounded-xl font-mono text-lg font-bold"
                />
              </div>

              <div>
                <Label>Refill Note / Pharmacy (Optional)</Label>
                <Input
                  value={refillNote}
                  onChange={(e) => setRefillNote(e.target.value)}
                  placeholder="e.g. Apollo Pharmacy, 1 month supply"
                  className="rounded-xl mt-1"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRefillMedId(null)}
                  className="flex-1 rounded-xl font-bold"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleExecuteRefill}
                  className="flex-1 rounded-xl font-bold bg-primary"
                >
                  Add to Stock
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add New Medicine Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto animate-in zoom-in-95">
            <h3 className="text-2xl font-black text-foreground">
              {isHi ? "नई पर्ची / दवा जोड़ें" : "Add New Prescription"}
            </h3>
            <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-950">
              {isHi
                ? "कोई डिफ़ॉल्ट खुराक पहले से भरी नहीं है। कृपया डॉक्टर की पर्ची से देखकर सही जानकारी दर्ज करें।"
                : "No dosage or instruction defaults are pre-filled. Enter values directly from the doctor's prescription."}
            </p>

            <form onSubmit={handleSaveMedicine} className="space-y-4">
              <div>
                <Label htmlFor="med-name">{isHi ? "दवा का नाम *" : "Medicine Name *"}</Label>
                <Input
                  id="med-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isHi ? "उदा: पर्ची के अनुसार नाम लिखें" : "Enter exact medicine name from prescription"}
                  className="rounded-xl mt-1 font-bold min-h-11"
                />
                {formErrors.name && <p role="alert" className="text-xs text-destructive font-bold mt-1">{formErrors.name}</p>}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="med-dosage">{isHi ? "खुराक (Dosage) *" : "Dosage *"}</Label>
                  <Input
                    id="med-dosage"
                    required
                    value={dosage}
                    onChange={(e) => setDosage(e.target.value)}
                    placeholder={isHi ? "उदा: पर्ची के अनुसार" : "Enter exact dosage (no default)"}
                    className="rounded-xl mt-1 min-h-11"
                  />
                  {formErrors.dosage && <p role="alert" className="text-xs text-destructive font-bold mt-1">{formErrors.dosage}</p>}
                </div>
                <div>
                  <Label htmlFor="med-unit">{isHi ? "इकाई (Unit)" : "Unit Type"}</Label>
                  <Input
                    id="med-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="tablet / capsule / drops"
                    className="rounded-xl mt-1 min-h-11"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="med-stock">{isHi ? "वर्तमान स्टॉक *" : "Starting Stock *"}</Label>
                  <Input
                    id="med-stock"
                    required
                    type="number"
                    min={0}
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    placeholder="0"
                    className="rounded-xl mt-1 font-mono font-bold min-h-11"
                  />
                  {formErrors.stock && <p role="alert" className="text-xs text-destructive font-bold mt-1">{formErrors.stock}</p>}
                </div>
                <div>
                  <Label htmlFor="med-daily">{isHi ? "दैनिक उपयोग *" : "Units / Day *"}</Label>
                  <Input
                    id="med-daily"
                    required
                    type="number"
                    min={1}
                    value={dailyUsage}
                    onChange={(e) => setDailyUsage(e.target.value)}
                    placeholder="1"
                    className="rounded-xl mt-1 font-mono min-h-11"
                  />
                  {formErrors.dailyUsage && <p role="alert" className="text-xs text-destructive font-bold mt-1">{formErrors.dailyUsage}</p>}
                </div>
                <div>
                  <Label htmlFor="med-threshold">{isHi ? "रिफिल चेतावनी (≤)" : "Refill Threshold (≤)"}</Label>
                  <Input
                    id="med-threshold"
                    type="number"
                    min={0}
                    value={refillThreshold}
                    onChange={(e) => setRefillThreshold(e.target.value)}
                    className="rounded-xl mt-1 font-mono min-h-11"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="med-times">{isHi ? "दैनिक समय (24h, कॉमा से अलग) *" : "Daily Intake Times (comma-separated 24h) *"}</Label>
                <Input
                  id="med-times"
                  required
                  value={timesStr}
                  onChange={(e) => setTimesStr(e.target.value)}
                  placeholder="08:30, 20:30"
                  className="rounded-xl mt-1 font-mono min-h-11"
                />
                {formErrors.times && <p role="alert" className="text-xs text-destructive font-bold mt-1">{formErrors.times}</p>}
              </div>

              <div>
                <Label>Doctor / Prescribing Specialist</Label>
                <Input
                  value={doctor}
                  onChange={(e) => setDoctor(e.target.value)}
                  placeholder="e.g. Dr. Deepen Barua (Cardiologist)"
                  className="rounded-xl mt-1"
                />
              </div>

              <div className="rounded-2xl border-2 border-dashed border-[#BAE6FD] bg-[#F0F9FF] p-3.5 space-y-2.5">
                <Label className="text-xs font-black text-[#0369A1]">
                  Caregiver Reference Photo (Medicine Strip / Tablet — Recommended!)
                </Label>
                <div className="flex items-center gap-3">
                  {newMedPhotoUrl ? (
                    <img
                      src={newMedPhotoUrl}
                      alt="Preview"
                      className="w-20 h-16 rounded-xl object-cover border border-white shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-white border border-[#D0E2FF] flex items-center justify-center shrink-0">
                      <PillVisualBadge color={pillColor} shape={pillShape} size="md" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1E6FD9] text-white text-xs font-black cursor-pointer hover:bg-[#1D4ED8]">
                    <Camera className="h-4 w-4" />
                    {newMedPhotoUrl ? "Change Photo" : "Upload / Snap Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === "string") setNewMedPhotoUrl(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">Pill Color</Label>
                    <select
                      value={pillColor}
                      onChange={(e) => setPillColor(e.target.value)}
                      className="w-full h-10 rounded-xl border border-[#E2EAF5] bg-white px-3 text-xs font-bold mt-1"
                    >
                      {["White", "Yellow", "Amber", "Blue", "Pink", "Green", "Red", "Orange", "Purple"].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Pill Shape</Label>
                    <select
                      value={pillShape || "round"}
                      onChange={(e) => setPillShape(e.target.value as Medicine["pill_shape"])}
                      className="w-full h-10 rounded-xl border border-[#E2EAF5] bg-white px-3 text-xs font-bold mt-1"
                    >
                      <option value="round">Round</option>
                      <option value="oval">Oval</option>
                      <option value="capsule">Capsule</option>
                      <option value="syrup">Syrup</option>
                      <option value="drops">Drops</option>
                    </select>
                  </div>
                </div>

                <div>
                  <Label className="text-xs">Simple Quantity Label (Read aloud to Senior)</Label>
                  <Input
                    value={quantityLabel}
                    onChange={(e) => setQuantityLabel(e.target.value)}
                    placeholder="e.g. 1 tablet after breakfast"
                    className="rounded-xl mt-1 bg-white text-xs font-bold"
                  />
                </div>
                <div>
                  <Label className="text-xs">Easy Visual Cue (Optional)</Label>
                  <Input
                    value={visualCue}
                    onChange={(e) => setVisualCue(e.target.value)}
                    placeholder="e.g. Small white round pill in blue strip"
                    className="rounded-xl mt-1 bg-white text-xs"
                  />
                </div>
              </div>

              <div>
                <Label>Instructions & Food Advice</Label>
                <Textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Take with warm water after breakfast..."
                  className="rounded-xl mt-1"
                  rows={2}
                />
              </div>

              <div className="flex gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 rounded-xl font-bold"
                >
                  Cancel
                </Button>
                <Button type="submit" className="flex-1 rounded-xl font-bold bg-primary">
                  Save Medicine
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MANDATORY WRAPPER PHOTO VERIFICATION MODAL */}
      {photoModalState && (
        <MedicinePhotoFlowModal
          medicine={photoModalState.med}
          scheduledSlot={photoModalState.slot}
          store={store}
          onClose={() => setPhotoModalState(null)}
        />
      )}

      {/* VIEW PROOF PHOTO MODAL */}
      {viewingProofUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-sm rounded-3xl bg-card border-2 border-border p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-primary" /> Taken Dose Photo Proof
              </span>
              <button
                onClick={() => setViewingProofUrl(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="w-full h-64 rounded-2xl overflow-hidden border bg-slate-950 flex items-center justify-center">
              <img
                src={viewingProofUrl}
                alt="Confirmation proof"
                className="w-full h-full object-contain"
              />
            </div>
            <Button
              variant="outline"
              onClick={() => setViewingProofUrl(null)}
              className="w-full rounded-xl text-xs font-bold cursor-pointer"
            >
              Close Proof
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
