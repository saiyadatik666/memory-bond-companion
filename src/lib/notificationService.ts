// ============================================================================
// Real Device Notification & Lag-Proof Medicine Alert Service
// Features:
// - 30-Minute Advance Medicine Reminder WITH Reference Photo (Senior + Caregiver)
// - Due-Time Alert + 15-Minute Overdue Escalation Alert
// - Persistent localStorage Deduplication (survives reloads & system lag!)
// - Catch-Up Sliding Windows (never misses an alert if browser sleeps/lags)
// - Web Audio API Harmonic Chime + HTML5 Notification API
// ============================================================================

import type { Medicine, MemoryBondStore } from "./memoryBondStore";
import { getLocalTodayDateString } from "./reminderService";

export type MedicineAlertPhase = "pre_30m" | "due" | "overdue";

export interface MedicineAlertEventDetail {
  medicine: Medicine;
  phase: MedicineAlertPhase;
  scheduledTime: string;
  minutesDelta: number; // negative = minutes remaining (e.g. -30), positive = minutes overdue
}

// Persistent deduplication helper (prevents duplicate alerts after refresh AND catches missed ticks after lag)
const FIRED_STORAGE_PREFIX = "mb_med_notif_fired_";
const inMemoryFiredKeys = new Set<string>();

function loadFiredKeys(dateStr: string): Set<string> {
  const merged = new Set<string>(inMemoryFiredKeys);
  if (typeof window === "undefined") return merged;
  try {
    const raw = localStorage.getItem(`${FIRED_STORAGE_PREFIX}${dateStr}`);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const k of arr) {
          if (typeof k === "string") merged.add(k);
        }
      }
    }
  } catch { /* ignore storage errors */ }
  return merged;
}

function markKeyFired(dateStr: string, key: string) {
  inMemoryFiredKeys.add(key);
  if (typeof window === "undefined") return;
  try {
    const existing = loadFiredKeys(dateStr);
    existing.add(key);
    localStorage.setItem(`${FIRED_STORAGE_PREFIX}${dateStr}`, JSON.stringify(Array.from(existing)));
  } catch { /* ignore storage errors */ }
}

/**
 * Parses "14:00", "2:00 PM", "08:30", "8:30 AM" into minutes from midnight (0..1439).
 * Returns null if unparseable.
 */
export function parseScheduleTimeToMinutes(raw: string): number | null {
  if (!raw) return null;
  const s = raw.trim().toUpperCase();
  const match = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/);
  if (!match) return null;
  let h = parseInt(match[1] || "0", 10);
  const m = parseInt(match[2] || "0", 10);
  const mer = match[3];
  if (isNaN(h) || isNaN(m) || m < 0 || m > 59) return null;
  if (mer === "PM" && h < 12) h += 12;
  if (mer === "AM" && h === 12) h = 0;
  if (h < 0 || h > 23) return null;
  return h * 60 + m;
}

/**
 * Evaluates which alert phase (if any) a scheduled medicine time is currently in.
 * Uses lag-proof catch-up windows so alerts never get skipped if the device lags or wakes late.
 */
export function evaluateMedicineAlertPhase(
  schedMinutes: number,
  nowMinutes: number,
  alreadyTakenToday: boolean,
): { phase: MedicineAlertPhase; delta: number } | null {
  if (alreadyTakenToday) return null;
  const delta = nowMinutes - schedMinutes; // -30 = 30 min before, 0 = due now, +15 = overdue

  // 1. 30-Minute Advance Pre-Reminder (catches up anywhere from 30 min before until 1 min before due!)
  if (delta >= -30 && delta < 0) {
    return { phase: "pre_30m", delta };
  }
  // 2. Due-Time Reminder (catches up anywhere from exact time up to +14 min late)
  if (delta >= 0 && delta < 15) {
    return { phase: "due", delta };
  }
  // 3. Overdue Safety Escalation (15 min to 120 min past due)
  if (delta >= 15 && delta <= 120) {
    return { phase: "overdue", delta };
  }
  return null;
}

/**
 * Dispatch an in-app Medicine Alert event (used by scheduler AND live presentation preview button)
 */
export function dispatchMedicineAlertEvent(detail: MedicineAlertEventDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<MedicineAlertEventDetail>("mb_medicine_alert", { detail }));
}

/**
 * Notification song / chime presets — distinct melodies so Memory Bond alerts
 * sound warm and unmistakable compared to standard phone SMS/WhatsApp beeps.
 */
export type NotificationSoundPreset =
  | "auto"          // Medicine -> Temple Bell, Yoga -> Morning Flute, Urgent -> Urgent Pulse
  | "temple_bell"   // Warm resonant brass temple bell melody
  | "morning_flute" // Calm pentatonic morning flute melody
  | "gentle_chime"  // Soft music-box arpeggio
  | "urgent_pulse"; // Clear double attention chime

export type NotificationSoundKind = "medicine" | "yoga" | "general" | "urgent";

const SOUND_PRESET_KEY = "mb_notification_sound_preset";
let sharedAudioCtx: AudioContext | null = null;
let audioUnlockWired = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on the user's first tap/click so scheduled medicine & yoga
 * notification songs play reliably even when triggered by background timers.
 */
export function initAudioUnlockListener(): void {
  if (typeof window === "undefined" || audioUnlockWired) return;
  audioUnlockWired = true;
  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

export function getNotificationSoundPreset(): NotificationSoundPreset {
  if (typeof window === "undefined") return "auto";
  try {
    const saved = localStorage.getItem(SOUND_PRESET_KEY);
    if (
      saved === "auto" ||
      saved === "temple_bell" ||
      saved === "morning_flute" ||
      saved === "gentle_chime" ||
      saved === "urgent_pulse"
    ) {
      return saved;
    }
  } catch { /* ignore */ }
  return "auto";
}

export function setNotificationSoundPreset(preset: NotificationSoundPreset): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SOUND_PRESET_KEY, preset);
  } catch { /* ignore */ }
}

/**
 * Resolves which melody to play based on user preset & alert category.
 */
export function resolveNotificationMelody(
  kind: NotificationSoundKind = "general",
  overridePreset?: NotificationSoundPreset,
): Exclude<NotificationSoundPreset, "auto"> {
  const preset = overridePreset ?? getNotificationSoundPreset();
  if (preset !== "auto") return preset;
  if (kind === "medicine") return "temple_bell";
  if (kind === "yoga") return "morning_flute";
  if (kind === "urgent") return "urgent_pulse";
  return "gentle_chime";
}

/**
 * Plays a distinct, custom multi-note Web Audio melody ("song") for Medicine, Yoga, or Urgent reminders.
 */
export function playNotificationSong(
  kind: NotificationSoundKind = "general",
  overridePreset?: NotificationSoundPreset,
): void {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    const melody = resolveNotificationMelody(kind, overridePreset);
    const now = ctx.currentTime;

    const specs: Record<
      Exclude<NotificationSoundPreset, "auto">,
      { notes: number[]; stepSec: number; decaySec: number; type: OscillatorType; volume: number; harmonicRatio?: number }
    > = {
      temple_bell: {
        // Warm Temple Bell arpeggio (G4, B4, D5, G5, D5, G5)
        notes: [392.0, 493.88, 587.33, 783.99, 587.33, 783.99],
        stepSec: 0.2,
        decaySec: 0.95,
        type: "sine",
        volume: 0.22,
        harmonicRatio: 2.0,
      },
      morning_flute: {
        // Calm Pentatonic Morning Flute (C5, D5, E5, G5, A5, G5)
        notes: [523.25, 587.33, 659.25, 783.99, 880.0, 783.99],
        stepSec: 0.22,
        decaySec: 0.85,
        type: "triangle",
        volume: 0.18,
      },
      gentle_chime: {
        notes: [523.25, 659.25, 783.99, 1046.5, 783.99],
        stepSec: 0.17,
        decaySec: 0.7,
        type: "sine",
        volume: 0.2,
      },
      urgent_pulse: {
        notes: [880.0, 659.25, 880.0, 659.25, 987.77],
        stepSec: 0.16,
        decaySec: 0.55,
        type: "triangle",
        volume: 0.24,
      },
    };

    const cfg = specs[melody];
    cfg.notes.forEach((freq, idx) => {
      const start = now + idx * cfg.stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = cfg.type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(cfg.volume, start + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, start + cfg.decaySec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + cfg.decaySec + 0.05);

      if (cfg.harmonicRatio) {
        const overtone = ctx.createOscillator();
        const oGain = ctx.createGain();
        overtone.type = "sine";
        overtone.frequency.setValueAtTime(freq * cfg.harmonicRatio, start);
        oGain.gain.setValueAtTime(0, start);
        oGain.gain.linearRampToValueAtTime(cfg.volume * 0.28, start + 0.03);
        oGain.gain.exponentialRampToValueAtTime(0.001, start + cfg.decaySec * 0.65);
        overtone.connect(oGain);
        oGain.connect(ctx.destination);
        overtone.start(start);
        overtone.stop(start + cfg.decaySec + 0.05);
      }
    });
  } catch (err) {
    console.debug("[NotificationService] Audio song failed or restricted by autoplay policy:", err);
  }
}

/**
 * Play a soothing, harmonic chime for seniors using Web Audio API
 */
export function playNotificationChime() {
  playNotificationSong("general");
}

/**
 * Request HTML5 notification permission from browser
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }

  if (Notification.permission === "granted") {
    return true;
  }

  if (Notification.permission !== "denied") {
    const perm = await Notification.requestPermission();
    return perm === "granted";
  }

  return false;
}

/**
 * Dispatch real native mobile/desktop notification outside browser tab.
 * Uses ServiceWorkerRegistration.showNotification() when available (required on Android/mobile PWAs!)
 * and falls back cleanly to new Notification() on desktop, plus plays custom category song.
 */
export function sendDeviceNotification(
  title: string,
  options?: {
    body?: string;
    tag?: string;
    icon?: string;
    badge?: string;
    soundChime?: boolean;
    soundKind?: NotificationSoundKind;
    data?: Record<string, unknown>;
  }
): boolean {
  if (options?.soundChime !== false) {
    playNotificationSong(options?.soundKind || "general");
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }

  if (Notification.permission !== "granted") {
    return false;
  }

  const notifOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: options?.body || "Memory Bond Reminder",
    icon: options?.icon || "/images/brand/logo_app_icon.png",
    badge: options?.badge || "/images/brand/logo_app_icon.png",
    tag: options?.tag,
    requireInteraction: true,
    renotify: Boolean(options?.tag),
    vibrate: [240, 120, 240, 120, 360],
    data: options?.data,
  };

  // Mobile Android Chrome requires ServiceWorkerRegistration.showNotification()
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    void navigator.serviceWorker.ready
      .then((reg) => reg.showNotification(title, notifOptions))
      .catch(() => {
        try {
          const n = new Notification(title, notifOptions);
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch { /* ignore */ }
      });
    return true;
  }

  try {
    const notif = new Notification(title, notifOptions);
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch (err) {
    console.debug("[NotificationService] Device notification error:", err);
    return false;
  }
}

/**
 * Check active medicines (30-min pre-alert, due, overdue), reminders, birthdays & stock levels.
 * Lag-proof & reload-proof via persistent deduplication + catch-up sliding windows.
 */
export function checkScheduledReminders(store: MemoryBondStore) {
  if (typeof window === "undefined") return;

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayDateStr = getLocalTodayDateString();
  const currentDayOfWeek = now.getDay();
  const fired = loadFiredKeys(todayDateStr);
  const seniorName = store.profile?.full_name || "Senior";

  // 1. Check Medicine Schedules (30-Min Advance WITH PHOTO + Due + 15-Min Overdue Escalation)
  (store.medicines || []).forEach((med) => {
    const alreadyTakenToday = (store.medicineLogs || []).some(
      (l) => l.medicine_id === med.id && l.status === "taken" && l.taken_at.startsWith(todayDateStr),
    );

    (med.times || []).forEach((schedTime) => {
      const schedMins = parseScheduleTimeToMinutes(schedTime);
      if (schedMins === null) return;

      const evalRes = evaluateMedicineAlertPhase(schedMins, nowMinutes, alreadyTakenToday);
      if (!evalRes) return;

      const { phase, delta } = evalRes;
      const alertKey = `med_${phase}_${med.id}_${todayDateStr}_${schedMins}`;
      if (fired.has(alertKey)) return;

      markKeyFired(todayDateStr, alertKey);

      const qty = med.quantity_label || med.dosage;
      const visualDesc = [med.pill_color, med.pill_shape].filter(Boolean).join(" ");
      const iconPhoto = med.photo_url || "/favicon.ico";

      if (phase === "pre_30m") {
        const minsLeft = Math.abs(delta);
        const seniorTitle = `Upcoming in ${minsLeft} min: ${med.name}`;
        const seniorBody = `Prepare ${qty}${visualDesc ? ` (${visualDesc})` : ""} for ${schedTime}. Reference photo attached.`;

        // Senior pre-reminder with photo + custom Medicine Temple Bell song
        sendDeviceNotification(seniorTitle, {
          body: seniorBody,
          icon: iconPhoto,
          tag: `med-pre-${med.id}-${schedMins}`,
          soundChime: true,
          soundKind: "medicine",
        });

        store.addNotification({
          title: seniorTitle,
          body: seniorBody,
          category: "medicine_due",
          action_url: "/?tab=medicines",
          photo_url: med.photo_url,
          medicine_id: med.id,
          scheduled_time: schedTime,
          alert_phase: "pre_30m",
        });

        // Simultaneous Caregiver Advance Notification with expected photo
        store.addNotification({
          title: `Caregiver Heads-Up (${minsLeft} min): ${seniorName}`,
          body: `${seniorName} is due for ${med.name} (${qty}) at ${schedTime}. Reference photo attached for final verification.`,
          category: "caregiver_alert",
          action_url: "/?tab=caregiver",
          photo_url: med.photo_url,
          medicine_id: med.id,
          scheduled_time: schedTime,
          alert_phase: "pre_30m",
        });

        dispatchMedicineAlertEvent({
          medicine: med,
          phase: "pre_30m",
          scheduledTime: schedTime,
          minutesDelta: delta,
        });
      } else if (phase === "due") {
        const title = `Medicine Time Now: ${med.name}`;
        const body = `Scheduled at ${schedTime}. Take ${qty} and send a wrapper photo to confirm.`;

        sendDeviceNotification(title, {
          body,
          icon: iconPhoto,
          tag: `med-due-${med.id}-${schedMins}`,
          soundChime: true,
          soundKind: "medicine",
        });

        store.addNotification({
          title,
          body,
          category: "medicine_due",
          action_url: "/?tab=medicines",
          photo_url: med.photo_url,
          medicine_id: med.id,
          scheduled_time: schedTime,
          alert_phase: "due",
        });

        dispatchMedicineAlertEvent({
          medicine: med,
          phase: "due",
          scheduledTime: schedTime,
          minutesDelta: delta,
        });
      } else if (phase === "overdue") {
        const title = `Overdue Medicine Alert: ${med.name}`;
        const body = `${seniorName} has not uploaded the wrapper photo for ${med.name} (due ${schedTime}, +${delta} min). Please check in.`;

        sendDeviceNotification(title, {
          body,
          icon: iconPhoto,
          tag: `med-overdue-${med.id}-${schedMins}`,
          soundChime: true,
          soundKind: "urgent",
        });

        store.addNotification({
          title,
          body,
          category: "medicine_missed",
          action_url: "/?tab=caregiver",
          photo_url: med.photo_url,
          medicine_id: med.id,
          scheduled_time: schedTime,
          alert_phase: "overdue",
        });

        store.addAlert({
          category: "medicine",
          severity: "red",
          title: `Overdue Dose (+${delta} min): ${med.name}`,
          message: `No wrapper photo verified for ${seniorName}'s ${schedTime} dose (${qty}).`,
        });

        dispatchMedicineAlertEvent({
          medicine: med,
          phase: "overdue",
          scheduledTime: schedTime,
          minutesDelta: delta,
        });
      }
    });
  });

  // 2. Check General Reminders (catch-up window 0..10 min so lag never drops reminders)
  (store.reminders || []).forEach((rem) => {
    if (!rem.active || rem.enabled === false) return;
    if (rem.last_done === todayDateStr) return;

    const remMins = parseScheduleTimeToMinutes(rem.time || "");
    if (remMins === null) return;

    if (rem.repeat === "daily") {
      // Fires every day
    } else if (rem.repeat === "weekly") {
      if (rem.date) {
        const remDateObj = new Date(`${rem.date}T00:00:00`);
        if (remDateObj.getDay() !== currentDayOfWeek) return;
      }
    } else {
      if (rem.date && rem.date !== todayDateStr) return;
    }

    const delta = nowMinutes - remMins;
    if (delta >= 0 && delta <= 10) {
      const alertKey = `rem_${rem.id}_${todayDateStr}_${remMins}`;
      if (!fired.has(alertKey)) {
        markKeyFired(todayDateStr, alertKey);

        const title = `Reminder: ${rem.title}`;
        const body = rem.notes || `Scheduled for ${rem.time}`;

        sendDeviceNotification(title, {
          body,
          tag: `rem-${rem.id}`,
          soundChime: true,
        });

        store.addNotification({
          title,
          body,
          category: "general",
          action_url: "/?tab=reminders",
        });
      }
    }
  });

  // 3. Automated Birthday Reminders
  const currentMonthDay = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowMonthDay = `${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;

  (store.contacts || []).forEach((contact) => {
    if (!contact.birthday) return;
    const bdayRaw = contact.birthday.slice(-5);

    if (bdayRaw === currentMonthDay) {
      const alertKey = `bday_today_${contact.id}_${todayDateStr}`;
      if (!fired.has(alertKey)) {
        markKeyFired(todayDateStr, alertKey);

        const isHi = store.profile.language === "hi";
        const isGu = store.profile.language === "gu";
        const title = isHi
          ? `आज ${contact.name} का जन्मदिन है!`
          : isGu
            ? `આજે ${contact.name} નો જન્મદિવસ છે!`
            : `Today is ${contact.name}'s Birthday!`;
        const body = isHi
          ? `अपने ${contact.relationship} ${contact.name} को शुभकामनाएँ दें!`
          : isGu
            ? `તમારા ${contact.relationship} ${contact.name} ને શુભેચ્છા પાઠવો!`
            : `Wish your ${contact.relationship} ${contact.name} a wonderful day!`;

        sendDeviceNotification(title, { body, soundChime: true });
        store.addNotification({
          title,
          body,
          category: "general",
          action_url: "/?tab=family_tree",
        });
      }
    }

    if (bdayRaw === tomorrowMonthDay) {
      const alertKey = `bday_tmrw_${contact.id}_${todayDateStr}`;
      if (!fired.has(alertKey)) {
        markKeyFired(todayDateStr, alertKey);

        const isHi = store.profile.language === "hi";
        const isGu = store.profile.language === "gu";
        const title = isHi
          ? `कल ${contact.name} का जन्मदिन है!`
          : isGu
            ? `કાલે ${contact.name} નો જન્મદિવસ છે!`
            : `Tomorrow is ${contact.name}'s Birthday!`;
        const body = isHi
          ? `कल आपके ${contact.relationship} ${contact.name} का जन्मदिन है।`
          : isGu
            ? `કાલે તમારા ${contact.relationship} ${contact.name} નો જન્મદિવસ છે.`
            : `Tomorrow is your ${contact.relationship} ${contact.name}'s birthday.`;

        sendDeviceNotification(title, { body, soundChime: true });
        store.addNotification({
          title,
          body,
          category: "general",
          action_url: "/?tab=family_tree",
        });
      }
    }
  });

  // 4. Medicine Stock Refill Alert for Caregivers
  (store.medicines || []).forEach((med) => {
    const daysLeft = med.daily_usage > 0 ? Math.floor(med.stock / med.daily_usage) : 999;
    if (daysLeft <= 3 && med.stock > 0) {
      const alertKey = `stock_low_${med.id}_${todayDateStr}`;
      if (!fired.has(alertKey)) {
        markKeyFired(todayDateStr, alertKey);

        const title = `Refill Warning: ${med.name}`;
        const body = `Remaining stock: ${med.stock} ${med.unit}s (~${daysLeft} days left). Caregiver notified for timely refill.`;

        store.addNotification({
          title,
          body,
          category: "medicine_low",
          photo_url: med.photo_url,
          medicine_id: med.id,
          action_url: "/?tab=medicines",
        });
      }
    }
  });

  // 5. Daily Yoga & Gentle Exercise Scheduled Reminders (Mobile Notification + Morning Flute Song)
  (store.yogaExercises || []).forEach((ex) => {
    const doneToday = ex.completed_date === todayDateStr && (ex.completed_count || 0) >= ex.target_count;
    if (doneToday) return;
    const yogaMins = parseScheduleTimeToMinutes(ex.preferred_time || "");
    if (yogaMins === null) return;

    const delta = nowMinutes - yogaMins;
    if (delta >= 0 && delta <= 15) {
      const alertKey = `yoga_${ex.id}_${todayDateStr}_${yogaMins}`;
      if (fired.has(alertKey)) return;
      markKeyFired(todayDateStr, alertKey);

      const isHi = store.profile.language === "hi";
      const exTitle = isHi ? ex.name_hi || ex.name : ex.name;
      const title = isHi ? `योग और अभ्यास का समय: ${exTitle}` : `Yoga & Exercise Time: ${exTitle}`;
      const body = isHi
        ? `${ex.preferred_time} का अभ्यास तैयार है — ${ex.target_count} ${ex.unit}। अपने आराम से करें।`
        : `Scheduled for ${ex.preferred_time} (${ex.target_count} ${ex.unit}). Open Learn & Practice when ready.`;

      sendDeviceNotification(title, {
        body,
        icon: "/images/yoga/surya_step1.jpg",
        tag: `yoga-${ex.id}-${yogaMins}`,
        soundChime: true,
        soundKind: "yoga",
      });

      store.addNotification({
        title,
        body,
        category: "general",
        action_url: "/?tab=yoga",
      });
    }
  });
}
