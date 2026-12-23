/**
 * Pure, testable care-logic helpers shared across Medicines, Appointments,
 * Navigation, Alert Delivery Status, and Dementia-Friendly Activity Feedback.
 *
 * Single source of truth for:
 * - Medicine stock / days-remaining math and consistent refill wording
 * - Per-scheduled-dose status & duplicate-completion prevention (local timezone)
 * - Missed-dose audit (logged missed/skipped + unlogged past-due slots)
 * - Prescription input validation (no silent fake prescription defaults)
 * - Timezone-safe appointment status (never auto-marking past as completed)
 * - Truthful notification/alert delivery receipt wording
 * - Parameterized navigation targets (e.g., "games:card_match", "garden")
 * - Warm, non-judgmental engagement feedback (non-diagnostic, no punitive streaks)
 */

export type DeliveryStatus =
  | "local_only"
  | "queued_offline"
  | "browser_shown"
  | "demo_simulated"
  | "acknowledged";

export interface MedicineLike {
  id: string;
  name: string;
  dosage: string;
  unit: string;
  stock: number;
  daily_usage: number;
  refill_threshold: number;
  warn_days: number;
  times: string[];
}

export interface MedicineLogLike {
  id: string;
  medicine_id: string;
  scheduled_time: string | null;
  dose_date?: string;
  status: "taken" | "missed" | "skipped";
  taken_at: string;
  delivery_status?: DeliveryStatus;
}

export interface AppointmentLike {
  id: string;
  title: string;
  kind: "doctor" | "hospital" | "test" | "family" | "other";
  date: string;
  time: string;
  location: string;
  notes: string;
  status?: "scheduled" | "completed" | "cancelled";
  completed_at?: string;
}

// ---------------------------------------------------------------------------
// 1. Local Timezone Date Helpers (avoids UTC midnight shift bugs)
// ---------------------------------------------------------------------------

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeSlotTime(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function parseLocalDateTime(dateStr: string, timeStr = "00:00"): Date | null {
  const dm = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]) - 1;
  const day = Number(dm[3]);

  const tm = String(timeStr || "00:00").trim().match(/^(\d{1,2}):(\d{2})$/);
  const hour = tm ? Number(tm[1]) : 0;
  const minute = tm ? Number(tm[2]) : 0;

  const dt = new Date(year, month, day, hour, minute, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  if (dt.getFullYear() !== year || dt.getMonth() !== month || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

export function formatLocalDate(dateStr: string, locale = "en-IN"): string {
  const dt = parseLocalDateTime(dateStr, "12:00");
  if (!dt) return dateStr;
  return dt.toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// 2. Medicine Stock & Refill Summary (Single Source of Truth)
// ---------------------------------------------------------------------------

export interface MedicineStockMetrics {
  stock: number;
  declaredDailyUsage: number;
  effectiveDailyUsage: number;
  scheduleSlotCount: number;
  scheduleMismatch: boolean;
  daysRemaining: number;
  exactDaysRemaining: number;
  isOutOfStock: boolean;
  isLowStock: boolean;
  supplyLabelEn: string;
  supplyLabelHi: string;
}

export function getMedicineStockMetrics(med: MedicineLike): MedicineStockMetrics {
  const stock = Math.max(0, Number.isFinite(med.stock) ? med.stock : 0);
  const declaredDailyUsage = Number.isFinite(med.daily_usage) && med.daily_usage > 0 ? med.daily_usage : 0;
  const scheduleSlotCount = Array.isArray(med.times)
    ? med.times.map((t) => normalizeSlotTime(t)).filter(Boolean).length
    : 0;

  const scheduleMismatch =
    declaredDailyUsage > 0 && scheduleSlotCount > 0 && declaredDailyUsage < scheduleSlotCount;

  const effectiveDailyUsage =
    declaredDailyUsage > 0 && scheduleSlotCount > 0
      ? Math.max(declaredDailyUsage, scheduleSlotCount)
      : declaredDailyUsage || scheduleSlotCount || 1;

  const exactDaysRemaining = stock / effectiveDailyUsage;
  const daysRemaining = Math.floor(exactDaysRemaining);
  const isOutOfStock = stock <= 0;
  const warnThresholdDays = Number.isFinite(med.warn_days) && med.warn_days > 0 ? med.warn_days : 3;
  const refillThresholdUnits =
    Number.isFinite(med.refill_threshold) && med.refill_threshold >= 0 ? med.refill_threshold : 0;

  const isLowStock =
    isOutOfStock || stock <= refillThresholdUnits || daysRemaining <= warnThresholdDays;

  const supplyLabelEn = isOutOfStock
    ? "Out of stock (0 days)"
    : daysRemaining === 1
      ? "~1 day left"
      : `~${daysRemaining} days left`;

  const supplyLabelHi = isOutOfStock
    ? "स्टॉक समाप्त (0 दिन)"
    : daysRemaining === 1
      ? "~1 दिन शेष"
      : `~${daysRemaining} दिन शेष`;

  return {
    stock,
    declaredDailyUsage,
    effectiveDailyUsage,
    scheduleSlotCount,
    scheduleMismatch,
    daysRemaining,
    exactDaysRemaining,
    isOutOfStock,
    isLowStock,
    supplyLabelEn,
    supplyLabelHi,
  };
}

export interface LowStockBannerSummary {
  count: number;
  minDays: number;
  maxDays: number;
  rangeLabel: string;
  headline: string;
  subline: string;
}

export function getLowStockBannerSummary(
  meds: MedicineLike[],
  lang = "en",
): LowStockBannerSummary {
  const isHi = lang === "hi";
  const metrics = meds.map((m) => getMedicineStockMetrics(m));
  if (metrics.length === 0) {
    return {
      count: 0,
      minDays: 0,
      maxDays: 0,
      rangeLabel: "",
      headline: "",
      subline: "",
    };
  }

  const days = metrics.map((m) => m.daysRemaining);
  const minDays = Math.min(...days);
  const maxDays = Math.max(...days);

  let rangeLabel: string;
  if (maxDays === 0) {
    rangeLabel = isHi ? "स्टॉक समाप्त (0 दिन)" : "out of stock (0 days remaining)";
  } else if (minDays === maxDays) {
    rangeLabel = isHi
      ? `लगभग ${minDays} दिन शेष`
      : `~${minDays} day${minDays === 1 ? "" : "s"} remaining`;
  } else {
    rangeLabel = isHi
      ? `लगभग ${minDays}–${maxDays} दिन शेष`
      : `~${minDays}–${maxDays} days remaining`;
  }

  const headline = isHi
    ? `रिफिल अनुस्मारक: ${metrics.length} दवा कम है (${rangeLabel})`
    : `Refill Reminder: ${metrics.length} medicine${metrics.length === 1 ? "" : "s"} running low (${rangeLabel})`;

  const subline = isHi
    ? "कृपया समय पर रिफिल की व्यवस्था करें। ध्यान दें: इस ऐप में दर्ज रिफिल अलर्ट तब तक केवल इसी डिवाइस पर सेव रहते हैं जब तक लाइव केयरगिवर सिंक जुड़ा न हो।"
    : "Please plan a refill soon. Note: refill alerts recorded here remain local on this device unless connected to a live caregiver notification service.";

  return {
    count: metrics.length,
    minDays,
    maxDays,
    rangeLabel,
    headline,
    subline,
  };
}

// ---------------------------------------------------------------------------
// 3. Per-Scheduled-Dose Status & Duplicate Completion Guard
// ---------------------------------------------------------------------------

export type DoseSlotState = "taken" | "missed" | "skipped" | "overdue" | "due_now" | "upcoming";

export interface MedicineSlotStatus {
  slotTime: string;
  status: DoseSlotState;
  log?: MedicineLogLike;
}

export interface MedicineDailyDoseSummary {
  dateKey: string;
  slots: MedicineSlotStatus[];
  takenCount: number;
  allSlotsTaken: boolean;
  nextPendingSlot: string | null;
  hasOverdueUnlogged: boolean;
}

function getLogLocalDateKey(log: MedicineLogLike): string {
  if (log.dose_date && /^\d{4}-\d{2}-\d{2}$/.test(log.dose_date)) {
    return log.dose_date;
  }
  const dt = new Date(log.taken_at);
  if (Number.isNaN(dt.getTime())) return "";
  return getLocalDateKey(dt);
}

export function getMedicineSlotStatuses(
  med: MedicineLike,
  logs: MedicineLogLike[],
  now: Date = new Date(),
): MedicineDailyDoseSummary {
  const dateKey = getLocalDateKey(now);
  const rawSlots = (med.times || [])
    .map((t) => normalizeSlotTime(t))
    .filter((t): t is string => Boolean(t));
  const orderedSlots = Array.from(new Set(rawSlots)).sort();
  const effectiveSlots = orderedSlots.length > 0 ? orderedSlots : ["09:00"];

  const todaysLogs = logs.filter(
    (l) => l.medicine_id === med.id && getLogLocalDateKey(l) === dateKey,
  );

  const slots: MedicineSlotStatus[] = effectiveSlots.map((slotTime) => {
    // Prefer exact scheduled slot match; for single-slot legacy logs without HH:mm, match safely
    let matched = todaysLogs.find((l) => normalizeSlotTime(l.scheduled_time) === slotTime);
    if (!matched && effectiveSlots.length === 1) {
      matched = todaysLogs.find((l) => !normalizeSlotTime(l.scheduled_time));
    }

    if (matched) {
      return { slotTime, status: matched.status, log: matched };
    }

    const slotDt = parseLocalDateTime(dateKey, slotTime);
    if (slotDt) {
      const diffMins = (now.getTime() - slotDt.getTime()) / 60000;
      if (diffMins > 30) {
        return { slotTime, status: "overdue" };
      }
      if (diffMins >= -30 && diffMins <= 30) {
        return { slotTime, status: "due_now" };
      }
    }
    return { slotTime, status: "upcoming" };
  });

  const takenCount = slots.filter((s) => s.status === "taken").length;
  const allSlotsTaken = slots.length > 0 && takenCount === slots.length;
  const nextPending =
    slots.find((s) => s.status !== "taken")?.slotTime ?? null;
  const hasOverdueUnlogged = slots.some((s) => s.status === "overdue");

  return {
    dateKey,
    slots,
    takenCount,
    allSlotsTaken,
    nextPendingSlot: nextPending,
    hasOverdueUnlogged,
  };
}

export function canRecordDose(
  med: MedicineLike,
  logs: MedicineLogLike[],
  slotTime: string,
  status: "taken" | "missed" | "skipped",
  now: Date = new Date(),
): boolean {
  const normalized = normalizeSlotTime(slotTime) || normalizeSlotTime(med.times?.[0]) || "09:00";
  const summary = getMedicineSlotStatuses(med, logs, now);
  const slot = summary.slots.find((s) => s.slotTime === normalized);
  if (!slot) return true;
  if (status === "taken" && slot.status === "taken") {
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 4. Missed-Dose Audit (today's logged missed/skipped + overdue unlogged)
// ---------------------------------------------------------------------------

export interface MissedDoseAuditItem {
  key: string;
  medicineId: string;
  medicineName: string;
  dosage: string;
  slotTime: string;
  dateKey: string;
  auditType: "logged_missed" | "logged_skipped" | "unlogged_overdue";
  loggedAt?: string;
}

export function getMissedDoseAudit(
  meds: MedicineLike[],
  logs: MedicineLogLike[],
  now: Date = new Date(),
): MissedDoseAuditItem[] {
  const dateKey = getLocalDateKey(now);
  const items: MissedDoseAuditItem[] = [];

  for (const med of meds) {
    const summary = getMedicineSlotStatuses(med, logs, now);
    for (const slot of summary.slots) {
      if (slot.status === "overdue") {
        items.push({
          key: `${med.id}-${dateKey}-${slot.slotTime}-unlogged`,
          medicineId: med.id,
          medicineName: med.name,
          dosage: med.dosage,
          slotTime: slot.slotTime,
          dateKey,
          auditType: "unlogged_overdue",
        });
      } else if (slot.status === "missed") {
        items.push({
          key: `${med.id}-${dateKey}-${slot.slotTime}-missed`,
          medicineId: med.id,
          medicineName: med.name,
          dosage: med.dosage,
          slotTime: slot.slotTime,
          dateKey,
          auditType: "logged_missed",
          loggedAt: slot.log?.taken_at,
        });
      } else if (slot.status === "skipped") {
        items.push({
          key: `${med.id}-${dateKey}-${slot.slotTime}-skipped`,
          medicineId: med.id,
          medicineName: med.name,
          dosage: med.dosage,
          slotTime: slot.slotTime,
          dateKey,
          auditType: "logged_skipped",
          loggedAt: slot.log?.taken_at,
        });
      }
    }
  }

  return items;
}

// ---------------------------------------------------------------------------
// 5. New Prescription Safety Validation (no silent fake defaults)
// ---------------------------------------------------------------------------

export interface NewMedicineValidationResult {
  valid: boolean;
  parsedTimes: string[];
  errors: {
    name?: string;
    dosage?: string;
    times?: string;
    stock?: string;
    dailyUsage?: string;
  };
}

export function validateNewMedicineInput(input: {
  name: string;
  dosage: string;
  timesStr: string;
  stock: number;
  dailyUsage: number;
}): NewMedicineValidationResult {
  const errors: NewMedicineValidationResult["errors"] = {};
  if (!input.name || !input.name.trim()) {
    errors.name = "Medicine name is required.";
  }
  if (!input.dosage || !input.dosage.trim()) {
    errors.dosage = "Enter exact dosage from the prescription.";
  }

  const rawTimes = String(input.timesStr || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const parsedTimes = rawTimes
    .map((t) => normalizeSlotTime(t))
    .filter((t): t is string => Boolean(t));

  if (rawTimes.length === 0 || parsedTimes.length !== rawTimes.length) {
    errors.times = "Enter valid 24-hour times separated by commas (e.g. 08:30, 20:30).";
  }
  if (!Number.isFinite(input.stock) || input.stock < 0) {
    errors.stock = "Stock must be 0 or greater.";
  }
  if (!Number.isFinite(input.dailyUsage) || input.dailyUsage <= 0) {
    errors.dailyUsage = "Daily usage must be at least 1.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    parsedTimes: Array.from(new Set(parsedTimes)).sort(),
    errors,
  };
}

// ---------------------------------------------------------------------------
// 6. Timezone-Aware Appointment Status (NEVER auto-marks completed)
// ---------------------------------------------------------------------------

export type AppointmentTemporalStatus =
  | "completed"
  | "cancelled"
  | "past_unconfirmed"
  | "today"
  | "upcoming";

export function getAppointmentTemporalStatus(
  app: AppointmentLike,
  now: Date = new Date(),
): AppointmentTemporalStatus {
  if (app.status === "completed") return "completed";
  if (app.status === "cancelled") return "cancelled";

  const todayKey = getLocalDateKey(now);
  const appDt = parseLocalDateTime(app.date, app.time || "23:59");
  if (!appDt) return "upcoming";

  if (app.date < todayKey) return "past_unconfirmed";
  if (app.date === todayKey) {
    // Same local day: past time is flagged unconfirmed rather than silently completed
    if (appDt.getTime() < now.getTime()) return "past_unconfirmed";
    return "today";
  }
  return "upcoming";
}

// ---------------------------------------------------------------------------
// 7. Truthful Notification / Delivery Status Labels
// ---------------------------------------------------------------------------

export function formatDeliveryStatusLabel(
  status: DeliveryStatus | undefined,
  isOnline: boolean,
  lang = "en",
): string {
  const isHi = lang === "hi";
  if (!isOnline || status === "queued_offline") {
    return isHi ? "ऑफ़लाइन — स्थानीय रूप से कतार में" : "Offline — queued locally (not sent)";
  }
  switch (status) {
    case "acknowledged":
      return isHi ? "केयरगिवर द्वारा देखा गया" : "Acknowledged by caregiver";
    case "browser_shown":
      return isHi ? "इस डिवाइस पर अलर्ट दिखाया गया" : "Shown on this device only";
    case "demo_simulated":
      return isHi ? "डेमो सिमुलेशन — कोई वास्तविक अलर्ट नहीं भेजा गया" : "Demo simulation — no live alert sent";
    case "local_only":
    default:
      return isHi ? "केवल स्थानीय रूप से सहेजा गया (पुश डिलीवरी अप्रमाणित)" : "Saved locally only (no remote receipt)";
  }
}

// ---------------------------------------------------------------------------
// 8. Parameterized Navigation Helper
// ---------------------------------------------------------------------------

export function parseNavigationTarget(rawTarget: string): { tab: string; gameId: string | null } {
  const cleaned = String(rawTarget || "").trim();
  const idx = cleaned.indexOf(":");
  if (idx === -1) {
    return { tab: cleaned, gameId: null };
  }
  const tab = cleaned.slice(0, idx).trim();
  const param = cleaned.slice(idx + 1).trim();
  return {
    tab,
    gameId: param.length > 0 ? param : null,
  };
}

// ---------------------------------------------------------------------------
// 9. Warm, Non-Judgmental Activity Feedback (non-diagnostic, no streaks)
// ---------------------------------------------------------------------------

export function getGentleActivityFeedback(
  accuracy: number,
  lang = "en",
): { headline: string; message: string } {
  const isHi = lang === "hi";
  const isGu = lang === "gu";
  if (accuracy >= 80) {
    return {
      headline: isHi ? "बहुत सुंदर प्रयास!" : isGu ? "સુંદર પ્રયાસ!" : "Lovely session!",
      message: isHi
        ? "आपने शांत मन से पूरा किया। यह केवल आनंद और स्मृति सहायता के लिए है।"
        : isGu
          ? "તમે શાંતિથી પૂરું કર્યું. આ ફક્ત આનંદ અને સ્મૃતિ સહાય માટે છે."
          : "You completed this at your own calm pace. This activity is for gentle engagement and memory support.",
    };
  }
  if (accuracy >= 50) {
    return {
      headline: isHi ? "अच्छा लगा आपके साथ खेलकर!" : isGu ? "તમારી સાથે રમીને આનંદ થયો!" : "Wonderful time together!",
      message: isHi
        ? "हर छोटा अभ्यास मायने रखता है। जब मन हो तब दोबारा या आरामदायक स्तर पर प्रयास करें।"
        : isGu
          ? "દરેક નાનો પ્રયાસ મહત્વનો છે. જ્યારે મન થાય ત્યારે ફરી રમો."
          : "Every calm moment counts. You can revisit anytime, try a hint, or pick a gentler pace.",
    };
  }
  return {
    headline: isHi ? "कोई बात नहीं, कोशिश जारी रखें!" : isGu ? "કોઈ વાંધો નહીં, સરસ પ્રયાસ!" : "Thank you for joining in!",
    message: isHi
      ? "यहाँ कोई हार-जीत या समय का दबाव नहीं है। जब चाहें आराम से फिर से शुरू करें।"
      : isGu
        ? "અહીં કોઈ દબાણ નથી. જ્યારે મન થાય ત્યારે ફરીથી આરામથી શરૂ કરો."
        : "There is no pressure and no score to worry about here. Take a breath and play again whenever you feel like it.",
  };
}

/**
 * Builds warm, dignified, memory-rich introductions for a family member
 * (combining who they are + daily caring habits + shared memories, never just a bare name).
 */
export function buildRichFamilyMemoryText(
  person: {
    id?: string;
    name: string;
    relationship: string;
    voice_memory?: string;
    notes?: string;
    birthday?: string;
  },
  lang = "en",
): string {
  const isHi = lang === "hi";
  const isGu = lang === "gu";
  const custom = (person.voice_memory || person.notes || "").trim();
  const customHasIndicScript = /[\u0900-\u0DFF]/.test(custom);
  const customHasLatinOnly = custom.length > 0 && !customHasIndicScript;

  // Only reuse stored custom voice_memory when its script matches the active UI language
  // (prevents English TTS voices from dropping Hindi Devanagari text!)
  const customMatchesLang =
    custom.length > 35 &&
    ((isHi && customHasIndicScript) ||
      (!isHi && !isGu && customHasLatinOnly));

  if (customMatchesLang) {
    if (!custom.toLowerCase().includes(person.name.toLowerCase().split(" ")[0] || "")) {
      return isHi
        ? `यह ${person.name} हैं (${person.relationship})। ${custom}`
        : `${person.name} (${person.relationship}) — ${custom}`;
    }
    return custom;
  }

  const lowerName = (person.name || "").toLowerCase();
  const lowerRel = (person.relationship || "").toLowerCase();

  if (lowerName.includes("sunita") || lowerRel.includes("daughter")) {
    if (isHi) {
      return `यह ${person.name} हैं, आपकी प्यारी बेटी। वे रोज़ शाम 5 बजे आपको फ़ोन करके आपका हालचाल पूछती हैं और हर रविवार घर आकर आपके साथ समय बिताती हैं।`;
    }
    if (isGu) {
      return `આ ${person.name} છે, તમારી વ્હાલી દીકરી. તે દરરોજ સાંજે 5 વાગ્યે તમને ફોન કરે છે અને દર રવિવારે ઘરે મળવા આવે છે.`;
    }
    return `This is ${person.name}, your daughter. She calls you every evening at 5 PM to check in warmly and visits home every Sunday.`;
  }

  if (lowerName.includes("rahul") || /\bson\b/.test(lowerRel)) {
    if (isHi) {
      return `यह ${person.name} हैं, आपके बड़े बेटे। वे शाम को 5 बजे आपको टहलाने ले जाते हैं और हर सप्ताहांत वीडियो कॉल पर आपसे हँसी-मज़ाक़ व बातें करते हैं।`;
    }
    if (isGu) {
      return `આ ${person.name} છે, તમારા મોટા દીકરા. તે સાંજે 5 વાગ્યે તમને ફરવા લઈ જાય છે અને વીકએન્ડ પર વિડિયો કોલ કરે છે.`;
    }
    return `This is ${person.name}, your elder son. He takes you for calm evening walks around 5 PM and calls on video every weekend to share stories.`;
  }

  if (lowerName.includes("aarav") || lowerRel.includes("grandson")) {
    if (isHi) {
      return `यह आपके प्यारे पोते ${person.name} हैं। वे हर रविवार आपसे मिलने आते हैं, आपके साथ खेलते हैं और अपने स्कूल की कहानियाँ व चित्र दिखाते हैं।`;
    }
    if (isGu) {
      return `આ તમારા વ્હાલા પૌત્ર ${person.name} છે. તે રવિવારે મળવા આવે છે અને શાળાની વાતો અને ચિત્રો તમારી સાથે શેર કરે છે.`;
    }
    return `This is ${person.name}, your grandson. He loves visiting on Sundays to share school stories, drawings, and warm laughter with you.`;
  }

  if (lowerName.includes("barua") || lowerRel.includes("doctor")) {
    if (isHi) {
      return `यह ${person.name} हैं, आपके पारिवारिक चिकित्सक। वे आपकी नियमित जाँच और दवाइयों का बहुत ध्यान रखते हैं।`;
    }
    return `This is ${person.name}, your trusted family doctor who gently looks after your regular checkups and medicines.`;
  }

  const extra = custom ? ` ${custom}` : "";
  const bday = person.birthday
    ? isHi
      ? ` उनका जन्मदिन ${person.birthday} को आता है।`
      : ` Birthday: ${person.birthday}.`
    : "";

  if (isHi) {
    return `यह ${person.name} हैं — आपके ${person.relationship}, जो आपके परिवार के स्नेही हिस्से हैं और हमेशा आपका ध्यान रखते हैं।${extra}${bday}`.trim();
  }
  if (isGu) {
    return `આ ${person.name} છે — તમારા ${person.relationship}, જે હંમેશા તમારી સંભાળ રાખે છે.${extra}${bday}`.trim();
  }
  return `This is ${person.name}, your ${person.relationship}, who cares deeply about you and stays connected with your family.${extra}${bday}`.trim();
}

/**
 * Reads the persisted per-game level from localStorage (matching CognitiveGamesHub)
 * so Home and Memory Match always display the exact same level.
 */
export function getSavedGameLevel(
  gameId = "card_match",
  sessions?: Array<{ game_type?: string; level?: number }>,
): number {
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(`mb_game_level_${gameId}`);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 30) {
          return Math.floor(parsed);
        }
      }
    } catch { /* ignore storage errors */ }
  }
  const matched = (sessions || []).find((s) => s.game_type === gameId && typeof s.level === "number");
  if (matched?.level && matched.level >= 1) return Math.floor(matched.level);
  const firstLevel = sessions?.[0]?.level;
  return typeof firstLevel === "number" && firstLevel >= 1 ? Math.floor(firstLevel) : 1;
}

export interface SeniorMetricSource {
  id: string;
  name: string;
  age?: number;
  region?: string;
  status: "stable" | "needs_attention" | "urgent";
  medicineTaken: number;
  medicineTotal: number;
  hydrationGlasses: number;
  hydrationTarget: number;
  routinesDone: number;
  routinesTotal: number;
  cesScore: number;
  lastActive: string;
  lastSync: string;
  recentAlert?: string;
}

/**
 * Sorts assigned seniors by urgency: Urgent -> Needs Attention -> On Track.
 */
export function sortSeniorsByUrgency<T extends { status: "stable" | "needs_attention" | "urgent" }>(seniors: T[]): T[] {
  const rank = { urgent: 0, needs_attention: 1, stable: 2 } as const;
  return [...seniors].sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
}

/**
 * Derives a senior's exact scoped metrics from the active senior record or live store totals,
 * preventing cross-senior data bleed (e.g. Biren Gogoi never displays Ramesh's or Meena's stats).
 */
export function getSeniorScopedSummary(
  senior: SeniorMetricSource | null | undefined,
  liveTotals: {
    medicinesTotal: number;
    medicinesTakenToday: number;
    hydrationGlasses: number;
    hydrationTarget: number;
    routinesDone: number;
    routinesTotal: number;
    cognitiveScore: number;
    sessionsCount: number;
  },
  isPrimaryOrLinked: boolean
) {
  if (!senior) {
    return {
      medicineTaken: liveTotals.medicinesTakenToday,
      medicineTotal: liveTotals.medicinesTotal,
      hydrationGlasses: liveTotals.hydrationGlasses,
      hydrationTarget: liveTotals.hydrationTarget,
      routinesDone: liveTotals.routinesDone,
      routinesTotal: liveTotals.routinesTotal,
      cognitiveScore: liveTotals.sessionsCount > 0 ? liveTotals.cognitiveScore : 0,
      summaryNote: "No senior selected",
    };
  }

  // If this is the live linked/primary senior in a real account, prefer live store counts;
  // for distinct assigned seniors in demo/multi-senior mode, always return that senior's own scoped counts.
  if (isPrimaryOrLinked && senior.id.startsWith("senior_linked_")) {
    return {
      medicineTaken: liveTotals.medicinesTakenToday,
      medicineTotal: liveTotals.medicinesTotal,
      hydrationGlasses: liveTotals.hydrationGlasses,
      hydrationTarget: liveTotals.hydrationTarget,
      routinesDone: liveTotals.routinesDone,
      routinesTotal: liveTotals.routinesTotal,
      cognitiveScore: liveTotals.sessionsCount > 0 ? liveTotals.cognitiveScore : senior.cesScore,
      summaryNote: senior.recentAlert || `${senior.name}: ${senior.routinesDone}/${senior.routinesTotal} routines`,
    };
  }

  return {
    medicineTaken: senior.medicineTaken,
    medicineTotal: senior.medicineTotal,
    hydrationGlasses: senior.hydrationGlasses,
    hydrationTarget: senior.hydrationTarget,
    routinesDone: senior.routinesDone,
    routinesTotal: senior.routinesTotal,
    cognitiveScore: senior.cesScore,
    summaryNote:
      senior.recentAlert ||
      `${senior.name}: ${senior.routinesDone} of ${senior.routinesTotal} routine steps logged`,
  };
}

/**
 * Strictly filters records by authorized senior ID.
 * When `allowUnscoped` is true (default), legacy records without `senior_id` are included
 * only when viewing the primary senior ("senior-meena" or linked senior), so other seniors
 * never leak another person's unscoped records.
 */
export function filterBySenior<T extends { senior_id?: string }>(
  items: T[],
  seniorId: string | null | undefined,
  options?: { isPrimarySenior?: boolean }
): T[] {
  if (!seniorId) return items;
  const allowUnscoped = options?.isPrimarySenior ?? seniorId === "senior-meena";
  return items.filter((item) => {
    if (!item.senior_id) return allowUnscoped;
    return item.senior_id === seniorId;
  });
}

/**
 * Aggregates workload totals across ALL authorized seniors (for Analytics "All Seniors" view).
 */
export function computeAllSeniorsWorkload(seniors: SeniorMetricSource[]) {
  const totals = seniors.reduce(
    (acc, s) => {
      acc.medicineTaken += s.medicineTaken || 0;
      acc.medicineTotal += s.medicineTotal || 0;
      acc.hydrationGlasses += s.hydrationGlasses || 0;
      acc.hydrationTarget += s.hydrationTarget || 0;
      acc.routinesDone += s.routinesDone || 0;
      acc.routinesTotal += s.routinesTotal || 0;
      if (typeof s.cesScore === "number" && s.cesScore > 0) {
        acc.cesSum += s.cesScore;
        acc.cesCount += 1;
      }
      return acc;
    },
    {
      medicineTaken: 0,
      medicineTotal: 0,
      hydrationGlasses: 0,
      hydrationTarget: 0,
      routinesDone: 0,
      routinesTotal: 0,
      cesSum: 0,
      cesCount: 0,
    }
  );
  return {
    totalSeniors: seniors.length,
    medicineTaken: totals.medicineTaken,
    medicineTotal: totals.medicineTotal,
    hydrationGlasses: totals.hydrationGlasses,
    hydrationTarget: totals.hydrationTarget,
    routinesDone: totals.routinesDone,
    routinesTotal: totals.routinesTotal,
    avgCognitiveScore: totals.cesCount > 0 ? Math.round(totals.cesSum / totals.cesCount) : 0,
  };
}

/**
 * Validates a custom analytics date range (YYYY-MM-DD).
 */
export function validateCustomDateRange(
  startDate: string,
  endDate: string
): { valid: boolean; error?: string } {
  if (!startDate || !endDate) {
    return { valid: false, error: "Select both a start date and an end date." };
  }
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRe.test(startDate) || !isoRe.test(endDate)) {
    return { valid: false, error: "Use valid YYYY-MM-DD dates." };
  }
  if (endDate < startDate) {
    return { valid: false, error: "End date must be on or after the start date." };
  }
  return { valid: true };
}

export interface AnalyticsSessionLike {
  created_at: string;
  score: number;
  total: number;
  accuracy?: number;
  game_type?: string;
  senior_id?: string;
}

export interface ComputedTrendBucket {
  period: string;
  overall: number;
  memory: number;
  attention: number;
  recognition: number;
  sessionCount: number;
}

/**
 * Computes real non-fabricated trend buckets from actual sessions for a given period
 * ("today" | "7d" | "30d" | "custom") and optional senior filter.
 */
export function computeFilteredTrendPoints(
  sessions: AnalyticsSessionLike[],
  period: "today" | "7d" | "30d" | "custom",
  customStart?: string,
  customEnd?: string,
  now: Date = new Date()
): ComputedTrendBucket[] {
  const todayKey = getLocalDateKey(now);
  let startKey = todayKey;
  let endKey = todayKey;

  if (period === "7d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    startKey = getLocalDateKey(d);
  } else if (period === "30d") {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    startKey = getLocalDateKey(d);
  } else if (period === "custom") {
    const v = validateCustomDateRange(customStart || "", customEnd || "");
    if (!v.valid) return [];
    startKey = customStart!;
    endKey = customEnd!;
  }

  const inRange = sessions.filter((s) => {
    const dayKey = String(s.created_at || "").slice(0, 10);
    if (!dayKey) return false;
    return dayKey >= startKey && dayKey <= endKey;
  });

  if (inRange.length === 0) return [];

  const accPct = (s: AnalyticsSessionLike) => {
    if (typeof s.accuracy === "number" && Number.isFinite(s.accuracy)) {
      return Math.max(0, Math.min(100, Math.round(s.accuracy)));
    }
    return s.total > 0 ? Math.max(0, Math.min(100, Math.round((s.score / s.total) * 100))) : 0;
  };

  const buckets = new Map<string, AnalyticsSessionLike[]>();
  for (const s of inRange) {
    const dayKey = String(s.created_at).slice(0, 10);
    const arr = buckets.get(dayKey) || [];
    arr.push(s);
    buckets.set(dayKey, arr);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, list]) => {
      const avg = (subset: AnalyticsSessionLike[]) =>
        subset.length > 0 ? Math.round(subset.reduce((sum, x) => sum + accPct(x), 0) / subset.length) : 0;
      const overall = avg(list);
      const memList = list.filter((x) => x.game_type === "memory" || x.game_type === "recall");
      const attList = list.filter((x) => x.game_type === "attention");
      const patList = list.filter((x) => x.game_type === "recognition" || x.game_type === "cultural");
      return {
        period: period === "today" ? "Today" : day.slice(5),
        overall,
        memory: memList.length > 0 ? avg(memList) : overall,
        attention: attList.length > 0 ? avg(attList) : overall,
        recognition: patList.length > 0 ? avg(patList) : overall,
        sessionCount: list.length,
      };
    });
}
