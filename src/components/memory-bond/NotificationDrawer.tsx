import { useState } from "react";
import {
  Bell,
  X,
  AlertTriangle,
  AlertOctagon,
  Calendar,
  Pill,
  CheckCircle2,
  Check,
  Clock,
  Volume2,
  Filter,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore, AppNotification } from "@/lib/memoryBondStore";
import { useI18n } from "@/lib/i18n";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useAppReducedMotion } from "@/lib/motionTokens";
import {
  getNotificationSoundPreset,
  setNotificationSoundPreset,
  playNotificationSong,
  requestNotificationPermission,
  sendDeviceNotification,
  type NotificationSoundPreset,
} from "@/lib/notificationService";

export function NotificationDrawer({
  isOpen,
  onClose,
  store,
}: {
  isOpen: boolean;
  onClose: () => void;
  store: MemoryBondStore;
}) {
  const { speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const [showOnlyUnread, setShowOnlyUnread] = useState<boolean>(false);
  const [soundPreset, setSoundPreset] = useState<NotificationSoundPreset>(() => getNotificationSoundPreset());
  const [permState, setPermState] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported"
  );
  const shouldReduceMotion = useAppReducedMotion();

  const getCategoryIcon = (category: AppNotification["category"]) => {
    switch (category) {
      case "sos":
        return <AlertOctagon className="h-5 w-5 text-destructive" />;
      case "medicine_low":
      case "medicine_missed":
        return <AlertTriangle className="h-5 w-5 text-warning" />;
      case "medicine_due":
        return <Pill className="h-5 w-5 text-teal-600" />;
      case "appointment":
        return <Calendar className="h-5 w-5 text-blue-600" />;
      default:
        return <Bell className="h-5 w-5 text-primary" />;
    }
  };

  const handleSpeakNotification = (e: React.MouseEvent, notif: AppNotification) => {
    e.stopPropagation();
    stopSpeaking();
    speakText(`${notif.title}. ${notif.body}`, speechLocale || "en-IN");
  };

  const unreadCount = store.notifications.filter((n) => !n.read).length;
  const displayedNotifications = showOnlyUnread
    ? store.notifications.filter((n) => !n.read)
    : store.notifications;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="notification-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            key="notification-drawer-panel"
            initial={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
            animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 350 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-card border-l-2 border-border h-full shadow-2xl p-6 flex flex-col justify-between overflow-hidden"
          >
        {/* Header */}
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-2">
              <Bell className="h-6 w-6 text-primary" />
              <h3 className="text-xl font-extrabold text-foreground">Notification Center</h3>
              {unreadCount > 0 && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-primary text-primary-foreground">
                  {unreadCount} new
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Mobile Push Alerts & Custom Notification Song Controls */}
          <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-[#0F243E]">
                {isHi ? "मोबाइल अलर्ट और रिंगटोन" : "Mobile Alerts & Custom Song"}
              </span>
              {permState !== "granted" ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await requestNotificationPermission();
                    setPermState(ok ? "granted" : typeof Notification !== "undefined" ? Notification.permission : "denied");
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
                >
                  {isHi ? "मोबाइल अलर्ट चालू करें" : "Enable Mobile Alerts"}
                </button>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black">
                  ✓ {isHi ? "चालू है" : "Active"}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={isHi ? "नोटिफिकेशन गाना चुनें" : "Notification song"}
                value={soundPreset}
                onChange={(e) => {
                  const val = e.target.value as NotificationSoundPreset;
                  setSoundPreset(val);
                  setNotificationSoundPreset(val);
                  playNotificationSong("medicine", val);
                }}
                className="flex-1 h-9 rounded-xl border border-sky-300 bg-white px-2 font-bold text-[#0F243E]"
              >
                <option value="auto">{isHi ? "स्वचालित (दवाई: घंटी • योग: बांसुरी)" : "Auto (Medicine: Bell • Yoga: Flute)"}</option>
                <option value="temple_bell">{isHi ? "मंदिर की मधुर घंटी" : "Warm Temple Bell"}</option>
                <option value="morning_flute">{isHi ? "सुबह की शांत बांसुरी" : "Morning Flute Melody"}</option>
                <option value="gentle_chime">{isHi ? "म्यूज़िक बॉक्स झंकार" : "Gentle Music Box"}</option>
                <option value="urgent_pulse">{isHi ? "स्पष्ट ध्यान अलर्ट" : "Clear Attention Tone"}</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  sendDeviceNotification(
                    isHi ? "मेमोरी बॉन्ड टेस्ट अलर्ट" : "Memory Bond Test Alert",
                    {
                      body: isHi
                        ? "दवाई और योग के समय ऐसा ही मोबाइल नोटिफिकेशन व गाना बजेगा।"
                        : "Medicine & Yoga reminders will notify and play your selected song like this!",
                      soundChime: true,
                      soundKind: "medicine",
                    }
                  );
                }}
                className="h-9 px-3 rounded-xl bg-white border border-sky-300 text-sky-900 font-black hover:bg-sky-100 cursor-pointer"
              >
                {isHi ? "टेस्ट करें" : "Test Sound"}
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center text-xs">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowOnlyUnread(!showOnlyUnread)}
                className={`px-2.5 py-1 rounded-full font-bold transition-all ${
                  showOnlyUnread
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {showOnlyUnread ? "Showing Unread" : "Show Unread Only"}
              </button>
            </div>
            {unreadCount > 0 && (
              <button
                onClick={() => store.markAllNotificationsRead()}
                className="text-primary font-bold hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>
        </div>

        {/* Scrollable list */}
        <div className="flex-1 overflow-y-auto space-y-3 py-4 my-2">
          {displayedNotifications.length === 0 ? (
            <div className="text-center text-muted-foreground py-12 font-medium">
              {showOnlyUnread ? "No unread notifications." : "No notifications at this moment."}
            </div>
          ) : (
            displayedNotifications.map((notif) => (
              <motion.div
                key={notif.id}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => store.markNotificationRead(notif.id)}
                className={`p-4 rounded-2xl border-2 transition-all cursor-pointer space-y-2 ${
                  notif.read
                    ? "bg-secondary/20 border-border opacity-75"
                    : "bg-card border-primary/40 shadow-xs"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {getCategoryIcon(notif.category)}
                    <h4 className="font-bold text-sm text-foreground">{notif.title}</h4>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={(e) => handleSpeakNotification(e, notif)}
                      className="p-1 rounded-lg text-muted-foreground hover:text-primary hover:bg-secondary cursor-pointer"
                      title="Read aloud notification"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    {!notif.read && (
                      <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed font-medium">
                  {notif.body}
                </p>
                {notif.photo_url && (
                  <div className="rounded-xl overflow-hidden border border-[#E2EAF5] bg-[#F8FAFD] p-1">
                    <img
                      src={notif.photo_url}
                      alt={notif.title}
                      className="w-full max-h-36 object-contain rounded-lg"
                    />
                  </div>
                )}
                {notif.alert_phase === "pre_30m" && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E0F2FE] text-[#0369A1] text-[10px] font-black">
                    30-Min Advance Reminder
                  </span>
                )}
                {notif.alert_phase === "overdue" && (
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#DC2626] text-[10px] font-black">
                    Overdue Alert
                  </span>
                )}
                <div className="flex items-center gap-1 text-[11px] text-muted-foreground/80 font-mono">
                  <Clock className="h-3 w-3" />
                  <span>
                    {new Date(notif.created_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </motion.div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-border">
          <Button onClick={onClose} className="w-full font-bold rounded-2xl h-12 cursor-pointer">
            Close Panel
          </Button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
