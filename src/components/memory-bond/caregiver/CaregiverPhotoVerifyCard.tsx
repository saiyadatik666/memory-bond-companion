import { ShieldCheck, AlertTriangle, Clock, Camera, CheckCircle2, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { PillVisualBadge } from "../MedicinePhotoFlowModal";
import { parseScheduleTimeToMinutes, dispatchMedicineAlertEvent } from "@/lib/notificationService";
import { getLocalTodayDateString } from "@/lib/reminderService";

/**
 * Caregiver Side-by-Side Medicine Photo Verification Queue & Upcoming 30-Min Pre-Alert Timeline.
 */
export function CaregiverPhotoVerifyCard({ store }: { store: MemoryBondStore }) {
  const todayStr = getLocalTodayDateString();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Senior's submitted photo logs (newest first)
  const photoLogs = store.medicineLogs.filter((l) => l.status === "taken" && Boolean(l.photo_url));
  const pendingCount = photoLogs.filter((l) => !l.caregiver_verification || l.caregiver_verification === "pending").length;

  // Upcoming doses today with live countdown & 30-min pre-alert indicator
  const upcomingDoses = store.medicines
    .flatMap((med) => {
      const takenToday = store.medicineLogs.some(
        (l) => l.medicine_id === med.id && l.status === "taken" && l.taken_at.startsWith(todayStr),
      );
      return (med.times || []).map((tm) => {
        const mins = parseScheduleTimeToMinutes(tm);
        const delta = mins === null ? null : mins - nowMinutes; // positive = mins until dose
        return { med, time: tm, delta, takenToday };
      });
    })
    .filter((d) => !d.takenToday)
    .sort((a, b) => (a.delta ?? 9999) - (b.delta ?? 9999))
    .slice(0, 4);

  return (
    <div className="space-y-4">
      {/* 1. Upcoming 30-Min Pre-Alert Timeline */}
      <div className="rounded-3xl border-2 border-[#BAE6FD] bg-[#F0F9FF] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-black text-[#0F243E] flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#0369A1]" /> 30-Min Advance Medicine Alerts
            </h3>
            <p className="text-xs font-semibold text-[#5B728D]">
              Lag-proof catch-up scheduler sends the reference photo 30 mins before each dose.
            </p>
          </div>
          {upcomingDoses[0] && (
            <Button
              type="button"
              size="sm"
              onClick={() =>
                dispatchMedicineAlertEvent({
                  medicine: upcomingDoses[0]!.med,
                  phase: "pre_30m",
                  scheduledTime: upcomingDoses[0]!.time,
                  minutesDelta: -30,
                })
              }
              className="rounded-xl bg-[#0369A1] hover:bg-[#075985] text-white font-black text-xs cursor-pointer"
            >
              Preview 30-Min Alert
            </Button>
          )}
        </div>

        {upcomingDoses.length === 0 ? (
          <p className="text-xs font-bold text-[#15803D] bg-white rounded-2xl p-3 border border-[#86EFAC]">
            All scheduled medicines for today have been logged as taken.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {upcomingDoses.map((d, idx) => {
              const isInPreWindow = d.delta !== null && d.delta <= 30 && d.delta > 0;
              const isOverdue = d.delta !== null && d.delta < 0;
              return (
                <div
                  key={`${d.med.id}-${d.time}-${idx}`}
                  className="rounded-2xl bg-white border border-[#E2EAF5] p-3 flex items-center gap-3"
                >
                  {d.med.photo_url ? (
                    <img
                      src={d.med.photo_url}
                      alt={d.med.name}
                      className="w-12 h-12 rounded-xl object-cover border border-[#E2EAF5] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-[#F4F8FD] border border-[#E2EAF5] flex items-center justify-center shrink-0">
                      <PillVisualBadge color={d.med.pill_color} shape={d.med.pill_shape} size="sm" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-sm text-[#0F243E] truncate">{d.med.name}</div>
                    <div className="text-[11px] font-semibold text-[#5B728D]">
                      {d.time} • {d.med.quantity_label || d.med.dosage}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 ${
                      isOverdue
                        ? "bg-[#FEE2E2] text-[#DC2626]"
                        : isInPreWindow
                          ? "bg-[#FEF3C7] text-[#92400E]"
                          : "bg-[#E0F2FE] text-[#0369A1]"
                    }`}
                  >
                    {d.delta === null
                      ? d.time
                      : isOverdue
                        ? `${Math.abs(d.delta)}m overdue`
                        : d.delta === 0
                          ? "Due now"
                          : `in ${d.delta}m`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Side-by-Side Photo Verification Queue */}
      <div className="rounded-3xl border-2 border-[#E2EAF5] bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-black text-[#0F243E] flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#1E6FD9]" /> Side-by-Side Dose Photo Verification
            </h3>
            <p className="text-xs font-semibold text-[#5B728D]">
              Compare your expected reference photo with the wrapper photo submitted by the senior.
            </p>
          </div>
          {pendingCount > 0 && (
            <span className="px-3 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-black">
              {pendingCount} Pending Review
            </span>
          )}
        </div>

        {photoLogs.length === 0 ? (
          <div className="rounded-2xl bg-[#F8FAFD] border border-dashed border-[#CBD5E1] p-6 text-center text-xs font-semibold text-[#5B728D]">
            No wrapper photos submitted yet. When the senior takes a medicine with photo confirmation, it will appear here side-by-side for your final verification.
          </div>
        ) : (
          <div className="space-y-3">
            {photoLogs.slice(0, 4).map((log) => {
              const med = store.medicines.find((m) => m.id === log.medicine_id);
              const status = log.caregiver_verification || "pending";
              return (
                <div
                  key={log.id}
                  className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-black text-sm text-[#0F243E]">
                        {med?.name || "Medicine"}{" "}
                        <span className="text-xs font-semibold text-[#5B728D]">
                          ({med?.quantity_label || med?.dosage || ""})
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#5B728D]">
                        Scheduled: {log.scheduled_time || "Today"} • Sent:{" "}
                        {new Date(log.taken_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-black inline-flex items-center gap-1 ${
                        status === "verified"
                          ? "bg-[#DCFCE7] text-[#15803D]"
                          : status === "flagged"
                            ? "bg-[#FEE2E2] text-[#DC2626]"
                            : "bg-[#FEF3C7] text-[#92400E]"
                      }`}
                    >
                      {status === "verified" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : status === "flagged" ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" />
                      )}
                      {status === "verified" ? "Verified Correct" : status === "flagged" ? "Flagged" : "Pending"}
                    </span>
                  </div>

                  {/* Side-by-Side Comparison */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#5B728D]">
                        Expected Reference
                      </span>
                      <div className="aspect-[4/3] rounded-xl border border-[#E2EAF5] bg-white overflow-hidden flex items-center justify-center">
                        {med?.photo_url ? (
                          <img src={med.photo_url} alt="Expected medicine" className="w-full h-full object-contain" />
                        ) : (
                          <PillVisualBadge color={med?.pill_color} shape={med?.pill_shape} size="lg" />
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#0369A1]">
                        Submitted Wrapper
                      </span>
                      <div className="aspect-[4/3] rounded-xl border border-[#BAE6FD] bg-white overflow-hidden flex items-center justify-center">
                        <img src={log.photo_url} alt="Submitted wrapper" className="w-full h-full object-cover" />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => store.verifyMedicineLog(log.id, "verified")}
                      className="flex-1 h-10 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-black text-xs gap-1.5 cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4" /> Verify Correct
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => store.verifyMedicineLog(log.id, "flagged")}
                      className="flex-1 h-10 rounded-xl border-[#FCA5A5] text-[#DC2626] hover:bg-[#FEE2E2] font-black text-xs gap-1.5 cursor-pointer"
                    >
                      <AlertTriangle className="h-4 w-4" /> Wrong / Unclear
                    </Button>
                    {store.profile.phone && (
                      <a
                        href={`tel:${store.profile.phone.replace(/\s+/g, "")}`}
                        className="h-10 px-3 rounded-xl bg-[#EBF3FC] text-[#1E6FD9] font-black text-xs inline-flex items-center gap-1"
                      >
                        <Phone className="h-3.5 w-3.5" /> Call
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
