/**
 * LIVE ISOLATED DEV BACKEND INTEGRATION TEST (jniikajltcvvgajeofxl ONLY)
 *
 * Uses Supabase Admin Auth API ONLY via process environment variables:
 *   DEV_SUPABASE_URL
 *   DEV_SUPABASE_ANON_KEY
 *   DEV_SUPABASE_SERVICE_ROLE_KEY
 *
 * Creates 3 email-confirmed synthetic users (Caregiver, Senior 1, Senior 2),
 * signs in with 3 independent anon-key clients (real JWTs, real RLS!),
 * verifies pairing, expiration, single-use, CRUD across medicines/logs/refills/
 * reminders/reminder_logs/appointments/location_shares/sos_events/notifications,
 * cross-senior isolation, stop-sharing, deduplication, and link revocation,
 * then deletes ALL 3 synthetic users in `finally`.
 */

import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env["DEV_SUPABASE_URL"] || "";
const ANON_KEY = process.env["DEV_SUPABASE_ANON_KEY"] || "";
const SERVICE_KEY = process.env["DEV_SUPABASE_SERVICE_ROLE_KEY"] || "";

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
  console.error("Missing DEV_SUPABASE_URL / DEV_SUPABASE_ANON_KEY / DEV_SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
if (!SUPABASE_URL.includes("jniikajltcvvgajeofxl")) {
  console.error("SAFETY ABORT: Refusing to run against any project other than isolated dev jniikajltcvvgajeofxl!");
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const makeClient = () =>
  createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err: unknown) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function run() {
  console.log("\n=== LIVE DEV SUPABASE (jniikajltcvvgajeofxl) 3-USER AUTH, PAIRING, CRUD & RLS SUITE ===\n");

  const stamp = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const password = `MbTest!${Math.random().toString(36).slice(2, 12)}`;
  const emails = {
    cg: `mb-cg-${stamp}@example.invalid`,
    s1: `mb-s1-${stamp}@example.invalid`,
    s2: `mb-s2-${stamp}@example.invalid`,
  };
  const createdIds: string[] = [];

  try {
    // 1. Create 3 confirmed synthetic users via Admin Auth API
    const createConfirmed = async (email: string, role: "caregiver" | "senior", fullName: string) => {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { role, full_name: fullName },
      });
      if (error || !data?.user?.id) throw new Error(`createUser failed for ${role}: ${error?.message}`);
      createdIds.push(data.user.id);
      return data.user.id;
    };

    const cgId = await createConfirmed(emails.cg, "caregiver", "Synthetic Caregiver");
    const s1Id = await createConfirmed(emails.s1, "senior", "Synthetic Senior One");
    const s2Id = await createConfirmed(emails.s2, "senior", "Synthetic Senior Two");

    // 2. Sign in 3 completely independent client sessions (real JWTs, RLS enforced)
    const cgClient = makeClient();
    const s1Client = makeClient();
    const s2Client = makeClient();

    const signIn = async (client: ReturnType<typeof makeClient>, email: string) => {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw new Error(`signIn failed for ${email}: ${error.message}`);
    };
    await signIn(cgClient, emails.cg);
    await signIn(s1Client, emails.s1);
    await signIn(s2Client, emails.s2);

    await test("All 3 users have distinct persistent UUIDs and insert own isolated profiles", async () => {
      assert.notEqual(cgId, s1Id);
      assert.notEqual(s1Id, s2Id);
      const r1 = await cgClient.from("profiles").insert({ id: cgId, full_name: "Caregiver Test", role: "caregiver" });
      const r2 = await s1Client.from("profiles").insert({ id: s1Id, full_name: "Senior One", role: "senior" });
      const r3 = await s2Client.from("profiles").insert({ id: s2Id, full_name: "Senior Two", role: "senior" });
      assert.equal(r1.error, null);
      assert.equal(r2.error, null);
      assert.equal(r3.error, null);
    });

    const validCode = `MB-CG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const expiredCode = `MB-CG-EXP${Math.floor(100 + Math.random() * 899)}`;

    await test("Caregiver creates valid & expired pairing codes; Senior 1 rejects expired, redeems valid; Senior 2 cannot reuse", async () => {
      const ins1 = await cgClient.from("pairing_codes").insert({
        code: validCode,
        caregiver_id: cgId,
        expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      });
      assert.equal(ins1.error, null);

      const ins2 = await cgClient.from("pairing_codes").insert({
        code: expiredCode,
        caregiver_id: cgId,
        expires_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
      });
      assert.equal(ins2.error, null);

      const expRes = await s1Client.rpc("redeem_pairing_code" as never, { p_code: expiredCode } as never);
      assert.equal(expRes.error, null);
      assert.equal((expRes.data as { success: boolean }).success, false);

      const okRes = await s1Client.rpc("redeem_pairing_code" as never, { p_code: validCode } as never);
      assert.equal(okRes.error, null);
      assert.equal((okRes.data as { success: boolean }).success, true);

      const reuseRes = await s2Client.rpc("redeem_pairing_code" as never, { p_code: validCode } as never);
      assert.equal(reuseRes.error, null);
      assert.equal((reuseRes.data as { success: boolean }).success, false);
    });

    let s1MedId = "";
    let s1RemId = "";
    let s1AppId = "";

    await test("Senior 1 CRUD: medicine, dose log, refill, reminder, reminder_log, appointment status, mocked SOS", async () => {
      const mRes = await s1Client
        .from("medicines")
        .insert({ user_id: s1Id, name: "Synthetic Amlodipine", dosage: "5mg", stock: 10, times: ["08:00"] })
        .select("id");
      assert.equal(mRes.error, null);
      s1MedId = (mRes.data?.[0] as { id: string }).id;
      assert.ok(s1MedId);

      const lRes = await s1Client
        .from("medicine_logs")
        .insert({ user_id: s1Id, medicine_id: s1MedId, status: "taken", scheduled_time: "08:00" })
        .select("id");
      assert.equal(lRes.error, null);
      assert.equal(lRes.data?.length, 1);

      const rfRes = await s1Client
        .from("medicine_refills")
        .insert({ user_id: s1Id, medicine_id: s1MedId, quantity: 30, note: "Synthetic refill" })
        .select("id");
      assert.equal(rfRes.error, null);

      const rRes = await s1Client
        .from("reminders")
        .insert({ user_id: s1Id, title: "Evening walk", type: "walking", time: "17:00" })
        .select("id");
      assert.equal(rRes.error, null);
      s1RemId = (rRes.data?.[0] as { id: string }).id;

      const rlRes = await s1Client
        .from("reminder_logs")
        .insert({ user_id: s1Id, reminder_id: s1RemId, status: "completed" })
        .select("id");
      assert.equal(rlRes.error, null);

      const aRes = await s1Client
        .from("appointments")
        .insert({ user_id: s1Id, title: "Checkup", kind: "doctor", date: "2026-12-28", time: "10:30" })
        .select("id");
      assert.equal(aRes.error, null);
      s1AppId = (aRes.data?.[0] as { id: string }).id;

      const auRes = await s1Client
        .from("appointments")
        .update({ status: "completed", completed_at: new Date().toISOString() } as never)
        .eq("id", s1AppId)
        .select("id, status");
      assert.equal(auRes.error, null);
      assert.equal((auRes.data?.[0] as { status: string }).status, "completed");

      const sosRes = await s1Client
        .from("sos_events")
        .insert({ user_id: s1Id, latitude: null, longitude: null, location_status: "unavailable", notified: "Mock Contact", demo: true })
        .select("id");
      assert.equal(sosRes.error, null);
    });

    await test("Strict cross-senior RLS isolation: Caregiver sees Senior 1 ONLY; Senior 2 sees ONLY own data", async () => {
      const s2Med = await s2Client
        .from("medicines")
        .insert({ user_id: s2Id, name: "Senior2 Secret Med", dosage: "10mg", stock: 5, times: ["20:00"] })
        .select("id");
      assert.equal(s2Med.error, null);

      // Linked Caregiver sees Senior 1's medicine, NOT Senior 2's
      const cgMeds = await cgClient.from("medicines").select("user_id, name");
      assert.equal(cgMeds.error, null);
      assert.ok(cgMeds.data?.some((m) => (m as { name: string }).name === "Synthetic Amlodipine"));
      assert.ok(!cgMeds.data?.some((m) => (m as { name: string }).name === "Senior2 Secret Med"));

      // Senior 1 cannot see Senior 2's medicine
      const s1Meds = await s1Client.from("medicines").select("name");
      assert.ok(!s1Meds.data?.some((m) => (m as { name: string }).name === "Senior2 Secret Med"));

      // Senior 2 cannot see Senior 1's medicine or profile
      const s2Meds = await s2Client.from("medicines").select("name");
      assert.ok(!s2Meds.data?.some((m) => (m as { name: string }).name === "Synthetic Amlodipine"));
      const s2Profiles = await s2Client.from("profiles").select("id");
      assert.equal(s2Profiles.data?.length, 1);
      assert.equal((s2Profiles.data?.[0] as { id: string }).id, s2Id);
    });

    await test("Consent-based GPS sharing: Caregiver sees coordinates ONLY when consent + sharing_active are true", async () => {
      const onRes = await s1Client.from("location_shares" as never).upsert({
        senior_id: s1Id,
        consent_granted: true,
        sharing_active: true,
        latitude: 23.0225,
        longitude: 72.5714,
        accuracy_m: 12.5,
        recorded_at: new Date().toISOString(),
      } as never);
      assert.equal(onRes.error, null);

      const cgReadOn = await cgClient.from("location_shares" as never).select("senior_id, latitude").eq("senior_id", s1Id);
      assert.equal(cgReadOn.error, null);
      assert.equal(cgReadOn.data?.length, 1);

      const offRes = await s1Client
        .from("location_shares" as never)
        .update({ sharing_active: false, latitude: null, longitude: null } as never)
        .eq("senior_id", s1Id);
      assert.equal(offRes.error, null);

      const cgReadOff = await cgClient.from("location_shares" as never).select("senior_id").eq("senior_id", s1Id);
      assert.equal(cgReadOff.error, null);
      assert.equal(cgReadOff.data?.length, 0);
    });

    await test("Notification dose_slot_id deduplication prevents duplicate dose alerts", async () => {
      const slot = `2026-12-23:${s1MedId}:08:00:due`;
      const n1 = await s1Client.from("notifications").insert({
        user_id: s1Id,
        category: "medicine",
        title: "Medicine Due",
        body: "Test",
        dose_slot_id: slot,
      } as never);
      assert.equal(n1.error, null);

      const n2 = await s1Client.from("notifications").insert({
        user_id: s1Id,
        category: "medicine",
        title: "Medicine Due Duplicate",
        body: "Test",
        dose_slot_id: slot,
      } as never);
      assert.ok(n2.error, "Duplicate dose_slot_id insert MUST be rejected");
      assert.equal(n2.error?.code, "23505");
    });

    await test("Link revocation immediately blocks Caregiver from reading Senior 1 records", async () => {
      const del = await cgClient
        .from("caregiver_links")
        .delete()
        .eq("senior_id", s1Id)
        .eq("caregiver_id", cgId)
        .select("id");
      assert.equal(del.error, null);
      assert.equal(del.data?.length, 1);

      const afterMeds = await cgClient.from("medicines").select("id").eq("user_id", s1Id);
      assert.equal(afterMeds.error, null);
      assert.equal(afterMeds.data?.length, 0);
    });

    // Clean up public rows owned by synthetic users before deleting auth users
    for (const uid of createdIds) {
      await admin.from("profiles").delete().eq("id", uid);
      await admin.from("caregiver_links").delete().or(`senior_id.eq.${uid},caregiver_id.eq.${uid}`);
      await admin.from("pairing_codes").delete().eq("caregiver_id", uid);
      await admin.from("medicines").delete().eq("user_id", uid);
      await admin.from("reminders").delete().eq("user_id", uid);
      await admin.from("appointments").delete().eq("user_id", uid);
      await admin.from("sos_events").delete().eq("user_id", uid);
      await admin.from("notifications").delete().eq("user_id", uid);
      await admin.from("location_shares" as never).delete().eq("senior_id", uid);
    }
  } finally {
    for (const uid of createdIds) {
      await admin.auth.admin.deleteUser(uid).catch(() => {});
    }
  }

  console.log(`\nLive Dev Result: ${passed} PASSED, ${failed} FAILED\n`);
  if (failed > 0) process.exit(1);
}

run();
