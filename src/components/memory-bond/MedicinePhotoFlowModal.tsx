import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Volume2,
  X,
  Upload,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  Pill,
  Clock,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Medicine, MemoryBondStore } from "@/lib/memoryBondStore";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";
import { getMedicineSlotStatuses } from "@/lib/careLogic";

export function PillVisualBadge({
  color = "White",
  shape = "round",
  size = "md",
}: {
  color?: string;
  shape?: Medicine["pill_shape"];
  size?: "sm" | "md" | "lg";
}) {
  const colorMap: Record<string, string> = {
    white: "#F8FAFC",
    yellow: "#FDE047",
    amber: "#F59E0B",
    peach: "#FDBA74",
    blue: "#60A5FA",
    sky: "#38BDF8",
    pink: "#F9A8D4",
    red: "#F87171",
    green: "#4ADE80",
    teal: "#2DD4BF",
    orange: "#FB923C",
    purple: "#C084FC",
  };
  const key = (color || "white").toLowerCase().trim();
  const fill = colorMap[key] || "#F8FAFC";
  const stroke = key === "white" ? "#94A3B8" : "#0F243E";
  const dim = size === "lg" ? 56 : size === "sm" ? 28 : 40;

  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="shrink-0 drop-shadow-2xs"
    >
      {shape === "capsule" ? (
        <g transform="rotate(-25 24 24)">
          <rect x="8" y="16" width="32" height="16" rx="8" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <line x1="24" y1="16" x2="24" y2="32" stroke={stroke} strokeWidth="2" />
        </g>
      ) : shape === "oval" ? (
        <g>
          <ellipse cx="24" cy="24" rx="18" ry="11" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <line x1="24" y1="13" x2="24" y2="35" stroke={stroke} strokeWidth="1.5" strokeDasharray="2 2" />
        </g>
      ) : shape === "syrup" ? (
        <g>
          <rect x="19" y="8" width="10" height="6" rx="2" fill="#1E6FD9" />
          <rect x="14" y="14" width="20" height="26" rx="5" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <rect x="17" y="21" width="14" height="11" rx="2" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
        </g>
      ) : shape === "drops" ? (
        <path
          d="M24 8 C24 8 12 22 12 30 A12 12 0 0 0 36 30 C36 22 24 8 24 8 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.5"
        />
      ) : (
        <g>
          <circle cx="24" cy="24" r="15" fill={fill} stroke={stroke} strokeWidth="2.5" />
          <line x1="12" y1="24" x2="36" y2="24" stroke={stroke} strokeWidth="1.6" strokeOpacity="0.45" />
        </g>
      )}
    </svg>
  );
}

/**
 * Mandatory Medicine Photo Verification Modal.
 * Displays the caregiver's reference medicine photo + pill color/shape + quantity + voice readout
 * ABOVE the confirmation step, and requires capturing/uploading a wrapper photo before ticking "Taken".
 */
export function MedicinePhotoFlowModal({
  medicine,
  store,
  onClose,
  onConfirmed,
  scheduledSlot,
}: {
  medicine: Medicine;
  store: MemoryBondStore;
  onClose: () => void;
  onConfirmed?: (med: Medicine, photoUrl?: string) => void;
  scheduledSlot?: string;
}) {
  const { speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const isGu = lang === "gu";
  const slotSummary = getMedicineSlotStatuses(medicine, store.medicineLogs);
  const targetSlot = scheduledSlot || slotSummary.nextPendingSlot || medicine.times?.[0] || "09:00";

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showNoCameraConfirm, setShowNoCameraConfirm] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopCamera();
      stopSpeaking();
    };
  }, [onClose]);

  const speakMedicineDetails = () => {
    stopSpeaking();
    const color = medicine.pill_color || "";
    const shape = medicine.pill_shape || medicine.unit || "tablet";
    const qty = medicine.quantity_label || medicine.dosage;
    const msg = isHi
      ? `${medicine.name}। ${color} रंग की ${shape} गोली। मात्रा: ${qty}। समय: ${medicine.times.join(", ")}। ${medicine.instructions || ""} कृपया दवाई खाने के बाद उसके रैपर का फोटो लें, फिर टिक करें।`
      : isGu
        ? `${medicine.name}. ${color} ${shape}. માત્રા: ${qty}. સમય: ${medicine.times.join(", ")}. ${medicine.instructions || ""} કૃપા કરીને દવા લીધા પછી તેના રેપરનો ફોટો પાડો.`
        : `${medicine.name}. ${color} ${shape}. Quantity: ${qty}. Time: ${medicine.times.join(", ")}. ${medicine.instructions || ""} Please take a photo of the medicine wrapper first to mark it as taken.`;
    speakText(msg, speechLocale || "en-IN");
  };

  const startLiveCamera = async () => {
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          isHi
            ? "इस डिवाइस पर लाइव कैमरा उपलब्ध नहीं है। नीचे से फोटो चुनें।"
            : "Live camera unavailable on this device. Use Snap / Upload Photo below.",
        );
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        isHi
          ? "कैमरा अनुमति नहीं मिली। कृपया नीचे 'फोटो चुनें' बटन दबाएँ।"
          : "Camera permission denied. Please tap 'Snap / Upload Photo' below.",
      );
    }
  };

  const captureFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 900 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    setCapturedPhoto(dataUrl);
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCapturedPhoto(reader.result);
        stopCamera();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmWithPhoto = () => {
    if (!capturedPhoto) return;
    const result = store.markMedicineStatus(medicine.id, "taken", targetSlot, capturedPhoto);
    if (!result?.recorded) {
      const dupMsg = isHi
        ? `${medicine.name} की ${targetSlot} खुराक आज पहले ही दर्ज हो चुकी है।`
        : `The ${targetSlot} dose for ${medicine.name} is already marked taken today.`;
      speakText(dupMsg, speechLocale || "en-IN");
      onClose();
      return;
    }
    store.addNotification({
      category: "medicine_due",
      title: `Photo Saved: ${medicine.name} (${targetSlot})`,
      body: `Wrapper photo saved locally on this device by ${store.profile.full_name || "Senior"}. No remote caregiver push verified.`,
      photo_url: capturedPhoto,
      medicine_id: medicine.id,
      scheduled_time: targetSlot,
      alert_phase: "verify",
      action_url: "/?tab=caregiver",
      delivery_status: store.isOnline && !store.offlineModeForced ? "local_only" : "queued_offline",
    });
    const spoken = isHi
      ? `शाबाश! ${medicine.name} (${targetSlot}) का फोटो सेव हो गया और दवाई 'ली गई' दर्ज कर दी गई है।`
      : isGu
        ? `શાબાશ! ${medicine.name} નો ફોટો સેવ થયો અને દવા 'લીધી' નોંધાઈ.`
        : `Well done! Your photo for ${medicine.name} (${targetSlot}) is saved locally and the dose is marked taken.`;
    speakText(spoken, speechLocale || "en-IN");
    onConfirmed?.(medicine, capturedPhoto);
    onClose();
  };

  const handleNotifyWithoutCamera = () => {
    const result = store.markMedicineStatus(medicine.id, "taken", targetSlot);
    if (!result?.recorded) {
      onClose();
      return;
    }
    store.addAlert({
      category: "medicine",
      severity: "yellow",
      title: `Unverified Dose (No Camera): ${medicine.name} (${targetSlot})`,
      message: `${store.profile.full_name || "Senior"} marked ${medicine.name} (${targetSlot}) taken without a wrapper photo because camera was unavailable.`,
    });
    onConfirmed?.(medicine);
    onClose();
  };

  const qtyText = medicine.quantity_label || medicine.dosage;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Verify medicine ${medicine.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4 backdrop-blur-sm"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border-2 border-[#E2EAF5] bg-white text-[#0F243E] shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-2 border-b border-[#E8EEF5] pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#EBF3FC] text-[#1E6FD9] flex items-center justify-center shrink-0">
              <Pill className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-lg leading-tight truncate">
                {isHi ? "दवाई पहचानें और फोटो भेजें" : isGu ? "દવા ઓળખો અને ફોટો મોકલો" : "Verify Medicine & Send Photo"}
              </h3>
              <p className="text-xs font-semibold text-[#5B728D]">
                {isHi ? "पहले रैपर/दवाई का फोटो लें, फिर टिक करें" : isGu ? "પહેલા રેપરનો ફોટો પાડો, પછી ટિક કરો" : "Snap the medicine wrapper photo to unlock Taken"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close"
            className="p-2 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* CAREGIVER REFERENCE PHOTO (Shown prominently ABOVE name!) */}
        <div className="rounded-2xl border-2 border-[#BAE6FD] bg-[#F0F9FF] p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#0369A1]">
              {isHi ? "केयरगिवर द्वारा जोड़ी गई दवाई" : isGu ? "કેરગીવરે ઉમેરેલી દવા" : "Which medicine to take"}
            </span>
            <button
              type="button"
              onClick={speakMedicineDetails}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#BAE6FD] text-[#0369A1] text-xs font-black cursor-pointer hover:bg-[#E0F2FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E6FD9]"
              aria-label="Listen to medicine name and quantity"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{isHi ? "सुनें" : isGu ? "સાંભળો" : "Listen"}</span>
            </button>
          </div>

          {medicine.photo_url ? (
            <div className="w-full aspect-[16/10] rounded-2xl overflow-hidden border border-white bg-white shadow-xs">
              <img
                src={medicine.photo_url}
                alt={`Reference photo of ${medicine.name}`}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-full rounded-2xl bg-white border border-[#D0E2FF] p-4 flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#F4F8FD] border border-[#E2EAF5] flex items-center justify-center shrink-0">
                <PillVisualBadge color={medicine.pill_color} shape={medicine.pill_shape} size="lg" />
              </div>
              <div className="space-y-1 text-left">
                <div className="text-sm font-black text-[#0F243E]">
                  {(medicine.pill_color || "Standard")} {medicine.pill_shape || medicine.unit}
                </div>
                <div className="text-xs font-semibold text-[#5B728D]">
                  {isHi
                    ? "केयरगिवर 'Add Photo' से असली रैपर की फोटो जोड़ सकते हैं।"
                    : "Caregiver can attach a real strip photo from Medicines."}
                </div>
              </div>
            </div>
          )}

          {/* Medicine Details A-to-Z */}
          <div className="bg-white rounded-2xl border border-[#E2EAF5] p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <h4 className="text-xl font-black text-[#0F243E] leading-snug">{medicine.name}</h4>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-black shrink-0">
                <Clock className="h-3.5 w-3.5" />
                {medicine.times?.[0] || "Today"}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-black">
                <PillVisualBadge color={medicine.pill_color} shape={medicine.pill_shape} size="sm" />
                {isHi ? "मात्रा:" : isGu ? "માત્રા:" : "Take:"} {qtyText}
              </span>
              {medicine.pill_color && (
                <span className="px-3 py-1.5 rounded-full bg-[#F4F8FD] border border-[#E2EAF5] text-xs font-bold text-[#0F243E]">
                  {medicine.pill_color} • {medicine.pill_shape || medicine.unit}
                </span>
              )}
            </div>

            {(medicine.visual_cue || medicine.instructions) && (
              <p className="text-xs sm:text-sm font-semibold text-[#486581] flex items-start gap-1.5 pt-0.5">
                <Info className="h-4 w-4 text-[#1E6FD9] shrink-0 mt-0.5" />
                <span>{medicine.visual_cue || medicine.instructions}</span>
              </p>
            )}
          </div>
        </div>

        {/* MANDATORY WRAPPER PHOTO CAPTURE SECTION */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-black text-[#0F243E] flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-[#1E6FD9]" />
              {isHi ? "Step 2: दवाई के रैपर का फोटो लें (ज़रूरी)" : isGu ? "Step 2: દવાના રેપરનો ફોટો પાડો (જરૂરી)" : "Step 2: Snap Taken Wrapper Photo (Required)"}
            </span>
            {capturedPhoto && (
              <span className="inline-flex items-center gap-1 text-xs font-black text-[#15803D]">
                <ShieldCheck className="h-4 w-4" /> Ready
              </span>
            )}
          </div>

          <div className="relative w-full min-h-[190px] rounded-2xl border-2 border-dashed border-[#1E6FD9]/50 bg-[#F4F8FD] overflow-hidden flex flex-col items-center justify-center">
            {capturedPhoto ? (
              <div className="relative w-full">
                <img
                  src={capturedPhoto}
                  alt="Captured medicine wrapper proof"
                  className="w-full max-h-60 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setCapturedPhoto(null)}
                  className="absolute top-2 right-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/95 text-[#0F243E] border border-[#E2EAF5] text-xs font-black shadow-md cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retake
                </button>
              </div>
            ) : cameraActive ? (
              <div className="relative w-full bg-black">
                <video ref={videoRef} playsInline muted className="w-full max-h-60 object-cover" />
                <div className="absolute bottom-3 left-0 right-0 flex justify-center gap-2">
                  <Button
                    type="button"
                    onClick={captureFromVideo}
                    className="h-12 px-6 rounded-full bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm gap-2 shadow-lg cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                    {isHi ? "फोटो क्लिक करें" : isGu ? "ફોટો ક્લિક કરો" : "Click Photo"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={stopCamera}
                    className="h-12 px-4 rounded-full bg-white/95 text-[#0F243E] font-bold cursor-pointer"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-5 text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EBF3FC] text-[#1E6FD9] flex items-center justify-center">
                  <Camera className="h-7 w-7" />
                </div>
                <p className="text-xs sm:text-sm font-bold text-[#0F243E] max-w-xs mx-auto">
                  {isHi
                    ? "दवाई खाने के बाद खाली रैपर या पत्ते का फोटो भेजें ताकि परिवार को पक्का भरोसा रहे।"
                    : "Take a quick photo of the pill wrapper/strip so your caregiver knows you took the right dose."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    type="button"
                    onClick={startLiveCamera}
                    className="h-12 px-5 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm gap-2 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                    {isHi ? "कैमरा खोलें" : isGu ? "કેમેરા ખોલો" : "Open Camera"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-12 px-5 rounded-2xl border-[#1E6FD9]/40 text-[#1E6FD9] bg-white font-black text-sm gap-2 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    {isHi ? "फोटो चुनें / स्नैप करें" : isGu ? "ફોટો પસંદ કરો" : "Snap / Upload Photo"}
                  </Button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            )}
          </div>

          {cameraError && (
            <p className="text-xs font-bold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] rounded-xl px-3 py-2 flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{cameraError}</span>
            </p>
          )}
        </div>

        {/* Locked Confirm Button until photo is attached */}
        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="button"
            disabled={!capturedPhoto}
            onClick={handleConfirmWithPhoto}
            className={`w-full h-14 rounded-2xl font-black text-base gap-2 cursor-pointer transition-all ${
              capturedPhoto
                ? "bg-[#16A34A] hover:bg-[#15803D] text-white shadow-md"
                : "bg-[#E2EBF5] text-[#5B728D] cursor-not-allowed"
            }`}
          >
            <CheckCircle2 className="h-5 w-5" />
            {capturedPhoto
              ? isHi
                ? "फोटो भेजें और 'दवाई ले ली' टिक करें"
                : isGu
                  ? "ફોટો મોકલો અને ટિક કરો"
                  : "Send Photo & Mark Taken"
              : isHi
                ? "पहले ऊपर फोटो लें (लॉक्ड)"
                : isGu
                  ? "પહેલા ફોટો પાડો (લોક્ડ)"
                  : "Take Photo First to Unlock"}
          </Button>

          {!capturedPhoto && !showNoCameraConfirm && (
            <button
              type="button"
              onClick={() => setShowNoCameraConfirm(true)}
              className="text-xs font-bold text-[#5B728D] hover:text-[#0F243E] underline py-1 cursor-pointer"
            >
              {isHi
                ? "कैमरा खराब है? बिना फोटो केयरगिवर को सूचना भेजें"
                : "Camera unavailable? Notify caregiver without photo"}
            </button>
          )}

          {showNoCameraConfirm && !capturedPhoto && (
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FEF3C7]/70 p-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#92400E]">
                This logs the dose as unverified and alerts your caregiver.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleNotifyWithoutCamera}
                className="rounded-xl border-[#D97706] text-[#92400E] bg-white font-black shrink-0 cursor-pointer"
              >
                Notify & Mark
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
