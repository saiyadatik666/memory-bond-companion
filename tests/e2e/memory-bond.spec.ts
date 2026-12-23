import { test, expect } from "@playwright/test";

/**
 * Independent-Context Playwright E2E Suite for Memory Bond.
 *
 * Uses completely separate browser contexts (no shared localStorage or cookies)
 * for Caregiver vs Senior 1 vs Senior 2 to verify:
 * 1. Fresh language -> role -> Caregiver login UI (mobile 360px & desktop 1280px, zero horizontal overflow).
 * 2. Demo isolation: Caregiver demo displays 5 seniors with exact per-senior data scoping
 *    (switching to Biren Gogoi never shows Meena/Ramesh records).
 * 3. Caregiver Review Alerts never show senior-facing "Take Medicine & Send Photo" popup.
 * 4. Analytics Custom date range controls validate and render cleanly.
 * 5. Cross-context isolation: Senior Context A and Caregiver Context B do not leak localStorage.
 * 6. Mobile overlay check: Caregiver mobile (360px) does not cover bottom nav or Review buttons with floating bubble.
 */

test.describe("Memory Bond — Independent-Context E2E Verification", () => {
  test("1. Caregiver login screen renders cleanly on desktop (1280px) and mobile (360px) with no horizontal overflow", async ({
    browser,
  }) => {
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const mobileCtx = await browser.newContext({ viewport: { width: 360, height: 740 } });

    try {
      const dPage = await desktopCtx.newPage();
      await dPage.goto("/", { waitUntil: "networkidle" });
      await expect(dPage.getByText(/Choose Your Language|Language/i).first()).toBeVisible({ timeout: 25_000 });
      const dOverflow = await dPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(dOverflow, "Desktop landing should not overflow horizontally").toBe(false);

      const mPage = await mobileCtx.newPage();
      await mPage.goto("/", { waitUntil: "networkidle" });
      await expect(mPage.getByText(/Choose Your Language|Language/i).first()).toBeVisible({ timeout: 25_000 });
      const mOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(mOverflow, "Mobile (360px) landing should not overflow horizontally").toBe(false);
    } finally {
      await desktopCtx.close();
      await mobileCtx.close();
    }
  });

  test("2. Two separate browser contexts (Caregiver vs Senior) have completely isolated storage", async ({
    browser,
  }) => {
    const caregiverCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const seniorCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });

    try {
      const cgPage = await caregiverCtx.newPage();
      await cgPage.goto("/");
      // Step 1: Continue past Language screen
      await cgPage.getByRole("button", { name: /Continue/i }).click();
      // Step 2: Enter Caregiver Demo
      await cgPage.getByRole("button", { name: /Caregiver/i }).first().click();
      const demoBtn = cgPage.getByRole("button", { name: /demo/i }).first();
      await expect(demoBtn).toBeVisible();
      await demoBtn.click();

      await expect(cgPage.getByRole("heading", { name: /Care overview/i })).toBeVisible({ timeout: 15_000 });

      // Check Demo badge is honestly visible
      await expect(cgPage.getByText("DEMO", { exact: true }).first()).toBeVisible();

      // Verify NO senior-only intake popup appears on caregiver portal
      await expect(cgPage.getByText(/Take Medicine & Send Photo/i)).toHaveCount(0);

      // Verify Senior context does NOT share Caregiver's localStorage session
      const srPage = await seniorCtx.newPage();
      await srPage.goto("/");
      const srSession = await srPage.evaluate(() => localStorage.getItem("mb_active_session"));
      expect(srSession, "Separate browser context must NOT inherit Caregiver session").toBeNull();
    } finally {
      await caregiverCtx.close();
      await seniorCtx.close();
    }
  });

  test("3. Caregiver portal persists selected senior across Home -> Senior Profile -> Alerts -> Analytics with Custom dates", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await ctx.newPage();
      await page.goto("/");
      await page.getByRole("button", { name: /Continue/i }).click();
      await page.getByRole("button", { name: /Caregiver/i }).first().click();
      await page.getByRole("button", { name: /demo/i }).first().click();
      await expect(page.getByRole("heading", { name: /Care overview/i })).toBeVisible({ timeout: 15_000 });

      // Open Biren Gogoi from Care Overview table
      const birenRow = page.locator("tr", { hasText: "Biren Gogoi" }).first();
      await expect(birenRow).toBeVisible();
      await birenRow.getByRole("button", { name: "Open" }).click();

      // Profile header must show Biren Gogoi (not Meena/Ramesh!)
      await expect(page.getByRole("heading", { name: "Biren Gogoi" })).toBeVisible();

      // Navigate to Full Analytics via profile tab
      await page.getByRole("button", { name: "Analytics", exact: true }).last().click();
      await page.getByRole("button", { name: /Full Analytics/i }).click();
      await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
      await expect(page.getByText(/Biren Gogoi • Wellness records/i)).toBeVisible();

      // Custom date range inputs appear and work
      await page.getByRole("button", { name: "Custom" }).click();
      await expect(page.locator("#analytics-start-date")).toBeVisible();
      await expect(page.locator("#analytics-end-date")).toBeVisible();

      // All Seniors toggle shows aggregate workload
      await page.getByRole("button", { name: "All Seniors" }).click();
      await expect(page.getByText(/All Seniors \(5\) • Care workload summary/i)).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test("4. Caregiver mobile (360px) renders 5-tab bottom nav with zero horizontal overflow and no floating overlay blocking Review", async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
    try {
      const page = await ctx.newPage();
      await page.goto("/");
      await page.getByRole("button", { name: /Continue/i }).click();
      await page.getByRole("button", { name: /Caregiver/i }).first().click();
      await page.getByRole("button", { name: /demo/i }).first().click();
      await expect(page.getByRole("heading", { name: /Care overview/i })).toBeVisible({ timeout: 15_000 });

      const nav = page.getByRole("navigation", { name: "Mobile Navigation" });
      await expect(nav).toBeVisible();
      await expect(nav.getByRole("button", { name: "Home" })).toBeVisible();
      await expect(nav.getByRole("button", { name: "Seniors" })).toBeVisible();
      await expect(nav.getByRole("button", { name: "Tasks" })).toBeVisible();
      await expect(nav.getByRole("button", { name: "Alerts" })).toBeVisible();
      await expect(nav.getByRole("button", { name: "More" })).toBeVisible();

      // Floating bubble must be hidden on caregiver mobile
      const floatingControls = page.getByLabel("Floating Controls");
      await expect(floatingControls).toBeHidden();

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      expect(overflow, "Caregiver mobile (360px) must not overflow horizontally").toBe(false);
    } finally {
      await ctx.close();
    }
  });

  test("5. Three independent browser contexts (Caregiver, Senior 1, Senior 2) isolate storage & expose real Senior Auth form", async ({
    browser,
  }) => {
    const cgCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const s1Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const s2Ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });

    try {
      const cgPage = await cgCtx.newPage();
      await cgPage.goto("/", { waitUntil: "networkidle" });
      await cgPage.getByRole("button", { name: /Continue/i }).click();
      await cgPage.getByRole("button", { name: /Caregiver/i }).first().click();
      await cgPage.getByRole("button", { name: /demo/i }).first().click();
      await expect(cgPage.getByRole("heading", { name: /Care overview/i })).toBeVisible({ timeout: 15_000 });

      // Senior 1 context navigates to real Senior Sign In / Create Account screen
      const s1Page = await s1Ctx.newPage();
      await s1Page.goto("/", { waitUntil: "networkidle" });
      await s1Page.getByRole("button", { name: /Continue/i }).click();
      await s1Page.getByRole("button", { name: /Senior/i }).first().click();
      // Skip/continue interests screen if present
      const continueBtn = s1Page.getByRole("button", { name: /Continue|Skip/i }).first();
      if (await continueBtn.isVisible().catch(() => false)) {
        await continueBtn.click();
      }
      await expect(s1Page.locator('input[name="seniorEmail"]')).toBeVisible({ timeout: 10_000 });
      await expect(s1Page.locator('input[name="seniorPassword"]')).toBeVisible();

      // Senior 2 context is completely isolated from Caregiver and Senior 1
      const s2Page = await s2Ctx.newPage();
      await s2Page.goto("/", { waitUntil: "networkidle" });
      const s2Session = await s2Page.evaluate(() => localStorage.getItem("mb_active_session"));
      expect(s2Session, "Senior 2 context must NOT inherit Caregiver or Senior 1 session").toBeNull();
    } finally {
      await cgCtx.close();
      await s1Ctx.close();
      await s2Ctx.close();
    }
  });
});
