/**
 * Shared Pairing Sync Bridge between Caregiver and Connected Senior.
 * Persists shared care data under `mb_pair_channel_<NORMALIZED_CODE>` in localStorage
 * so any medicine, reminder, routine, appointment, family contact, voice wish,
 * or hydration update made by either Caregiver or Senior immediately reflects
 * on the paired account (including across browser tabs via `storage` events).
 */

export interface PairedChannelPayload {
  caregiverCode: string;
  caregiverName?: string;
  connectedSenior?: {
    id: string;
    name: string;
    age?: number;
    region?: string;
    language?: string;
    connectedAt: string;
  };
  medicines?: unknown[];
  medicineLogs?: unknown[];
  reminders?: unknown[];
  routines?: unknown[];
  appointments?: unknown[];
  contacts?: unknown[];
  voicePostcards?: unknown[];
  handoverNotes?: unknown[];
  hydrationGlasses?: number;
  hydrationTarget?: number;
  alerts?: unknown[];
  healthMeasurements?: unknown[];
  gameSessions?: unknown[];
  todaysMood?: string;
  updatedAt: number;
}

const CHANNEL_PREFIX = "mb_pair_channel_";

export function normalizePairingCode(code?: string | null): string {
  return String(code || "").trim().toUpperCase();
}

export function getPairingChannelKey(code: string): string {
  return `${CHANNEL_PREFIX}${normalizePairingCode(code)}`;
}

export function readPairingChannel(code?: string | null): PairedChannelPayload | null {
  const norm = normalizePairingCode(code);
  if (!norm || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(getPairingChannelKey(norm));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as PairedChannelPayload) : null;
  } catch {
    return null;
  }
}

export function writePairingChannel(
  code: string | null | undefined,
  patch: Partial<PairedChannelPayload>
): PairedChannelPayload | null {
  const norm = normalizePairingCode(code);
  if (!norm || typeof window === "undefined") return null;
  try {
    const existing = readPairingChannel(norm) || {
      caregiverCode: norm,
      updatedAt: Date.now(),
    };
    const next: PairedChannelPayload = {
      ...existing,
      ...patch,
      caregiverCode: norm,
      updatedAt: Date.now(),
    };
    localStorage.setItem(getPairingChannelKey(norm), JSON.stringify(next));
    return next;
  } catch (err) {
    console.warn("[PairingSync] Failed to write pairing channel:", err);
    return null;
  }
}
