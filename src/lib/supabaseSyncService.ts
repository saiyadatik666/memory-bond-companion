/**
 * Memory Bond — Cloud Sync & Identity Isolation Service
 *
 * Provides:
 * 1. Unique, deterministic Member ID generation per authenticated user ID (never demo IDs).
 * 2. Clean isolated empty Profile creation for new real Senior / Caregiver accounts.
 * 3. Honest SyncState tracking ("demo" | "local_only" | "syncing" | "synced" | "offline" | "error")
 *    — never reports "synced" without a confirmed Supabase response.
 * 4. Real Supabase SOS event persistence & Realtime channel subscription helper.
 */

import { supabase } from "@/integrations/supabase/client";

export type CloudSyncState = "demo" | "local_only" | "syncing" | "synced" | "offline" | "error";

/**
 * Generates a unique, persistent, non-demo Member ID derived from the user's real ID.
 * Guarantees two different accounts never share "MB-SENIOR-MEENA-72".
 */
export function generateUniqueMemberId(userId: string, role: "senior" | "caregiver"): string {
  const clean = String(userId || "").trim();
  const prefix = role === "caregiver" ? "MB-CG" : "MB-SNR";
  if (!clean) {
    const rand = Math.floor(100000 + Math.random() * 899999);
    return `${prefix}-${rand}`;
  }
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = (hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
  return `${prefix}-${code}`;
}

/**
 * Creates a clean, empty isolated profile skeleton for a real (non-demo) account.
 * Contains ZERO demo phone numbers, addresses, member IDs, or seeded contacts.
 */
export function createIsolatedEmptyProfileFields(params: {
  userId: string;
  role: "senior" | "caregiver";
  fullName?: string;
  email?: string;
  language?: string;
}) {
  return {
    id: params.userId,
    member_id: generateUniqueMemberId(params.userId, params.role),
    full_name: (params.fullName || "").trim() || (params.role === "caregiver" ? "Caregiver" : "Senior"),
    role: params.role,
    age: 0,
    language: params.language || "en",
    phone: "",
    home_address: "",
    region: "",
    onboarded: params.role === "caregiver",
    font_size: "large" as const,
    high_contrast: false,
    reduced_motion: false,
    easy_mode: false,
    voice_assistant: true,
    voice_speed: 1.0,
    floating_bubble: true,
    sos_enabled: true,
    location_sharing_enabled: false,
    caregiver_alerts: {
      missed_medicines: true,
      low_stock: true,
      sos_emergency: true,
      daily_routine: true,
    },
    reminder_preferences: {
      medicines: true,
      hydration: true,
      appointments: true,
      games: true,
      voice: true,
    },
  };
}

/**
 * Checks whether the browser currently holds a verified Supabase Auth user session.
 * Local-only fallback accounts return null here so the app never claims cloud sync.
 */
export async function getVerifiedSupabaseUserId(): Promise<string | null> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user?.id) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

/**
 * Persists a non-demo SOS event to Supabase `sos_events`.
 * Never fabricates coordinates or claims SMS/call delivery without a verified backend receipt.
 */
export async function persistSosEventToCloud(params: {
  latitude: number | null;
  longitude: number | null;
  locationStatus: "granted" | "denied" | "unavailable" | "simulated";
  notified: string;
}): Promise<{ persisted: boolean; error?: string }> {
  try {
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) {
      return { persisted: false, error: "Not signed in with a verified cloud session." };
    }
    const { error } = await supabase.from("sos_events").insert({
      user_id: userId,
      latitude: params.latitude,
      longitude: params.longitude,
      location_status: params.locationStatus,
      notified: params.notified,
    });
    if (error) {
      return { persisted: false, error: error.message };
    }
    return { persisted: true };
  } catch (err: unknown) {
    return { persisted: false, error: err instanceof Error ? err.message : "Cloud SOS write failed." };
  }
}

/**
 * Subscribes to two-way Supabase Realtime changes for the authenticated user.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeToCloudSync(
  userId: string,
  onTableChange: (table: string) => void
): () => void {
  if (!userId) return () => {};
  try {
    const channel = supabase
      .channel(`mb_sync_${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "medicines" }, () => onTableChange("medicines"))
      .on("postgres_changes", { event: "*", schema: "public", table: "medicine_logs" }, () => onTableChange("medicine_logs"))
      .on("postgres_changes", { event: "*", schema: "public", table: "reminders" }, () => onTableChange("reminders"))
      .on("postgres_changes", { event: "*", schema: "public", table: "daily_routines" }, () => onTableChange("daily_routines"))
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, () => onTableChange("appointments"))
      .on("postgres_changes", { event: "*", schema: "public", table: "emergency_contacts" }, () => onTableChange("emergency_contacts"))
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => onTableChange("notifications"))
      .on("postgres_changes", { event: "*", schema: "public", table: "caregiver_links" }, () => onTableChange("caregiver_links"))
      .on("postgres_changes", { event: "*", schema: "public", table: "sos_events" }, () => onTableChange("sos_events"))
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {
        // ignore cleanup errors
      }
    };
  } catch {
    return () => {};
  }
}

/**
 * Generates and stores a one-time expiring pairing code in `public.pairing_codes` (migration 0002).
 */
export async function createServerPairingCode(
  relationship = "Family Caregiver"
): Promise<{ code: string | null; expiresAt?: string; error?: string }> {
  try {
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) {
      return { code: null, error: "Verified Supabase sign-in required for server pairing codes." };
    }
    const rand = Math.floor(100000 + Math.random() * 899999);
    const code = `MB-CG-${rand}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const { error } = await supabase.from("pairing_codes" as never).insert({
      code,
      caregiver_id: userId,
      relationship,
      expires_at: expiresAt,
    } as never);
    if (error) return { code: null, error: error.message };
    return { code, expiresAt };
  } catch (err: unknown) {
    return { code: null, error: err instanceof Error ? err.message : "Could not create pairing code." };
  }
}

/**
 * Redeems a one-time pairing code via atomic server RPC `redeem_pairing_code`.
 */
export async function redeemServerPairingCode(
  code: string
): Promise<{ success: boolean; caregiverId?: string; error?: string }> {
  try {
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) return { success: false, error: "Verified Supabase sign-in required." };
    const { data, error } = await supabase.rpc("redeem_pairing_code" as never, {
      p_code: code.trim().toUpperCase(),
    } as never);
    if (error) return { success: false, error: error.message };
    const res = data as { success?: boolean; caregiver_id?: string; error?: string } | null;
    if (!res?.success) return { success: false, error: res?.error || "Pairing code rejected." };
    return { success: true, caregiverId: res.caregiver_id };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Pairing RPC failed." };
  }
}

/**
 * Revokes an existing caregiver <-> senior link in `public.caregiver_links`.
 */
export async function revokeCaregiverLink(
  seniorId: string,
  caregiverId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from("caregiver_links")
      .delete()
      .eq("senior_id", seniorId)
      .eq("caregiver_id", caregiverId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Revoke failed." };
  }
}

/**
 * Consent-based GPS sharing updater for `public.location_shares` (migration 0002).
 * Never stores fake coordinates; clears `sharing_active` immediately when stopped.
 */
export async function updateConsentLocationShare(params: {
  consentGranted: boolean;
  sharingActive: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  safeZoneLat?: number | null;
  safeZoneLng?: number | null;
  safeZoneRadiusM?: number | null;
}): Promise<{ persisted: boolean; error?: string }> {
  try {
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) return { persisted: false, error: "Verified sign-in required for cloud location sharing." };
    const active = params.consentGranted && params.sharingActive;
    const { error } = await supabase.from("location_shares" as never).upsert({
      senior_id: userId,
      consent_granted: params.consentGranted,
      sharing_active: active,
      latitude: active ? params.latitude : null,
      longitude: active ? params.longitude : null,
      accuracy_m: active ? params.accuracyM : null,
      safe_zone_lat: params.safeZoneLat ?? null,
      safe_zone_lng: params.safeZoneLng ?? null,
      safe_zone_radius_m: params.safeZoneRadiusM ?? null,
      recorded_at: active ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    } as never);
    if (error) return { persisted: false, error: error.message };
    return { persisted: true };
  } catch (err: unknown) {
    return { persisted: false, error: err instanceof Error ? err.message : "Location share update failed." };
  }
}

/**
 * Stores a browser Web Push subscription in `public.push_subscriptions` (public subscription only — no secrets).
 */
export async function savePushSubscriptionToCloud(params: {
  endpoint: string;
  p256dh: string;
  authKey: string;
  timezone: string;
  userAgent?: string;
}): Promise<{ persisted: boolean; error?: string }> {
  try {
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) return { persisted: false, error: "Verified sign-in required to register push notifications." };
    const { error } = await supabase.from("push_subscriptions" as never).upsert(
      {
        user_id: userId,
        endpoint: params.endpoint,
        p256dh: params.p256dh,
        auth_key: params.authKey,
        timezone: params.timezone,
        user_agent: params.userAgent || null,
        active: true,
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: "endpoint" }
    );
    if (error) return { persisted: false, error: error.message };
    return { persisted: true };
  } catch (err: unknown) {
    return { persisted: false, error: err instanceof Error ? err.message : "Push subscription save failed." };
  }
}

export type SyncableTable =
  | "medicines"
  | "medicine_logs"
  | "reminders"
  | "appointments"
  | "daily_routines"
  | "emergency_contacts"
  | "notifications"
  | "game_sessions"
  | "memory_cues"
  | "memory_journal";

/**
 * Performs an authenticated CRUD write against Supabase for the given table.
 * Returns { ok: true } only after a confirmed server response — never fakes sync.
 */
export async function syncCareRecordToCloud(
  table: SyncableTable,
  operation: "insert" | "update" | "delete",
  record: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  try {
    const userId = await getVerifiedSupabaseUserId();
    if (!userId) {
      return { ok: false, error: "Not signed in with a verified cloud session." };
    }
    if (operation === "delete") {
      const id = String(record["id"] || "");
      if (!id) return { ok: false, error: "Missing record ID." };
      const { error } = await supabase.from(table as never).delete().eq("id", id);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    if (operation === "update") {
      const id = String(record["id"] || "");
      if (!id) return { ok: false, error: "Missing record ID." };
      const { id: _ignored, ...patch } = record;
      const { error } = await supabase.from(table as never).update(patch as never).eq("id", id);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    }
    const { error } = await supabase
      .from(table as never)
      .insert({ ...record, user_id: record["user_id"] || userId } as never);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Cloud write failed." };
  }
}

/**
 * Pulls all authorized rows for the signed-in user (and linked seniors via RLS `can_access`).
 */
export async function pullCloudSnapshotForUser(userId: string): Promise<{
  ok: boolean;
  error?: string;
  data?: Record<SyncableTable, unknown[]> & { caregiver_links: unknown[] };
}> {
  if (!userId) return { ok: false, error: "Missing user ID." };
  try {
    const tables: SyncableTable[] = [
      "medicines",
      "medicine_logs",
      "reminders",
      "appointments",
      "daily_routines",
      "emergency_contacts",
      "notifications",
      "game_sessions",
      "memory_cues",
      "memory_journal",
    ];
    const [results, linksRes] = await Promise.all([
      Promise.all(tables.map((t) => supabase.from(t as never).select("*"))),
      supabase.from("caregiver_links").select("*"),
    ]);

    const firstError = results.find((r) => r.error)?.error || linksRes.error;
    if (firstError) {
      return { ok: false, error: firstError.message };
    }

    const out = { caregiver_links: linksRes.data || [] } as Record<SyncableTable, unknown[]> & {
      caregiver_links: unknown[];
    };
    tables.forEach((t, i) => {
      out[t] = results[i]?.data || [];
    });
    return { ok: true, data: out };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Cloud snapshot pull failed." };
  }
}
