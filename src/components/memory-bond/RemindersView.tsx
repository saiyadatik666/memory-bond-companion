import { useState } from "react";
import {
  Bell,
  Plus,
  Clock,
  Calendar,
  CheckCircle2,
  Trash2,
  Phone,
  ShoppingBag,
  Droplets,
  Utensils,
  Pill,
  Sun,
  Volume2,
  Footprints,
  Sparkles,
  Mic,
  RotateCcw,
  Edit2,
  History,
  Timer,
  Check,
  X,
  Camera,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { MemoryBondStore, Reminder, Medicine } from "@/lib/memoryBondStore";
import { MedicinePhotoFlowModal } from "./MedicinePhotoFlowModal";
import { speakText, startSpeechRecognition, parseVoiceIntent, parseSmartReminderInput } from "@/lib/voiceParser";
import {
  getLocalTodayDateString,
  getLocalTomorrowDateString,
  formatTime12h,
  getReminders,
  getTodayReminders,
  getUpcomingReminders,
  createVerifiedReminder,
  updateVerifiedReminder,
} from "@/lib/reminderService";
import { useI18n } from "@/lib/i18n";
import { motion } from "motion/react";
import { useAppReducedMotion } from "@/lib/motionTokens";

// Memory Bond Reminders Engine — Senior-Friendly Light Theme
export function RemindersView({ store }: { store: MemoryBondStore }) {
  const { t, speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const [aiSavedFeedback, setAiSavedFeedback] = useState<string | null>(null);
  const shouldReduceMotion = useAppReducedMotion(store.profile?.reduced_motion);

  // Natural Language AI quick prompt & direct voice input
  const [naturalInput, setNaturalInput] = useState<string>("");
  const [isAiProcessing, setIsAiProcessing] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);

  // Modal states
  const [isAddOpen, setIsAddOpen] = useState<boolean>(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [photoReminderState, setPhotoReminderState] = useState<{ reminderId: string; medicine: Medicine } | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "today" | "upcoming" | "completed">("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Form State
  const [title, setTitle] = useState<string>("");
  const [time, setTime] = useState<string>("09:00");
  const [date, setDate] = useState<string>("");
  const [type, setType] = useState<Reminder["type"]>("personal");
  const [repeat, setRepeat] = useState<Reminder["repeat"]>("daily");
  const [notes, setNotes] = useState<string>("");

  const todayStr = getLocalTodayDateString();
  const tomorrowStr = getLocalTomorrowDateString();

  const getReminderIcon = (rem: Reminder) => {
    const titleLower = (rem.title || "").toLowerCase();
    if (titleLower.includes("plant") || titleLower.includes("paudh") || titleLower.includes("पौध") || titleLower.includes("garden")) {
      return <span className="text-2xl select-none" role="img" aria-label="Plants">🌱</span>;
    }
    if (rem.type === "hydration" || titleLower.includes("water") || titleLower.includes("pani") || titleLower.includes("पानी")) {
      return <Droplets className="h-5 w-5 text-sky-600" />;
    }
    if (rem.type === "medicine" || titleLower.includes("medicine") || titleLower.includes("dawa") || titleLower.includes("दवा")) {
      return <Pill className="h-5 w-5 text-emerald-600" />;
    }
    if (rem.type === "walking" || titleLower.includes("walk") || titleLower.includes("tahal") || titleLower.includes("टहल")) {
      return <Footprints className="h-5 w-5 text-teal-600" />;
    }
    if (rem.type === "meal") {
      return <Utensils className="h-5 w-5 text-amber-600" />;
    }
    if (rem.type === "shopping") {
      return <ShoppingBag className="h-5 w-5 text-purple-600" />;
    }
    if (rem.type === "family_call" || titleLower.includes("daughter") || titleLower.includes("call") || titleLower.includes("phone")) {
      return <Phone className="h-5 w-5 text-rose-600" />;
    }
    if (rem.type === "routine") {
      return <Sun className="h-5 w-5 text-amber-600" />;
    }
    return <Bell className="h-5 w-5 text-primary" />;
  };

  // Filter into clear groups using central service
  const allActiveReminders = getReminders(store).filter((r) => r.active && r.last_done !== todayStr);
  const todayReminders = getTodayReminders(store);
  const upcomingReminders = getUpcomingReminders(store);
  const completedReminders = getReminders(store).filter((r) => r.last_done === todayStr);

  // Direct Speech Recognition for Reminders
  const handleStartVoiceInput = () => {
    if (isListening) return;
    setIsListening(true);
    const stopFn = startSpeechRecognition(
      speechLocale || "en-IN",
      (text) => {
        setNaturalInput(text);
      },
      (err) => {
        console.warn("Speech recognition error in Reminders:", err);
        setIsListening(false);
      },
      () => {
        setIsListening(false);
      }
    );

    setTimeout(() => {
      if (stopFn) stopFn();
      setIsListening(false);
    }, 10000);
  };

  // Natural Language Fast Add — accurately honors relative offsets ("1 मिनट बाद", "10 min") & never silently dumps 9:00 AM Daily!
  const handleNaturalLanguageSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!naturalInput.trim()) return;

    setIsAiProcessing(true);
    const smartDraft = parseSmartReminderInput(naturalInput, new Date());
    const parsed = parseVoiceIntent(naturalInput, store, speechLocale || "en-IN");

    let finalTitle = smartDraft.title;
    let finalTime = smartDraft.time;
    let finalDate = smartDraft.date;
    let finalRepeat: Reminder["repeat"] = smartDraft.repeat;
    let finalType: Reminder["type"] = smartDraft.type;
    let notesVal: string | null = null;

    if (parsed.type === "CREATE_REMINDER" && smartDraft.offsetMinutes === null && !parsed.needsTime) {
      finalTitle = parsed.title;
      finalTime = parsed.time;
      finalDate = parsed.date ?? smartDraft.date;
      finalRepeat = parsed.repeat === "interval" ? "none" : (parsed.repeat || "none");
      finalType = parsed.reminderType;
      notesVal = parsed.notes || null;
    }

    const result = createVerifiedReminder(store, {
      title: finalTitle,
      time: finalTime,
      date: finalDate,
      repeat: finalRepeat,
      type: finalType,
      notes: notesVal,
      source: isListening ? "voice" : "text",
    });

    if (result.success && result.reminder) {
      const displayTime = formatTime12h(finalTime, speechLocale || "en-IN");
      const msg = smartDraft.offsetMinutes !== null
        ? isHi
          ? `सेव हो गया: "${finalTitle}" — ठीक ${smartDraft.offsetMinutes} मिनट बाद (${displayTime})`
          : `Saved: "${finalTitle}" — in ${smartDraft.offsetMinutes} min (${displayTime})`
        : smartDraft.usedFallbackTime
          ? isHi
            ? `समय स्पष्ट नहीं था, इसलिए "${finalTitle}" अभी से 15 मिनट बाद (${displayTime}) पर सेट किया गया। Edit से बदल सकते हैं।`
            : `No time specified, so "${finalTitle}" was set 15 min from now (${displayTime}). Tap Edit to adjust.`
          : isHi
            ? `सेव हो गया: "${finalTitle}" (${displayTime})`
            : `Saved: "${finalTitle}" (${displayTime})`;
      setAiSavedFeedback(msg);
      speakText(msg, speechLocale);
      setActiveTab("all");
      setTimeout(() => setAiSavedFeedback(null), 6000);
    }

    setNaturalInput("");
    setIsAiProcessing(false);
  };

  const handleOpenAdd = () => {
    setEditingReminder(null);
    setTitle("");
    setTime("09:00");
    setDate("");
    setType("personal");
    setRepeat("daily");
    setNotes("");
    setIsAddOpen(true);
  };

  const handleOpenEdit = (rem: Reminder) => {
    setEditingReminder(rem);
    setTitle(rem.title);
    setTime(rem.time);
    setDate(rem.date || "");
    setType(rem.type);
    setRepeat(rem.repeat);
    setNotes(rem.notes || "");
    setIsAddOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (editingReminder) {
      updateVerifiedReminder(store, editingReminder.id, {
        title: title.trim(),
        time,
        date: date || null,
        type,
        repeat,
        notes: notes.trim() || null,
      });
    } else {
      createVerifiedReminder(store, {
        title: title.trim(),
        time,
        type,
        date: date || null,
        repeat,
        notes: notes.trim() || null,
        source: "manual",
      });
    }

    setIsAddOpen(false);
    setEditingReminder(null);
  };

  const handleAnnounceReminder = (rem: Reminder) => {
    speakText(`Reminder: ${rem.title} scheduled for ${formatTime12h(rem.time, speechLocale || "en-IN")}. Category: ${rem.type}.`, speechLocale);
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6 select-none box-border">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-br from-sky-50/80 via-white to-white dark:from-card dark:via-card dark:to-card border border-sky-100 dark:border-border p-6 shadow-xs">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground flex items-center gap-3">
            <Bell className="h-8 w-8 text-primary" /> Smart Reminders Engine
          </h2>
          <p className="text-muted-foreground mt-1 text-base">
            {isHi
              ? "बोलकर या लिखकर समय के साथ रिमाइंडर जोड़ें (जैसे '1 मिनट बाद खाना खाना' या 'कल सुबह 8 बजे दवा')।"
              : "Natural language reminders for medicines, hydration, meals, walking, and doctor visits."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="inline-flex rounded-2xl border border-border bg-card p-1 shadow-xs flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "all"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({allActiveReminders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("today")}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "today"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Today ({todayReminders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("upcoming")}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeTab === "upcoming"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Upcoming ({upcomingReminders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("completed")}
              className={`px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === "completed"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <History className="h-3.5 w-3.5" /> Done ({completedReminders.length})
            </button>
          </div>

          <Button onClick={handleOpenAdd} className="gap-2 font-bold text-xs sm:text-base h-10 sm:h-12 px-4 sm:px-6 rounded-2xl cursor-pointer">
            <Plus className="h-4 w-4 sm:h-5 sm:w-5" /> New Reminder
          </Button>
        </div>
      </div>

      {aiSavedFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-950 flex items-center gap-2"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{aiSavedFeedback}</span>
        </div>
      )}

      {/* SECTION 22: MOBILE DEDICATED REMINDER SECTIONS (Medicines, Hydration, Appointments, Daily Routine) */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "all", label: "All Reminders" },
          { id: "medicine", label: "💊 Medicines" },
          { id: "hydration", label: "💧 Hydration" },
          { id: "appointment", label: "📅 Appointments" },
          { id: "routine", label: "🕐 Daily Routine" },
        ].map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setTypeFilter(cat.id)}
            className={`px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
              typeFilter === cat.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-card border border-border text-foreground/80 hover:border-primary/50"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* NATURAL LANGUAGE AI REMINDER INPUT BAR (Section 5) */}
      <div className="rounded-3xl border-2 border-primary/30 bg-primary/5 p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-primary font-bold text-sm">
          <Sparkles className="h-4 w-4" /> AI Natural Language Reminder Input (बोलकर या लिखकर बनाएं)
        </div>

        <form onSubmit={handleNaturalLanguageSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Input
              value={naturalInput}
              onChange={(e) => setNaturalInput(e.target.value)}
              placeholder='Try: "Remind me to take medicine at 8 PM" or "Remind me tomorrow morning to buy rice and tea"'
              className="w-full h-14 rounded-2xl bg-card border-2 border-border text-base px-4 pr-14 shadow-xs"
            />
            <button
              type="button"
              onClick={handleStartVoiceInput}
              className={`absolute right-2 top-2 h-10 w-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                isListening
                  ? "bg-destructive text-white animate-pulse shadow-md"
                  : "hover:bg-secondary text-primary"
              }`}
              title="Tap to speak your reminder"
            >
              <Mic className="h-5 w-5" />
            </button>
          </div>
          <Button
            type="submit"
            disabled={!naturalInput.trim() || isAiProcessing}
            className="h-14 px-7 rounded-2xl font-black text-base shadow-sm gap-2"
          >
            <Sparkles className="h-5 w-5" /> Add with AI
          </Button>
        </form>

        {isListening && (
          <p className="text-xs font-bold text-destructive animate-pulse flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-destructive animate-ping" />
            Listening... Please speak your reminder now (e.g. "Remind me to take my medicine at 8 PM").
          </p>
        )}

        {/* Quick Suggestion Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-muted-foreground font-semibold">Quick templates:</span>
          <button
            type="button"
            onClick={() => setNaturalInput("Remind me to take my medicine at 8 PM")}
            className="px-3 py-1 rounded-full bg-card border border-border hover:border-primary text-foreground font-medium transition-all"
          >
            💊 Take medicine at 8 PM
          </button>
          <button
            type="button"
            onClick={() => setNaturalInput("Remind me tomorrow morning to buy rice and tea")}
            className="px-3 py-1 rounded-full bg-card border border-border hover:border-primary text-foreground font-medium transition-all"
          >
            🛍️ Buy rice and tea tomorrow
          </button>
          <button
            type="button"
            onClick={() => setNaturalInput("Remind me to go for a 20-minute walk at 5 PM")}
            className="px-3 py-1 rounded-full bg-card border border-border hover:border-primary text-foreground font-medium transition-all"
          >
            🚶 Evening walk at 5 PM
          </button>
          <button
            type="button"
            onClick={() => setNaturalInput("Remind me to drink warm water")}
            className="px-3 py-1 rounded-full bg-card border border-border hover:border-primary text-foreground font-medium transition-all"
          >
            💧 Drink warm water
          </button>
        </div>
      </div>

      {/* Reminders List */}
      <div className="space-y-4">
        {(() => {
          const rawList =
            activeTab === "all"
              ? allActiveReminders
              : activeTab === "today"
              ? todayReminders
              : activeTab === "upcoming"
              ? upcomingReminders
              : completedReminders;

          const currentList = rawList.filter((r) => {
            if (typeFilter === "all") return true;
            if (typeFilter === "medicine") return r.type === "medicine";
            if (typeFilter === "hydration") return r.type === "hydration";
            if (typeFilter === "appointment") return r.type === "appointment";
            if (typeFilter === "routine") return r.type === "routine" || r.type === "walking" || r.type === "meal";
            return true;
          });

          if (currentList.length === 0) {
            return (
              <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center space-y-2">
                <Bell className="h-10 w-10 text-primary/40 mx-auto" />
                <h4 className="text-base font-bold text-foreground">
                  {activeTab === "all"
                    ? "No reminders found."
                    : activeTab === "today"
                    ? "All clear for today! No pending reminders."
                    : activeTab === "upcoming"
                    ? "No upcoming reminders scheduled for future dates."
                    : "No completed reminders recorded yet today."}
                </h4>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  {activeTab === "today" || activeTab === "all"
                    ? "You are all caught up. Would you like to create a new reminder?"
                    : "Use the voice input or tap '+ New Reminder' above."}
                </p>
              </div>
            );
          }

          return currentList.map((rem) => {
            const isDoneToday = rem.last_done === todayStr;

              return (
                <motion.div
                  key={rem.id}
                  whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
                  transition={{ duration: 0.2 }}
                  className={`rounded-3xl border-2 bg-card p-5 shadow-xs flex flex-wrap items-center justify-between gap-4 transition-all ${
                    isDoneToday ? "opacity-70 border-success/30 bg-success/5" : "border-border hover:border-primary/50"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-13 h-13 rounded-2xl bg-secondary flex items-center justify-center shrink-0">
                      {getReminderIcon(rem)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4
                          className={`text-lg font-bold text-foreground ${
                            isDoneToday ? "line-through text-muted-foreground" : ""
                          }`}
                        >
                          {rem.title}
                        </h4>
                        {isDoneToday && (
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-success/20 text-success">
                            Completed Today
                          </span>
                        )}
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-secondary text-muted-foreground uppercase">
                          {rem.type}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground mt-1 font-medium">
                        <span className="flex items-center gap-1 font-bold text-primary">
                          <Clock className="h-4 w-4" /> {formatTime12h(rem.time, speechLocale || "en-IN")}
                        </span>
                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <Calendar className="h-3.5 w-3.5 text-primary" />
                          {rem.date === tomorrowStr ? "Tomorrow" : rem.date === todayStr ? "Today" : rem.date || "Daily"}
                        </span>
                        <span>• Repeat: {rem.repeat}</span>
                        {rem.notes && <span className="font-semibold text-foreground">• {rem.notes}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Actions: Snooze, Edit, Announce, Mark Done, Delete */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Snooze Dropdown / Buttons */}
                    <div className="flex items-center gap-1 bg-secondary/50 p-1 rounded-xl border border-border text-xs">
                      <span className="text-[10px] font-bold text-muted-foreground px-1.5 flex items-center gap-1">
                        <Timer className="h-3 w-3" /> Snooze:
                      </span>
                      <button
                        type="button"
                        onClick={() => store.snoozeReminder(rem.id, 10)}
                        className="px-2 py-1 rounded-lg hover:bg-card text-foreground font-bold transition-colors"
                        title="Snooze 10 minutes"
                      >
                        +10m
                      </button>
                      <button
                        type="button"
                        onClick={() => store.snoozeReminder(rem.id, 60)}
                        className="px-2 py-1 rounded-lg hover:bg-card text-foreground font-bold transition-colors"
                        title="Snooze 1 hour"
                      >
                        +1h
                      </button>
                      <button
                        type="button"
                        onClick={() => store.snoozeReminder(rem.id, 1440)}
                        className="px-2 py-1 rounded-lg hover:bg-card text-foreground font-bold transition-colors"
                        title="Snooze to tomorrow"
                      >
                        Tomorrow
                      </button>
                    </div>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleAnnounceReminder(rem)}
                      className="rounded-xl p-2 text-muted-foreground hover:text-foreground"
                      title="Speak reminder aloud"
                    >
                      <Volume2 className="h-5 w-5" />
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEdit(rem)}
                      className="rounded-xl p-2 text-muted-foreground hover:text-foreground"
                      title="Edit reminder"
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>

                    <Button
                      size="sm"
                      variant={isDoneToday ? "outline" : "default"}
                      onClick={() => {
                        if (!isDoneToday && rem.type === "medicine") {
                          const titleLow = (rem.title || "").toLowerCase();
                          const matchedMed =
                            store.medicines.find((m) =>
                              titleLow.includes(m.name.toLowerCase().split(" ")[0] || "___"),
                            ) || store.medicines[0];
                          if (matchedMed) {
                            setPhotoReminderState({ reminderId: rem.id, medicine: matchedMed });
                            return;
                          }
                        }
                        store.markReminderDone(rem.id);
                      }}
                      className="rounded-xl gap-1.5 font-bold cursor-pointer"
                    >
                      {!isDoneToday && rem.type === "medicine" ? (
                        <Camera className="h-4 w-4" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      {isDoneToday ? "Done" : rem.type === "medicine" ? "Photo & Done" : "Mark Done"}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => store.deleteReminder(rem.id)}
                      className="rounded-xl text-destructive hover:bg-destructive/10 p-2"
                      title="Delete reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </motion.div>
              );
            });
        })()}
      </div>

      {/* Add / Edit Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-xl space-y-4 animate-in zoom-in-95">
            <h3 className="text-2xl font-black text-foreground">
              {editingReminder ? "Edit Reminder" : "Create New Reminder"}
            </h3>

            <form onSubmit={handleSaveModal} className="space-y-4">
              <div>
                <Label>Reminder Title *</Label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Call daughter Sunita / Evening 20-min walk"
                  className="rounded-xl mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Scheduled Time</Label>
                  <Input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="rounded-xl mt-1"
                  />
                </div>
                <div>
                  <Label>Category</Label>
                  <Select value={type} onValueChange={(val: any) => setType(val)}>
                    <SelectTrigger className="rounded-xl mt-1">
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="medicine">Medicine</SelectItem>
                      <SelectItem value="hydration">Hydration</SelectItem>
                      <SelectItem value="walking">Walking</SelectItem>
                      <SelectItem value="routine">Daily Routine</SelectItem>
                      <SelectItem value="shopping">Shopping</SelectItem>
                      <SelectItem value="family_call">Family Call</SelectItem>
                      <SelectItem value="meal">Meals</SelectItem>
                      <SelectItem value="personal">Personal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Repeat Frequency</Label>
                  <Select value={repeat} onValueChange={(val: any) => setRepeat(val)}>
                    <SelectTrigger className="rounded-xl mt-1">
                      <SelectValue placeholder="Repeat" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="none">One-time only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Date (Optional)</Label>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="rounded-xl mt-1"
                  />
                </div>
              </div>

              <div>
                <Label>Notes & Items (Optional)</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Items: rice, tea, ginger / After lunch"
                  className="rounded-xl mt-1"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} className="rounded-xl">
                  Cancel
                </Button>
                <Button type="submit" className="font-bold rounded-xl px-6">
                  {editingReminder ? "Save Changes" : "Save Reminder"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Mandatory Wrapper Photo Modal for Medicine Reminders */}
      {photoReminderState && (
        <MedicinePhotoFlowModal
          medicine={photoReminderState.medicine}
          store={store}
          onClose={() => setPhotoReminderState(null)}
          onConfirmed={() => {
            store.markReminderDone(photoReminderState.reminderId);
          }}
        />
      )}
    </div>
  );
}
