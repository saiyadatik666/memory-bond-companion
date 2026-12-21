import { useMemo, useState } from "react";
import {
  Calendar,
  Plus,
  Clock,
  MapPin,
  FileText,
  Trash2,
  Stethoscope,
  Building2,
  Activity,
  Users,
  Volume2,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Filter,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { MemoryBondStore, Appointment } from "@/lib/memoryBondStore";
import { useI18n } from "@/lib/i18n";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { motion } from "motion/react";
import { useAppReducedMotion } from "@/lib/motionTokens";
import {
  formatLocalDate,
  getAppointmentTemporalStatus,
  getLocalDateKey,
  parseLocalDateTime,
  type AppointmentTemporalStatus,
} from "@/lib/careLogic";

export function AppointmentsView({ store }: { store: MemoryBondStore }) {
  const { t, speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const shouldReduceMotion = useAppReducedMotion(store.profile?.reduced_motion);
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [filterKind, setFilterKind] = useState<string>("all");

  const tomorrowKey = getLocalDateKey(new Date(Date.now() + 86400000));
  const [title, setTitle] = useState<string>("");
  const [kind, setKind] = useState<Appointment["kind"]>("doctor");
  const [date, setDate] = useState<string>(tomorrowKey);
  const [time, setTime] = useState<string>("");
  const [location, setLocation] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [formError, setFormError] = useState<string>("");

  const userTimezone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "Local Time";
    } catch {
      return "Local Time";
    }
  }, []);

  const getKindIcon = (k: Appointment["kind"]) => {
    switch (k) {
      case "doctor":
        return <Stethoscope className="h-5 w-5 text-teal-600" />;
      case "hospital":
        return <Building2 className="h-5 w-5 text-blue-600" />;
      case "test":
        return <Activity className="h-5 w-5 text-purple-600" />;
      case "family":
        return <Users className="h-5 w-5 text-rose-600" />;
      default:
        return <Calendar className="h-5 w-5 text-primary" />;
    }
  };

  const renderStatusBadge = (status: AppointmentTemporalStatus) => {
    switch (status) {
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {isHi ? "पूर्ण (पुष्टि की गई)" : "Completed"}
          </span>
        );
      case "cancelled":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 border border-slate-300">
            {isHi ? "रद्द" : "Cancelled"}
          </span>
        );
      case "past_unconfirmed":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {isHi ? "समय बीत गया — स्थिति अपुष्ट" : "Past — Not Confirmed Completed"}
          </span>
        );
      case "today":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {isHi ? "आज निर्धारित" : "Today"}
          </span>
        );
      case "upcoming":
      default:
        return (
          <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {isHi ? "आगामी" : "Upcoming"}
          </span>
        );
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError(isHi ? "कृपया अपॉइंटमेंट का शीर्षक लिखें।" : "Please enter an appointment title.");
      return;
    }
    if (!date || !time) {
      setFormError(isHi ? "कृपया तारीख और समय चुनें।" : "Please select both date and time.");
      return;
    }
    setFormError("");
    store.addAppointment({
      title: title.trim(),
      kind,
      date,
      time,
      location: location.trim(),
      notes: notes.trim(),
      status: "scheduled",
    });

    setIsAddOpen(false);
    setTitle("");
    setTime("");
    setLocation("");
    setNotes("");
  };

  const handleSpeakAppointment = (app: Appointment, temporalStatus: AppointmentTemporalStatus) => {
    stopSpeaking();
    const dateFormatted = formatLocalDate(app.date, isHi ? "hi-IN" : "en-IN");
    const statusText =
      temporalStatus === "completed"
        ? isHi ? "पूर्ण चिह्नित।" : "Marked completed."
        : temporalStatus === "past_unconfirmed"
          ? isHi ? "तारीख बीत चुकी है, लेकिन पूर्ण चिह्नित नहीं है।" : "Date has passed and is not yet marked completed."
          : temporalStatus === "today"
            ? isHi ? "आज का अपॉइंटमेंट।" : "Scheduled for today."
            : isHi ? "आगामी अपॉइंटमेंट।" : "Upcoming.";
    const message = `${app.title}. ${statusText} ${dateFormatted}, ${app.time}. ${
      app.location ? `${isHi ? "स्थान" : "Location"}: ${app.location}.` : ""
    } ${app.notes || ""}`;
    speakText(message, speechLocale || (isHi ? "hi-IN" : "en-IN"));
  };

  const enrichedAppointments = useMemo(() => {
    const now = new Date();
    return store.appointments
      .map((app) => ({
        app,
        temporalStatus: getAppointmentTemporalStatus(app, now),
        sortTs: parseLocalDateTime(app.date, app.time || "00:00")?.getTime() ?? 0,
      }))
      .sort((a, b) => a.sortTs - b.sortTs);
  }, [store.appointments]);

  const filteredAppointments = enrichedAppointments.filter(({ app, temporalStatus }) => {
    if (filterKind === "all") return true;
    if (filterKind === "upcoming_tab") return temporalStatus === "upcoming" || temporalStatus === "today";
    if (filterKind === "past_tab") return temporalStatus === "past_unconfirmed";
    if (filterKind === "completed_tab") return temporalStatus === "completed";
    return app.kind === filterKind;
  });

  const pastUnconfirmedCount = enrichedAppointments.filter(
    (x) => x.temporalStatus === "past_unconfirmed"
  ).length;

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6 box-border">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-sky-50/80 via-white to-white dark:from-card dark:via-card dark:to-card border border-sky-100 dark:border-border p-6 shadow-xs">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground flex items-center gap-3">
            <Calendar className="h-8 w-8 text-primary" aria-hidden="true" />
            {isHi ? `${t("appointments")} और डॉक्टर विज़िट` : `${t("appointments")} & Doctor Visits`}
          </h2>
          <p className="text-muted-foreground mt-1 text-base">
            {isHi
              ? `आपके स्थानीय समयक्षेत्र (${userTimezone}) के अनुसार। बीती हुई विज़िट अपने आप पूर्ण नहीं मानी जातीं।`
              : `Times shown in your local timezone (${userTimezone}). Past appointments are never automatically marked completed.`}
          </p>
        </div>
        <Button
          onClick={() => setIsAddOpen(true)}
          className="gap-2 font-bold text-xs sm:text-base h-11 sm:h-12 px-4 sm:px-6 rounded-2xl shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          {isHi ? "अपॉइंटमेंट जोड़ें" : "Schedule Appointment"}
        </Button>
      </div>

      {/* Past unconfirmed notice */}
      {pastUnconfirmedCount > 0 && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-950 text-sm font-semibold"
        >
          <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            {isHi
              ? `${pastUnconfirmedCount} पिछला अपॉइंटमेंट समय बीत चुका है, पर अभी तक 'पूर्ण' चिह्नित नहीं किया गया है। कृपया पुष्टि करें।`
              : `${pastUnconfirmedCount} past appointment${pastUnconfirmedCount === 1 ? "" : "s"} passed without being confirmed completed. Review and mark manually if attended.`}
          </div>
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={isHi ? "अपॉइंटमेंट फ़िल्टर" : "Filter appointments"}>
        <span className="text-xs font-bold text-muted-foreground uppercase flex items-center gap-1 mr-2">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" /> {isHi ? "फ़िल्टर:" : "Filter:"}
        </span>
        {[
          { id: "all", label: isHi ? "सभी" : "All" },
          { id: "upcoming_tab", label: isHi ? "आगामी / आज" : "Upcoming / Today" },
          { id: "past_tab", label: isHi ? `बीते / अपुष्ट (${pastUnconfirmedCount})` : `Past Unconfirmed (${pastUnconfirmedCount})` },
          { id: "completed_tab", label: isHi ? "पूर्ण" : "Completed" },
          { id: "doctor", label: isHi ? "डॉक्टर" : "Doctor" },
          { id: "test", label: isHi ? "जाँच / लैब" : "Lab Tests" },
          { id: "hospital", label: isHi ? "अस्पताल" : "Hospital" },
          { id: "family", label: isHi ? "परिवार" : "Family" },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilterKind(chip.id)}
            aria-pressed={filterKind === chip.id}
            className={`min-h-10 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-ring ${
              filterKind === chip.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/70"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Appointments List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredAppointments.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-dashed border-border bg-card p-12 text-center text-muted-foreground">
            {isHi ? "चुने गए फ़िल्टर में कोई अपॉइंटमेंट नहीं मिला।" : "No appointments match the selected filter."}
          </div>
        ) : (
          filteredAppointments.map(({ app, temporalStatus }) => (
            <motion.div
              key={app.id}
              whileHover={shouldReduceMotion ? undefined : { y: -2 }}
              whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
              transition={{ duration: 0.2 }}
              className={`rounded-3xl border-2 bg-card p-6 shadow-sm space-y-4 flex flex-col justify-between transition-colors ${
                temporalStatus === "completed"
                  ? "border-emerald-300/80 bg-emerald-50/20"
                  : temporalStatus === "past_unconfirmed"
                    ? "border-amber-300/90 bg-amber-50/20"
                    : "border-border hover:border-primary/50"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-secondary flex items-center justify-center shrink-0">
                      {getKindIcon(app.kind)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xl font-bold text-foreground break-words">{app.title}</h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {renderStatusBadge(temporalStatus)}
                        <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          {isHi ? "स्थानीय रिकॉर्ड" : "Saved Locally"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => store.deleteAppointment(app.id)}
                    className="min-h-11 min-w-11 rounded-xl text-destructive hover:bg-destructive/10 p-2 shrink-0 cursor-pointer"
                    aria-label={isHi ? `${app.title} हटाएँ` : `Delete appointment ${app.title}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>

                <div className="space-y-2 pt-2 text-sm text-foreground">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <Calendar className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                    <span>{formatLocalDate(app.date, isHi ? "hi-IN" : "en-IN")}</span>
                    <span className="text-muted-foreground" aria-hidden="true">•</span>
                    <Clock className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                    <span>{app.time} ({userTimezone})</span>
                  </div>

                  {app.location && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <MapPin className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium">{app.location}</span>
                    </div>
                  )}

                  {app.notes && (
                    <div className="rounded-2xl bg-secondary/40 p-3 text-xs text-foreground flex items-start gap-2 font-medium">
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{app.notes}</span>
                    </div>
                  )}

                  {app.status === "completed" && app.completed_at && (
                    <div className="text-xs font-semibold text-emerald-700">
                      {isHi ? "पूर्ण चिह्नित:" : "Marked completed:"}{" "}
                      {new Date(app.completed_at).toLocaleString(isHi ? "hi-IN" : "en-IN", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                {temporalStatus === "completed" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => store.setAppointmentStatus(app.id, "scheduled")}
                    className="min-h-11 gap-1.5 font-bold rounded-xl cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {isHi ? "दोबारा सक्रिय करें" : "Mark Not Completed"}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => store.setAppointmentStatus(app.id, "completed")}
                    className="min-h-11 gap-1.5 font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {isHi ? "पूर्ण चिह्नित करें" : "Mark Completed"}
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleSpeakAppointment(app, temporalStatus)}
                  className="min-h-11 gap-2 font-bold rounded-xl cursor-pointer"
                >
                  <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
                  {isHi ? "पढ़कर सुनें" : "Read Aloud"}
                </Button>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* Add Modal */}
      {isAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isHi ? "नया अपॉइंटमेंट जोड़ें" : "Schedule Appointment"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-lg rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-2xl font-black text-foreground">
              {isHi ? "नया अपॉइंटमेंट जोड़ें" : "Schedule Appointment"}
            </h3>

            {formError && (
              <div role="alert" className="rounded-xl bg-destructive/10 text-destructive text-sm font-bold p-3">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <Label htmlFor="app-title">{isHi ? "अपॉइंटमेंट शीर्षक *" : "Appointment Title *"}</Label>
                <Input
                  id="app-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={isHi ? "उदा: डॉ. समीक्षा / ब्लड टेस्ट" : "e.g. Dr. Review / Blood Test"}
                  className="rounded-xl mt-1 font-bold min-h-11"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>{isHi ? "श्रेणी" : "Category"}</Label>
                  <Select value={kind} onValueChange={(val: Appointment["kind"]) => setKind(val)}>
                    <SelectTrigger className="rounded-xl mt-1 font-semibold min-h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="doctor">{isHi ? "डॉक्टर विज़िट" : "Doctor Visit"}</SelectItem>
                      <SelectItem value="hospital">{isHi ? "अस्पताल / क्लिनिक" : "Hospital / Clinic"}</SelectItem>
                      <SelectItem value="test">{isHi ? "मेडिकल जाँच" : "Medical Test"}</SelectItem>
                      <SelectItem value="family">{isHi ? "पारिवारिक कार्यक्रम" : "Family Event"}</SelectItem>
                      <SelectItem value="other">{isHi ? "अन्य" : "Other"}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="app-date">{isHi ? "तारीख *" : "Date *"}</Label>
                  <Input
                    id="app-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="rounded-xl mt-1 font-semibold min-h-11"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="app-time">{isHi ? "समय *" : "Time *"}</Label>
                  <Input
                    id="app-time"
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="rounded-xl mt-1 font-semibold min-h-11"
                  />
                </div>
                <div>
                  <Label htmlFor="app-loc">{isHi ? "स्थान / कमरा" : "Location / Room"}</Label>
                  <Input
                    id="app-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={isHi ? "क्लिनिक का नाम व पता" : "Clinic name & address"}
                    className="rounded-xl mt-1 font-medium min-h-11"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="app-notes">{isHi ? "तैयारी नोट्स" : "Preparation Notes"}</Label>
                <Textarea
                  id="app-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={isHi ? "उदा: पिछली पर्ची साथ लाएँ" : "e.g. Bring previous prescription"}
                  className="rounded-xl mt-1 font-medium"
                  rows={3}
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddOpen(false)}
                  className="rounded-xl font-bold min-h-11 cursor-pointer"
                >
                  {t("cancel") || "Cancel"}
                </Button>
                <Button type="submit" className="font-bold rounded-xl px-6 min-h-11 cursor-pointer">
                  {isHi ? "अपॉइंटमेंट सहेजें" : "Save Appointment"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
