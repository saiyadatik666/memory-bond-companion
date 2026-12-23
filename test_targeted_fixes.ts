/**
 * Isolated unit & integration tests for Memory Bond targeted fixes.
 * Uses synthetic demo/test data only — never modifies real doses, sends alerts,
 * calls SOS, publishes, deploys, or touches production storage.
 *
 * Run: npx.cmd tsx test_targeted_fixes.ts
 */

import assert from "node:assert/strict";

// Ensure isolated in-memory globalStorage so tests never touch browser state
const mockStorage = new Map<string, string>();
if (typeof (globalThis as any).localStorage === "undefined") {
  (globalThis as any).localStorage = {
    getItem: (k: string) => mockStorage.get(k) ?? null,
    setItem: (k: string, v: string) => { mockStorage.set(k, String(v)); },
    removeItem: (k: string) => { mockStorage.delete(k); },
    clear: () => { mockStorage.clear(); },
  };
}

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err?.message || err}`);
  }
}

async function run() {
  console.log("\n=== Memory Bond Targeted Fixes Verification (Isolated Data) ===\n");

  const care = await import("./src/lib/careLogic");
  const auth = await import("./src/lib/authGuards");
  const mapSvc = await import("./src/lib/safety/realMapService");

  // -------------------------------------------------------------------------
  // 1. Medicines: Stock / days remaining / refill banner wording consistency
  // -------------------------------------------------------------------------
  await test("Donepezil (4 tablets, 1/day, threshold 6) reports ~4 days, never hardcoded 2-3 days", () => {
    const donepezil = {
      id: "t-med-donepezil",
      name: "Donepezil Hydrochloride",
      dosage: "5 mg",
      unit: "tablet",
      stock: 4,
      daily_usage: 1,
      refill_threshold: 6,
      warn_days: 5,
      times: ["20:30"],
    };
    const m = care.getMedicineStockMetrics(donepezil);
    assert.equal(m.daysRemaining, 4);
    assert.equal(m.isLowStock, true);
    assert.equal(m.isOutOfStock, false);

    const banner = care.getLowStockBannerSummary([donepezil], "en");
    assert.ok(banner.rangeLabel.includes("4"), `Expected '4' in banner range, got: ${banner.rangeLabel}`);
    assert.ok(!banner.rangeLabel.includes("2–3") && !banner.rangeLabel.includes("2-3"), `Should not say 2-3 days: ${banner.rangeLabel}`);
    assert.ok(!banner.headline.toLowerCase().includes("notified"), "Must not falsely claim caregiver notified");
  });

  await test("Mixed low-stock meds (2 days and 4 days) report accurate 2–4 days range", () => {
    const medA = { id: "a", name: "Med A", stock: 2, daily_usage: 1, refill_threshold: 5, warn_days: 3, times: ["08:00"], unit: "tablet", dosage: "5 mg" };
    const medB = { id: "b", name: "Med B", stock: 4, daily_usage: 1, refill_threshold: 6, warn_days: 5, times: ["20:30"], unit: "tablet", dosage: "5 mg" };
    const banner = care.getLowStockBannerSummary([medA, medB], "en");
    assert.equal(banner.minDays, 2);
    assert.equal(banner.maxDays, 4);
    assert.ok(banner.rangeLabel.includes("2") && banner.rangeLabel.includes("4"));
  });

  await test("Zero stock med reports out-of-stock (0 days) honestly", () => {
    const med = { id: "z", name: "Empty Med", stock: 0, daily_usage: 1, refill_threshold: 5, warn_days: 3, times: ["08:00"], unit: "tablet", dosage: "10 mg" };
    const m = care.getMedicineStockMetrics(med);
    assert.equal(m.daysRemaining, 0);
    assert.equal(m.isOutOfStock, true);
    assert.equal(m.isLowStock, true);
  });

  await test("Schedule mismatch detected when daily_usage disagrees with times.length", () => {
    const med = { id: "m", name: "Twice Daily Med", stock: 6, daily_usage: 1, refill_threshold: 4, warn_days: 3, times: ["08:00", "20:00"], unit: "tablet", dosage: "5 mg" };
    const m = care.getMedicineStockMetrics(med);
    assert.equal(m.scheduleMismatch, true);
    assert.equal(m.effectiveDailyUsage, 2);
    assert.equal(m.daysRemaining, 3);
  });

  // -------------------------------------------------------------------------
  // 2. Per-scheduled-dose status & duplicate prevention
  // -------------------------------------------------------------------------
  await test("Taken morning slot blocks duplicate morning taken without blocking evening slot", () => {
    const med = {
      id: "twice-1",
      name: "Demo BP Tab",
      dosage: "5 mg",
      unit: "tablet",
      stock: 10,
      daily_usage: 2,
      refill_threshold: 4,
      warn_days: 3,
      times: ["08:30", "20:30"],
    };
    const now = new Date(2026, 11, 21, 14, 0, 0); // Local 21 Dec 2026, 14:00
    const logs = [
      {
        id: "l1",
        medicine_id: "twice-1",
        scheduled_time: "08:30",
        dose_date: "2026-12-21",
        status: "taken" as const,
        taken_at: new Date(2026, 11, 21, 8, 35, 0).toISOString(),
      },
    ];
    const state = care.getMedicineSlotStatuses(med, logs, now);
    assert.equal(state.slots.length, 2);
    assert.equal(state.slots[0].status, "taken");
    assert.equal(state.slots[1].status, "upcoming");
    assert.equal(state.allSlotsTaken, false);
    assert.equal(state.nextPendingSlot, "20:30");
    assert.equal(care.canRecordDose(med, logs, "08:30", "taken", now), false);
    assert.equal(care.canRecordDose(med, logs, "20:30", "taken", now), true);
  });

  await test("Yesterday's taken log does NOT mark today's single dose as taken", () => {
    const med = {
      id: "daily-1",
      name: "Demo Morning Tab",
      dosage: "5 mg",
      unit: "tablet",
      stock: 10,
      daily_usage: 1,
      refill_threshold: 4,
      warn_days: 3,
      times: ["08:30"],
    };
    const now = new Date(2026, 11, 21, 9, 0, 0);
    const logs = [
      {
        id: "ly",
        medicine_id: "daily-1",
        scheduled_time: "08:30",
        dose_date: "2026-12-20",
        status: "taken" as const,
        taken_at: new Date(2026, 11, 20, 8, 35, 0).toISOString(),
      },
    ];
    const state = care.getMedicineSlotStatuses(med, logs, now);
    assert.equal(state.allSlotsTaken, false);
    assert.equal(state.nextPendingSlot, "08:30");
    assert.equal(care.canRecordDose(med, logs, "08:30", "taken", now), true);
  });

  await test("Single daily dose marked taken disables duplicate Take Medicine", () => {
    const med = {
      id: "single-1",
      name: "Donepezil Demo",
      dosage: "5 mg",
      unit: "tablet",
      stock: 4,
      daily_usage: 1,
      refill_threshold: 6,
      warn_days: 5,
      times: ["20:30"],
    };
    const now = new Date(2026, 11, 21, 20, 45, 0);
    const logs = [
      {
        id: "lt",
        medicine_id: "single-1",
        scheduled_time: "20:30",
        dose_date: "2026-12-21",
        status: "taken" as const,
        taken_at: new Date(2026, 11, 21, 20, 32, 0).toISOString(),
      },
    ];
    const state = care.getMedicineSlotStatuses(med, logs, now);
    assert.equal(state.allSlotsTaken, true);
    assert.equal(state.nextPendingSlot, null);
    assert.equal(care.canRecordDose(med, logs, "20:30", "taken", now), false);
  });

  // -------------------------------------------------------------------------
  // 3. Missed-dose audit
  // -------------------------------------------------------------------------
  await test("Missed-dose audit flags past-due unlogged & missed slots, excludes future & taken", () => {
    const meds = [
      { id: "m1", name: "Morning Tab", dosage: "5 mg", unit: "tablet", stock: 10, daily_usage: 1, refill_threshold: 3, warn_days: 3, times: ["08:00"] },
      { id: "m2", name: "Evening Tab", dosage: "5 mg", unit: "tablet", stock: 10, daily_usage: 1, refill_threshold: 3, warn_days: 3, times: ["20:30"] },
      { id: "m3", name: "Taken Tab", dosage: "1 tab", unit: "tablet", stock: 10, daily_usage: 1, refill_threshold: 3, warn_days: 3, times: ["09:00"] },
    ];
    const now = new Date(2026, 11, 21, 12, 0, 0); // noon
    const logs = [
      { id: "l-taken", medicine_id: "m3", scheduled_time: "09:00", dose_date: "2026-12-21", status: "taken" as const, taken_at: new Date(2026, 11, 21, 9, 2, 0).toISOString() },
    ];
    const audit = care.getMissedDoseAudit(meds, logs, now);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].medicineId, "m1");
    assert.equal(audit[0].auditType, "unlogged_overdue");
  });

  // -------------------------------------------------------------------------
  // 4. Prescription defaults safety validation
  // -------------------------------------------------------------------------
  await test("New prescription rejects blank dosage, instructions or schedule times", () => {
    const err1 = care.validateNewMedicineInput({
      name: "Test Med",
      dosage: "",
      stock: 10,
      dailyUsage: 1,
      timesStr: "08:30",
    });
    assert.ok(err1.valid === false && err1.errors.dosage);

    const err2 = care.validateNewMedicineInput({
      name: "Test Med",
      dosage: "5 mg",
      stock: 10,
      dailyUsage: 1,
      timesStr: "invalid",
    });
    assert.ok(err2.valid === false && err2.errors.times);

    const ok = care.validateNewMedicineInput({
      name: "Test Med",
      dosage: "5 mg",
      stock: 10,
      dailyUsage: 1,
      timesStr: "08:30",
    });
    assert.equal(ok.valid, true);
    assert.deepEqual(ok.parsedTimes, ["08:30"]);
  });

  // -------------------------------------------------------------------------
  // 5. Timezone-aware appointments (no auto-complete!)
  // -------------------------------------------------------------------------
  await test("Past appointment is marked past_unconfirmed, never auto-completed", () => {
    const now = new Date(2026, 11, 21, 12, 0, 0);
    const pastApp = { id: "a1", title: "Old Checkup", kind: "doctor" as const, date: "2026-12-19", time: "10:00", location: "", notes: "" };
    assert.equal(care.getAppointmentTemporalStatus(pastApp, now), "past_unconfirmed");

    const completedApp = { ...pastApp, status: "completed" as const, completed_at: "2026-12-19T11:00:00Z" };
    assert.equal(care.getAppointmentTemporalStatus(completedApp, now), "completed");

    const todayFuture = { ...pastApp, date: "2026-12-21", time: "18:00" };
    assert.equal(care.getAppointmentTemporalStatus(todayFuture, now), "today");

    const futureApp = { ...pastApp, date: "2026-12-25", time: "09:00" };
    assert.equal(care.getAppointmentTemporalStatus(futureApp, now), "upcoming");
  });

  await test("Local date parser avoids UTC midnight shift bug", () => {
    const key = care.getLocalDateKey(new Date(2026, 11, 21, 0, 15, 0));
    assert.equal(key, "2026-12-21");
    const dt = care.parseLocalDateTime("2026-12-21", "08:30");
    assert.equal(dt?.getFullYear(), 2026);
    assert.equal(dt?.getMonth(), 11);
    assert.equal(dt?.getDate(), 21);
    assert.equal(dt?.getHours(), 8);
    assert.equal(dt?.getMinutes(), 30);
  });

  // -------------------------------------------------------------------------
  // 6. Truthful caregiver alert delivery status labels
  // -------------------------------------------------------------------------
  await test("Delivery labels never claim delivered without evidence", () => {
    const local = care.formatDeliveryStatusLabel("local_only", true, "en");
    const offline = care.formatDeliveryStatusLabel("queued_offline", false, "en");
    const demo = care.formatDeliveryStatusLabel("demo_simulated", true, "en");
    assert.ok(!local.toLowerCase().includes("delivered"));
    assert.ok(offline.toLowerCase().includes("offline") || offline.toLowerCase().includes("queued"));
    assert.ok(demo.toLowerCase().includes("demo"));
  });

  // -------------------------------------------------------------------------
  // 7. Route parsing & authorization (Memory Garden, direct Memory Match)
  // -------------------------------------------------------------------------
  await test("Route target parser handles parameterized games:card_match and garden tab", () => {
    assert.deepEqual(care.parseNavigationTarget("games:card_match"), { tab: "games", gameId: "card_match" });
    assert.deepEqual(care.parseNavigationTarget("garden"), { tab: "garden", gameId: null });
    assert.deepEqual(care.parseNavigationTarget("routine"), { tab: "routine", gameId: null });
    assert.equal(auth.isTabAuthorized("senior", "garden"), true);
    assert.equal(auth.isTabAuthorized("senior", "games:card_match"), true);
    assert.equal(auth.isTabAuthorized("caregiver", "garden"), true);
    assert.equal(auth.isTabAuthorized("caregiver", "games:card_match"), false);
  });

  // -------------------------------------------------------------------------
  // 8. Travel search: fallback clearly distinguished & no invented Gujarat state
  // -------------------------------------------------------------------------
  await test("DEFAULT_SELECTED_LOCATION is explicitly flagged as fallback, not live GPS or user choice", () => {
    assert.equal(mapSvc.DEFAULT_SELECTED_LOCATION.source, "fallback");
  });

  await test("parseNominatimPlace does not invent Gujarat when addr.state is missing", () => {
    const parsed = mapSvc.parseNominatimPlace({
      place_id: 1,
      name: "Testville",
      display_name: "Testville, India",
      lat: "23.0",
      lon: "72.5",
      address: { city: "Testville", country: "India" },
    });
    assert.equal(parsed.state, "");
  });

  await test("searchLocationsWithStatus reports error honestly when fetch rejects (never silent [])", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("Simulated offline network failure");
    };
    try {
      const res = await mapSvc.searchLocationsWithStatus("Ahmedabad");
      assert.equal(res.status, "error");
      assert.equal(res.results.length, 0);
      assert.ok(Boolean(res.errorMessage));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await test("searchLocationsWithStatus returns Ahmedabad results cleanly when API succeeds", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => [
          {
            place_id: 99,
            name: "Ahmedabad",
            display_name: "Ahmedabad, Gujarat, India",
            lat: "23.0225",
            lon: "72.5714",
            address: { city: "Ahmedabad", state: "Gujarat", country: "India" },
          },
        ],
      }) as Response;
    try {
      const res = await mapSvc.searchLocationsWithStatus("Ahmedabad");
      assert.equal(res.status, "ok");
      assert.equal(res.results[0].city, "Ahmedabad");
      assert.equal(res.results[0].source, "manual");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // -------------------------------------------------------------------------
  // 9. Dementia-friendly gentle feedback helper
  // -------------------------------------------------------------------------
  await test("Gentle feedback helper avoids punitive wording and medical claims", () => {
    for (const acc of [0, 30, 50, 80, 100]) {
      const fb = care.getGentleActivityFeedback(acc, "en");
      assert.ok(!/fail|wrong streak|diagnos|cure|treat|alzheimer/i.test(fb.message));
      const fbHi = care.getGentleActivityFeedback(acc, "hi");
      assert.ok(fbHi.message.length > 5);
    }
  });

  // -------------------------------------------------------------------------
  // 10. Live Time AI Query (Screenshot 2 regression test!)
  // -------------------------------------------------------------------------
  const voiceIntel = await import("./src/lib/voiceIntelligence");
  const voiceParser = await import("./src/lib/voiceParser");
  const storeMod = await import("./src/lib/memoryBondStore");
  const fs = await import("node:fs");
  const path = await import("node:path");

  await test("Voice AI answers Hindi 'अभी टाइम कितना हुआ है' with real live clock time", () => {
    const q = "मुझे पता नहीं है कि अभी टाइम कितना हुआ है और मुझे टाइम देखना नहीं आता क्या तुम बता सकते हो अभी टाइम कितना हुआ है";
    const ans = voiceIntel.evaluateDateTimeQuery(q, "hi");
    assert.ok(ans && ans.length > 8, `Expected live time answer, got: ${ans}`);
    assert.ok(!ans.includes("उपलब्ध नहीं"), `Must never say time unavailable: ${ans}`);
    assert.ok(ans.includes("बजकर"), `Expected Hindi time phrasing: ${ans}`);
  });

  await test("Voice AI answers city timezone query (London) with live clock time", () => {
    const ans = voiceIntel.evaluateDateTimeQuery("What time is it in London?", "en");
    assert.ok(ans && ans.includes("London") && ans.includes("Europe/London"), `Unexpected answer: ${ans}`);
  });

  // -------------------------------------------------------------------------
  // 11. Relative-time Smart Reminders (Screenshots 3 & 4 regression tests!)
  // -------------------------------------------------------------------------
  await test("'मुझे 1 मिनट बाद याद दिलाना खाना खाना' schedules +1 min one-shot, NOT 09:00 daily", () => {
    const base = new Date(2026, 11, 21, 22, 8, 0);
    const parsed = voiceParser.parseSmartReminderInput("मुझे 1 मिनट बाद याद दिलाना खाना खाना", base);
    assert.equal(parsed.offsetMinutes, 1);
    assert.equal(parsed.time, "22:09");
    assert.equal(parsed.date, "2026-12-21");
    assert.equal(parsed.repeat, "none");
    assert.equal(parsed.type, "meal");
    assert.ok(parsed.title.includes("खाना"), `Expected clean meal title, got: ${parsed.title}`);
  });

  await test("'हेलो मेरे से बात करो 10 मिनट' schedules +10 min one-shot, NOT 09:00 daily", () => {
    const base = new Date(2026, 11, 21, 22, 8, 0);
    const parsed = voiceParser.parseSmartReminderInput("हेलो मेरे से बात करो 10 मिनट", base);
    assert.equal(parsed.offsetMinutes, 10);
    assert.equal(parsed.time, "22:18");
    assert.equal(parsed.repeat, "none");
  });

  await test("'आधा घंटा बाद पानी पीना' schedules +30 min hydration reminder", () => {
    const base = new Date(2026, 11, 21, 10, 0, 0);
    const parsed = voiceParser.parseSmartReminderInput("आधा घंटा बाद पानी पीना", base);
    assert.equal(parsed.offsetMinutes, 30);
    assert.equal(parsed.time, "10:30");
    assert.equal(parsed.type, "hydration");
  });

  // -------------------------------------------------------------------------
  // 12. Multi-provider geocoding fallback for Indore (Screenshot 1 regression!)
  // -------------------------------------------------------------------------
  await test("searchLocationsWithStatus falls back to Open-Meteo when Nominatim fails on Indore", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes("nominatim.openstreetmap.org")) {
        throw new Error("Simulated Nominatim block");
      }
      if (s.includes("geocoding-api.open-meteo.com")) {
        return {
          ok: true,
          json: async () => ({
            results: [
              {
                id: 1269743,
                name: "Indore",
                admin1: "Madhya Pradesh",
                country: "India",
                country_code: "IN",
                latitude: 22.7196,
                longitude: 75.8577,
              },
            ],
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${s}`);
    };
    try {
      const res = await mapSvc.searchLocationsWithStatus("indore");
      assert.equal(res.status, "ok");
      assert.equal(res.source, "live_openmeteo");
      assert.equal(res.results[0].city, "Indore");
      assert.equal(res.results[0].state, "Madhya Pradesh");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await test("OFFLINE_CITY_REFERENCES includes Indore and all 8 NER capitals", () => {
    const cities = mapSvc.OFFLINE_CITY_REFERENCES.map((c) => c.city);
    for (const required of ["Indore", "Ahmedabad", "Guwahati", "Shillong", "Imphal", "Aizawl", "Kohima", "Agartala", "Gangtok", "Itanagar"]) {
      assert.ok(cities.includes(required), `Missing offline city reference: ${required}`);
    }
  });

  // -------------------------------------------------------------------------
  // 13. Family portrait assets (no broken neon 'hello' sign!) & Yoga access
  // -------------------------------------------------------------------------
  await test("Family contacts use real local portraits with zero neon hello URL", () => {
    const contacts = storeMod.DEMO_EMERGENCY_CONTACTS;
    for (const c of contacts) {
      assert.ok(!c.photo_url?.includes("photo-1543332164"), `Broken neon hello photo still referenced by ${c.name}`);
    }
    for (const fname of ["sunita.jpg", "rahul.jpg", "aarav.jpg", "dr_barua.jpg"]) {
      const fp = path.join(process.cwd(), "public", "images", "family", fname);
      assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 50_000, `Missing or tiny portrait file: ${fp}`);
    }
  });

  await test("Yoga tab authorized for both Senior and Caregiver with demo exercises", () => {
    assert.equal(auth.isTabAuthorized("senior", "yoga"), true);
    assert.equal(auth.isTabAuthorized("caregiver", "yoga"), true);
    assert.ok(storeMod.DEMO_YOGA_EXERCISES.length >= 4);
  });

  // -------------------------------------------------------------------------
  // 14. Medicine example photos & Learn & Practice Fitness Library assets
  // -------------------------------------------------------------------------
  const fitnessMod = await import("./src/lib/fitnessLibrary");

  await test("All 3 demo medicines reference existing large example blister photos (>50 KB)", () => {
    assert.ok(storeMod.DEMO_MEDICINES.length >= 3);
    for (const med of storeMod.DEMO_MEDICINES) {
      assert.ok(med.photo_url && med.photo_url.startsWith("/images/medicines/"), `Missing photo_url on ${med.name}`);
      const fp = path.join(process.cwd(), "public", med.photo_url.replace(/^\//, ""));
      assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 50_000, `Missing or tiny medicine photo: ${fp}`);
    }
  });

  await test("All 10 yoga/chair-squat/anulom/shoulder local guide photos exist (>50 KB) and zero broken paths exist in FITNESS_LIBRARY", () => {
    const required = [
      "/images/yoga/surya_step1.jpg",
      "/images/yoga/surya_step2.jpg",
      "/images/yoga/surya_step3.jpg",
      "/images/yoga/chair_squat_step1.jpg",
      "/images/yoga/chair_squat_step2.jpg",
      "/images/yoga/chair_squat_step3.jpg",
      "/images/yoga/anulom_vilom_step1.jpg",
      "/images/yoga/anulom_vilom_step2.jpg",
      "/images/yoga/shoulder_rolls_step1.jpg",
      "/images/yoga/shoulder_rolls_step2.jpg",
    ];
    for (const rel of required) {
      const fp = path.join(process.cwd(), "public", rel.replace(/^\//, ""));
      assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 50_000, `Missing yoga photo: ${fp}`);
    }
    for (const act of fitnessMod.FITNESS_LIBRARY) {
      if (act.previewImage) {
        const fp = path.join(process.cwd(), "public", act.previewImage.replace(/^\//, ""));
        assert.ok(fs.existsSync(fp), `Dangling previewImage in ${act.id}: ${fp}`);
      }
      for (const step of act.steps) {
        if (step.image) {
          const fp = path.join(process.cwd(), "public", step.image.replace(/^\//, ""));
          assert.ok(fs.existsSync(fp), `Dangling step image in ${act.id} step ${step.stepNumber}: ${fp}`);
        }
      }
    }
  });

  await test("FITNESS_CATEGORIES has all 8 required filter tabs and getWeeklyPracticeSummary returns 7 days", () => {
    const ids = fitnessMod.FITNESS_CATEGORIES.map((c) => c.id);
    for (const expected of ["all", "yoga", "gym", "breathing", "stretching", "meditation", "chair", "senior_friendly"]) {
      assert.ok(ids.includes(expected as any), `Missing category: ${expected}`);
    }
    const now = new Date(2026, 11, 21, 12, 0, 0);
    const todayKey = care.getLocalDateKey(now);
    const summary = fitnessMod.getWeeklyPracticeSummary(
      [
        {
          id: "h1",
          activityId: "yoga-1",
          activityName: "Gentle Surya Namaskar",
          minutes: 5,
          repsCompleted: 3,
          dateKey: todayKey,
          completedAt: now.toISOString(),
        },
      ],
      now,
    );
    assert.equal(summary.length, 7);
    assert.equal(summary[6].dateKey, todayKey);
    assert.equal(summary[6].count, 1);
    assert.equal(summary[6].minutes, 5);
  });

  // -------------------------------------------------------------------------
  // 15. Worldwide Multi-Provider Search (Villages, Hospitals, Stores, Global)
  // -------------------------------------------------------------------------
  await test("parsePhotonFeature parses village, hospital, store, and international landmark accurately", () => {
    const village = mapSvc.parsePhotonFeature({
      geometry: { coordinates: [72.39, 23.8] },
      properties: {
        osm_id: 101,
        osm_key: "place",
        osm_value: "village",
        name: "Brahmanwada",
        district: "Unjha",
        state: "Gujarat",
        country: "India",
      },
    });
    assert.ok(village && village.name === "Brahmanwada" && village.categoryLabel === "Village");
    assert.ok(village.displayName.includes("Unjha") && village.displayName.includes("Gujarat"));

    const hospital = mapSvc.parsePhotonFeature({
      geometry: { coordinates: [72.37, 23.6] },
      properties: {
        osm_id: 202,
        osm_key: "amenity",
        osm_value: "hospital",
        name: "Civil Hospital Mahesana",
        city: "Mahesana",
        state: "Gujarat",
        country: "India",
      },
    });
    assert.ok(hospital && hospital.categoryLabel === "Hospital");

    const store = mapSvc.parsePhotonFeature({
      geometry: { coordinates: [72.57, 23.02] },
      properties: {
        osm_id: 303,
        osm_key: "shop",
        osm_value: "supermarket",
        name: "DMart",
        street: "SG Highway",
        city: "Ahmedabad",
        state: "Gujarat",
        country: "India",
      },
    });
    assert.ok(store && store.categoryLabel === "Supermarket" && store.displayName.includes("SG Highway"));

    const eiffel = mapSvc.parsePhotonFeature({
      geometry: { coordinates: [2.2945, 48.8584] },
      properties: {
        osm_id: 404,
        osm_key: "tourism",
        osm_value: "attraction",
        name: "Eiffel Tower",
        city: "Paris",
        country: "France",
      },
    });
    assert.ok(eiffel && eiffel.name === "Eiffel Tower" && eiffel.country === "France");
  });

  await test("searchLocationsWithStatus returns worldwide village, store & foreign city via Photon without India lock", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes("photon.komoot.io")) {
        return {
          ok: true,
          json: async () => ({
            features: [
              {
                geometry: { coordinates: [139.6917, 35.6895] },
                properties: { osm_id: 1, osm_value: "city", name: "Tokyo", country: "Japan" },
              },
              {
                geometry: { coordinates: [-0.1276, 51.5072] },
                properties: { osm_id: 2, osm_value: "city", name: "London", country: "United Kingdom" },
              },
              {
                geometry: { coordinates: [72.39, 23.8] },
                properties: { osm_id: 3, osm_value: "village", name: "Kherva", state: "Gujarat", country: "India" },
              },
              {
                geometry: { coordinates: [72.37, 23.6] },
                properties: { osm_id: 4, osm_value: "hospital", name: "Apollo Hospital", city: "Ahmedabad", country: "India" },
              },
            ],
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${s}`);
    };
    try {
      const res = await mapSvc.searchLocationsWithStatus("Tokyo", { lat: 23.59, lng: 72.36 });
      assert.equal(res.status, "ok");
      assert.equal(res.source, "live_photon");
      assert.ok(res.results.some((r) => r.name === "Tokyo" && r.country === "Japan"));
      assert.ok(res.results.some((r) => r.name === "London" && r.country === "United Kingdom"));
      assert.ok(res.results.some((r) => r.name === "Kherva" && r.categoryLabel === "Village"));
      assert.ok(res.results.some((r) => r.name === "Apollo Hospital" && r.categoryLabel === "Hospital"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await test("searchLocationsWithStatus merges & deduplicates Photon + Nominatim when Photon returns <4 matches", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes("photon.komoot.io")) {
        return {
          ok: true,
          json: async () => ({
            features: [
              {
                geometry: { coordinates: [72.37, 23.6] },
                properties: { osm_id: 11, osm_value: "hospital", name: "Civil Hospital", city: "Mahesana", state: "Gujarat", country: "India" },
              },
            ],
          }),
        } as Response;
      }
      if (s.includes("nominatim.openstreetmap.org")) {
        assert.ok(!s.includes("countrycodes=in"), "Nominatim search must NOT lock to countrycodes=in");
        return {
          ok: true,
          json: async () => [
            {
              place_id: 999,
              name: "Civil Hospital",
              display_name: "Civil Hospital, Mahesana, Gujarat, India",
              lat: "23.60",
              lon: "72.37",
              type: "hospital",
              address: { city: "Mahesana", state: "Gujarat", country: "India" },
            },
            {
              place_id: 1000,
              name: "Civil Hospital",
              display_name: "Civil Hospital, London, United Kingdom",
              lat: "51.50",
              lon: "-0.12",
              type: "hospital",
              address: { city: "London", country: "United Kingdom" },
            },
          ],
        } as Response;
      }
      throw new Error(`Unexpected URL: ${s}`);
    };
    try {
      const res = await mapSvc.searchLocationsWithStatus("Civil Hospital");
      assert.equal(res.status, "ok");
      assert.equal(res.source, "live_merged");
      assert.equal(res.results.length, 2); // Duplicate Mahesana Civil Hospital removed!
      assert.ok(res.results.some((r) => r.country === "United Kingdom"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // -------------------------------------------------------------------------
  // 16. Rich Family Memory Helper (never just bare names!)
  // -------------------------------------------------------------------------
  await test("buildRichFamilyMemoryText generates warm relationship + daily memory for family members", () => {
    const rahul = care.buildRichFamilyMemoryText({ name: "Rahul Sharma", relationship: "Son" }, "hi");
    assert.ok(rahul.includes("Rahul") && rahul.includes("बेटे") && rahul.includes("5 बजे"));
    const aaravEn = care.buildRichFamilyMemoryText(
      {
        name: "Aarav Sharma",
        relationship: "Grandson",
        voice_memory: "यह आपके पोते आरव हैं। वे रविवार को मिलने आते हैं।",
      },
      "en",
    );
    assert.ok(!/[\u0900-\u097F]/.test(aaravEn), `English mode must not emit Devanagari: ${aaravEn}`);
    assert.ok(aaravEn.includes("grandson") && aaravEn.includes("Sundays"));
    const customEn = care.buildRichFamilyMemoryText({ name: "Meera", relationship: "Sister" }, "en");
    assert.ok(customEn.includes("Meera") && customEn.includes("Sister") && customEn.length > 35);
  });

  const vp = await import("./src/lib/voiceProvider");
  await test("voiceProvider ranks Natural/Neural/Google voices above robotic legacy voices & routes Indic script", () => {
    const neerja = { name: "Microsoft Neerja Online (Natural) - English (India)", lang: "en-IN", localService: false };
    const david = { name: "Microsoft David - English (United States)", lang: "en-US", localService: true };
    assert.ok(vp.scoreVoiceNaturalness(neerja, "en-IN") > vp.scoreVoiceNaturalness(david, "en-IN"));
    assert.equal(vp.detectChunkSpeechLocale("यह आपके पोते हैं", "en-IN"), "hi-IN");
    assert.equal(vp.detectChunkSpeechLocale("આ તમારા પૌત્ર છે", "en-IN"), "gu-IN");
  });

  // -------------------------------------------------------------------------
  // 17. Road & Travel Help: Village variants, OSRM steps, Nearby POIs, Weather, Saved/Recent
  // -------------------------------------------------------------------------
  const travelStore = await import("./src/lib/safety/travelStore");

  await test("buildSearchQueryVariants generates phonetic spelling variant for Nundasan -> Nandasan", () => {
    const variants = mapSvc.buildSearchQueryVariants("Nundasan");
    assert.ok(variants.includes("Nundasan") && variants.includes("Nandasan"), `Unexpected variants: ${variants}`);
  });

  await test("calculateRouteOSRM formats human-readable turn-by-turn directions from OSRM maneuvers", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          routes: [
            {
              distance: 4200,
              duration: 540,
              geometry: { coordinates: [[72.57, 23.02], [72.58, 23.03]] },
              legs: [
                {
                  steps: [
                    { maneuver: { type: "depart" }, name: "SG Highway", distance: 1200, duration: 150 },
                    { maneuver: { type: "turn", modifier: "left" }, name: "Ashram Road", distance: 2500, duration: 300 },
                    { maneuver: { type: "arrive" }, name: "Civil Hospital", distance: 500, duration: 90 },
                  ],
                },
              ],
            },
          ],
        }),
      }) as Response;
    try {
      const route = await mapSvc.calculateRouteOSRM(
        { lat: 23.02, lng: 72.57 },
        { lat: 23.03, lng: 72.58 },
        "Ahmedabad",
        "Civil Hospital"
      );
      assert.ok(route && route.distanceKm === 4.2 && route.steps.length === 3);
      assert.ok(route.steps[0].instruction.includes("Start along SG Highway"));
      assert.ok(route.steps[1].instruction.includes("Turn left onto Ashram Road"));
      assert.ok(route.steps[2].instruction.includes("Arrive at Civil Hospital"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await test("searchNearbyHelpServices falls back to Photon POIs and reports error honestly when all providers fail", async () => {
    const originalFetch = globalThis.fetch;
    const ahmedabad = {
      name: "Ahmedabad",
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      latitude: 23.0225,
      longitude: 72.5714,
      displayName: "Ahmedabad, Gujarat, India",
      source: "manual" as const,
    };

    // Case A: Nominatim fails, Photon succeeds
    globalThis.fetch = async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes("nominatim.openstreetmap.org")) {
        return { ok: false, status: 403 } as Response;
      }
      if (s.includes("photon.komoot.io")) {
        return {
          ok: true,
          json: async () => ({
            features: [
              {
                geometry: { coordinates: [72.58, 23.03] },
                properties: { osm_id: 77, osm_value: "hospital", name: "VS General Hospital", city: "Ahmedabad", state: "Gujarat", country: "India" },
              },
            ],
          }),
        } as Response;
      }
      throw new Error(`Unexpected URL: ${s}`);
    };
    try {
      const okRes = await mapSvc.searchNearbyHelpServices(ahmedabad, "hospital");
      assert.equal(okRes.status, "ok");
      assert.ok(okRes.results.some((r) => r.name === "VS General Hospital"));

      // Case B: All providers fail on pharmacy -> status: "error"
      globalThis.fetch = async () => {
        throw new Error("Simulated network failure");
      };
      const errRes = await mapSvc.searchNearbyHelpServices(ahmedabad, "pharmacy");
      assert.equal(errRes.status, "error");
      assert.equal(errRes.results.length, 0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await test("fetchLiveWeatherOpenMeteo returns null cleanly on HTTP error (never hangs)", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 503 }) as Response;
    try {
      const wx = await mapSvc.fetchLiveWeatherOpenMeteo(23.02, 72.57);
      assert.equal(wx, null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  await test("OpenStreetMap fallback URLs & isolated Saved/Recent storage work cleanly", () => {
    const dirUrl = travelStore.buildOpenStreetMapDirectionsUrl(
      { lat: 23.03, lng: 72.58 },
      { lat: 23.02, lng: 72.57 }
    );
    assert.ok(dirUrl.includes("openstreetmap.org/directions") && dirUrl.includes("23.02000") && dirUrl.includes("23.03000"));

    const hadWindow = "window" in globalThis;
    if (!hadWindow) (globalThis as any).window = globalThis;
    try {
      const saved = travelStore.persistSavedPlace({
        id: "test-home-1",
        type: "home",
        label: "Home",
        customName: "Test Home",
        lat: 23.02,
        lng: 72.57,
        address: "Test Address",
        savedAt: "2026-12-22",
      });
      assert.ok(saved.some((p) => p.id === "test-home-1"));

      const recents = travelStore.addRecentDestination({
        name: "Nundasan",
        address: "Nundasan, Mahesana, Gujarat",
        lat: 23.43,
        lng: 72.42,
      });
      assert.ok(recents.some((r) => r.name === "Nundasan"));
    } finally {
      if (!hadWindow) delete (globalThis as any).window;
    }
  });

  await test("getSavedGameLevel syncs Home Gentle Lvl with CognitiveGamesHub mb_game_level_card_match", () => {
    const hadWindow = "window" in globalThis;
    if (!hadWindow) (globalThis as any).window = globalThis;
    try {
      localStorage.setItem("mb_game_level_card_match", "2");
      assert.equal(care.getSavedGameLevel("card_match", [{ game_type: "card_match", level: 1 }]), 2);
      localStorage.removeItem("mb_game_level_card_match");
      assert.equal(care.getSavedGameLevel("card_match", [{ game_type: "card_match", level: 1 }]), 1);
    } finally {
      if (!hadWindow) delete (globalThis as any).window;
    }
  });

  // -------------------------------------------------------------------------
  // 18. Distinct Notification Songs (Medicine vs Yoga) & Preset Persistence
  // -------------------------------------------------------------------------
  const notifSvc = await import("./src/lib/notificationService");
  await test("notificationService resolves distinct custom songs for Medicine (temple_bell) vs Yoga (morning_flute)", () => {
    assert.equal(notifSvc.resolveNotificationMelody("medicine", "auto"), "temple_bell");
    assert.equal(notifSvc.resolveNotificationMelody("yoga", "auto"), "morning_flute");
    assert.equal(notifSvc.resolveNotificationMelody("urgent", "auto"), "urgent_pulse");
    assert.equal(notifSvc.resolveNotificationMelody("medicine", "morning_flute"), "morning_flute");
  });

  // -------------------------------------------------------------------------
  // 19. Resilient Caregiver Auth (Local Account Store + Old Password Login)
  // -------------------------------------------------------------------------
  await test("Local caregiver account registers, logs in with saved password, rejects wrong password, and resets cleanly", async () => {
    const hadWindow = "window" in globalThis;
    if (!hadWindow) (globalThis as any).window = globalThis;
    try {
      localStorage.removeItem("mb_local_caregiver_accounts_v1");
      const reg = await auth.registerLocalCaregiverAccount({
        email: "SaiyadAtik666@gmail.com",
        password: "OldPassword123",
        fullName: "Atik Saiyad",
        cloudSynced: false,
      });
      assert.equal(reg.email, "saiyadatik666@gmail.com");
      assert.equal(auth.hasLocalCaregiverAccount("saiyadatik666@gmail.com"), true);

      const okRes = await auth.authenticateLocalCaregiverAccount("saiyadatik666@gmail.com", "OldPassword123");
      assert.equal(okRes.ok, true);
      if (okRes.ok) {
        assert.equal(okRes.account.fullName, "Atik Saiyad");
      }

      const badRes = await auth.authenticateLocalCaregiverAccount("saiyadatik666@gmail.com", "WrongPass");
      assert.equal(badRes.ok, false);
      if (!badRes.ok) {
        assert.equal(badRes.reason, "wrong_password");
      }

      const missingRes = await auth.authenticateLocalCaregiverAccount("unknown@example.com", "OldPassword123");
      assert.equal(missingRes.ok, false);
      if (!missingRes.ok) {
        assert.equal(missingRes.reason, "not_found");
      }

      const updated = await auth.updateLocalCaregiverPassword("saiyadatik666@gmail.com", "NewPassword456");
      assert.equal(updated, true);

      const newOk = await auth.authenticateLocalCaregiverAccount("saiyadatik666@gmail.com", "NewPassword456");
      assert.equal(newOk.ok, true);
    } finally {
      if (!hadWindow) delete (globalThis as any).window;
    }
  });

  await test("isConnectionOrConfigError detects network/fetch/missing-env errors accurately", () => {
    assert.equal(auth.isConnectionOrConfigError(new TypeError("Failed to fetch")), true);
    assert.equal(auth.isConnectionOrConfigError(new Error("Missing Supabase environment variable(s): SUPABASE_URL")), true);
    assert.equal(auth.isConnectionOrConfigError(new Error("Invalid login credentials")), false);
  });

  // -------------------------------------------------------------------------
  // 20. Fresh vs Demo Account Isolation & Shared Pairing Sync Bridge
  // -------------------------------------------------------------------------
  const pairingSync = await import("./src/lib/pairingSync");

  await test("isDemoUserId isolates demo accounts from fresh registered caregiver/senior accounts", () => {
    assert.equal(storeMod.isDemoUserId("cg_demo_priya"), true);
    assert.equal(storeMod.isDemoUserId("senior_demo"), true);
    assert.equal(storeMod.isDemoUserId("guest"), true);
    assert.equal(storeMod.isDemoUserId("cg_local_9k2m1a"), false);
    assert.equal(storeMod.isDemoUserId("senior_linked_1700000000"), false);
  });

  await test("Shared pairing channel syncs medicines, hydration, and recorded voice wishes between Caregiver and Senior", () => {
    const hadWindow = "window" in globalThis;
    if (!hadWindow) (globalThis as any).window = globalThis;
    try {
      const code = "mb-cg-998877";
      pairingSync.writePairingChannel(code, {
        caregiverName: "Atik Saiyad",
        medicines: [
          {
            id: "med-real-1",
            name: "Metformin 500mg",
            dosage: "500 mg",
            times: ["08:00", "20:00"],
            daily_usage: 2,
            stock: 20,
            refill_threshold: 5,
            instructions: "After meals",
          },
        ],
        hydrationGlasses: 2,
        hydrationTarget: 8,
        voicePostcards: [
          {
            id: "vp-real-1",
            from_name: "Atik",
            relationship: "Son",
            message_text: "Papa, take your 8 PM tablet after dinner.",
            audio_data_url: "data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibQ==",
            created_at: "2026-12-22T10:00:00.000Z",
            listened: false,
          },
        ],
      });

      const read = pairingSync.readPairingChannel("MB-CG-998877");
      assert.ok(read);
      assert.equal(read.caregiverName, "Atik Saiyad");
      assert.equal((read.medicines as any[]).length, 1);
      assert.deepEqual((read.medicines as any[])[0].times, ["08:00", "20:00"]);
      assert.equal(read.hydrationGlasses, 2);
      assert.equal(read.hydrationTarget, 8);
      assert.ok((read.voicePostcards as any[])[0].audio_data_url.startsWith("data:audio/webm"));
    } finally {
      if (!hadWindow) delete (globalThis as any).window;
    }
  });

  const connSvc = await import("./src/lib/caregiverConnectionService");

  await test("QR MBP1 token & generated caregiver ucode extract and validate cleanly", () => {
    const generated = auth.generateCaregiverCodeFromId("cg_local_test_user");
    assert.ok(generated.startsWith("MB-CG-"), `Expected MB-CG- prefix, got ${generated}`);
    assert.equal(connSvc.validateCaregiverCodeFormat(generated), true);
    assert.equal(connSvc.validateCaregiverCodeFormat("MB-1A2B3C"), true);

    const payload = {
      cid: generated,
      name: "Atik Caregiver",
      rel: "Son",
      exp: Date.now() + 600_000,
    };
    const token = `MBP1.${btoa(JSON.stringify(payload))}`;
    const extracted = connSvc.extractAndNormalizeCaregiverCode(token);
    assert.equal(extracted.code, generated);
    assert.equal(extracted.caregiverName, "Atik Caregiver");
  });

  await test("Caregiver IA routes authorized and per-senior scoped summary isolates Biren Gogoi from Meena/Ramesh", () => {
    for (const tab of ["caregiver", "seniors", "tasks", "alerts", "analytics"]) {
      assert.equal(auth.isTabAuthorized("caregiver", tab), true, `Expected caregiver authorized for ${tab}`);
    }
    assert.equal(auth.isTabAuthorized("caregiver", "games"), false);

    const sorted = care.sortSeniorsByUrgency(storeMod.DEMO_ASSIGNED_SENIORS);
    assert.equal(sorted[0]?.status, "urgent");

    const biren = storeMod.DEMO_ASSIGNED_SENIORS.find((s) => s.id === "senior-biren");
    assert.ok(biren);
    const scoped = care.getSeniorScopedSummary(
      biren,
      {
        medicinesTotal: 3,
        medicinesTakenToday: 2,
        hydrationGlasses: 5,
        hydrationTarget: 8,
        routinesDone: 4,
        routinesTotal: 5,
        cognitiveScore: 82,
        sessionsCount: 3,
      },
      false
    );
    assert.equal(scoped.medicineTaken, 1);
    assert.equal(scoped.medicineTotal, 2);
    assert.equal(scoped.hydrationGlasses, 3);
    assert.equal(scoped.hydrationTarget, 6);
    assert.equal(scoped.cognitiveScore, 54);
    assert.ok(!/ramesh/i.test(scoped.summaryNote));
  });

  await test("DEMO_ALERTS/REMINDERS/APPOINTMENTS carry senior_id & filterBySenior isolates each senior", () => {
    for (const a of storeMod.DEMO_ALERTS) {
      assert.ok(a.senior_id && a.senior_name, `Alert ${a.id} must specify senior_id and senior_name`);
    }
    const birenAlerts = care.filterBySenior(storeMod.DEMO_ALERTS, "senior-biren", { isPrimarySenior: false });
    assert.ok(birenAlerts.length >= 1);
    assert.ok(birenAlerts.every((a) => a.senior_id === "senior-biren"));

    const barmanTasks = care.filterBySenior(storeMod.DEMO_REMINDERS, "senior-barman", { isPrimarySenior: false });
    assert.ok(barmanTasks.length >= 1);
    assert.ok(barmanTasks.every((t) => t.senior_id === "senior-barman"));

    const meenaApps = care.filterBySenior(storeMod.DEMO_APPOINTMENTS, "senior-meena", { isPrimarySenior: true });
    assert.ok(meenaApps.length >= 1);
    assert.ok(meenaApps.every((ap) => !ap.senior_id || ap.senior_id === "senior-meena"));
  });

  await test("computeAllSeniorsWorkload aggregates real totals across all assigned seniors", () => {
    const totals = care.computeAllSeniorsWorkload(storeMod.DEMO_ASSIGNED_SENIORS);
    assert.equal(totals.totalSeniors, 5);
    assert.equal(totals.medicineTaken, 2 + 1 + 0 + 2 + 1);
    assert.equal(totals.medicineTotal, 3 + 2 + 2 + 2 + 1);
    assert.equal(totals.hydrationGlasses, 5 + 3 + 2 + 5 + 4);
    assert.equal(totals.hydrationTarget, 8 + 6 + 6 + 6 + 6);
    assert.ok(totals.avgCognitiveScore > 0 && totals.avgCognitiveScore <= 100);
  });

  await test("validateCustomDateRange and computeFilteredTrendPoints handle custom ranges honestly", () => {
    assert.equal(care.validateCustomDateRange("", "2026-12-20").valid, false);
    assert.equal(care.validateCustomDateRange("2026-12-22", "2026-12-20").valid, false);
    assert.equal(care.validateCustomDateRange("2026-12-10", "2026-12-20").valid, true);

    const sessions = [
      { created_at: "2026-12-12T10:00:00Z", score: 4, total: 5, game_type: "memory" },
      { created_at: "2026-12-15T10:00:00Z", score: 5, total: 5, game_type: "attention" },
      { created_at: "2026-12-21T10:00:00Z", score: 2, total: 5, game_type: "memory" },
    ];
    const customBuckets = care.computeFilteredTrendPoints(
      sessions,
      "custom",
      "2026-12-10",
      "2026-12-18",
      new Date("2026-12-23T12:00:00Z")
    );
    assert.equal(customBuckets.length, 2);
    assert.equal(customBuckets[0]?.overall, 80);
    assert.equal(customBuckets[1]?.overall, 100);

    const emptyBuckets = care.computeFilteredTrendPoints(
      sessions,
      "custom",
      "2026-01-01",
      "2026-01-05",
      new Date("2026-12-23T12:00:00Z")
    );
    assert.equal(emptyBuckets.length, 0);
  });

  await test("QA static checks: confirmPassword i18n, game count 12, caregiver alert separation, mobile overlay guard", async () => {
    const fs = await import("node:fs");
    const i18nSrc = fs.readFileSync("src/lib/i18n.tsx", "utf8");
    assert.ok(i18nSrc.includes('confirmPassword: "Confirm Password"'));
    assert.ok(i18nSrc.includes('confirmPassword: "पासवर्ड की पुष्टि करें"'));
    assert.ok(i18nSrc.includes('confirmPassword: "પાસવર્ડની પુષ્ટિ કરો"'));

    const gamesSrc = fs.readFileSync("src/components/memory-bond/games/CognitiveGamesHub.tsx", "utf8");
    assert.ok(!gamesSrc.includes("All 10 Games"), "Stale 'All 10 Games' string found");
    assert.ok(gamesSrc.includes("All 12 Games"));

    const bannerSrc = fs.readFileSync("src/components/memory-bond/MedicineAlertBanner.tsx", "utf8");
    assert.ok(bannerSrc.includes("isCaregiver && activeAlert"), "Caregiver must never receive senior intake popup");

    const appSrc = fs.readFileSync("src/components/memory-bond/MemoryBondApp.tsx", "utf8");
    assert.ok(appSrc.includes('hideOnMobile={currentRole === "caregiver"}'));
  });

  await test("Cloud sync isolation: unique Member IDs, empty real profiles, no fake SOS coords, migration SQL present", async () => {
    const syncSvc = await import("./src/lib/supabaseSyncService");
    const fs = await import("node:fs");

    const idA = syncSvc.generateUniqueMemberId("user-uuid-alpha", "senior");
    const idB = syncSvc.generateUniqueMemberId("user-uuid-beta", "senior");
    assert.notEqual(idA, idB, "Different users must receive distinct Member IDs");
    assert.ok(idA.startsWith("MB-SNR-"));
    assert.ok(!idA.includes("MEENA"));

    const cgId = syncSvc.generateUniqueMemberId("cg-uuid-1", "caregiver");
    assert.ok(cgId.startsWith("MB-CG-"));

    const emptySenior = syncSvc.createIsolatedEmptyProfileFields({
      userId: "user-uuid-alpha",
      role: "senior",
      fullName: "Test Senior",
    });
    assert.equal(emptySenior.phone, "");
    assert.equal(emptySenior.home_address, "");
    assert.equal(emptySenior.location_sharing_enabled, false);
    assert.notEqual(emptySenior.member_id, "MB-SENIOR-MEENA-72");

    const storeSrc = fs.readFileSync("src/lib/memoryBondStore.ts", "utf8");
    assert.ok(!storeSrc.includes("params?.latitude ?? 26.1822"), "Must not fabricate Guwahati SOS latitude");
    assert.ok(!storeSrc.includes("params?.longitude ?? 91.7617"), "Must not fabricate Guwahati SOS longitude");
    assert.ok(storeSrc.includes("demo: demoAccount"), "SOS demo flag must reflect actual account type");

    const migSql = fs.readFileSync("drizzle/migrations/0002_realtime_pairing_and_isolation.sql", "utf8");
    assert.ok(migSql.includes("CREATE TABLE IF NOT EXISTS public.pairing_codes"));
    assert.ok(migSql.includes("redeem_pairing_code"));
    assert.ok(migSql.includes("CREATE TABLE IF NOT EXISTS public.location_shares"));
    assert.ok(migSql.includes("CREATE TABLE IF NOT EXISTS public.push_subscriptions"));
    assert.ok(migSql.includes("supabase_realtime"));

    const swSrc = fs.readFileSync("public/sw.js", "utf8");
    assert.ok(swSrc.includes('addEventListener("push"'));
    assert.ok(swSrc.includes('addEventListener("notificationclick"'));

    const pushSrc = fs.readFileSync("src/lib/webPushService.ts", "utf8");
    assert.ok(pushSrc.includes("VITE_VAPID_PUBLIC_KEY"));
    assert.ok(!/PRIVATE_KEY/i.test(pushSrc), "Client code must never reference private VAPID key");

    const connSrc = fs.readFileSync("src/lib/caregiverConnectionService.ts", "utf8");
    assert.ok(connSrc.includes("redeem_pairing_code"));
    assert.ok(!connSrc.includes("cesScore: 78"), "Must not fabricate CES 78 on newly linked senior");
    assert.ok(!connSrc.includes("medicineTaken: 2,"), "Must not fabricate 2/2 meds on newly linked senior");
  });

  console.log(`\nResult: ${passed} PASSED, ${failed} FAILED\n`);
  if (failed > 0) process.exit(1);
}

run();
