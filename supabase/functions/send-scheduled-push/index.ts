// Supabase Edge Function: Scheduled Medication & Missed-Dose Push Scheduler
// Deploy with: supabase functions deploy send-scheduled-push
// Required server-only secrets (NEVER expose in client code):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//   CRON_SECRET
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
//   VAPID_SUBJECT (e.g. mailto:support@memorybond.org)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");

  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ error: "Missing Supabase server environment secrets" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const now = new Date();

  const { data: subs, error: subsErr } = await admin
    .from("push_subscriptions")
    .select("user_id, endpoint, timezone")
    .eq("active", true);

  if (subsErr) {
    return new Response(JSON.stringify({ error: subsErr.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  let queuedCount = 0;
  let skippedDuplicate = 0;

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
        const delta = nowMin - slotMin; // -30 = 30m before, 0 = due, +30 = overdue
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

        const { error: insErr } = await admin.from("notifications").insert({
          user_id: sub.user_id,
          category: "medicine",
          title,
          body,
          read: false,
          dose_slot_id: doseSlotId,
        });

        if (insErr) {
          if (insErr.code === "23505") {
            skippedDuplicate += 1;
          }
          continue;
        }
        queuedCount += 1;
      }
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      queuedNotifications: queuedCount,
      skippedDuplicates: skippedDuplicate,
      vapidConfigured: Boolean(vapidPrivateKey),
      note: vapidPrivateKey
        ? "Notifications deduplicated and queued. Wire web-push sender library to dispatch VAPID payloads."
        : "VAPID_PRIVATE_KEY secret not set; database notifications queued only (no background push dispatched).",
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
