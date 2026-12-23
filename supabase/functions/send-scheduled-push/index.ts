// Supabase Edge Function: Scheduled Medication & Missed-Dose Web Push Dispatcher
// Deploy with: supabase functions deploy send-scheduled-push
// Invoke via Supabase Cron / pg_cron with header `x-cron-secret: <CRON_SECRET>`.
// Required server-only secrets (NEVER expose in client code):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   CRON_SECRET
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
//   VAPID_SUBJECT (e.g. mailto:support@memorybond.org)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

function getLocalHHMM(now: Date, timeZone: string): { dateKey: string; hhmm: string } {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
    return {
      dateKey: `${get("year")}-${get("month")}-${get("day")}`,
      hhmm: `${get("hour")}:${get("minute")}`,
    };
  } catch {
    return {
      dateKey: now.toISOString().slice(0, 10),
      hhmm: now.toISOString().slice(11, 16),
    };
  }
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((v) => parseInt(v, 10));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

async function sendWithRetry(
  sub: { endpoint: string; p256dh: string; auth_key: string },
  payload: string,
  maxAttempts = 2
): Promise<{ ok: boolean; statusCode?: number; error?: string }> {
  let lastErr: { statusCode?: number; error?: string } = {};
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth_key },
        },
        payload,
        { TTL: 300 }
      );
      return { ok: true, statusCode: res.statusCode };
    } catch (err: unknown) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode?: number }).statusCode)
          : undefined;
      const message = err instanceof Error ? err.message : String(err);
      lastErr = { statusCode, error: message };
      // Do not retry permanent gone/invalid subscription errors
      if (statusCode === 404 || statusCode === 410) {
        return { ok: false, statusCode, error: message };
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
    }
  }
  return { ok: false, ...lastErr };
}

Deno.serve(async (req: Request) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const authHeader = req.headers.get("authorization") || "";
  const providedSecret = req.headers.get("x-cron-secret") || "";

  if (!cronSecret || (providedSecret !== cronSecret && authHeader !== `Bearer ${cronSecret}`)) {
    return new Response(JSON.stringify({ error: "Unauthorized scheduler invocation" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:support@memorybond.org";

  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: "Missing Supabase server secrets" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const vapidReady = Boolean(vapidPublicKey && vapidPrivateKey);
  if (vapidReady) {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey!, vapidPrivateKey!);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const now = new Date();

  const { data: subs, error: subsErr } = await admin
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth_key, timezone")
    .eq("active", true);

  if (subsErr) {
    return new Response(JSON.stringify({ error: subsErr.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const stats = {
    queued: 0,
    dispatched: 0,
    failed: 0,
    deactivatedSubs: 0,
    skippedDuplicates: 0,
    caregiverEscalations: 0,
    vapidReady,
  };

  for (const sub of subs || []) {
    const { dateKey, hhmm } = getLocalHHMM(now, sub.timezone || "Asia/Kolkata");
    const nowMin = toMinutes(hhmm);

    const [{ data: meds }, { data: logs }] = await Promise.all([
      admin.from("medicines").select("id, name, times").eq("user_id", sub.user_id),
      admin
        .from("medicine_logs")
        .select("medicine_id, scheduled_time, status, taken_at")
        .eq("user_id", sub.user_id)
        .gte("taken_at", `${dateKey}T00:00:00Z`),
    ]);

    for (const med of meds || []) {
      for (const slot of med.times || []) {
        const slotMin = toMinutes(slot);
        const delta = nowMin - slotMin;
        const alreadyLogged = (logs || []).some(
          (l) => l.medicine_id === med.id && (!l.scheduled_time || l.scheduled_time === slot)
        );
        if (alreadyLogged) continue;

        let phase: "pre_30m" | "due" | "overdue" | null = null;
        if (delta >= -32 && delta <= -28) phase = "pre_30m";
        else if (delta >= -2 && delta <= 5) phase = "due";
        else if (delta >= 30 && delta <= 35) phase = "overdue";
        if (!phase) continue;

        const doseSlotId = `${dateKey}:${med.id}:${slot}:${phase}`;
        const title =
          phase === "pre_30m"
            ? `Upcoming Medicine (${slot})`
            : phase === "overdue"
              ? `Missed Dose Alert (${slot})`
              : `Medicine Due Now (${slot})`;
        const body = `${med.name} — scheduled for ${slot}.`;

        const { data: inserted, error: insErr } = await admin
          .from("notifications")
          .insert({
            user_id: sub.user_id,
            category: "medicine",
            title,
            body,
            read: false,
            dose_slot_id: doseSlotId,
          })
          .select("id");

        if (insErr) {
          if (insErr.code === "23505") stats.skippedDuplicates += 1;
          continue;
        }
        stats.queued += 1;
        const notifId = inserted?.[0]?.id;

        if (vapidReady) {
          const pushResult = await sendWithRetry(
            sub,
            JSON.stringify({ title, body, tag: doseSlotId, url: "/?tab=medicines" })
          );
          if (pushResult.ok) {
            stats.dispatched += 1;
            if (notifId) {
              await admin
                .from("notifications")
                .update({ delivered_at: new Date().toISOString() })
                .eq("id", notifId);
            }
          } else {
            stats.failed += 1;
            if (pushResult.statusCode === 404 || pushResult.statusCode === 410) {
              await admin.from("push_subscriptions").update({ active: false }).eq("id", sub.id);
              stats.deactivatedSubs += 1;
            }
          }
        }

        // Caregiver escalation for overdue/missed doses (never shows patient intake popup!)
        if (phase === "overdue") {
          const { data: links } = await admin
            .from("caregiver_links")
            .select("caregiver_id")
            .eq("senior_id", sub.user_id)
            .eq("status", "accepted");

          for (const link of links || []) {
            const escSlotId = `${doseSlotId}:cg:${link.caregiver_id}`;
            const escTitle = `Review Missed Dose (${slot})`;
            const escBody = `Scheduled dose for ${med.name} (${slot}) has not been confirmed.`;
            const { error: escErr } = await admin.from("notifications").insert({
              user_id: link.caregiver_id,
              category: "medicine",
              title: escTitle,
              body: escBody,
              read: false,
              dose_slot_id: escSlotId,
            });
            if (!escErr) {
              stats.caregiverEscalations += 1;
              if (vapidReady) {
                const { data: cgSubs } = await admin
                  .from("push_subscriptions")
                  .select("id, endpoint, p256dh, auth_key")
                  .eq("user_id", link.caregiver_id)
                  .eq("active", true);
                for (const cgSub of cgSubs || []) {
                  const res = await sendWithRetry(
                    cgSub,
                    JSON.stringify({ title: escTitle, body: escBody, tag: escSlotId, url: "/?tab=alerts" })
                  );
                  if (res.statusCode === 404 || res.statusCode === 410) {
                    await admin.from("push_subscriptions").update({ active: false }).eq("id", cgSub.id);
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return new Response(JSON.stringify({ ok: true, ...stats }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
