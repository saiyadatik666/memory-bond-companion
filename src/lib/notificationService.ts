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
 * Play a soothing, harmonic 3-tone chime for seniors using Web Audio API
 */
export function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const now = ctx.currentTime;
    const tones = [523.25, 659.25, 783.99]; // C5, E5, G5 major triad

    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.15);

      gain.gain.setValueAtTime(0, now + idx * 0.15);
      gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.15 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.15);
      osc.stop(now + idx * 0.15 + 0.7);
    });
  } catch (err) {
    console.debug("[NotificationService] Audio chime failed or restricted by autoplay policy:", err);
  }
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
 * Dispatch real native device notification outside browser tab (supports medicine photo icon)
 */
export function sendDeviceNotification(
  title: string,
  options?: {
    body?: string;
    tag?: string;
    icon?: string;
    badge?: string;
    soundChime?: boolean;
    data?: Record<string, unknown>;
  }
): boolean {
  if (options?.soundChime !== false) {
    playNotificationChime();
  }

  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }

  if (Notification.permission !== "granted") {
    return false;
  }

  try {
    const notif = new Notification(title, {
      body: options?.body || "Memory Bond Reminder",
      icon: options?.icon || "/favicon.ico",
      tag: options?.tag,
      data: options?.data,
    });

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

        // Senior pre-reminder with photo
        sendDeviceNotification(seniorTitle, {
          body: seniorBody,
          icon: iconPhoto,
          tag: `med-pre-${med.id}-${schedMins}`,
          soundChime: true,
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
}
