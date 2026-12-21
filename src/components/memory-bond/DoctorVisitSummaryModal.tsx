import { useEffect } from "react";
import { Printer, X, FileText, Pill, Droplets, Brain, Calendar, Activity, ClipboardList } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore } from "@/lib/memoryBondStore";

export function DoctorVisitSummaryModal({
  isOpen,
  onClose,
  store,
  seniorName,
}: {
  isOpen: boolean;
  onClose: () => void;
  store: MemoryBondStore;
  seniorName?: string;
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const takenLogs = store.medicineLogs.filter((l) => l.status === "taken");
  const photoVerifiedCount = takenLogs.filter((l) => Boolean(l.photo_url)).length;
  const missedCount = store.medicineLogs.filter((l) => l.status === "missed").length;
  const totalLogged = store.medicineLogs.length;
  const adherencePct = totalLogged > 0 ? Math.round((takenLogs.length / totalLogged) * 100) : 100;

  const upcomingAppts = [...store.appointments]
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
    .slice(0, 4);

  const recentVitals = store.healthMeasurements.slice(0, 5);
  const recentHandovers = (store.handoverNotes || []).slice(0, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Doctor Visit Printable Summary"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-3 sm:p-4 backdrop-blur-sm print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white text-[#0F243E] shadow-2xl border-2 border-[#E2EAF5] p-5 sm:p-7 space-y-5 print:shadow-none print:border-0 print:max-h-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E8EEF5] pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/images/brand/logo_icon.png"
              alt="Memory Bond"
              className="h-10 w-10 object-contain shrink-0"
            />
            <div>
              <h2 className="text-xl sm:text-2xl font-black">Doctor Visit Summary</h2>
              <p className="text-xs font-semibold text-[#5B728D]">
                Senior: {seniorName || store.profile.full_name} • Generated {new Date().toLocaleDateString("en-IN")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <Button
              type="button"
              onClick={() => window.print()}
              className="h-11 px-4 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-xs gap-1.5 cursor-pointer"
            >
              <Printer className="h-4 w-4" /> Print / Save PDF
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-2 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Key KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-3.5">
            <div className="text-xs font-bold text-[#5B728D] flex items-center gap-1">
              <Pill className="h-3.5 w-3.5 text-[#0F766E]" /> Adherence
            </div>
            <div className="text-2xl font-black text-[#0F766E] mt-1">{adherencePct}%</div>
            <div className="text-[11px] font-semibold text-[#5B728D]">
              {photoVerifiedCount} photo-verified • {missedCount} missed
            </div>
          </div>
          <div className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-3.5">
            <div className="text-xs font-bold text-[#5B728D] flex items-center gap-1">
              <Droplets className="h-3.5 w-3.5 text-[#0369A1]" /> Hydration
            </div>
            <div className="text-2xl font-black text-[#0369A1] mt-1">
              {store.hydrationGlasses} / {store.hydrationTarget}
            </div>
            <div className="text-[11px] font-semibold text-[#5B728D]">Glasses today</div>
          </div>
          <div className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-3.5">
            <div className="text-xs font-bold text-[#5B728D] flex items-center gap-1">
              <Brain className="h-3.5 w-3.5 text-[#7E22CE]" /> Engagement
            </div>
            <div className="text-2xl font-black text-[#7E22CE] mt-1">
              {store.cognitiveScore.overall}%
            </div>
            <div className="text-[11px] font-semibold text-[#5B728D]">
              {store.gameSessions.length} game sessions
            </div>
          </div>
          <div className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-3.5">
            <div className="text-xs font-bold text-[#5B728D] flex items-center gap-1">
              <FileText className="h-3.5 w-3.5 text-[#B45309]" /> Today Mood
            </div>
            <div className="text-2xl font-black text-[#0F243E] mt-1 capitalize">
              {store.todaysMood || "Not logged"}
            </div>
            <div className="text-[11px] font-semibold text-[#5B728D]">Self check-in</div>
          </div>
        </div>

        {/* Medicines List */}
        <section className="space-y-2">
          <h3 className="text-sm font-black text-[#0F243E] flex items-center gap-1.5">
            <Pill className="h-4 w-4 text-[#1E6FD9]" /> Active Medicines & Stock
          </h3>
          <div className="rounded-2xl border border-[#E2EAF5] divide-y divide-[#E8EEF5]">
            {store.medicines.map((m) => (
              <div key={m.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <div>
                  <span className="font-black text-[#0F243E]">{m.name}</span>{" "}
                  <span className="text-[#5B728D] font-semibold">({m.dosage})</span>
                  {m.pill_color && (
                    <span className="ml-2 text-[11px] text-[#0369A1] font-bold">
                      [{m.pill_color} {m.pill_shape || m.unit}]
                    </span>
                  )}
                </div>
                <div className="font-semibold text-[#486581]">
                  {m.times.join(", ")} • Stock: {m.stock} {m.unit}s
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Vitals */}
        {recentVitals.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-black text-[#0F243E] flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-[#1E6FD9]" /> Recent Health Readings
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {recentVitals.map((v) => (
                <div key={v.id} className="rounded-xl border border-[#E2EAF5] p-3 text-xs flex items-center justify-between">
                  <span className="font-bold capitalize">{v.type.replace("_", " ")}</span>
                  <span className="font-black text-[#0F243E]">
                    {v.type === "blood_pressure"
                      ? `${v.systolic}/${v.diastolic} mmHg`
                      : v.type === "blood_sugar"
                        ? `${v.glucose_value} ${v.glucose_unit || "mg/dL"}`
                        : `${v.value} ${v.unit || ""}`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Upcoming Appointments & Caregiver Handover Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <section className="space-y-2">
            <h3 className="text-sm font-black text-[#0F243E] flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[#1E6FD9]" /> Upcoming Appointments
            </h3>
            <div className="space-y-1.5">
              {upcomingAppts.length === 0 ? (
                <p className="text-xs text-[#5B728D]">None scheduled.</p>
              ) : (
                upcomingAppts.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#E2EAF5] p-2.5 text-xs">
                    <div className="font-black text-[#0F243E]">{a.title}</div>
                    <div className="text-[#5B728D] font-semibold">
                      {a.date} at {a.time} {a.location ? `• ${a.location}` : ""}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-black text-[#0F243E] flex items-center gap-1.5">
              <ClipboardList className="h-4 w-4 text-[#1E6FD9]" /> Caregiver Handover Notes
            </h3>
            <div className="space-y-1.5">
              {recentHandovers.length === 0 ? (
                <p className="text-xs text-[#5B728D]">No notes yet.</p>
              ) : (
                recentHandovers.map((n) => (
                  <div key={n.id} className="rounded-xl border border-[#E2EAF5] p-2.5 text-xs">
                    <div className="font-bold text-[#0F243E]">{n.note}</div>
                    <div className="text-[11px] text-[#5B728D] mt-0.5">— {n.author_name}</div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <p className="text-[11px] font-semibold text-[#5B728D] border-t border-[#E8EEF5] pt-3">
          Wellness Tracking Disclaimer: This summary reflects self-reported and caregiver-logged daily wellness data. It is not a medical diagnosis.
        </p>
      </div>
    </div>
  );
}
