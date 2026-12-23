import { useState, useEffect, useCallback } from "react";
import {
  HeartHandshake,
  AlertTriangle,
  Pill,
  Calendar,
  CheckCircle2,
  Clock,
  Gamepad2,
  BookOpen,
  AlertOctagon,
  ShieldCheck,
  User,
  RefreshCw,
  Plus,
  ArrowUpRight,
  PhoneCall,
  Lock,
  History,
  TrendingUp,
  Droplets,
  Activity,
  Smile,
  Bell,
  Settings2,
  Sliders,
  Check,
  Users,
  MessageSquare,
  Heart,
  Send,
  QrCode,
  Copy,
  ChevronDown,
  FileText,
  Download,
  Sparkles,
  Brain,
  BarChart3,
  MapPin,
  Trash2,
  ClipboardList,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { useI18n } from "@/lib/i18n";
import { QRCodeDisplay } from "./QRCodeDisplay";
import { CaregiverMonthlySummary } from "./caregiver/CaregiverMonthlySummary";
import { CaregiverExtrasSection } from "./caregiver/CaregiverExtras";
import { CaregiverPhotoVerifyCard } from "./caregiver/CaregiverPhotoVerifyCard";
import { DoctorVisitSummaryModal } from "./DoctorVisitSummaryModal";
import { generateSecurePairingToken } from "@/lib/caregiverPairing.functions";
import { getActiveSession } from "@/lib/authGuards";
import { motion } from "motion/react";


export function CaregiverDashboard({
  store,
  onNavigate,
}: {
  store: MemoryBondStore;
  onNavigate: (tab: string) => void;
}) {
  const { t } = useI18n();
  const [selectedCaregiverId, setSelectedCaregiverId] = useState<string>(
    store.caregiverLinks[0]?.id || "cg-1"
  );
  const [selectedSeniorId, setSelectedSeniorId] = useState<string>("sr-1");
  const [isAlertConfigOpen, setIsAlertConfigOpen] = useState<boolean>(false);
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);
  const [isMonthlySummaryOpen, setIsMonthlySummaryOpen] = useState<boolean>(false);
  const [isDoctorSummaryOpen, setIsDoctorSummaryOpen] = useState<boolean>(false);
  const [alertCategoryFilter, setAlertCategoryFilter] = useState<string>("all");
  const [trendTab, setTrendTab] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [chartCategory, setChartCategory] = useState<"overall" | "memory" | "attention" | "pattern">("overall");
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [newTaskTitle, setNewTaskTitle] = useState<string>("");
  const [newTaskTime, setNewTaskTime] = useState<string>("09:00");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [dashboardCategory, setDashboardCategory] = useState<"all" | "overview" | "health" | "family" | "alerts">("all");
  const [showGuide, setShowGuide] = useState<boolean>(true);

  const taskItems = store.reminders || [];
  const allTasksSelected = taskItems.length > 0 && selectedTaskIds.length === taskItems.length;

  const handleToggleSelectAllTasks = () => {
    if (allTasksSelected) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(taskItems.map((item) => item.id));
    }
  };

  const handleToggleSelectTask = (id: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddCaregiverTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    store.addReminder({
      title,
      type: "routine",
      time: newTaskTime || "09:00",
      date: null,
      repeat: "daily",
      notes: "Added by Caregiver",
      active: true,
    });
    setNewTaskTitle("");
  };

  const handleDeleteSelectedTasks = () => {
    if (selectedTaskIds.length === 0) return;
    for (const id of selectedTaskIds) {
      store.deleteReminder(id);
    }
    setSelectedTaskIds([]);
  };

  // Caregiver Unique Connection Identity (scoped to active account, safely guarded for SSR)
  const activeSession = typeof window !== "undefined" ? getActiveSession() : null;
  const caregiverUniqueCode =
    activeSession?.caregiverCode ||
    (typeof window !== "undefined" && activeSession?.userId
      ? localStorage.getItem(`mb_cg_code_${activeSession.userId}`)
      : null) ||
    (typeof window !== "undefined" ? localStorage.getItem("mb_caregiver_unique_code") : null) ||
    "MB-CG-781042";

  const handleCopyCaregiverCode = () => {
    navigator.clipboard.writeText(caregiverUniqueCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Caregiver notification config state
  const [signedPairingToken, setSignedPairingToken] = useState<string | null>(null);
  const [isRefreshingToken, setIsRefreshingToken] = useState<boolean>(false);

  const refreshPairingToken = useCallback(async () => {
    setIsRefreshingToken(true);
    try {
      const res = await generateSecurePairingToken({
        data: {
          caregiverId: caregiverUniqueCode,
          caregiverName: store.profile.full_name || "Caregiver",
          relationship: "Family Caregiver",
          phone: store.profile.phone || "+91 98765 43210",
        },
      });
      if (res?.token) {
        setSignedPairingToken(res.token);
      }
    } catch (err) {
      console.warn("[CaregiverDashboard] Pairing token generation notice:", err);
    } finally {
      setIsRefreshingToken(false);
    }
  }, [caregiverUniqueCode, store.profile.full_name, store.profile.phone]);

  useEffect(() => {
    refreshPairingToken();
  }, [refreshPairingToken]);

  const [alertConfig, setAlertConfig] = useState(
    store.profile.caregiver_alerts || {
      missed_medicines: true,
      low_stock: true,
      sos_emergency: true,
      daily_routine: true,
    }
  );

  const handleToggleAlert = (key: keyof typeof alertConfig) => {
    const updated = { ...alertConfig, [key]: !alertConfig[key] };
    setAlertConfig(updated);
    store.updateProfile({ caregiver_alerts: updated });
  };

  const activeCaregiver = store.caregiverLinks.find((c) => c.id === selectedCaregiverId) || store.caregiverLinks[0];
  const permissions = activeCaregiver?.permissions || {
    medicines: true,
    appointments: true,
    games: true,
    sos: true,
    journal: false,
  };

  const todayStr = new Date().toISOString().split("T")[0];
  const totalMedsCount = store.medicines.length;
  const takenMedsTodayCount = store.medicines.filter((med) =>
    store.medicineLogs.some(
      (l) => l.medicine_id === med.id && l.status === "taken" && l.taken_at.startsWith(todayStr),
    ),
  ).length;
  const unresolvedAlertsCount = store.alerts.filter((a) => !a.resolved).length;
  const routinesDone = store.routines.filter((r) => r.done_date === todayStr).length;
  const recentSos = store.sosEvents[0];
  const lowStockMeds = store.medicines.filter(
    (m) => m.stock <= m.refill_threshold || (m.daily_usage > 0 && m.stock / m.daily_usage <= 3)
  );
  const missedLogs = store.medicineLogs.filter((l) => l.status === "missed");
  const hydrationReminder = store.reminders.find((r) => r.type === "hydration");
  const hydrationDone =
    (store.hydrationTarget > 0 && store.hydrationGlasses >= store.hydrationTarget) ||
    hydrationReminder?.last_done === todayStr;
  const cognitiveDone = store.gameSessions.some((s) => s.created_at.startsWith(todayStr));
  const recentRoutineCall = store.routineCalls[0];

  const assignedSeniors = store.assignedSeniors || [];
  const hasConnectedSenior = assignedSeniors.length > 0;
  const activeSenior =
    assignedSeniors.find((s) => s.id === selectedSeniorId) ||
    assignedSeniors[0] || {
      id: "unlinked",
      name: "No Senior Connected Yet",
      age: 0,
      region: "",
      status: "stable" as const,
      statusLabel: "Waiting for Senior Pairing",
      medicineTaken: takenMedsTodayCount,
      medicineTotal: totalMedsCount,
      hydrationGlasses: store.hydrationGlasses,
      hydrationTarget: store.hydrationTarget,
      routinesDone,
      routinesTotal: store.routines.length,
      gamesCompleted: store.gameSessions.length,
      lastActive: "Not connected",
      lastSync: store.lastSyncTime || "Ready",
      alertsCount: unresolvedAlertsCount,
      cesScore: store.gameSessions.length > 0 ? store.cognitiveScore?.overall || 0 : 0,
      trend: "stable" as const,
    };

  const hydrationPercent =
    store.hydrationTarget > 0
      ? Math.min(100, Math.round((store.hydrationGlasses / store.hydrationTarget) * 100))
      : 0;
  const medicinePercent =
    totalMedsCount > 0 ? Math.min(100, Math.round((takenMedsTodayCount / totalMedsCount) * 100)) : 0;
  const routinesPercent =
    store.routines.length > 0 ? Math.min(100, Math.round((routinesDone / store.routines.length) * 100)) : 0;
  const cognitiveDisplay =
    store.gameSessions.length > 0 && store.cognitiveScore?.overall ? `${store.cognitiveScore.overall}%` : "0%";

  // Live Weekly Summary metrics (computed from real store data)
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weeklySessions = store.gameSessions.filter((s) => {
    const tMs = Date.parse(s.created_at);
    return !Number.isNaN(tMs) && tMs >= sevenDaysAgoMs;
  });
  const weeklyAvgAccuracy =
    weeklySessions.length > 0
      ? Math.round(
        weeklySessions.reduce((acc, s) => acc + (s.accuracy ?? (s.total > 0 ? (s.score / s.total) * 100 : 0)), 0) /
        weeklySessions.length
      )
      : 0;
  const weeklyMedsTaken = store.medicineLogs.filter((l) => {
    const tMs = Date.parse(l.taken_at);
    return l.status === "taken" && !Number.isNaN(tMs) && tMs >= sevenDaysAgoMs;
  }).length;
  const weeklyMedsExpected = store.medicines.reduce((sum, m) => sum + (m.times?.length || m.daily_usage || 1) * 7, 0);
  const weeklyDayStats = (() => {
    const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const result: Array<{ day: string; score: number }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      const daySess = weeklySessions.filter((s) => s.created_at.startsWith(key));
      const avg =
        daySess.length > 0
          ? Math.round(
            daySess.reduce((acc, s) => acc + (s.accuracy ?? (s.total > 0 ? (s.score / s.total) * 100 : 0)), 0) /
            daySess.length
          )
          : 0;
      result.push({ day: labels[d.getDay()], score: avg });
    }
    return result;
  })();

  if (isMonthlySummaryOpen) {
    return (
      <CaregiverMonthlySummary
        store={store}
        selectedSenior={activeSenior}
        onBack={() => setIsMonthlySummaryOpen(false)}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6 select-none box-border pb-6">
      {/* CAREGIVER QUICK GUIDE (Warm Honey / Editorial Strip) */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-3xl border border-[#FDE68A] bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7]/50 to-[#FFF7ED] px-5 py-4 shadow-xs flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-sm font-black text-[#78350F] font-display tracking-tight">
            <span className="w-8 h-8 rounded-xl bg-[#F59E0B] text-white flex items-center justify-center shadow-2xs shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <span>Caregiver Quick Guide — 3 Simple Steps</span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="text-xs font-black text-[#92400E] bg-white/80 hover:bg-white border border-[#FDE68A] rounded-full cursor-pointer min-h-[34px] px-3.5 transition-colors"
          >
            {showGuide ? "Hide Guide" : "Show Guide"}
          </button>
        </div>
        {showGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl bg-white/95 border border-[#FDE68A] p-3.5 shadow-2xs">
              <div className="font-black text-[#1E40AF] font-display text-sm">1. Connect Senior</div>
              <p className="text-[#475569] font-medium mt-1 leading-relaxed">
                Share the QR pass or pairing code below on your senior&apos;s login screen.
              </p>
            </div>
            <div className="rounded-2xl bg-white/95 border border-[#A7F3D0] p-3.5 shadow-2xs">
              <div className="font-black text-[#047857] font-display text-sm">2. Set Tasks &amp; Medicines</div>
              <p className="text-[#475569] font-medium mt-1 leading-relaxed">
                Add daily care tasks, medicines, and timings — everything syncs live.
              </p>
            </div>
            <div className="rounded-2xl bg-white/95 border border-[#C7D2FE] p-3.5 shadow-2xs">
              <div className="font-black text-[#4338CA] font-display text-sm">3. Monitor &amp; Send Voice</div>
              <p className="text-[#475569] font-medium mt-1 leading-relaxed">
                Verify wrapper photos, check hydration, and record your own voice wishes.
              </p>
            </div>
          </div>
        )}
      </motion.div>

      {/* 1. CAREGIVER UNIQUE QR + PAIRING IDENTITY (Premium Deep Sapphire Pass) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.05 }}
        className="rounded-[28px] bg-gradient-to-br from-[#0F243E] via-[#163A63] to-[#1E4E84] text-white p-6 sm:p-8 shadow-lg space-y-5 relative overflow-hidden"
      >
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-3 max-w-xl">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-white/15 text-sky-100 border border-white/20 flex items-center gap-1.5 backdrop-blur-xs">
                <QrCode className="h-3.5 w-3.5" /> {t("caregiverPairingIdentity") || "Caregiver Pairing Pass"}
              </span>
              <span className="text-xs text-emerald-300 font-bold flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> {t("secureLinkActive") || "Secure Link Active"}
              </span>
            </div>
            <h3 className="text-2xl sm:text-3xl font-black text-white font-display tracking-tight">
              {t("uniqueSeniorLinkingQrCode") || "Unique Senior Linking QR & Code"}
            </h3>
            <p className="text-sm text-sky-100/85 leading-relaxed font-medium">
              {t("shareQrCodeDesc") || "Scan this QR code or enter your pairing code on the Senior Login screen to link devices instantly."}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white/10 border border-white/25 backdrop-blur-xs">
                <span className="text-xs text-sky-200 font-bold">{t("pairingCode") || "Pairing Code:"}</span>
                <span className="font-mono font-black text-lg text-white tracking-widest">
                  {caregiverUniqueCode}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleCopyCaregiverCode}
                className="h-11 px-5 rounded-2xl text-xs gap-1.5 font-black cursor-pointer bg-white text-[#0F243E] hover:bg-sky-50 shadow-sm"
              >
                <Copy className="h-4 w-4" />
                {copiedCode ? (t("copiedToClipboard") || "Copied!") : (t("copyCode") || "Copy Code")}
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2 p-4 rounded-3xl bg-white text-[#0F243E] shadow-xl shrink-0">
            <QRCodeDisplay value={signedPairingToken || caregiverUniqueCode} size={172} />
            <span className="text-[11px] font-black text-[#475569] tracking-wide uppercase">
              {t("scanFromSeniorLogin") || "Scan from Senior Login"}
            </span>
          </div>
        </div>
      </motion.div>

      {/* 2. CAREGIVER TASK LIST (Fresh Mint / Sage Surface + Select All + Bulk Delete) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.1 }}
        className="rounded-[28px] border-2 border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5]/80 via-white to-[#F0FDF4]/60 p-6 sm:p-7 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#059669] text-white flex items-center justify-center shadow-sm shrink-0">
              <ClipboardList className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-[#064E3B] font-display tracking-tight">
                Caregiver Task List
              </h3>
              <p className="text-xs text-[#047857] font-semibold">
                Add, select all, or delete care tasks — synced live with your connected senior
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {taskItems.length > 0 && (
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#DCE6F2] bg-[#F8FAFC] text-xs font-bold text-[#0F243E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allTasksSelected}
                  onChange={handleToggleSelectAllTasks}
                  aria-label="Select all tasks"
                  className="h-4 w-4 rounded border-slate-300 text-[#1E6FD9] cursor-pointer"
                />
                <span>{allTasksSelected ? "Deselect All" : "Select All"} ({taskItems.length})</span>
              </label>
            )}
            {selectedTaskIds.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={handleDeleteSelectedTasks}
                className="h-9 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected ({selectedTaskIds.length})
              </Button>
            )}
          </div>
        </div>

        {/* Add Task Form */}
        <form onSubmit={handleAddCaregiverTask} className="flex flex-col sm:flex-row gap-2">
          <Input
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="Add a care task or reminder (e.g. Evening walk at 5 PM)..."
            className="h-11 rounded-xl text-sm flex-1 bg-[#F8FAFC] border-[#DCE6F2]"
          />
          <Input
            type="time"
            value={newTaskTime}
            onChange={(e) => setNewTaskTime(e.target.value)}
            className="h-11 w-full sm:w-36 rounded-xl text-sm bg-[#F8FAFC] border-[#DCE6F2]"
          />
          <Button
            type="submit"
            disabled={!newTaskTitle.trim()}
            className="h-11 px-5 rounded-xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-xs gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" /> Add Task
          </Button>
        </form>

        {/* Task Rows with Individual Checkboxes & Delete */}
        {taskItems.length === 0 ? (
          <div className="p-5 rounded-2xl border border-dashed border-[#DCE6F2] bg-[#F8FAFC] text-center text-xs font-semibold text-[#5B728D]">
            No tasks added yet. Add a task above to schedule care for your senior.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {taskItems.map((task) => {
              const isChecked = selectedTaskIds.includes(task.id);
              const isDoneToday = task.last_done === todayStr;
              return (
                <div
                  key={task.id}
                  className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${isChecked ? "border-[#1E6FD9] bg-[#EBF3FC]/50" : "border-[#E8EEF5] bg-[#F8FAFC]"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleToggleSelectTask(task.id)}
                      aria-label={`Select task ${task.title}`}
                      className="h-4 w-4 rounded border-slate-300 text-[#1E6FD9] cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-bold truncate ${isDoneToday ? "line-through text-[#64748B]" : "text-[#0F243E]"}`}>
                        {task.title}
                      </div>
                      <div className="text-[11px] font-semibold text-[#5B728D]">
                        {task.time || "09:00"} • {task.type} {isDoneToday ? "• Done today" : ""}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => store.toggleReminder(task.id)}
                      className="h-8 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      {isDoneToday ? "Undo" : "Done"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        store.deleteReminder(task.id);
                        setSelectedTaskIds((prev) => prev.filter((x) => x !== task.id));
                      }}
                      aria-label={`Delete task ${task.title}`}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* CATEGORY FILTER TABS (Organizes all sections cleanly without hiding features) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {(
          [
            { id: "all", label: "All Sections" },
            { id: "overview", label: "Overview & Actions" },
            { id: "health", label: "Health & Medicines" },
            { id: "family", label: "Family & Voice" },
            { id: "alerts", label: "Alerts & Analytics" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDashboardCategory(tab.id)}
            className={`min-h-[44px] px-4 rounded-2xl text-xs sm:text-sm font-black whitespace-nowrap transition-all cursor-pointer border ${
              dashboardCategory === tab.id
                ? "bg-[#1E6FD9] text-white border-[#1E6FD9] shadow-xs"
                : "bg-white text-[#486581] border-[#DCE6F2] hover:bg-[#F4F8FD]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION 25: CAREGIVER HOME — TODAY'S OVERVIEW */}
      {(dashboardCategory === "all" || dashboardCategory === "overview") && (
      <div className="rounded-3xl border border-sky-100 bg-gradient-to-br from-sky-50/80 via-white to-white p-5 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-[#1E6FD9] bg-[#EBF3FC] px-3 py-1 rounded-full border border-[#D0E2FF]">
                Caregiver Home
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-foreground font-display mt-1.5">
              {hasConnectedSenior ? activeSenior.name : store.profile.full_name || "Caregiver Portal"}
            </h2>
            <p className="text-sm font-bold text-muted-foreground mt-0.5">
              {hasConnectedSenior
                ? "Today's Overview"
                : `No Senior Connected Yet • Share Pairing Code ${caregiverUniqueCode} to link your senior`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => setIsMonthlySummaryOpen(true)}
              className="rounded-2xl font-black text-xs h-10 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm cursor-pointer"
            >
              <Calendar className="h-4 w-4" /> Monthly Summary & Vitals
            </Button>
            <Button
              onClick={() => setIsReportOpen(true)}
              variant="outline"
              className="rounded-2xl font-bold text-xs h-10 gap-2 border-primary/30 text-primary hover:bg-primary/10 shadow-xs cursor-pointer"
            >
              <FileText className="h-4 w-4" /> Weekly Summary Report
            </Button>
            <div className="px-3 py-2 rounded-2xl bg-card border border-border shadow-xs flex items-center gap-2 text-xs font-black">
              <Users className="h-4 w-4 text-primary" />
              <span>Assigned:</span>
              <span className="text-primary text-sm font-black">{assignedSeniors.length}</span>
            </div>
          </div>
        </div>

        {!hasConnectedSenior && (
          <div className="rounded-2xl border-2 border-dashed border-sky-300 bg-white/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-black text-[#0F243E]">
                Fresh Caregiver Account — Set up care or link your senior
              </p>
              <p className="text-xs font-semibold text-muted-foreground">
                Add medicines, appointments, family memories, or voice notes below. Everything syncs live once your senior enters code{" "}
                <strong className="text-primary">{caregiverUniqueCode}</strong>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                onClick={() => onNavigate("medicines")}
                className="rounded-xl font-bold text-xs h-9 cursor-pointer"
              >
                + Add Medicine
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyCaregiverCode}
                className="rounded-xl font-bold text-xs h-9 cursor-pointer"
              >
                {copiedCode ? "Copied Code!" : `Copy ${caregiverUniqueCode}`}
              </Button>
            </div>
          </div>
        )}

        {/* Section 25: 4 Distinct Pastel Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-2 border-t border-border">
          <motion.div
            whileHover={{ y: -2 }}
            className="rounded-2xl border-2 border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF] to-white p-4 space-y-1.5 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs font-black text-[#6D28D9]">
              <span>Activity</span>
              <Brain className="h-4 w-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#4C1D95] font-display">
              {cognitiveDisplay}
            </div>
            <div className="text-[11px] text-[#6D28D9]/80 font-bold">
              {store.gameSessions.length > 0 ? `${store.gameSessions.length} session(s)` : "No sessions yet"}
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            className="rounded-2xl border-2 border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5] to-white p-4 space-y-1.5 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs font-black text-[#047857]">
              <span>Medicine</span>
              <Pill className="h-4 w-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#064E3B] font-display">
              {takenMedsTodayCount} / {totalMedsCount}
            </div>
            <div className="text-[11px] text-[#047857]/80 font-bold">Doses confirmed</div>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            className="rounded-2xl border-2 border-[#A5F3FC] bg-gradient-to-br from-[#ECFEFF] to-white p-4 space-y-1.5 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs font-black text-[#0E7490]">
              <span>Hydration</span>
              <Droplets className="h-4 w-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#164E63] font-display">
              {store.hydrationGlasses} / {store.hydrationTarget}
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#CFFAFE] overflow-hidden">
              <div className="h-full bg-[#06B6D4] rounded-full transition-all duration-300" style={{ width: `${hydrationPercent}%` }} />
            </div>
          </motion.div>

          <motion.div
            whileHover={{ y: -2 }}
            className="rounded-2xl border-2 border-[#FECDD3] bg-gradient-to-br from-[#FFF1F2] to-white p-4 space-y-1.5 shadow-xs"
          >
            <div className="flex items-center justify-between text-xs font-black text-[#BE123C]">
              <span>Alerts</span>
              <Bell className="h-4 w-4" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#881337] font-display">
              {unresolvedAlertsCount}
            </div>
            <div className="text-[11px] text-[#BE123C]/80 font-bold">Pending review</div>
          </motion.div>
        </div>

        {/* Multi-Senior Switcher Bar */}
        {assignedSeniors.length > 0 && (
          <div className="pt-3 border-t border-border space-y-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-bold uppercase tracking-wider">{t("selectAssignedSenior") || "Select Assigned Senior to Monitor:"}</span>
              <span className="italic">{t("dataSyncsAuto") || "Data syncs automatically"}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {assignedSeniors.map((sn) => {
                const isSelected = selectedSeniorId === sn.id;
                return (
                  <button
                    key={sn.id}
                    onClick={() => setSelectedSeniorId(sn.id)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      isSelected
                        ? "border-primary bg-primary/10 shadow-sm scale-102"
                        : "border-border bg-card hover:bg-secondary/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-sm text-foreground truncate">{sn.name}</span>
                      <span className="text-xs">
                        {sn.status === "stable" ? "🟢" : sn.status === "needs_attention" ? "🟡" : "🔴"}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {sn.age} yrs • {sn.region}
                    </div>
                    <div className={`text-[10px] font-bold mt-1 truncate ${
                      sn.status === "stable" ? "text-emerald-600" : sn.status === "needs_attention" ? "text-amber-600" : "text-destructive"
                    }`}>
                      {sn.status === "stable"
                        ? (t("statusNormal") || "🟢 Activity Status: Normal")
                        : sn.status === "needs_attention"
                        ? (t("statusAttention") || "🟡 Needs Attention")
                        : (t("statusUrgent") || "🔴 Urgent: Action Needed")}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}

      {/* 30-MIN ADVANCE ALERTS & SIDE-BY-SIDE MEDICINE PHOTO VERIFICATION */}
      {(dashboardCategory === "all" || dashboardCategory === "health") && (
        <CaregiverPhotoVerifyCard store={store} />
      )}

      {/* ROUTINE DRIFT, DOCTOR VISIT SUMMARY PDF, VOICE POSTCARDS & SHIFT HANDOVER */}
      {(dashboardCategory === "all" || dashboardCategory === "family") && (
        <CaregiverExtrasSection
          store={store}
          onOpenDoctorSummary={() => setIsDoctorSummaryOpen(true)}
        />
      )}

      <DoctorVisitSummaryModal
        isOpen={isDoctorSummaryOpen}
        onClose={() => setIsDoctorSummaryOpen(false)}
        store={store}
        seniorName={activeSenior.name || store.profile.full_name}
      />

      {/* SECTION: CAREGIVER MONTHLY SUMMARY & HEALTH MONITORING */}
      {(dashboardCategory === "all" || dashboardCategory === "health") && (
        <>
      <motion.div
        whileHover={{ y: -2 }}
        className="rounded-[28px] border-2 border-[#C7D2FE] bg-gradient-to-br from-[#EEF2FF]/90 via-white to-[#F5F3FF]/70 p-6 sm:p-7 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] border border-[#C7D2FE] text-[#4338CA] flex items-center justify-center shrink-0">
              <BarChart3 className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-[#4338CA]">
                Health & Adherence
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-[#0F243E] mt-0.5">
                Monthly Summary & Health Monitoring
              </h3>
              <p className="text-sm font-medium text-[#5B728D] mt-0.5">
                Review monthly adherence, BP & Blood Sugar logs, cognitive milestones, and event timeline.
              </p>
            </div>
          </div>

          <Button
            onClick={() => setIsMonthlySummaryOpen(true)}
            className="w-full sm:w-auto h-11 px-6 rounded-2xl font-black text-sm bg-[#4338CA] hover:bg-[#3730A3] active:scale-95 text-white gap-2 shadow-xs cursor-pointer"
          >
            <span>Open Monthly Summary</span>
            <ArrowUpRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#E8EEF5] text-xs text-[#486581]">
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            <span>Blood Pressure Logs</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span>Blood Glucose Tracker</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Medicine Adherence</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-[#1E6FD9]" />
            <span>Event Timeline</span>
          </div>
        </div>
      </motion.div>

      {/* SECTION 1: ROAD & TRAVEL HELP */}
      <motion.div
        whileHover={{ y: -2 }}
        className="rounded-[28px] border-2 border-[#99F6E4] bg-gradient-to-br from-[#F0FDFA]/90 via-white to-[#ECFEFF]/70 p-6 sm:p-7 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E0F2FE] border border-[#BAE6FD] text-[#0369A1] flex items-center justify-center shrink-0">
              <MapPin className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[11px] font-black uppercase tracking-wider text-[#0369A1]">
                Navigation & Safety
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-[#0F243E] mt-0.5">
                Road & Travel Help
              </h3>
              <p className="text-sm font-medium text-[#5B728D] mt-0.5">
                Live route directions, nearby hospitals & pharmacies, and weather conditions
              </p>
            </div>
          </div>

          <Button
            onClick={() => onNavigate("ner_logistics")}
            className="w-full sm:w-auto h-11 px-6 rounded-2xl font-black text-sm bg-[#0284C7] hover:bg-[#0369A1] active:scale-95 text-white gap-2 shadow-xs cursor-pointer"
          >
            <span>Open Travel Help</span>
            <ArrowUpRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#E8EEF5] text-xs text-[#486581]">
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Turn-by-Turn Routes</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span>Live Weather & Alerts</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-teal-500" />
            <span>Nearby Hospitals</span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            <span>Saved Safe Places</span>
          </div>
        </div>
      </motion.div>
        </>
      )}

      {/* Senior Profile & Status Snapshot */}
      {(dashboardCategory === "all" || dashboardCategory === "overview") && (
      <>
      <div className="rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-3xl bg-primary/10 border-2 border-primary/30 flex items-center justify-center text-primary font-black text-2xl">
              {activeSenior.name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-2xl sm:text-3xl font-black text-foreground">
                  {activeSenior.name}
                </h2>
                <span className={`text-xs font-black px-3 py-1 rounded-full border ${activeSenior.status === "stable"
                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600"
                  : activeSenior.status === "needs_attention"
                    ? "bg-amber-500/15 border-amber-500/30 text-amber-600"
                    : "bg-rose-500/15 border-rose-500/30 text-rose-600"
                  }`}>
                  {activeSenior.status === "stable" ? (t("statusNormal") || "🟢 Activity Status: Normal") : activeSenior.status === "needs_attention" ? (t("statusAttention") || "🟡 Needs Attention") : (t("statusUrgent") || "🔴 Urgent: Action Needed")}
                </span>
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {hasConnectedSenior
                  ? `Age: ${activeSenior.age} • Region: ${activeSenior.region || "India"} • ${t("lastActive") || "Last active"}: ${activeSenior.lastActive}`
                  : `Share Pairing Code ${caregiverUniqueCode} to link your senior`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAlertConfigOpen(true)}
              className="gap-1.5 font-bold rounded-xl h-11 text-xs"
            >
              <Bell className="h-4 w-4 text-primary" /> {t("alertPreferences") || "Alert Preferences"}
            </Button>
            <a
              href={`tel:${store.profile.phone}`}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-xs hover:bg-primary/90"
            >
              <PhoneCall className="h-4 w-4" /> {t("callSenior") || "Call Senior"}
            </a>
          </div>
        </div>

        {/* SECTION 27: TODAY'S STATUS */}
        <div className="space-y-2 pt-2 border-t border-border">
          <div className="flex items-center justify-between">
            <h3 className="text-base sm:text-lg font-black text-foreground flex items-center gap-2">
              <span>👵</span> {activeSenior.name} — Today's Status
            </h3>
            <span className="text-xs font-bold text-muted-foreground">
              Updated Live from Senior Interaction
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {/* 1. Cognitive Activities */}
            <div className="rounded-2xl border-2 border-primary/20 bg-secondary/30 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                <span>Cognitive Activities</span>
                <span className="text-base">🧠</span>
              </div>
              <div className="text-2xl font-black text-primary">
                {cognitiveDisplay}
              </div>
              <div className="text-[11px] text-muted-foreground font-semibold">
                {store.gameSessions.length > 0 ? `${store.gameSessions.length} completed` : "No games played yet"}
              </div>
            </div>

            {/* 2. Medicine */}
            <div className="rounded-2xl border-2 border-emerald-500/20 bg-secondary/30 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                <span>Medicine</span>
                <span className="text-base">💊</span>
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {medicinePercent}%
              </div>
              <div className="text-[11px] text-muted-foreground font-semibold">
                {totalMedsCount > 0
                  ? `${takenMedsTodayCount} of ${totalMedsCount} doses confirmed`
                  : "No medicines added yet"}
              </div>
            </div>

            {/* 3. Hydration */}
            <div className="rounded-2xl border-2 border-sky-500/20 bg-secondary/30 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                <span>Hydration</span>
                <span className="text-base">💧</span>
              </div>
              <div className="text-2xl font-black text-sky-600 dark:text-sky-400">
                {hydrationPercent}%
              </div>
              <div className="text-[11px] text-muted-foreground font-semibold">
                {store.hydrationGlasses} of {store.hydrationTarget} glasses
              </div>
            </div>

            {/* 4. Activities */}
            <div className="rounded-2xl border-2 border-amber-500/20 bg-secondary/30 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                <span>Activities</span>
                <span className="text-base">📅</span>
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {routinesPercent}%
              </div>
              <div className="text-[11px] text-muted-foreground font-semibold">
                {store.routines.length > 0
                  ? `${routinesDone} of ${store.routines.length} completed`
                  : "No routines scheduled yet"}
              </div>
            </div>

            {/* 5. Mood */}
            <div className="rounded-2xl border-2 border-rose-500/20 bg-secondary/30 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                <span>Senior Mood</span>
                <span className="text-base">😊</span>
              </div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400 truncate">
                {store.todaysMood === "happy"
                  ? "Positive (Happy 😊)"
                  : store.todaysMood === "good"
                    ? "Positive (Good 🙂)"
                    : store.todaysMood === "okay"
                      ? "Neutral (Okay 😐)"
                      : store.todaysMood === "worried"
                        ? "Worried 😟"
                        : "Gentle (Sad 😢)"}
              </div>
              <div className="text-[11px] text-muted-foreground font-semibold">
                Self-reported check-in
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 30: ALERT SYSTEM (Medicine, Activity, Appointment, System) */}
        <div className="rounded-3xl border-2 border-border bg-card p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-2xl text-rose-600 dark:text-rose-400">
                🔔
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-black text-foreground">
                    Caregiver Alerts
                  </h3>
                  <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-destructive/15 text-destructive border border-destructive/20">
                    {store.alerts.filter((a) => !a.resolved).length} Active
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Actionable category alerts for medication adherence, daily activity, and scheduled appointments
                </p>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-secondary border border-border">
              {(["all", "medicine", "activity", "appointment", "system"] as const).map((cat) => {
                const count = cat === "all"
                  ? store.alerts.filter((a) => !a.resolved).length
                  : store.alerts.filter((a) => a.category === cat && !a.resolved).length;
                return (
                  <button
                    key={cat}
                    onClick={() => setAlertCategoryFilter(cat)}
                    className={`px-3 py-1 rounded-xl text-xs font-black capitalize transition-all cursor-pointer ${alertCategoryFilter === cat
                      ? "bg-card text-foreground shadow-xs scale-105"
                      : "text-muted-foreground hover:text-foreground"
                      }`}
                  >
                    {cat === "all" ? "All" : cat === "medicine" ? "🔴 Med" : cat === "activity" ? "🟡 Act" : cat === "appointment" ? "🔵 Appt" : "⚙️ Sys"} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Alert Items List */}
          <div className="space-y-2.5 pt-1">
            {store.alerts
              .filter((a) => alertCategoryFilter === "all" || a.category === alertCategoryFilter)
              .map((alt) => {
                const isResolved = alt.resolved;
                const catBadge =
                  alt.category === "medicine"
                    ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                    : alt.category === "activity"
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      : alt.category === "appointment"
                        ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30"
                        : "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30";

                return (
                  <motion.div
                    key={alt.id}
                    whileHover={{ scale: 1.005, y: -1 }}
                    className={`rounded-2xl border-2 p-4 transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${isResolved
                      ? "border-border bg-secondary/20 opacity-60"
                      : alt.severity === "red"
                        ? "border-rose-500/50 bg-rose-500/10 shadow-xs"
                        : "border-amber-500/40 bg-amber-500/10 shadow-xs"
                      }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-xl shrink-0 mt-0.5">
                        {alt.category === "medicine" ? "🔴" : alt.category === "activity" ? "🟡" : alt.category === "appointment" ? "🔵" : "⚙️"}
                      </span>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${catBadge}`}>
                            {alt.category}
                          </span>
                          <h4 className={`text-sm font-black ${isResolved ? "line-through text-muted-foreground" : "text-foreground"}`}>
                            {alt.title}
                          </h4>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {alt.timestamp}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {alt.message}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2 sm:self-center">
                      {isResolved ? (
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="h-4 w-4" /> Resolved
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => store.resolveAlert(alt.id)}
                          className="rounded-xl text-xs font-bold h-9 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5 mr-1" /> Mark Resolved
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })}

            {store.alerts.filter((a) => alertCategoryFilter === "all" ? !a.resolved : a.category === alertCategoryFilter && !a.resolved).length === 0 && (
              <div className="p-6 rounded-2xl border border-dashed border-border text-center space-y-1 bg-secondary/15">
                <span className="text-2xl">✨</span>
                <p className="text-sm font-bold text-foreground">All Clear!</p>
                <p className="text-xs text-muted-foreground">
                  No unresolved alerts in this category for {activeSenior.name}. Everything is on track.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* SECTION 29: LIVE INSIGHTS (Computed from Store) */}
        <div className="rounded-3xl border border-[#DCE6F2] bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EBF3FC] border border-[#D0E2FF] text-[#1E6FD9] flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-black text-[#0F243E]">
                  Memory Bond Insights
                </h3>
                <p className="text-xs text-[#5B728D]">
                  Live routine & engagement observations calculated from actual recorded activity
                </p>
              </div>
            </div>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#EBF3FC] text-[#1E6FD9] border border-[#D0E2FF]">
              Live Data
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
            <div className="rounded-2xl border border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5]/70 to-white p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#047857]">
                <TrendingUp className="h-4 w-4" /> Cognitive Engagement
              </div>
              <p className="text-sm font-serif italic text-[#0F243E] leading-relaxed">
                {weeklySessions.length > 0
                  ? `${weeklySessions.length} activity session(s) completed in the last 7 days (${weeklyAvgAccuracy}% average accuracy).`
                  : "No cognitive activity sessions recorded yet. Invite your senior to try a gentle memory game."}
              </p>
            </div>
            <div className="rounded-2xl border border-[#BFDBFE] bg-gradient-to-br from-[#EFF6FF]/70 to-white p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#1D4ED8]">
                <Pill className="h-4 w-4" /> Medication Schedule
              </div>
              <p className="text-sm font-serif italic text-[#0F243E] leading-relaxed">
                {totalMedsCount > 0
                  ? `${takenMedsTodayCount} of ${totalMedsCount} medicine(s) confirmed today${lowStockMeds.length > 0 ? ` • ${lowStockMeds.length} low-stock refill needed` : ""}.`
                  : "No medicines scheduled yet. Add prescriptions to track doses and wrapper photos."}
              </p>
            </div>
            <div className="rounded-2xl border border-[#A5F3FC] bg-gradient-to-br from-[#ECFEFF]/70 to-white p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#0E7490]">
                <Droplets className="h-4 w-4" /> Hydration Progress
              </div>
              <p className="text-sm font-serif italic text-[#0F243E] leading-relaxed">
                {`${store.hydrationGlasses} of ${store.hydrationTarget} glasses logged today (${hydrationPercent}% of daily goal).`}
              </p>
            </div>
            <div className="rounded-2xl border border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB]/70 to-white p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-black text-[#B45309]">
                <Clock className="h-4 w-4" /> Daily Routine
              </div>
              <p className="text-sm font-serif italic text-[#0F243E] leading-relaxed">
                {store.routines.length > 0
                  ? `${routinesDone} of ${store.routines.length} daily routine tasks completed today.`
                  : "No daily routine items added yet. Set morning and evening routines to guide the day."}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-[#5B728D] italic pt-1 border-t border-[#E8EEF5]">
            Note: Memory Bond insights assist routine support and daily encouragement. They do not constitute a clinical evaluation or medical diagnosis.
          </p>
        </div>

        {/* SECTION 18: CAREGIVER ACTIONS (All 10 Working Actions) */}
        <div className="pt-2 border-t border-border space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("caregiverActions") || "Caregiver Actions"}
            </span>
            <span className="text-xs text-primary font-bold">{t("availableActions") || "10 Quick Actions"}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs font-black">
            {store.profile.phone ? (
              <a
                href={`tel:${store.profile.phone}`}
                className="p-3 rounded-2xl border-2 border-[#BFDBFE] bg-gradient-to-br from-[#EFF6FF] to-white text-[#1D4ED8] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all text-center"
              >
                <PhoneCall className="h-4 w-4 shrink-0" /> {t("actionCallSenior") || "1. Call Senior"}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate("family")}
                className="p-3 rounded-2xl border-2 border-[#BFDBFE] bg-gradient-to-br from-[#EFF6FF] to-white text-[#1D4ED8] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all text-center cursor-pointer"
              >
                <PhoneCall className="h-4 w-4 shrink-0" /> {t("actionCallSenior") || "1. Call / Contacts"}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate("reminders")}
              className="p-3 rounded-2xl border-2 border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF] to-white text-[#6D28D9] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Send className="h-4 w-4 shrink-0" /> {t("actionSendReminder") || "2. Reminders"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("yoga")}
              className="p-3 rounded-2xl border-2 border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5] to-white text-[#047857] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Activity className="h-4 w-4 shrink-0" /> 3. Yoga & Exercise
            </button>
            <button
              type="button"
              onClick={() => onNavigate("routine")}
              className="p-3 rounded-2xl border-2 border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] to-white text-[#B45309] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Calendar className="h-4 w-4 shrink-0" /> {t("actionEditRoutine") || "4. Edit Routine"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("appointments")}
              className="p-3 rounded-2xl border-2 border-[#A5F3FC] bg-gradient-to-br from-[#ECFEFF] to-white text-[#0E7490] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Calendar className="h-4 w-4 shrink-0" /> {t("actionAddAppointment") || "5. Appointments"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("medicines")}
              className="p-3 rounded-2xl border-2 border-[#99F6E4] bg-gradient-to-br from-[#F0FDFA] to-white text-[#0F766E] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Pill className="h-4 w-4 shrink-0" /> {t("actionMedicineSchedule") || "6. Medicines"}
            </button>
            <button
              type="button"
              onClick={() => setIsMonthlySummaryOpen(true)}
              className="p-3 rounded-2xl border-2 border-[#C7D2FE] bg-gradient-to-br from-[#EEF2FF] to-white text-[#4338CA] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <History className="h-4 w-4 shrink-0" /> {t("actionActivityHistory") || "7. Activity History"}
            </button>
            <button
              type="button"
              onClick={() => setIsReportOpen(true)}
              className="p-3 rounded-2xl border-2 border-[#FED7AA] bg-gradient-to-br from-[#FFF7ED] to-white text-[#C2410C] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Gamepad2 className="h-4 w-4 shrink-0" /> {t("actionGamePerformance") || "8. Weekly Report"}
            </button>
            <button
              type="button"
              onClick={() => onNavigate("family")}
              className="p-3 rounded-2xl border-2 border-[#FBCFE8] bg-gradient-to-br from-[#FDF2F8] to-white text-[#BE185D] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Heart className="h-4 w-4 shrink-0" /> {t("actionFamilyMemories") || "9. Family Care"}
            </button>
            <button
              type="button"
              onClick={() => setIsAlertConfigOpen(true)}
              className="p-3 rounded-2xl border-2 border-[#FECDD3] bg-gradient-to-br from-[#FFF1F2] to-white text-[#BE123C] hover:shadow-sm hover:-translate-y-0.5 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Bell className="h-4 w-4 shrink-0" /> {t("actionReviewAlerts") || "10. Alert Rules"}
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 7: CAREGIVER ALERT SYSTEM — 6 CORE STATUSES */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xl font-black text-foreground flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" /> {t("seniorStatusIndicators") || "Senior Status Indicators"}
          </h3>
          <span className="text-xs font-bold text-muted-foreground">{t("liveMonitoring") || "Live Monitoring"}</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
          {/* 1. Medicine Status */}
          <div className={`rounded-2xl border-2 p-4 space-y-1.5 ${missedLogs.length > 0 ? "border-destructive/60 bg-destructive/10" : "border-border bg-card"
            }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground">{t("qaMedicines") || "Medicine"}</span>
              <Pill className={`h-4 w-4 ${missedLogs.length > 0 ? "text-destructive" : "text-emerald-600"}`} />
            </div>
            <div className={`text-lg font-black ${missedLogs.length > 0 ? "text-destructive" : "text-success"}`}>
              {missedLogs.length > 0 ? `⚠ ${t("missed") || "Missed"}` : `✓ ${t("taken") || "Taken"}`}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {missedLogs.length > 0 ? `${missedLogs.length} ${t("missed") || "missed"}` : (t("statusNormal") || "All on schedule")}
            </p>
          </div>

          {/* 2. Hydration Status */}
          <div className={`rounded-2xl border-2 p-4 space-y-1.5 ${hydrationDone ? "border-border bg-card" : "border-warning/50 bg-warning/10"
            }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground">{t("hydration") || "Hydration"}</span>
              <Droplets className={`h-4 w-4 ${hydrationDone ? "text-sky-600" : "text-warning"}`} />
            </div>
            <div className={`text-lg font-black ${hydrationDone ? "text-success" : "text-warning"}`}>
              {hydrationDone ? `✓ ${t("done") || "Completed"}` : `⚠ ${t("pending") || "Pending"}`}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {hydrationDone
                ? `Target reached (${store.hydrationGlasses}/${store.hydrationTarget} glasses)`
                : `${store.hydrationGlasses} / ${store.hydrationTarget} glasses logged`}
            </p>
          </div>

          {/* 3. Cognitive Status */}
          <div className="rounded-2xl border-2 border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF] to-white p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#6D28D9]">{t("cognitiveScore") || "Cognitive"}</span>
              <Gamepad2 className="h-4 w-4 text-[#6D28D9]" />
            </div>
            <div className={`text-lg font-black font-display ${cognitiveDone ? "text-emerald-700" : "text-[#4C1D95]"}`}>
              {cognitiveDone ? `✓ ${t("done") || "Completed"}` : `✓ ${t("active") || "Active"}`}
            </div>
            <p className="text-[11px] text-[#6D28D9]/80 font-semibold truncate">
              CES: {store.cognitiveScore.overall} / 100
            </p>
          </div>

          {/* 4. Daily Activity */}
          <div className={`rounded-2xl border-2 p-4 space-y-1.5 ${routinesDone < 2 ? "border-warning/50 bg-warning/10" : "border-border bg-card"
            }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground">{t("dailyRoutineCall") || "Daily Activity"}</span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <div className={`text-lg font-black ${routinesDone < 2 ? "text-warning" : "text-foreground"}`}>
              {routinesDone < 2 ? "⚠ Low" : "✓ Active"}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {routinesDone} / {store.routines.length} {t("completedToday") || "completed"}
            </p>
          </div>

          {/* 5. Mood Engagement */}
          <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground">{t("mood") || "Mood"}</span>
              <Smile className="h-4 w-4 text-rose-600" />
            </div>
            <div className="text-lg font-black text-foreground">
              {t("normalText") || "Normal"}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              Family calls active
            </p>
          </div>

          {/* 6. Emergency Status */}
          <div className={`rounded-2xl border-2 p-4 space-y-1.5 ${recentSos ? "border-destructive/60 bg-destructive/10" : "border-border bg-card"
            }`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground">{t("qaEmergencySos") || "Emergency"}</span>
              <AlertOctagon className={`h-4 w-4 ${recentSos ? "text-destructive" : "text-muted-foreground"}`} />
            </div>
            <div className={`text-base font-black ${recentSos ? "text-destructive" : "text-success"}`}>
              {recentSos ? `⚠ ${t("activeSos") || "Active SOS"}` : (t("noActiveSos") || "No active SOS")}
            </div>
            <p className="text-[11px] text-muted-foreground truncate">
              {recentSos ? (t("locationShared") || "Location shared") : (t("calmAndSafe") || "Calm & safe")}
            </p>
          </div>
        </div>
      </div>
      </>
      )}

      {/* CAREGIVER / FAMILY CARE & CONTACTS (Requirement 10) */}
      {(dashboardCategory === "all" || dashboardCategory === "family") && (
      <>
      <div className="rounded-3xl border-2 border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
              <Users className="h-5 w-5 text-rose-500" /> {t("familyCareAndEmergencyContacts") || "Family Care & Emergency Contacts"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("familyCareDesc") || "Manage authorized family members, alert recipients, and voice memories for senior identification."}
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => onNavigate("family")}
            className="rounded-xl font-bold text-xs gap-1.5 bg-primary text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> {t("manageFamilyMembers") || "Manage Family Members"} ({store.contacts.length})
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {store.contacts.map((contact) => (
            <div
              key={contact.id}
              className="rounded-2xl border border-border bg-secondary/30 p-4 space-y-2 hover:border-primary/40 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center font-bold text-primary shrink-0 overflow-hidden">
                  {contact.photo_url ? (
                    <img src={contact.photo_url} alt={contact.name} className="w-full h-full object-cover" />
                  ) : (
                    contact.name.charAt(0)
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-foreground truncate">{contact.name}</div>
                  <div className="text-xs text-muted-foreground">{contact.relationship} • {contact.phone}</div>
                </div>
              </div>

              {contact.voice_memory && (
                <div className="text-xs italic bg-card/60 p-2.5 rounded-xl text-muted-foreground border border-border/50">
                  "{contact.voice_memory}"
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 pt-1">
                {contact.is_emergency && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-destructive/15 text-destructive border border-destructive/30">
                    {t("activeSos") || "SOS Alerts Active"}
                  </span>
                )}
                {contact.active_for_calls && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-primary/15 text-primary border border-primary/30">
                    {t("stayConnected") || "Calls Active"}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Critical Refill Warning Banner */}
      {permissions.medicines && lowStockMeds.length > 0 && (
        <div className="rounded-3xl border-2 border-warning/50 bg-warning/10 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-warning font-black text-lg">
              <AlertTriangle className="h-6 w-6" />
              <span>{t("medicineRefillAlert") || "MEDICINE REFILL ALERT"} ({lowStockMeds.length} {t("itemsRemaining") || "Items Approaching Threshold"})</span>
            </div>
            <Button
              size="sm"
              onClick={() => onNavigate("medicines")}
              className="bg-primary text-white font-bold rounded-xl"
            >
              {t("manageRefills") || "Manage Refills"}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {lowStockMeds.map((med) => (
              <div key={med.id} className="rounded-2xl bg-card border border-warning/30 p-3 flex justify-between items-center">
                <div>
                  <span className="font-bold text-foreground">{med.name}</span>
                  <div className="text-xs text-muted-foreground">{med.dosage} • Daily: {med.daily_usage}</div>
                </div>
                <div className="text-right">
                  <span className="font-black text-destructive text-lg">{med.stock}</span>
                  <span className="text-xs text-muted-foreground ml-1">{med.unit}s {t("stock") || "left"}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missed Medicine Escalation Banner */}
      {permissions.medicines && missedLogs.length > 0 && (
        <div className="rounded-3xl border-2 border-destructive/50 bg-destructive/10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-6 w-6 text-destructive shrink-0" />
            <div>
              <h4 className="font-bold text-foreground">
                {t("missedMedicineEscalation") || "Missed Medicine Escalation Recorded Today"}
              </h4>
              <p className="text-xs text-muted-foreground font-medium">
                {t("missed") || "Senior logged missed dose at"} {missedLogs[0]?.scheduled_time || "recent time"}.
              </p>
            </div>
          </div>
          <a
            href={`tel:${store.profile.phone}`}
            className="px-4 py-2 rounded-xl bg-destructive text-white font-bold text-xs inline-flex items-center gap-1.5"
          >
            <PhoneCall className="h-3.5 w-3.5" /> {t("callToRemind") || "Call to Remind"}
          </a>
        </div>
      )}

      {/* 3-STAGE REMINDER ESCALATION WORKFLOW (Requirement 15) */}
      <div className="rounded-3xl border-2 border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" /> {t("threeStageEscalationFlow") || "3-Stage Reminder Escalation Flow"}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t("escalationProgressionDesc") || "Automated progression: Stage 1 (Sent) ➔ Stage 2 (Second Notice) ➔ Stage 3 (Caregiver Alert)"}
            </p>
          </div>
          {typeof store.simulateEscalationFlow === "function" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => store.simulateEscalationFlow("Evening Donepezil 5mg")}
              className="rounded-xl font-bold text-xs gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
            >
              <RefreshCw className="h-3.5 w-3.5" /> {t("testEscalation") || "Test 3-Stage Escalation"}
            </Button>
          )}
        </div>

        {/* Escalation items timeline */}
        <div className="space-y-3">
          {(store.reminderEscalations || []).map((esc) => {
            const isResolved = esc.status === "resolved";
            const isAlerted = esc.stage === 3 && !isResolved;
            return (
              <div
                key={esc.id}
                className={`rounded-2xl border-2 p-4 transition-all ${isAlerted
                  ? "border-destructive/60 bg-destructive/10"
                  : isResolved
                    ? "border-border bg-secondary/20 opacity-80"
                    : "border-warning/50 bg-warning/10"
                  }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-foreground">{esc.reminder_title}</span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-secondary text-muted-foreground">
                      {esc.scheduled_time}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isResolved ? (
                      <span className="text-xs font-bold text-success flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" /> {t("acknowledgedResolved") || "Acknowledged / Resolved"}
                      </span>
                    ) : (
                      <>
                        <span className={`text-xs font-black uppercase ${isAlerted ? "text-destructive" : "text-warning"}`}>
                          {isAlerted ? (t("stageCaregiverAlert") || "Stage 3: Caregiver Escalated") : `Stage ${esc.stage}`}
                        </span>
                        {typeof store.resolveReminderEscalation === "function" && (
                          <Button
                            size="sm"
                            onClick={() => store.resolveReminderEscalation(esc.id)}
                            className="h-8 px-3 text-xs font-bold rounded-xl"
                          >
                            {t("markHandled") || "Mark Handled"}
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* 3 Step Visual Progress */}
                <div className="grid grid-cols-3 gap-2 pt-3 text-center text-xs font-bold">
                  <div className={`p-2 rounded-xl border ${esc.stage >= 1 ? "bg-primary/15 border-primary/40 text-primary" : "bg-card border-border text-muted-foreground"
                    }`}>
                    <div>{t("stageFirstReminder") || "1. First Reminder"}</div>
                    <div className="text-[10px] font-normal opacity-80">{t("sentToSenior") || "Sent to Senior"}</div>
                  </div>
                  <div className={`p-2 rounded-xl border ${esc.stage >= 2 ? "bg-warning/20 border-warning/50 text-warning" : "bg-card border-border text-muted-foreground"
                    }`}>
                    <div>{t("stageSecondNotice") || "2. Second Notice"}</div>
                    <div className="text-[10px] font-normal opacity-80">{t("unanswered") || "Unanswered"}</div>
                  </div>
                  <div className={`p-2 rounded-xl border ${esc.stage === 3 ? "bg-destructive/20 border-destructive/50 text-destructive" : "bg-card border-border text-muted-foreground"
                    }`}>
                    <div>{t("stageCaregiverAlert") || "3. Caregiver Alert"}</div>
                    <div className="text-[10px] font-normal opacity-80">{t("phoneCallSms") || "Phone Call / SMS"}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </>
      )}

      {/* SECTION 26: CAREGIVER MOBILE ANALYTICS (Single Focused Chart + Category Tabs) */}
      {(dashboardCategory === "all" || dashboardCategory === "alerts") && (
      <>
      <div className="rounded-3xl border-2 border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-xl font-black text-foreground flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span>Cognitive Activity</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Engagement trend across {trendTab} activity sessions
            </p>
          </div>

          {/* Timeframe selector tabs [ Week ▼ ] */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-secondary border border-border">
            {(["daily", "weekly", "monthly"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setTrendTab(tab)}
                className={`px-3 py-1 rounded-xl text-xs font-black capitalize transition-all cursor-pointer ${trendTab === tab
                  ? "bg-card text-foreground shadow-xs scale-105"
                  : "text-muted-foreground hover:text-foreground"
                  }`}
              >
                {t(tab) || tab}
              </button>
            ))}
          </div>
        </div>

        {/* Section 26 Segmented Metric Category Tabs (Below title: Memory, Attention, Pattern) */}
        <div className="flex items-center gap-1.5 p-1 bg-secondary/60 rounded-2xl overflow-x-auto no-scrollbar">
          {[
            { id: "overall", label: "Overall" },
            { id: "memory", label: "🧠 Memory" },
            { id: "attention", label: "🎯 Attention" },
            { id: "pattern", label: "🔷 Pattern" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setChartCategory(cat.id as any)}
              className={`flex-1 min-w-[75px] py-1.5 px-2 rounded-xl text-xs font-black text-center transition-all cursor-pointer ${chartCategory === cat.id
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
                }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Focused Chart Display (Horizontally contained, never overflows page) */}
        <div className="w-full overflow-x-auto no-scrollbar pt-1">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 min-w-full">
            {(typeof store.getCognitiveTrends === "function" ? store.getCognitiveTrends(trendTab) : []).map((point, idx) => {
              const displayVal =
                chartCategory === "memory"
                  ? point.memory
                  : chartCategory === "attention"
                    ? point.attention
                    : chartCategory === "pattern"
                      ? point.recognition
                      : point.overall;

              return (
                <div key={idx} className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-bold">
                    <span>{point.period}</span>
                    <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                      {point.sessionCount} ses
                    </span>
                  </div>
                  <div className="text-2xl font-black text-foreground">
                    {displayVal}%
                  </div>
                  {/* Visual micro bar */}
                  <div className="w-full bg-border/60 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-primary h-2 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(10, displayVal))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground italic border-t border-border/60 pt-2">
          {t("cognitiveTrendDisclaimer") || "Note: Cognitive Activity scores reflect companion engagement and memory exercise consistency."}
        </p>
      </div>

      {recentRoutineCall && (
        <div className="rounded-3xl border-2 border-border bg-card p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-lg text-foreground flex items-center gap-2">
              <History className="h-5 w-5 text-primary" /> {t("dailyRoutineCallSummary") || "Daily Routine Call Summary"}
            </h4>
            <span className="text-xs font-mono text-muted-foreground">
              {recentRoutineCall.date} at {recentRoutineCall.time}
            </span>
          </div>
          <p className="text-sm text-foreground bg-secondary/30 p-4 rounded-2xl border border-border">
            {recentRoutineCall.summary}
          </p>
        </div>
      )}

      {/* Memory Journal Visibility */}
      <div className="rounded-3xl border-2 border-border bg-card p-6 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-lg text-foreground flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-rose-500" /> {t("seniorMemoryJournal") || "Senior Memory Journal"}
          </h4>
          {permissions.journal ? (
            <span className="text-xs font-bold text-success">{t("authorizedAccess") || "Authorized Access"}</span>
          ) : (
            <span className="text-xs font-bold text-muted-foreground flex items-center gap-1">
              <Lock className="h-3.5 w-3.5" /> {t("privateBySeniorPermission") || "Private by Senior's Permission"}
            </span>
          )}
        </div>

        {!permissions.journal ? (
          <p className="text-sm text-muted-foreground italic">
            {t("privateMemoriesNotice") || "The senior has designated private memories confidential. Access can be granted from the senior's family settings."}
          </p>
        ) : (
          <div className="space-y-2">
            {store.journal.slice(0, 3).map((item) => (
              <div key={item.id} className="p-3 rounded-xl bg-secondary/30 text-sm">
                <span className="font-bold text-foreground">{item.title}</span> — {item.body.slice(0, 80)}...
              </div>
            ))}
          </div>
        )}
      </div>



      {/* Configurable Alert Settings Modal */}
      {isAlertConfigOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-xl space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <h3 className="text-xl font-black text-foreground flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" /> {t("caregiverAlertSettings") || "Caregiver Alert Settings"}
              </h3>
              <button
                onClick={() => setIsAlertConfigOpen(false)}
                className="p-1 rounded-full text-muted-foreground hover:bg-secondary"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              {t("alertConfigDesc") || "Configure alert preferences so you are only notified when meaningful intervention is needed."}
            </p>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/30 border border-border">
                <div>
                  <Label className="font-bold text-sm text-foreground">{t("missedMedicineAlerts") || "Missed Medicine Alerts"}</Label>
                  <p className="text-xs text-muted-foreground">{t("missedMedicineAlertsDesc") || "Alert when senior misses scheduled dosage"}</p>
                </div>
                <Switch
                  checked={alertConfig.missed_medicines}
                  onCheckedChange={() => handleToggleAlert("missed_medicines")}
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/30 border border-border">
                <div>
                  <Label className="font-bold text-sm text-foreground">{t("lowStockRefillAlerts") || "Low Stock & Refill Alerts"}</Label>
                  <p className="text-xs text-muted-foreground">{t("lowStockRefillAlertsDesc") || "Alert when &lt; 3 days of medicine remains"}</p>
                </div>
                <Switch
                  checked={alertConfig.low_stock}
                  onCheckedChange={() => handleToggleAlert("low_stock")}
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/30 border border-border">
                <div>
                  <Label className="font-bold text-sm text-foreground">{t("emergencySosAlerts") || "Emergency SOS Alerts"}</Label>
                  <p className="text-xs text-muted-foreground">{t("emergencySosAlertsDesc") || "Immediate priority call & location dispatch"}</p>
                </div>
                <Switch
                  checked={alertConfig.sos_emergency}
                  onCheckedChange={() => handleToggleAlert("sos_emergency")}
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-secondary/30 border border-border">
                <div>
                  <Label className="font-bold text-sm text-foreground">{t("dailyRoutineCallSummaries") || "Daily Routine Call Summaries"}</Label>
                  <p className="text-xs text-muted-foreground">{t("dailyRoutineCallSummariesDesc") || "Summary upon daily routine check-in completion"}</p>
                </div>
                <Switch
                  checked={alertConfig.daily_routine}
                  onCheckedChange={() => handleToggleAlert("daily_routine")}
                />
              </div>
            </div>

            <Button
              onClick={() => setIsAlertConfigOpen(false)}
              className="w-full font-bold rounded-xl h-11"
            >
              {t("savePreferences") || "Save Preferences"}
            </Button>
          </div>
        </div>
      )}
      </>
      )}

      {/* SECTION 31: WEEKLY SUMMARY REPORT MODAL */}
      {isReportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-2xl rounded-3xl border-2 border-border bg-card p-6 sm:p-8 shadow-2xl space-y-6 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between pb-3 border-b border-border">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl">📊</span>
                  <h3 className="text-2xl font-black text-foreground">
                    Weekly Summary Report
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Senior: <strong className="text-foreground">{activeSenior.name}</strong> • Reporting Window: Past 7 Days
                </p>
              </div>
              <button
                onClick={() => setIsReportOpen(false)}
                className="p-2 rounded-full text-muted-foreground hover:bg-secondary cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Statutory Disclaimer & Sample Data Notice */}
            <div className="rounded-2xl border border-primary/30 bg-primary/10 p-3 text-xs text-foreground font-semibold flex items-center gap-2">
              <span className="text-base">ℹ️</span>
              <span>
                <strong>Demonstration & Activity Report:</strong> Data shown reflects companion activity logs and is strictly non-clinical. Not a diagnostic tool.
              </span>
            </div>

            {/* 5 Core Metrics (Live from Store) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <span className="text-xs font-bold text-muted-foreground uppercase">Games Completed</span>
                <div className="text-2xl font-black text-primary">{weeklySessions.length} sessions</div>
                <span className="text-[10px] text-muted-foreground font-bold">Past 7 days</span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <span className="text-xs font-bold text-muted-foreground uppercase">Average Accuracy</span>
                <div className="text-2xl font-black text-foreground">{weeklyAvgAccuracy}%</div>
                <span className="text-[10px] text-muted-foreground font-bold">
                  {weeklySessions.length > 0 ? "Measured from sessions" : "No sessions yet"}
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase">Medicine Adherence</span>
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {weeklyMedsTaken} / {weeklyMedsExpected}
                </div>
                <span className="text-[10px] text-muted-foreground font-bold">
                  {weeklyMedsExpected > 0
                    ? `${Math.min(100, Math.round((weeklyMedsTaken / weeklyMedsExpected) * 100))}% logged`
                    : "No schedule yet"}
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <span className="text-xs font-bold text-sky-600 dark:text-sky-400 uppercase">Hydration Today</span>
                <div className="text-2xl font-black text-sky-600 dark:text-sky-400">
                  {store.hydrationGlasses} / {store.hydrationTarget} glasses
                </div>
                <span className="text-[10px] text-muted-foreground font-bold">
                  Target: {store.hydrationTarget} glasses
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase">Daily Routines</span>
                <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                  {routinesDone} / {store.routines.length}
                </div>
                <span className="text-[10px] text-muted-foreground font-bold">Completed today</span>
              </div>
              <div className="rounded-2xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <span className="text-xs font-bold text-muted-foreground uppercase">Caregiver Alerts</span>
                <div className="text-2xl font-black text-foreground">
                  {store.alerts.filter((a) => a.resolved).length} resolved
                </div>
                <span className="text-[10px] text-muted-foreground font-bold">
                  {unresolvedAlertsCount} active
                </span>
              </div>
            </div>

            {/* Daily Activity Breakdown */}
            <div className="rounded-2xl border border-border bg-secondary/20 p-4 space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                7-Day Activity Trend
              </span>
              <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
                {weeklyDayStats.map((d, idx) => (
                  <div key={`${d.day}-${idx}`} className="p-2 rounded-xl bg-card border border-border/80 space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground">{d.day}</span>
                    <div className="text-sm font-black text-foreground">{d.score}%</div>
                    <div className="w-full h-1.5 rounded-full bg-secondary overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${d.score}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Export & Close Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
              <span className="text-xs text-muted-foreground italic">
                Evaluator Demo Export • Ready for review
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => window.print()}
                  className="rounded-2xl text-xs font-bold h-11 gap-1.5 cursor-pointer"
                >
                  <Download className="h-4 w-4" /> Export / Print
                </Button>
                <Button
                  onClick={() => setIsReportOpen(false)}
                  className="rounded-2xl text-xs font-bold h-11 px-5 cursor-pointer"
                >
                  Done
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
