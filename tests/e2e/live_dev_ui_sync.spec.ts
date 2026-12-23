import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

/**
 * LIVE 3-SESSION PLAYWRIGHT UI E2E TEST (isolated dev backend jniikajltcvvgajeofxl ONLY).
 * Skips gracefully when DEV_SUPABASE_* env vars are not provided so standard offline runs stay green.
 */
const DEV_URL = process.env["DEV_SUPABASE_URL"] || "";
const DEV_ANON = process.env["DEV_SUPABASE_ANON_KEY"] || "";
const DEV_SERVICE = process.env["DEV_SUPABASE_SERVICE_ROLE_KEY"] || "";
const hasDevCreds = Boolean(DEV_URL && DEV_ANON && DEV_SERVICE && DEV_URL.includes("jniikajltcvvgajeofxl"));

test.describe("Live Isolated Dev — 3 Independent Authenticated Browser Sessions", () => {
  test.skip(!hasDevCreds, "Requires DEV_SUPABASE_URL/ANON/SERVICE env vars pointing to jniikajltcvvgajeofxl");

  test("Caregiver, Senior 1, and Senior 2 sign in via real UI, persist distinct UUIDs, pair, sync medicine, and isolate Senior 2", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const admin = createClient(DEV_URL, DEV_SERVICE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const password = `MbUiTest!${Math.random().toString(36).slice(2, 10)}`;
    const emails = {
      cg: `ui-cg-${stamp}@example.invalid`,
      s1: `ui-s1-${stamp}@example.invalid`,
      s2: `ui-s2-${stamp}@example.invalid`,
    };
    const createdIds: string[] = [];

    const cgCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const s1Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const s2Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });

    try {
      const makeUser = async (email: string, role: "caregiver" | "senior", fullName: string) => {
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { role, full_name: fullName },
        });
        if (error || !data?.user?.id) throw new Error(`Admin createUser failed: ${error?.message}`);
        createdIds.push(data.user.id);
        await admin.from("profiles").insert({ id: data.user.id, full_name: fullName, role, onboarded: true });
        return data.user.id;
      };

      const cgId = await makeUser(emails.cg, "caregiver", "UI Caregiver");
      const s1Id = await makeUser(emails.s1, "senior", "UI Senior One");
      const s2Id = await makeUser(emails.s2, "senior", "UI Senior Two");

      // 1. Caregiver signs in via real Caregiver UI
      const cgPage = await cgCtx.newPage();
      await cgPage.goto("/", { waitUntil: "domcontentloaded" });
      await cgPage.getByRole("button", { name: /Continue/i }).click();
      await cgPage.getByRole("button", { name: /Caregiver/i }).first().click();
      await cgPage.locator('input[type="email"]').fill(emails.cg);
      await cgPage.locator('input[type="password"]').fill(password);
      await cgPage.getByRole("button", { name: /Sign In to Caregiver Portal/i }).click();
      await expect(cgPage.getByRole("heading", { name: /Care overview/i })).toBeVisible({ timeout: 20_000 });
      const cgSession = await cgPage.evaluate(() => JSON.parse(localStorage.getItem("mb_active_session") || "{}"));
      expect(cgSession.userId).toBe(cgId);

      const finishOnboardingIfShown = async (page: typeof s1Page) => {
        for (let i = 0; i < 4; i++) {
          const setupHeading = page.getByText(/Memory Bond Setup/i).first();
          if (await setupHeading.isVisible().catch(() => false)) {
            await page.getByRole("button", { name: /Continue|Finish|Get Started|Enter Memory Bond|Start/i }).last().click();
            await page.waitForTimeout(400);
          } else {
            break;
          }
        }
      };

      // 2. Senior 1 signs in via real Senior UI
      const s1Page = await s1Ctx.newPage();
      await s1Page.goto("/", { waitUntil: "domcontentloaded" });
      await s1Page.getByRole("button", { name: /Continue/i }).click();
      await s1Page.getByRole("button", { name: /Senior/i }).first().click();
      const s1Skip = s1Page.getByRole("button", { name: /Continue|Skip/i }).first();
      if (await s1Skip.isVisible().catch(() => false)) await s1Skip.click();
      await s1Page.locator('input[name="seniorEmail"]').fill(emails.s1);
      await s1Page.locator('input[name="seniorPassword"]').fill(password);
      await s1Page.locator('form button[type="submit"]').click();
      await expect
        .poll(
          async () => {
            const raw = await s1Page.evaluate(() => localStorage.getItem("mb_active_session"));
            return raw ? JSON.parse(raw).userId : null;
          },
          { timeout: 20_000 }
        )
        .toBe(s1Id);
      await finishOnboardingIfShown(s1Page);

      // 3. Senior 2 signs in via real Senior UI
      const s2Page = await s2Ctx.newPage();
      await s2Page.goto("/", { waitUntil: "domcontentloaded" });
      await s2Page.getByRole("button", { name: /Continue/i }).click();
      await s2Page.getByRole("button", { name: /Senior/i }).first().click();
      const s2Skip = s2Page.getByRole("button", { name: /Continue|Skip/i }).first();
      if (await s2Skip.isVisible().catch(() => false)) await s2Skip.click();
      await s2Page.locator('input[name="seniorEmail"]').fill(emails.s2);
      await s2Page.locator('input[name="seniorPassword"]').fill(password);
      await s2Page.locator('form button[type="submit"]').click();
      await expect
        .poll(
          async () => {
            const raw = await s2Page.evaluate(() => localStorage.getItem("mb_active_session"));
            return raw ? JSON.parse(raw).userId : null;
          },
          { timeout: 20_000 }
        )
        .toBe(s2Id);
      await finishOnboardingIfShown(s2Page);

      // 4. Seed verified caregiver link + Senior 1 medicine, verify UI hydration on Senior 1 and isolation on Senior 2
      const uniqueMedName = `LiveSyncMed-${stamp}`;
      await admin.from("caregiver_links").insert({ caregiver_id: cgId, senior_id: s1Id, status: "accepted" });
      await admin.from("medicines").insert({
        user_id: s1Id,
        name: uniqueMedName,
        dosage: "5mg",
        stock: 12,
        times: ["09:00"],
      });

      // Senior 1 opens Medicines view -> must see LiveSyncMed!
      await s1Page.goto("/?tab=medicines", { waitUntil: "domcontentloaded" });
      await expect(s1Page.getByText(uniqueMedName)).toBeVisible({ timeout: 20_000 });

      // Senior 2 opens Medicines view -> must NOT see Senior 1's LiveSyncMed!
      await s2Page.goto("/?tab=medicines", { waitUntil: "domcontentloaded" });
      await expect(s2Page.getByText(uniqueMedName)).toHaveCount(0);
    } finally {
      await cgCtx.close();
      await s1Ctx.close();
      await s2Ctx.close();
      for (const uid of createdIds) {
        await admin.from("profiles").delete().eq("id", uid);
        await admin.from("caregiver_links").delete().or(`senior_id.eq.${uid},caregiver_id.eq.${uid}`);
        await admin.from("medicines").delete().eq("user_id", uid);
        await admin.auth.admin.deleteUser(uid).catch(() => {});
      }
    }
  });
});
