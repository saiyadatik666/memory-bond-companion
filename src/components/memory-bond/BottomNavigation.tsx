import React, { useState } from "react";
import {
  Home,
  Gamepad2,
  Users,
  Mic,
  Settings,
  Pill,
  Calendar,
  CheckSquare,
  Bell,
  MoreHorizontal,
  BarChart3,
  Heart,
  Sun,
  MapPin,
  Compass,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { UserRole } from "@/lib/memoryBondStore";
import { motion } from "motion/react";

export function BottomNavigation({
  currentTab,
  onSelectTab,
  role,
  onOpenVoice,
  unreadAlertsCount = 0,
}: {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  role: UserRole;
  onOpenSos?: () => void;
  onOpenVoice?: () => void;
  unreadAlertsCount?: number;
}) {
  const { t } = useI18n();
  const [moreOpen, setMoreOpen] = useState(false);

  // Exactly 4 primary senior destinations
  const seniorTabs = [
    { id: "home", label: t("home") || "Home", icon: Home },
    { id: "games", label: t("games") || "Games", icon: Gamepad2 },
    { id: "reminders", label: t("reminders") || "Reminders", icon: Pill },
    { id: "family_tree", label: t("family") || "Family", icon: Users },
  ];

  // Exactly 5 primary caregiver destinations: Home, Seniors, Tasks, Alerts, More
  const caregiverTabs = [
    { id: "caregiver", label: t("home") || "Home", icon: Home },
    { id: "seniors", label: "Seniors", icon: Users },
    { id: "tasks", label: "Tasks", icon: CheckSquare },
    { id: "alerts", label: "Alerts", icon: Bell },
    { id: "more", label: "More", icon: MoreHorizontal },
  ];

  const caregiverMoreDestinations: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    action?: () => void;
  }> = [
    { id: "medicines", label: t("medicines") || "Medicines", icon: Pill },
    { id: "appointments", label: t("appointments") || "Appointments", icon: Calendar },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
    { id: "family_tree", label: "Family & Memories", icon: Heart },
    { id: "yoga", label: "Exercise", icon: Sun },
    { id: "voice", label: t("qaVoiceAi") || "Voice AI", icon: Mic, action: onOpenVoice },
    { id: "ner_logistics", label: "Travel & Safety", icon: MapPin },
    { id: "cultural", label: t("qaCulturalHub") || "Cultural Hub", icon: Compass },
    { id: "settings", label: t("settings") || "Settings", icon: Settings },
  ];

  const tabs = role === "caregiver" ? caregiverTabs : seniorTabs;
  const isMoreActive =
    role === "caregiver" && caregiverMoreDestinations.some((item) => item.id === currentTab);

  return (
    <>
      {moreOpen && role === "caregiver" && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="More Caregiver Tools"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl bg-white border-t border-[#DCE6F2] p-5 pb-8 shadow-2xl space-y-4 max-h-[80vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0F243E]">Care Tools &amp; Sections</h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F8FD] flex items-center justify-center text-[#5B728D] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {caregiverMoreDestinations.map((item) => {
                const Icon = item.icon;
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      if (item.action) item.action();
                      else onSelectTab(item.id);
                    }}
                    className={`min-h-[72px] p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer ${
                      active
                        ? "bg-[#E6F0FC] border-[#1E6FD9] text-[#1E6FD9] font-black"
                        : "bg-[#F8FAFC] border-[#E2EAF5] text-[#0F243E] font-bold hover:bg-[#F0F7FF]"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="text-[11px] leading-tight line-clamp-2">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E8EEF5] shadow-[0_-4px_24px_rgba(15,36,62,0.06)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="max-w-md mx-auto flex items-center justify-around h-[62px] px-1 sm:px-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === "more" ? isMoreActive || moreOpen : currentTab === tab.id;

            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  if (tab.id === "more") {
                    setMoreOpen((v) => !v);
                  } else {
                    setMoreOpen(false);
                    onSelectTab(tab.id);
                  }
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1 px-1.5 rounded-xl transition-all duration-150 cursor-pointer min-w-0 flex-1 select-none min-h-[44px] ${
                  isActive
                    ? "text-[#1E6FD9] font-black"
                    : "text-[#627D98] hover:text-[#0F243E] font-bold"
                }`}
                aria-label={tab.label}
                aria-current={isActive ? "page" : undefined}
              >
                <div
                  className={`relative p-1 rounded-xl transition-all duration-150 ${
                    isActive ? "bg-[#E6F0FC] text-[#1E6FD9]" : "text-[#627D98]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {tab.id === "alerts" && unreadAlertsCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#EF4444] border border-white" />
                  )}
                </div>
                <span className="text-[10px] min-[360px]:text-[11px] truncate font-extrabold tracking-tight max-w-full">
                  {tab.label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
