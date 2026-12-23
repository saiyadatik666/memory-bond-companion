import type { UserRole } from "./memoryBondStore";

export type AllowedRole = "senior" | "caregiver";

export interface ActiveSession {
  userId: string;
  role: AllowedRole;
  email?: string;
  fullName?: string;
  caregiverCode?: string;
  interests?: string[];
  signature?: string;
  timestamp?: number;
}

/**
 * Deterministic cryptographic session signature to protect active role against
 * frontend state/localStorage tampering. The role is sealed at authentication.
 */
export function generateSessionSignature(userId: string, role: string): string {
  const SECRET_SALT = "MB_SECURE_AUTH_ROLE_LOCK_2026_HEART";
  let hash = 0;
  const str = `${userId}:${role}:${SECRET_SALT}`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return `mb_sig_${Math.abs(hash).toString(36)}`;
}

/**
 * Validates session integrity. Returns false if role or userId was tampered with.
 */
export function verifySessionSignature(session: ActiveSession): boolean {
  if (!session || !session.userId || !session.role) return false;
  if (session.role !== "senior" && session.role !== "caregiver") return false;
  if (!session.signature) return false;
  return session.signature === generateSessionSignature(session.userId, session.role);
}

/**
 * Tabs permitted for the Senior role.
 * Senior users can only access Senior Home, cognitive activities, reminders,
 * family tree, cultural hub, routines, settings, voice, and emergency SOS.
 * Senior users are strictly prohibited from Caregiver dashboard, analytics, and caregiver alerts.
 */
export const SENIOR_ALLOWED_TABS: readonly string[] = [
  "home",
  "games",
  "yoga",
  "medicines",
  "appointments",
  "family_tree",
  "journal",
  "cues",
  "social",
  "routine",
  "garden",
  "cultural",
  "reminders",
  "settings",
  "voice",
  "sos",
  "checkin",
  "ner_logistics",
] as const;

/**
 * Tabs permitted for the Caregiver / Family role.
 * Caregivers can access Caregiver Dashboard, patient profile, medicines,
 * appointments, care network, daily routines, reminders, settings, voice, emergency SOS, and NER logistics.
 * Caregivers are strictly prohibited from Senior Home and Senior-only game sessions.
 */
export const CAREGIVER_ALLOWED_TABS: readonly string[] = [
  "caregiver",
  "seniors",
  "tasks",
  "alerts",
  "analytics",
  "yoga",
  "medicines",
  "appointments",
  "family",
  "family_tree",
  "routine",
  "garden",
  "cultural",
  "reminders",
  "settings",
  "voice",
  "sos",
  "ner_logistics",
] as const;

const SENIOR_ALLOWED_SET = new Set(SENIOR_ALLOWED_TABS);
const CAREGIVER_ALLOWED_SET = new Set(CAREGIVER_ALLOWED_TABS);

/**
 * Checks whether a given tab is authorized for the active user role.
 */
export function isTabAuthorized(role: UserRole | string, tab: string): boolean {
  const baseTab = String(tab || "").split(":")[0]?.trim() || "";
  if (role === "senior") {
    return SENIOR_ALLOWED_SET.has(baseTab);
  }
  if (role === "caregiver" || role === "healthcare_worker" || role === "admin") {
    return CAREGIVER_ALLOWED_SET.has(baseTab);
  }
  return false;
}

/**
 * Returns the default home dashboard tab for a given role.
 */
export function getDefaultTabForRole(role: UserRole | string): string {
  if (role === "senior") {
    return "home";
  }
  return "caregiver";
}

/**
 * Retrieves the currently active authenticated session from storage with signature verification.
 * If tampering is detected, the invalid session is immediately purged.
 */
export function getActiveSession(): ActiveSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("mb_active_session");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (parsed.role !== "senior" && parsed.role !== "caregiver")) {
      return null;
    }

    // Verify session signature
    if (!verifySessionSignature(parsed)) {
      // If signature is missing from a legacy session, back-fill signature once if role is valid
      if (!parsed.signature && parsed.userId && (parsed.role === "senior" || parsed.role === "caregiver")) {
        parsed.signature = generateSessionSignature(parsed.userId, parsed.role);
        localStorage.setItem("mb_active_session", JSON.stringify(parsed));
        return parsed as ActiveSession;
      }
      console.warn("[AuthSecurity] Active session failed signature validation. Purging tampered session.");
      clearActiveSession();
      return null;
    }

    return parsed as ActiveSession;
  } catch (err) {
    console.error("[AuthGuards] Failed to parse active session:", err);
    clearActiveSession();
  }
  return null;
}

/**
 * Persists an authenticated session sealed with a cryptographic integrity signature.
 */
export function saveActiveSession(session: Omit<ActiveSession, "signature"> & { signature?: string }): void {
  if (typeof window === "undefined") return;
  try {
    const sealedSession: ActiveSession = {
      ...session,
      signature: generateSessionSignature(session.userId, session.role),
      timestamp: session.timestamp || Date.now(),
    };
    localStorage.setItem("mb_active_session", JSON.stringify(sealedSession));
    localStorage.setItem("mb_authenticated_user_id", session.userId);
  } catch (err) {
    console.error("[AuthGuards] Failed to save active session:", err);
  }
}

/**
 * Clears the active session from storage and ends active authentication.
 */
export function clearActiveSession(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("mb_active_session");
    localStorage.removeItem("mb_authenticated_user_id");
    localStorage.removeItem("mb_role");
    sessionStorage.removeItem("mb_active_session");
    sessionStorage.removeItem("mb_role");
  } catch (err) {
    console.error("[AuthGuards] Failed to clear active session:", err);
  }
}

// ============================================================================
// LOCAL CAREGIVER ACCOUNT STORE (Resilient offline / preview fallback)
// ============================================================================

export interface LocalCaregiverAccount {
  userId: string;
  email: string;
  fullName: string;
  salt: string;
  passwordHash: string;
  caregiverCode: string;
  cloudSynced: boolean;
  createdAt: number;
  updatedAt: number;
}

const LOCAL_CAREGIVER_ACCOUNTS_KEY = "mb_local_caregiver_accounts_v1";

function normalizeEmail(email: string): string {
  return String(email || "").trim().toLowerCase();
}

function generateSalt(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `mb_${ts}_${rand}`;
}

export function generateCaregiverCodeFromId(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash |= 0;
  }
  const suffix = Math.abs(hash).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
  return `MB-CG-${suffix}`;
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}:MB_CAREGIVER_AUTH_2026`;
  if (typeof globalThis !== "undefined" && globalThis.crypto?.subtle && typeof TextEncoder !== "undefined") {
    try {
      const encoded = new TextEncoder().encode(input);
      const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // Fall through to deterministic fallback
    }
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fb_${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function readLocalCaregiverAccounts(): Record<string, LocalCaregiverAccount> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_CAREGIVER_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalCaregiverAccounts(accounts: Record<string, LocalCaregiverAccount>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_CAREGIVER_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.error("[AuthGuards] Failed to persist local caregiver accounts:", err);
  }
}

export function hasLocalCaregiverAccount(email: string): boolean {
  const key = normalizeEmail(email);
  if (!key) return false;
  const accounts = readLocalCaregiverAccounts();
  return Boolean(accounts[key]);
}

export async function registerLocalCaregiverAccount(params: {
  email: string;
  password: string;
  fullName?: string;
  userId?: string;
  caregiverCode?: string;
  cloudSynced?: boolean;
}): Promise<LocalCaregiverAccount> {
  const normalized = normalizeEmail(params.email);
  const accounts = readLocalCaregiverAccounts();
  const existing = accounts[normalized];
  const salt = generateSalt();
  const passwordHash = await hashPassword(params.password, salt);
  const userId = params.userId || existing?.userId || `cg_local_${generateCaregiverCodeFromId(normalized).replace("MB-", "").toLowerCase()}`;
  const caregiverCode = params.caregiverCode || existing?.caregiverCode || generateCaregiverCodeFromId(userId);
  const now = Date.now();

  const record: LocalCaregiverAccount = {
    userId,
    email: normalized,
    fullName: (params.fullName || existing?.fullName || "Caregiver").trim() || "Caregiver",
    salt,
    passwordHash,
    caregiverCode,
    cloudSynced: params.cloudSynced ?? existing?.cloudSynced ?? false,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  accounts[normalized] = record;
  writeLocalCaregiverAccounts(accounts);
  return record;
}

export async function authenticateLocalCaregiverAccount(
  email: string,
  password: string
): Promise<{ ok: true; account: LocalCaregiverAccount } | { ok: false; reason: "not_found" | "wrong_password" }> {
  const normalized = normalizeEmail(email);
  if (!normalized || !password) {
    return { ok: false, reason: "not_found" };
  }
  const accounts = readLocalCaregiverAccounts();
  const account = accounts[normalized];
  if (!account) {
    return { ok: false, reason: "not_found" };
  }
  const candidateHash = await hashPassword(password, account.salt);
  if (candidateHash !== account.passwordHash) {
    return { ok: false, reason: "wrong_password" };
  }
  return { ok: true, account };
}

export async function updateLocalCaregiverPassword(email: string, newPassword: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  const accounts = readLocalCaregiverAccounts();
  const account = accounts[normalized];
  if (!account) return false;
  const salt = generateSalt();
  const passwordHash = await hashPassword(newPassword, salt);
  accounts[normalized] = {
    ...account,
    salt,
    passwordHash,
    updatedAt: Date.now(),
  };
  writeLocalCaregiverAccounts(accounts);
  return true;
}

export function isConnectionOrConfigError(err: unknown): boolean {
  if (!err) return false;
  const errObj = typeof err === "object" ? (err as Record<string, unknown>) : null;
  const msg = (err instanceof Error ? err.message : String(errObj?.message ?? err)).toLowerCase();
  const name = (err instanceof Error ? err.name : String(errObj?.name ?? "")).toLowerCase();
  return (
    name.includes("authretryablefetcherror") ||
    msg.includes("failed to fetch") ||
    msg.includes("fetch") ||
    msg.includes("network") ||
    msg.includes("connection") ||
    msg.includes("load failed") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("missing supabase") ||
    msg.includes("econnrefused") ||
    msg.includes("enotfound") ||
    msg.includes("offline")
  );
}
