import { useState, useEffect, useCallback, useMemo } from "react";
import {
  AlertTriangle,
  Pill,
  Calendar,
  CheckCircle2,
  Clock,
  Gamepad2,
  AlertOctagon,
  ShieldCheck,
  Plus,
  PhoneCall,
  TrendingUp,
  Droplets,
  Bell,
  Users,
  Heart,
  Send,
  QrCode,
  Copy,
  FileText,
  Download,
  Brain,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  CheckSquare,
  X,
  HelpCircle,
  UserPlus,
  Stethoscope,
  Activity,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { isDemoUserId, type MemoryBondStore, type Reminder } from "@/lib/memoryBondStore";
import { useI18n } from "@/lib/i18n";
import { QRCodeDisplay } from "./QRCodeDisplay";
import { CaregiverMonthlySummary } from "./caregiver/CaregiverMonthlySummary";
import { CaregiverExtrasSection } from "./caregiver/CaregiverExtras";
import { CaregiverPhotoVerifyCard } from "./caregiver/CaregiverPhotoVerifyCard";
import { DoctorVisitSummaryModal } from "./DoctorVisitSummaryModal";
import { generateSecurePairingToken } from "@/lib/caregiverPairing.functions";
import { createServerPairingCode } from "@/lib/supabaseSyncService";
import { getActiveSession } from "@/lib/authGuards";
import {
  computeAllSeniorsWorkload,
  computeFilteredTrendPoints,
  filterBySenior,
  getSeniorScopedSummary,
  sortSeniorsByUrgency,
  validateCustomDateRange,
} from "@/lib/careLogic";
import { motion } from "motion/react";

export type CaregiverSection = "caregiver" | "seniors" | "tasks" | "alerts" | "analytics";

export function CaregiverDashboard({
  store,
  onNavigate,
  activeSection = "caregiver",
  onOpenSos,
}: {
  store: MemoryBondStore;
  onNavigate: (tab: string) => void;
  activeSection?: string;
  onOpenSos?: () => void;
  onOpenVoice?: () => void;
}) {
  const { t } = useI18n();
  const section: CaregiverSection =
    activeSection === "seniors" ||
    activeSection === "tasks" ||
    activeSection === "alerts" ||
    activeSection === "analytics"
      ? activeSection
      : "caregiver";

  const activeSession = typeof window !== "undefined" ? getActiveSession() : null;
  const isDemo = isDemoUserId(activeSession?.userId);

  const caregiverUniqueCode =
    activeSession?.caregiverCode ||
    (typeof window !== "undefined" && activeSession?.userId
      ? localStorage.getItem(`mb_cg_code_${activeSession.userId}`)
      : null) ||
    (typeof window !== "undefined" ? localStorage.getItem("mb_caregiver_unique_code") : null) ||
    "MB-CG-781042";

  // Link Senior Modal + Optional Guide
  const [isLinkSeniorOpen, setIsLinkSeniorOpen] = useState(false);
  const [showPairingGuide, setShowPairingGuide] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [signedPairingToken, setSignedPairingToken] = useState<string | null>(null);
  const [serverPairingCode, setServerPairingCode] = useState<string | null>(null);
  const [serverPairingStatus, setServerPairingStatus] = useState<"idle" | "server" | "local">("idle");

  // Modals & Drawers
  const [isMonthlySummaryOpen, setIsMonthlySummaryOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isDoctorSummaryOpen, setIsDoctorSummaryOpen] = useState(false);
  const [isAlertConfigOpen, setIsAlertConfigOpen] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);

  // Home Filters
  const [seniorSearch, setSeniorSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "urgent" | "needs_attention" | "stable">("all");

  // My Seniors Profile Sub-tab
  const [seniorSubTab, setSeniorSubTab] = useState<"overview" | "medicines" | "routine" | "analytics" | "team">("overview");

  // Tasks Manager state
  const [taskFilter, setTaskFilter] = useState<"today" | "upcoming" | "completed" | "overdue">("today");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskTime, setNewTaskTime] = useState("09:00");
  const [newTaskCategory, setNewTaskCategory] = useState<Reminder["type"]>("routine");
  const [newTaskRepeat, setNewTaskRepeat] = useState<Reminder["repeat"]>("daily");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [deletedUndoBuffer, setDeletedUndoBuffer] = useState<Reminder[] | null>(null);

  // Alerts Inbox state
  const [alertCategoryFilter, setAlertCategoryFilter] = useState<string>("all");

  // Analytics state
  const [analyticsScope, setAnalyticsScope] = useState<"selected" | "all">("selected");
  const [analyticsPeriod, setAnalyticsPeriod] = useState<"today" | "7d" | "30d" | "custom">("7d");
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [chartCategory, setChartCategory] = useState<"overall" | "memory" | "attention" | "pattern">("overall");

  // Selected Senior (sorted by urgency, persisted in store across routes/tabs!)
  const assignedSeniors = useMemo(
    () => sortSeniorsByUrgency(store.assignedSeniors || []),
    [store.assignedSeniors]
  );
  const selectedSeniorId = store.selectedSeniorId || assignedSeniors[0]?.id || "";
  const setSelectedSeniorId = store.setSelectedSeniorId;

  useEffect(() => {
    if (assignedSeniors.length > 0 && !assignedSeniors.some((s) => s.id === selectedSeniorId)) {
      setSelectedSeniorId(assignedSeniors[0]!.id);
    }
  }, [assignedSeniors, selectedSeniorId, setSelectedSeniorId]);

  const activeSenior = assignedSeniors.find((s) => s.id === selectedSeniorId) || assignedSeniors[0] || null;
  const isPrimarySenior = !activeSenior || activeSenior.id === "senior-meena" || activeSenior.id.startsWith("senior_linked_");
  const hasConnectedSenior = assignedSeniors.length > 0;

  const refreshPairingToken = useCallback(async () => {
    // 1. Try real server-side one-time expiring pairing code first (migration 0002)
    try {
      const serverRes = await createServerPairingCode("Family Caregiver");
      if (serverRes.code) {
        setServerPairingCode(serverRes.code);
        setServerPairingStatus("server");
        setSignedPairingToken(serverRes.code);
        return;
      }
    } catch {
      // fall through honestly to local-only indicator
    }
    setServerPairingStatus("local");
    try {
      const res = await generateSecurePairingToken({
        data: {
          caregiverId: caregiverUniqueCode,
          caregiverName: store.profile.full_name || "Caregiver",
          relationship: "Family Caregiver",
          phone: store.profile.phone || "",
        },
      });
      if (res?.token) setSignedPairingToken(res.token);
    } catch {
      // Fallback to raw code if offline
    }
  }, [caregiverUniqueCode, store.profile.full_name, store.profile.phone]);

  useEffect(() => {
    if (isLinkSeniorOpen && !signedPairingToken) {
      refreshPairingToken();
    }
  }, [isLinkSeniorOpen, signedPairingToken, refreshPairingToken]);

  const handleCopyCaregiverCode = () => {
    navigator.clipboard?.writeText(caregiverUniqueCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Live store totals
  const todayStr = new Date().toISOString().split("T")[0];
  const totalMedsCount = store.medicines.length;
  const takenMedsTodayCount = store.medicines.filter((med) =>
    store.medicineLogs.some(
      (l) => l.medicine_id === med.id && l.status === "taken" && l.taken_at.startsWith(todayStr)
    )
  ).length;
  const routinesDoneCount = store.routines.filter((r) => r.done_date === todayStr).length;

  const scopedMetrics = getSeniorScopedSummary(
    activeSenior,
    {
      medicinesTotal: totalMedsCount,
      medicinesTakenToday: takenMedsTodayCount,
      hydrationGlasses: store.hydrationGlasses,
      hydrationTarget: store.hydrationTarget,
      routinesDone: routinesDoneCount,
      routinesTotal: store.routines.length,
      cognitiveScore: store.cognitiveScore?.overall || 0,
      sessionsCount: store.gameSessions.length,
    },
    Boolean(activeSenior?.id.startsWith("senior_linked_"))
  );

  const medPct =
    scopedMetrics.medicineTotal > 0
      ? Math.min(100, Math.round((scopedMetrics.medicineTaken / scopedMetrics.medicineTotal) * 100))
      : 0;
  const waterPct =
    scopedMetrics.hydrationTarget > 0
      ? Math.min(100, Math.round((scopedMetrics.hydrationGlasses / scopedMetrics.hydrationTarget) * 100))
      : 0;

  // Summary counts for Care Overview
  const totalSeniorsCount = assignedSeniors.length;
  const onTrackCount = assignedSeniors.filter((s) => s.status === "stable").length;
  const attentionCount = assignedSeniors.filter((s) => s.status === "needs_attention").length;
  const urgentCount = assignedSeniors.filter((s) => s.status === "urgent").length;

  const unresolvedAlerts = store.alerts.filter((a) => !a.resolved);
  const filteredHomeSeniors = assignedSeniors.filter((s) => {
    const matchesSearch = !seniorSearch.trim() || s.name.toLowerCase().includes(seniorSearch.trim().toLowerCase());
    const matchesStatus = statusFilter === "all" || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Switch Senior helper
  const stepSelectedSenior = (dir: -1 | 1) => {
    if (assignedSeniors.length <= 1) return;
    const idx = assignedSeniors.findIndex((s) => s.id === activeSenior?.id);
    const nextIdx = (idx + dir + assignedSeniors.length) % assignedSeniors.length;
    setSelectedSeniorId(assignedSeniors[nextIdx]!.id);
  };

  // Strictly scoped tasks, appointments, alerts, and sessions for the selected senior
  const scopedReminders = useMemo(
    () => filterBySenior(store.reminders || [], activeSenior?.id, { isPrimarySenior }),
    [store.reminders, activeSenior?.id, isPrimarySenior]
  );
  const scopedAppointments = useMemo(
    () => filterBySenior(store.appointments || [], activeSenior?.id, { isPrimarySenior }),
    [store.appointments, activeSenior?.id, isPrimarySenior]
  );
  const scopedAlerts = useMemo(
    () => filterBySenior(store.alerts || [], activeSenior?.id, { isPrimarySenior }),
    [store.alerts, activeSenior?.id, isPrimarySenior]
  );
  const scopedSessions = useMemo(
    () => filterBySenior(store.gameSessions || [], activeSenior?.id, { isPrimarySenior }),
    [store.gameSessions, activeSenior?.id, isPrimarySenior]
  );

  // Explicit Send Reminder with recipient confirmation
  const handleSendQuickReminder = (recipientName: string, recipientId?: string) => {
    store.addReminder({
      title: `Gentle check-in reminder for ${recipientName}`,
      type: "routine",
      time: new Date().toTimeString().slice(0, 5),
      date: todayStr,
      repeat: "none",
      notes: `Sent by caregiver to ${recipientName}`,
      active: true,
      senior_id: recipientId || activeSenior?.id,
      senior_name: recipientName,
    });
    setReminderFeedback(`Reminder queued for ${recipientName}.`);
    setTimeout(() => setReminderFeedback(null), 3500);
  };

  // Tasks Manager helpers (scoped to active senior)
  const nowHHMM = new Date().toTimeString().slice(0, 5);
  const filteredTasks = scopedReminders.filter((task) => {
    const doneToday = task.last_done === todayStr;
    if (taskFilter === "completed") return doneToday;
    if (taskFilter === "overdue") return !doneToday && Boolean(task.time) && task.time < nowHHMM;
    if (taskFilter === "upcoming") return !doneToday && (!task.time || task.time >= nowHHMM);
    return !doneToday || task.repeat === "daily";
  });
  const allTasksSelected = filteredTasks.length > 0 && selectedTaskIds.length === filteredTasks.length;

  const handleToggleSelectAllTasks = () => {
    setSelectedTaskIds(allTasksSelected ? [] : filteredTasks.map((tItem) => tItem.id));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    store.addReminder({
      title: newTaskTitle.trim(),
      type: newTaskCategory,
      time: newTaskTime || "09:00",
      date: newTaskRepeat === "none" ? todayStr : null,
      repeat: newTaskRepeat,
      notes: activeSenior ? `For ${activeSenior.name}` : "Caregiver task",
      active: true,
      senior_id: activeSenior?.id,
      senior_name: activeSenior?.name,
    });
    setNewTaskTitle("");
  };

  const handleDeleteTasks = (ids: string[]) => {
    if (ids.length === 0) return;
    const removed = (store.reminders || []).filter((r) => ids.includes(r.id));
    setDeletedUndoBuffer(removed);
    ids.forEach((id) => store.deleteReminder(id));
    setSelectedTaskIds((prev) => prev.filter((id) => !ids.includes(id)));
  };

  const handleUndoDeleteTasks = () => {
    if (!deletedUndoBuffer) return;
    deletedUndoBuffer.forEach((r) => {
      store.addReminder({
        title: r.title,
        type: r.type,
        time: r.time,
        date: r.date,
        repeat: r.repeat,
        notes: r.notes,
        active: r.active,
      });
    });
    setDeletedUndoBuffer(null);
  };

  // Alert Preferences state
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

  // Analytics totals & period trend data (real per-senior or aggregated All Seniors)
  const allSeniorsTotals = useMemo(
    () => computeAllSeniorsWorkload(assignedSeniors),
    [assignedSeniors]
  );

  const customDateValidation = useMemo(
    () =>
      analyticsPeriod === "custom"
        ? validateCustomDateRange(customStartDate, customEndDate)
        : { valid: true },
    [analyticsPeriod, customStartDate, customEndDate]
  );

  const periodTrendPoints = useMemo(() => {
    const sourceSessions = analyticsScope === "all" ? store.gameSessions || [] : scopedSessions;
    return computeFilteredTrendPoints(
      sourceSessions,
      analyticsPeriod,
      customStartDate,
      customEndDate
    );
  }, [analyticsScope, analyticsPeriod, customStartDate, customEndDate, scopedSessions, store.gameSessions]);

  const activeAnalyticsMetrics = useMemo(() => {
    if (analyticsScope === "all") {
      return {
        medicineTaken: allSeniorsTotals.medicineTaken,
        medicineTotal: allSeniorsTotals.medicineTotal,
        hydrationGlasses: allSeniorsTotals.hydrationGlasses,
        hydrationTarget: allSeniorsTotals.hydrationTarget,
        routinesDone: allSeniorsTotals.routinesDone,
        routinesTotal: allSeniorsTotals.routinesTotal,
        cognitiveScore: allSeniorsTotals.avgCognitiveScore,
      };
    }
    return scopedMetrics;
  }, [analyticsScope, allSeniorsTotals, scopedMetrics]);

  const analyticsMedPct =
    activeAnalyticsMetrics.medicineTotal > 0
      ? Math.min(100, Math.round((activeAnalyticsMetrics.medicineTaken / activeAnalyticsMetrics.medicineTotal) * 100))
      : 0;
  const analyticsWaterPct =
    activeAnalyticsMetrics.hydrationTarget > 0
      ? Math.min(100, Math.round((activeAnalyticsMetrics.hydrationGlasses / activeAnalyticsMetrics.hydrationTarget) * 100))
      : 0;

  if (isMonthlySummaryOpen) {
    return (
      <CaregiverMonthlySummary
        store={store}
        selectedSenior={activeSenior || { id: "none", name: "No Senior Linked", age: 0, region: "" }}
        onBack={() => setIsMonthlySummaryOpen(false)}
        onNavigate={onNavigate}
      />
    );
  }

  const renderStatusPill = (status: "stable" | "needs_attention" | "urgent") => {
    if (status === "urgent") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[#FEE2E2] text-[#B91C1C]">
          <AlertTriangle className="h-3 w-3" /> Urgent
        </span>
      );
    }
    if (status === "needs_attention") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[#FEF3C7] text-[#B45309]">
          <Clock className="h-3 w-3" /> Attention
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[#DCFCE7] text-[#15803D]">
        <CheckCircle2 className="h-3 w-3" /> On track
      </span>
    );
  };

  const renderSeniorSwitcherBar = () => {
    if (!hasConnectedSenior || !activeSenior) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6F2] bg-white px-3 py-2 shadow-2xs">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => stepSelectedSenior(-1)}
            disabled={assignedSeniors.length <= 1}
            aria-label="Previous senior"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#F4F8FD] text-[#486581] flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <select
            value={activeSenior.id}
            onChange={(e) => setSelectedSeniorId(e.target.value)}
            aria-label="Switch senior"
            className="flex-1 min-w-0 h-10 bg-transparent text-sm sm:text-base font-black text-[#0F243E] focus:outline-none cursor-pointer truncate"
          >
            {assignedSeniors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.status === "urgent" ? "Urgent" : s.status === "needs_attention" ? "Attention" : "On track"})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => stepSelectedSenior(1)}
            disabled={assignedSeniors.length <= 1}
            aria-label="Next senior"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#F4F8FD] text-[#486581] flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setIsLinkSeniorOpen(true)}
          className="h-10 rounded-xl text-xs font-black gap-1.5 border-[#BFDBFE] text-[#1E6FD9] hover:bg-[#EFF6FF] cursor-pointer shrink-0"
        >
          <UserPlus className="h-4 w-4" /> Link Senior
        </Button>
      </div>
    );
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto px-3 sm:px-6 space-y-5 select-none box-border pb-8">
      {reminderFeedback && (
        <div
          role="status"
          className="rounded-2xl border border-[#86EFAC] bg-[#DCFCE7] px-4 py-3 text-xs sm:text-sm font-black text-[#15803D] flex items-center justify-between gap-2"
        >
          <span>{reminderFeedback}</span>
          <button type="button" onClick={() => setReminderFeedback(null)} className="p-1 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* 01 • HOME / CARE OVERVIEW                                           */}
      {/* =================================================================== */}
      {section === "caregiver" && (
        <div className="space-y-5">
          {/* Top Greeting + Link Senior CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              {isDemo && (
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#EBF3FC] text-[#1E6FD9] border border-[#BFDBFE] mb-1">
                  DEMO
                </span>
              )}
              <h1 className="text-2xl sm:text-3xl font-black text-[#0F243E] font-display tracking-tight">
                Care overview
              </h1>
              <p className="text-xs sm:text-sm font-semibold text-[#5B728D]">
                {hasConnectedSenior
                  ? `Welcome, ${store.profile.full_name || "Caregiver"} • ${totalSeniorsCount} senior(s) assigned`
                  : "Link a senior or add care tasks and medicines to get started"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => setIsLinkSeniorOpen(true)}
                className="h-11 px-4 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-xs sm:text-sm gap-1.5 shadow-xs cursor-pointer"
              >
                <QrCode className="h-4 w-4" /> Link Senior
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigate("medicines")}
                className="h-11 px-4 rounded-2xl font-bold text-xs sm:text-sm gap-1.5 border-[#DCE6F2] cursor-pointer"
              >
                <Pill className="h-4 w-4 text-[#0F766E]" /> Medicines
              </Button>
            </div>
          </div>

          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              onClick={() => { setStatusFilter("all"); onNavigate("seniors"); }}
              className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-left space-y-1 cursor-pointer min-h-[96px]"
            >
              <div className="flex items-center justify-between text-xs font-black text-[#1E40AF]">
                <span>Seniors</span>
                <Users className="h-4 w-4" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0F243E] font-display">{totalSeniorsCount}</div>
              <div className="text-[11px] font-semibold text-[#1E40AF]/80">Total assigned</div>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              onClick={() => setStatusFilter("stable")}
              className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-left space-y-1 cursor-pointer min-h-[96px]"
            >
              <div className="flex items-center justify-between text-xs font-black text-[#047857]">
                <span>On track</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#064E3B] font-display">{onTrackCount}</div>
              <div className="text-[11px] font-semibold text-[#047857]/80">Routine steady</div>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              onClick={() => setStatusFilter("needs_attention")}
              className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-left space-y-1 cursor-pointer min-h-[96px]"
            >
              <div className="flex items-center justify-between text-xs font-black text-[#B45309]">
                <span>Attention</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#78350F] font-display">{attentionCount}</div>
              <div className="text-[11px] font-semibold text-[#B45309]/80">Follow-up needed</div>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              onClick={() => setStatusFilter("urgent")}
              className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-left space-y-1 cursor-pointer min-h-[96px]"
            >
              <div className="flex items-center justify-between text-xs font-black text-[#BE123C]">
                <span>Urgent</span>
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#881337] font-display">{urgentCount}</div>
              <div className="text-[11px] font-semibold text-[#BE123C]/80">Immediate review</div>
            </motion.button>
          </div>

          {/* Urgent Actions / Needs Attention */}
          <div className="rounded-3xl border border-[#FECDD3] bg-[#FFF1F2]/70 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black text-[#881337]">Needs attention</h2>
              <button
                type="button"
                onClick={() => onNavigate("alerts")}
                className="text-xs font-black text-[#1E6FD9] hover:underline cursor-pointer min-h-[36px] px-2"
              >
                All alerts ({unresolvedAlerts.length})
              </button>
            </div>

            {unresolvedAlerts.length === 0 && urgentCount === 0 && attentionCount === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E2EAF5] p-4 text-xs sm:text-sm font-semibold text-[#5B728D]">
                No urgent alerts right now. All assigned routines are calm.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {assignedSeniors
                  .filter((s) => s.status === "urgent" || s.status === "needs_attention")
                  .slice(0, 2)
                  .map((s) => (
                    <div
                      key={s.id}
                      className="rounded-2xl bg-white border border-[#FECDD3] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-[#FFE4E6] text-[#9F1239] font-black flex items-center justify-center shrink-0">
                          {s.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-sm text-[#0F243E] truncate">{s.name}</span>
                            {renderStatusPill(s.status)}
                          </div>
                          <p className="text-xs font-medium text-[#5B728D] truncate mt-0.5">
                            {s.recentAlert || s.statusLabel} • {s.lastActive}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setSelectedSeniorId(s.id);
                          onNavigate("alerts");
                        }}
                        className="h-10 px-4 rounded-xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-xs shrink-0 cursor-pointer"
                      >
                        Review
                      </Button>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* 2-Column Laptop Grid (8 cols My Seniors + 4 cols Today's Tasks & Upcoming Appointments) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* My Seniors (Sorted by Urgency + Search + Filter + View All) */}
          <div className="xl:col-span-8 rounded-3xl border border-[#DCE6F2] bg-white p-4 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-black text-[#0F243E]">My seniors</h2>
              <button
                type="button"
                onClick={() => onNavigate("seniors")}
                className="text-xs font-black text-[#1E6FD9] hover:underline cursor-pointer min-h-[36px] px-2"
              >
                View all
              </button>
            </div>

            {hasConnectedSenior ? (
              <>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                    <Input
                      value={seniorSearch}
                      onChange={(e) => setSeniorSearch(e.target.value)}
                      placeholder="Search senior by name..."
                      className="h-10 pl-9 rounded-xl text-sm bg-[#F8FAFC] border-[#DCE6F2]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(["all", "urgent", "needs_attention", "stable"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`h-10 px-3 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer ${
                          statusFilter === st
                            ? "bg-[#1E6FD9] text-white border-[#1E6FD9]"
                            : "bg-[#F8FAFC] text-[#486581] border-[#DCE6F2]"
                        }`}
                      >
                        {st === "all" ? "All" : st === "urgent" ? "Urgent" : st === "needs_attention" ? "Attention" : "On track"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E8EEF5] text-xs font-black text-[#5B728D] uppercase">
                        <th className="py-2.5 pr-3">Senior</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Medicines</th>
                        <th className="py-2.5 px-3">Water</th>
                        <th className="py-2.5 px-3">Last Update</th>
                        <th className="py-2.5 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHomeSeniors.map((sn) => (
                        <tr key={sn.id} className="border-b border-[#F1F5F9] last:border-0 hover:bg-[#F8FAFC]">
                          <td className="py-3 pr-3 font-black text-[#0F243E]">{sn.name}</td>
                          <td className="py-3 px-3">{renderStatusPill(sn.status)}</td>
                          <td className="py-3 px-3 font-bold text-[#486581]">{sn.medicineTaken}/{sn.medicineTotal}</td>
                          <td className="py-3 px-3 font-bold text-[#486581]">{sn.hydrationGlasses}/{sn.hydrationTarget}</td>
                          <td className="py-3 px-3 text-xs text-[#64748B]">{sn.lastActive}</td>
                          <td className="py-3 pl-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => { setSelectedSeniorId(sn.id); onNavigate("seniors"); }}
                              className="h-9 rounded-xl text-xs font-bold cursor-pointer"
                            >
                              Open
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden space-y-2.5">
                  {filteredHomeSeniors.map((sn) => (
                    <button
                      key={sn.id}
                      type="button"
                      onClick={() => { setSelectedSeniorId(sn.id); onNavigate("seniors"); }}
                      className="w-full rounded-2xl border border-[#E2EAF5] bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#EFF6FF]/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-[#EBF3FC] text-[#1E6FD9] font-black flex items-center justify-center shrink-0">
                          {sn.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-black text-sm text-[#0F243E] truncate">{sn.name}</div>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            {renderStatusPill(sn.status)}
                            <span className="text-[11px] font-semibold text-[#64748B]">{sn.lastActive}</span>
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#64748B] shrink-0" />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-3">
                <p className="text-sm font-bold text-[#0F243E]">No senior linked yet</p>
                <p className="text-xs text-[#5B728D]">Tap Link Senior to display your QR code and pairing code.</p>
                <Button type="button" onClick={() => setIsLinkSeniorOpen(true)} className="h-11 px-5 rounded-xl font-black text-xs cursor-pointer">
                  Link Senior
                </Button>
              </div>
            )}
          </div>

          {/* Right Column: Today's Tasks & Upcoming Appointments */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-[#064E3B]">Today&apos;s tasks</h2>
                <button type="button" onClick={() => onNavigate("tasks")} className="text-xs font-black text-[#047857] hover:underline cursor-pointer">
                  Manage ({scopedReminders.length})
                </button>
              </div>
              {scopedReminders.length === 0 ? (
                <p className="text-xs font-semibold text-[#047857]">No tasks scheduled for {activeSenior?.name || "selected senior"} yet.</p>
              ) : (
                <div className="space-y-2">
                  {scopedReminders.slice(0, 3).map((r) => (
                    <div key={r.id} className="rounded-xl bg-white border border-[#D1FAE5] px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[#0F243E] truncate">{r.title}</div>
                        <div className="text-[11px] font-semibold text-[#047857]">
                          {r.senior_name ? `${r.senior_name} • ` : ""}{r.time} • {r.type}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => store.toggleReminder(r.id)}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        {r.last_done === todayStr ? "Done ✓" : "Mark done"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#BAE6FD] bg-[#F0F9FF]/70 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-black text-[#0C4A6E]">Upcoming appointments</h2>
                <button type="button" onClick={() => onNavigate("appointments")} className="text-xs font-black text-[#0369A1] hover:underline cursor-pointer">
                  View all ({scopedAppointments.length})
                </button>
              </div>
              {scopedAppointments.length === 0 ? (
                <p className="text-xs font-semibold text-[#0369A1]">No appointments scheduled for {activeSenior?.name || "selected senior"} yet.</p>
              ) : (
                <div className="space-y-2">
                  {scopedAppointments.slice(0, 3).map((ap) => (
                    <div key={ap.id} className="rounded-xl bg-white border border-[#BAE6FD] px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-[#0F243E] truncate">{ap.title}</div>
                        <div className="text-[11px] font-semibold text-[#0369A1]">
                          {ap.senior_name ? `${ap.senior_name} • ` : ""}{ap.date} • {ap.time}
                        </div>
                      </div>
                      <span className="text-[11px] font-black text-[#0369A1] shrink-0">{ap.location || "Clinic"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 02 • MY SENIORS (Dedicated Profile + Scoped Records)                */}
      {/* =================================================================== */}
      {section === "seniors" && (
        <div className="space-y-5">
          {renderSeniorSwitcherBar()}

          {!activeSenior ? (
            <div className="rounded-3xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center space-y-3">
              <h2 className="text-xl font-black text-[#0F243E]">No senior connected yet</h2>
              <p className="text-sm text-[#5B728D]">Use Link Senior to share your QR code or pairing code.</p>
              <Button type="button" onClick={() => setIsLinkSeniorOpen(true)} className="h-11 px-6 rounded-2xl font-black cursor-pointer">
                Link Senior
              </Button>
            </div>
          ) : (
            <>
              {/* Senior Profile Card */}
              <div className="rounded-3xl border border-[#DCE6F2] bg-white p-5 sm:p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 rounded-full bg-[#EBF3FC] border-2 border-[#BFDBFE] text-[#1E6FD9] font-black text-2xl flex items-center justify-center shrink-0">
                      {activeSenior.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-2xl font-black text-[#0F243E] truncate">{activeSenior.name}</h2>
                      <p className="text-xs sm:text-sm font-semibold text-[#5B728D]">
                        {activeSenior.age ? `${activeSenior.age} years` : "Senior"} • Last activity: {activeSenior.lastActive}
                      </p>
                      <div className="mt-1.5">{renderStatusPill(activeSenior.status)}</div>
                    </div>
                  </div>
                </div>

                {/* 4 Scoped Tiles matching screenshot 02 */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-black text-[#1D4ED8]">
                      <span>Medicine</span>
                      <Pill className="h-4 w-4" />
                    </div>
                    <div className="text-2xl font-black text-[#0F243E]">{scopedMetrics.medicineTaken}/{scopedMetrics.medicineTotal}</div>
                  </div>

                  <div className="rounded-2xl bg-[#ECFEFF] border border-[#A5F3FC] p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-black text-[#0E7490]">
                      <span>Water</span>
                      <Droplets className="h-4 w-4" />
                    </div>
                    <div className="text-2xl font-black text-[#0F243E]">{scopedMetrics.hydrationGlasses}/{scopedMetrics.hydrationTarget}</div>
                  </div>

                  <div className="rounded-2xl bg-[#F5F3FF] border border-[#DDD6FE] p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-black text-[#6D28D9]">
                      <span>Activities</span>
                      <Activity className="h-4 w-4" />
                    </div>
                    <div className="text-2xl font-black text-[#0F243E]">{scopedMetrics.routinesDone}/{scopedMetrics.routinesTotal}</div>
                  </div>

                  <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-black text-[#047857]">
                      <span>Memory</span>
                      <Brain className="h-4 w-4" />
                    </div>
                    <div className="text-2xl font-black text-[#0F243E]">{scopedMetrics.cognitiveScore}%</div>
                    <div className="text-[10px] font-semibold text-[#047857]">Wellness indicator</div>
                  </div>
                </div>

                {/* Quick Call & Send Reminder */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    onClick={() => handleSendQuickReminder(activeSenior.name)}
                    className="h-12 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm gap-2 cursor-pointer"
                  >
                    <Send className="h-4 w-4" /> Send reminder
                  </Button>
                  {store.profile.phone ? (
                    <a
                      href={`tel:${store.profile.phone}`}
                      className="h-12 rounded-2xl border border-[#DCE6F2] bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#0F243E] font-black text-sm flex items-center justify-center gap-2"
                    >
                      <PhoneCall className="h-4 w-4 text-[#0F766E]" /> Call {activeSenior.name}
                    </a>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onNavigate("family")}
                      className="h-12 rounded-2xl font-black text-sm gap-2 cursor-pointer"
                    >
                      <PhoneCall className="h-4 w-4 text-[#0F766E]" /> Family contacts
                    </Button>
                  )}
                </div>

                {/* Profile Sub-Tabs (Overview, Medicines, Routine, Analytics, Care Team) */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-[#E8EEF5]">
                  {(
                    [
                      { id: "overview", label: "Overview" },
                      { id: "medicines", label: "Medicines" },
                      { id: "routine", label: "Daily routine" },
                      { id: "analytics", label: "Analytics" },
                      { id: "team", label: "Care team" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSeniorSubTab(st.id)}
                      className={`h-10 px-4 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer ${
                        seniorSubTab === st.id
                          ? "bg-[#1E6FD9] text-white"
                          : "bg-[#F8FAFC] text-[#486581] hover:bg-[#EFF6FF]"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {seniorSubTab === "overview" && (
                  <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-4 space-y-2 text-xs sm:text-sm">
                    <div className="font-black text-[#0F243E]">Latest summary for {activeSenior.name}</div>
                    <p className="font-medium text-[#486581]">{scopedMetrics.summaryNote}</p>
                    <p className="text-xs text-[#64748B]">Last sync: {activeSenior.lastSync}</p>
                  </div>
                )}

                {seniorSubTab === "medicines" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-[#0F243E]">
                        {activeSenior.name}: {scopedMetrics.medicineTaken} of {scopedMetrics.medicineTotal} confirmed
                      </span>
                      <Button type="button" size="sm" onClick={() => onNavigate("medicines")} className="h-9 rounded-xl text-xs font-bold cursor-pointer">
                        Open Medicine Manager
                      </Button>
                    </div>
                  </div>
                )}

                {seniorSubTab === "routine" && (
                  <div className="flex items-center justify-between rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-4">
                    <span className="text-sm font-bold text-[#0F243E]">
                      {activeSenior.name}: {scopedMetrics.routinesDone} of {scopedMetrics.routinesTotal} steps completed
                    </span>
                    <Button type="button" size="sm" onClick={() => onNavigate("tasks")} className="h-9 rounded-xl text-xs font-bold cursor-pointer">
                      Open Tasks
                    </Button>
                  </div>
                )}

                {seniorSubTab === "analytics" && (
                  <div className="flex items-center justify-between rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-4">
                    <span className="text-sm font-bold text-[#0F243E]">
                      {activeSenior.name} cognitive engagement: {scopedMetrics.cognitiveScore}% (non-diagnostic)
                    </span>
                    <Button type="button" size="sm" onClick={() => onNavigate("analytics")} className="h-9 rounded-xl text-xs font-bold cursor-pointer">
                      Full Analytics
                    </Button>
                  </div>
                )}

                {seniorSubTab === "team" && (
                  <div className="flex items-center justify-between rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-4">
                    <span className="text-sm font-bold text-[#0F243E]">
                      Linked caregivers: {store.caregiverLinks.length}
                    </span>
                    <Button type="button" size="sm" onClick={() => onNavigate("family")} className="h-9 rounded-xl text-xs font-bold cursor-pointer">
                      Manage Care Team
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 03 • TASKS / ROUTINE                                                */}
      {/* =================================================================== */}
      {section === "tasks" && (
        <div className="space-y-5">
          {renderSeniorSwitcherBar()}

          <div className="rounded-3xl border border-[#A7F3D0] bg-gradient-to-br from-[#ECFDF5]/70 via-white to-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-[#064E3B] font-display">Tasks &amp; Routine</h1>
                <p className="text-xs font-semibold text-[#047857]">
                  Completing a caregiver task does not mark a medicine dose as taken.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {filteredTasks.length > 0 && (
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#A7F3D0] bg-white text-xs font-black text-[#065F46] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allTasksSelected}
                      onChange={handleToggleSelectAllTasks}
                      aria-label="Select all tasks"
                      className="h-4 w-4 rounded text-[#059669] cursor-pointer"
                    />
                    <span>{allTasksSelected ? "Deselect All" : "Select All"} ({filteredTasks.length})</span>
                  </label>
                )}
                {selectedTaskIds.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDeleteTasks(selectedTaskIds)}
                    className="h-10 rounded-xl text-xs font-black gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Selected ({selectedTaskIds.length})
                  </Button>
                )}
              </div>
            </div>

            {deletedUndoBuffer && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-[#92400E]">
                <span>Deleted {deletedUndoBuffer.length} task(s).</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleUndoDeleteTasks} className="underline font-black cursor-pointer">
                    Undo
                  </button>
                  <button type="button" onClick={() => setDeletedUndoBuffer(null)} className="cursor-pointer">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Task Status Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(["today", "upcoming", "completed", "overdue"] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTaskFilter(tf)}
                  className={`h-10 px-4 rounded-xl text-xs font-black capitalize cursor-pointer ${
                    taskFilter === tf
                      ? "bg-[#059669] text-white"
                      : "bg-white border border-[#A7F3D0] text-[#065F46]"
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* Add Task Form */}
            <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <Input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add care task (e.g. Evening walk)..."
                className="h-11 rounded-xl text-sm bg-white border-[#A7F3D0] sm:col-span-5"
              />
              <select
                value={newTaskCategory}
                onChange={(e) => setNewTaskCategory(e.target.value as Reminder["type"])}
                aria-label="Task category"
                className="h-11 rounded-xl border border-[#A7F3D0] bg-white px-3 text-xs font-bold sm:col-span-2"
              >
                <option value="routine">Routine</option>
                <option value="hydration">Hydration</option>
                <option value="walking">Exercise</option>
                <option value="meal">Meal</option>
                <option value="family_call">Family Call</option>
              </select>
              <Input
                type="time"
                value={newTaskTime}
                onChange={(e) => setNewTaskTime(e.target.value)}
                className="h-11 rounded-xl text-sm bg-white border-[#A7F3D0] sm:col-span-2"
              />
              <select
                value={newTaskRepeat}
                onChange={(e) => setNewTaskRepeat(e.target.value as Reminder["repeat"])}
                aria-label="Task recurrence"
                className="h-11 rounded-xl border border-[#A7F3D0] bg-white px-3 text-xs font-bold sm:col-span-1"
              >
                <option value="daily">Daily</option>
                <option value="none">Once</option>
              </select>
              <Button
                type="submit"
                disabled={!newTaskTitle.trim()}
                className="h-11 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-black text-xs gap-1 sm:col-span-2 cursor-pointer"
              >
                <Plus className="h-4 w-4" /> Add Task
              </Button>
            </form>

            {/* Task List */}
            {filteredTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#A7F3D0] bg-white p-6 text-center text-xs font-bold text-[#047857]">
                No tasks in this filter.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredTasks.map((task) => {
                  const isChecked = selectedTaskIds.includes(task.id);
                  const isDone = task.last_done === todayStr;
                  return (
                    <div
                      key={task.id}
                      className={`rounded-2xl border px-3.5 py-3 flex items-center justify-between gap-3 ${
                        isChecked ? "border-[#059669] bg-[#D1FAE5]/50" : "border-[#D1FAE5] bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setSelectedTaskIds((prev) =>
                              prev.includes(task.id) ? prev.filter((x) => x !== task.id) : [...prev, task.id]
                            )
                          }
                          aria-label={`Select ${task.title}`}
                          className="h-4 w-4 rounded text-[#059669] cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className={`text-sm font-bold truncate ${isDone ? "line-through text-[#64748B]" : "text-[#0F243E]"}`}>
                            {task.title}
                          </div>
                          <div className="text-[11px] font-semibold text-[#047857]">
                            {task.time} • {task.type} • {task.repeat}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => store.toggleReminder(task.id)}
                          className="h-9 px-3 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          {isDone ? "Undo" : "Done"}
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTasks([task.id])}
                          aria-label={`Delete ${task.title}`}
                          className="p-2 rounded-xl text-[#64748B] hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick links to Routine Call, Hydration & Exercise */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#D1FAE5]">
              <Button type="button" size="sm" variant="outline" onClick={() => onNavigate("routine")} className="h-10 rounded-xl text-xs font-bold cursor-pointer">
                Daily Routine &amp; Hydration
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => onNavigate("yoga")} className="h-10 rounded-xl text-xs font-bold cursor-pointer">
                Assign Exercise
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 04 • ALERTS INBOX                                                   */}
      {/* =================================================================== */}
      {section === "alerts" && (
        <div className="space-y-5">
          {renderSeniorSwitcherBar()}

          <div className="rounded-3xl border border-[#DCE6F2] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-[#0F243E] font-display">Alerts inbox</h1>
                <p className="text-xs font-semibold text-[#5B728D]">
                  {unresolvedAlerts.length} active • Grouped by severity and senior
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsAlertConfigOpen(true)}
                  className="h-10 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Bell className="h-4 w-4 mr-1" /> Alert Rules
                </Button>
                {onOpenSos && (
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={onOpenSos}
                    className="h-10 rounded-xl text-xs font-black gap-1.5 cursor-pointer"
                  >
                    <AlertOctagon className="h-4 w-4" /> Emergency SOS
                  </Button>
                )}
              </div>
            </div>

            {/* Category Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(["all", "medicine", "activity", "appointment", "system", "resolved"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAlertCategoryFilter(cat)}
                  className={`h-10 px-3.5 rounded-xl text-xs font-black capitalize whitespace-nowrap border cursor-pointer ${
                    alertCategoryFilter === cat
                      ? "bg-[#1E6FD9] text-white border-[#1E6FD9]"
                      : "bg-[#F8FAFC] text-[#486581] border-[#DCE6F2]"
                  }`}
                >
                  {cat === "activity" ? "Routine" : cat}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {scopedAlerts
                .filter((a) =>
                  alertCategoryFilter === "resolved"
                    ? a.resolved
                    : alertCategoryFilter === "all"
                      ? !a.resolved
                      : !a.resolved && a.category === alertCategoryFilter
                )
                .map((alt) => (
                  <div
                    key={alt.id}
                    className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      alt.resolved
                        ? "border-[#E2EAF5] bg-[#F8FAFC] opacity-70"
                        : alt.severity === "red"
                          ? "border-[#FECDD3] bg-[#FFF1F2]"
                          : "border-[#FDE68A] bg-[#FFFBEB]"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded-full bg-white border border-[#E2EAF5]">
                          {alt.category}
                        </span>
                        {(alt.senior_name || activeSenior?.name) && (
                          <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-[#EBF3FC] text-[#1E6FD9]">
                            {alt.senior_name || activeSenior?.name}
                          </span>
                        )}
                        <span className="text-sm font-black text-[#0F243E]">{alt.title}</span>
                        <span className="text-[11px] text-[#64748B]">{alt.timestamp}</span>
                      </div>
                      <p className="text-xs font-medium text-[#486581]">{alt.message}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!alt.resolved && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleSendQuickReminder(alt.senior_name || activeSenior?.name || "Senior", alt.senior_id || activeSenior?.id)}
                            className="h-9 rounded-xl text-xs font-bold cursor-pointer bg-white"
                          >
                            Send reminder
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => store.resolveAlert(alt.id)}
                            className="h-9 rounded-xl text-xs font-black bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white cursor-pointer"
                          >
                            Mark resolved
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}

              {scopedAlerts.filter((a) =>
                alertCategoryFilter === "resolved"
                  ? a.resolved
                  : alertCategoryFilter === "all"
                    ? !a.resolved
                    : !a.resolved && a.category === alertCategoryFilter
              ).length === 0 && (
                <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-xs font-bold text-[#5B728D]">
                  No alerts in this filter for {activeSenior?.name || "selected senior"}.
                </div>
              )}
            </div>
          </div>

          {/* Verify Dose Photo & 30-Min Pre-Alerts */}
          <CaregiverPhotoVerifyCard store={store} />
        </div>
      )}

      {/* =================================================================== */}
      {/* 05 • ANALYTICS & REPORTS (YouTube Studio Hierarchy)                 */}
      {/* =================================================================== */}
      {section === "analytics" && (
        <div className="space-y-5">
          {renderSeniorSwitcherBar()}

          <div className="rounded-3xl border border-[#DCE6F2] bg-white p-5 sm:p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-[#0F243E] font-display">Analytics</h1>
                <p className="text-xs font-semibold text-[#5B728D]">
                  {analyticsScope === "all"
                    ? `All Seniors (${totalSeniorsCount}) • Care workload summary`
                    : `${activeSenior?.name || "Selected Senior"} • Wellness records`}
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-[#F4F8FD] p-1 border border-[#DCE6F2]">
                {(["selected", "all"] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setAnalyticsScope(sc)}
                    className={`h-9 px-3 rounded-lg text-xs font-black cursor-pointer ${
                      analyticsScope === sc ? "bg-[#1E6FD9] text-white" : "text-[#486581]"
                    }`}
                  >
                    {sc === "selected" ? activeSenior?.name || "Selected" : "All Seniors"}
                  </button>
                ))}
              </div>
            </div>

            {/* Period Selector: Today | 7 days | 30 days | Custom */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "7d", label: "7 days" },
                    { id: "30d", label: "30 days" },
                    { id: "custom", label: "Custom" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setAnalyticsPeriod(p.id)}
                    className={`h-10 px-4 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer ${
                      analyticsPeriod === p.id
                        ? "bg-[#1E6FD9] text-white"
                        : "bg-[#F8FAFC] border border-[#DCE6F2] text-[#486581]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {analyticsPeriod === "custom" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3.5">
                  <div className="space-y-1">
                    <Label htmlFor="analytics-start-date" className="text-xs font-black text-[#0F243E]">
                      Start date
                    </Label>
                    <Input
                      id="analytics-start-date"
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="h-10 rounded-xl bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="analytics-end-date" className="text-xs font-black text-[#0F243E]">
                      End date
                    </Label>
                    <Input
                      id="analytics-end-date"
                      type="date"
                      value={customEndDate}
                      min={customStartDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="h-10 rounded-xl bg-white text-sm"
                    />
                  </div>
                  {!customDateValidation.valid && (
                    <p role="alert" className="sm:col-span-2 text-xs font-bold text-[#DC2626]">
                      {customDateValidation.error}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Cognitive Engagement Card */}
            <div className="rounded-2xl border border-[#DCE6F2] bg-[#F8FAFC] p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#0F243E]">Cognitive engagement</h2>
                <p className="text-xs font-semibold text-[#5B728D]">Wellness indicator, not diagnosis</p>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: "overall", label: "Overall" },
                    { id: "memory", label: "Memory" },
                    { id: "attention", label: "Attention" },
                    { id: "pattern", label: "Pattern" },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setChartCategory(c.id)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-black cursor-pointer ${
                      chartCategory === c.id ? "bg-[#0F243E] text-white" : "bg-white border border-[#DCE6F2] text-[#486581]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              {periodTrendPoints.length === 0 ? (
                <div className="rounded-xl bg-white border border-dashed border-[#CBD5E1] p-6 text-center text-xs font-bold text-[#5B728D]">
                  No activity sessions recorded for this period yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {periodTrendPoints.map((pt, i) => {
                    const val =
                      chartCategory === "memory"
                        ? pt.memory
                        : chartCategory === "attention"
                          ? pt.attention
                          : chartCategory === "pattern"
                            ? pt.recognition
                            : pt.overall;
                    return (
                      <div key={i} className="rounded-2xl bg-white border border-[#E2EAF5] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#5B728D]">
                          <span>{pt.period}</span>
                          <span>{pt.sessionCount} ses</span>
                        </div>
                        <div className="text-2xl font-black text-[#1E6FD9]">{val}%</div>
                        <div className="w-full h-1.5 rounded-full bg-[#E2EAF5] overflow-hidden">
                          <div className="h-full bg-[#1E6FD9] rounded-full" style={{ width: `${Math.min(100, val)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scoped Progress Bars matching screenshot 03 (All Seniors totals or Selected Senior) */}
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFC] p-4 space-y-2">
                <div className="flex items-center justify-between text-sm font-black text-[#0F243E]">
                  <span className="flex items-center gap-2"><Pill className="h-4 w-4 text-[#1E6FD9]" /> Medicine confirmation</span>
                  <span>{activeAnalyticsMetrics.medicineTaken}/{activeAnalyticsMetrics.medicineTotal}</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#E2EAF5] overflow-hidden">
                  <div className="h-full bg-[#1E6FD9] rounded-full" style={{ width: `${analyticsMedPct}%` }} />
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFC] p-4 space-y-2">
                <div className="flex items-center justify-between text-sm font-black text-[#0F243E]">
                  <span className="flex items-center gap-2"><Droplets className="h-4 w-4 text-[#0284C7]" /> Water</span>
                  <span>{activeAnalyticsMetrics.hydrationGlasses}/{activeAnalyticsMetrics.hydrationTarget}</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#E2EAF5] overflow-hidden">
                  <div className="h-full bg-[#0284C7] rounded-full" style={{ width: `${analyticsWaterPct}%` }} />
                </div>
              </div>
            </div>

            {/* Export & Clinical Reports */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Button
                type="button"
                onClick={() => setIsReportOpen(true)}
                className="h-12 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm gap-2 cursor-pointer"
              >
                <Download className="h-4 w-4" /> Export report
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsMonthlySummaryOpen(true)}
                className="h-12 rounded-2xl font-black text-sm gap-2 cursor-pointer"
              >
                <Stethoscope className="h-4 w-4 text-[#4338CA]" /> Vitals &amp; Monthly
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDoctorSummaryOpen(true)}
                className="h-12 rounded-2xl font-black text-sm gap-2 cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[#0F766E]" /> Doctor Visit PDF
              </Button>
            </div>
          </div>

          {/* Caregiver Extras (Routine Insights, Voice Postcard Recorder, Care Notes) */}
          <CaregiverExtrasSection store={store} onOpenDoctorSummary={() => setIsDoctorSummaryOpen(true)} />
        </div>
      )}

      {/* =================================================================== */}
      {/* LINK SENIOR MODAL (QR Code + Pairing Code + Optional Guide)         */}
      {/* =================================================================== */}
      {isLinkSeniorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Link Senior"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setIsLinkSeniorOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white border border-[#DCE6F2] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#1E6FD9]" />
                <h2 className="text-xl font-black text-[#0F243E]">Link Senior</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsLinkSeniorOpen(false)}
                aria-label="Close Link Senior"
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-[#F4F8FD] flex items-center justify-center cursor-pointer"
              >
                <X className="h-5 w-5 text-[#5B728D]" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3 p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5]">
              <QRCodeDisplay value={signedPairingToken || serverPairingCode || caregiverUniqueCode} size={180} />
              <div className="flex items-center gap-2">
                <span className="font-mono font-black text-lg text-[#1E6FD9]">
                  {serverPairingCode || caregiverUniqueCode}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(serverPairingCode || caregiverUniqueCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="h-9 rounded-xl text-xs font-bold gap-1 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> {copiedCode ? "Copied" : "Copy"}
                </Button>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  serverPairingStatus === "server"
                    ? "bg-[#DCFCE7] text-[#15803D]"
                    : "bg-[#FEF3C7] text-[#B45309]"
                }`}
              >
                {serverPairingStatus === "server"
                  ? "Server one-time code • expires in 15 min"
                  : "Local code only • requires live Supabase pairing migration for cross-device sync"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowPairingGuide((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-black text-[#1E6FD9] py-1 cursor-pointer"
            >
              <span className="flex items-center gap-1.5"><HelpCircle className="h-4 w-4" /> How to link (3 steps)</span>
              <span>{showPairingGuide ? "Hide" : "Show"}</span>
            </button>

            {showPairingGuide && (
              <ol className="text-xs font-medium text-[#486581] space-y-1.5 list-decimal pl-4">
                <li>Open Memory Bond on the senior&apos;s phone and choose Senior.</li>
                <li>Tap Scan QR Code or type pairing code <strong>{caregiverUniqueCode}</strong>.</li>
                <li>Confirm connection to sync tasks, medicines, and voice notes.</li>
              </ol>
            )}
          </div>
        </div>
      )}

      {/* Alert Rules Modal */}
      {isAlertConfigOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alert Preferences"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setIsAlertConfigOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-3xl bg-white border border-[#DCE6F2] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-[#0F243E]">Alert Preferences</h3>
              <button type="button" onClick={() => setIsAlertConfigOpen(false)} className="p-2 cursor-pointer">
                <X className="h-5 w-5 text-[#5B728D]" />
              </button>
            </div>
            <div className="space-y-3">
              {[
                { key: "missed_medicines" as const, label: "Missed medicine alerts" },
                { key: "low_stock" as const, label: "Low stock refill reminders" },
                { key: "sos_emergency" as const, label: "Emergency SOS alerts" },
                { key: "daily_routine" as const, label: "Daily routine updates" },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5]">
                  <Label className="text-sm font-bold text-[#0F243E]">{item.label}</Label>
                  <Switch checked={alertConfig[item.key]} onCheckedChange={() => handleToggleAlert(item.key)} />
                </div>
              ))}
            </div>
            <Button type="button" onClick={() => setIsAlertConfigOpen(false)} className="w-full h-11 rounded-xl font-black cursor-pointer">
              Save
            </Button>
          </div>
        </div>
      )}

      {/* Weekly Report Modal */}
      {isReportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Weekly Summary Report"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setIsReportOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-3xl bg-white border border-[#DCE6F2] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E8EEF5] pb-3">
              <div>
                <h3 className="text-xl font-black text-[#0F243E]">Weekly Summary Report</h3>
                <p className="text-xs font-semibold text-[#5B728D]">
                  {activeSenior?.name || "All Seniors"} • Non-diagnostic wellness summary
                </p>
              </div>
              <button type="button" onClick={() => setIsReportOpen(false)} className="p-2 cursor-pointer">
                <X className="h-5 w-5 text-[#5B728D]" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-3">
                <div className="text-xs font-bold text-[#5B728D]">Medicine</div>
                <div className="text-xl font-black text-[#0F243E]">{scopedMetrics.medicineTaken}/{scopedMetrics.medicineTotal}</div>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-3">
                <div className="text-xs font-bold text-[#5B728D]">Water</div>
                <div className="text-xl font-black text-[#0F243E]">{scopedMetrics.hydrationGlasses}/{scopedMetrics.hydrationTarget}</div>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-3">
                <div className="text-xs font-bold text-[#5B728D]">Activities</div>
                <div className="text-xl font-black text-[#0F243E]">{scopedMetrics.routinesDone}/{scopedMetrics.routinesTotal}</div>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2EAF5] p-3">
                <div className="text-xs font-bold text-[#5B728D]">Memory indicator</div>
                <div className="text-xl font-black text-[#0F243E]">{scopedMetrics.cognitiveScore}%</div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => window.print()} className="h-11 rounded-xl font-bold gap-1.5 cursor-pointer">
                <Download className="h-4 w-4" /> Print / PDF
              </Button>
              <Button type="button" onClick={() => setIsReportOpen(false)} className="h-11 rounded-xl font-black cursor-pointer">
                Done
              </Button>
            </div>
          </div>
        </div>
      )}

      <DoctorVisitSummaryModal
        isOpen={isDoctorSummaryOpen}
        onClose={() => setIsDoctorSummaryOpen(false)}
        store={store}
        seniorName={activeSenior?.name || store.profile.full_name}
      />
    </div>
  );
}
