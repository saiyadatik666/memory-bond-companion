import { useState } from "react";
import {
  Users,
  Heart,
  MessageCircle,
  BookOpen,
  Phone,
  Volume2,
  Sparkles,
  Search,
  ShieldCheck,
  Cake,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { buildRichFamilyMemoryText } from "@/lib/careLogic";
import { useI18n } from "@/lib/i18n";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { SocialEngagementModule } from "./SocialEngagementModule";
import { MemoryCuesView } from "./MemoryCuesView";
import { MemoryJournalView } from "./MemoryJournalView";
import { motion } from "motion/react";
import { useAppReducedMotion, staggerContainerVariants, staggerItemVariants } from "@/lib/motionTokens";

export interface FamilyTreeViewProps {
  store: MemoryBondStore;
  initialTab?: "tree" | "greetings" | "cues" | "journal";
}

/**
 * Senior-Friendly Family Tree & Warm Memories Hub.
 * Spacious 2-column cards, full untruncated names & tab labels, large crisp portraits,
 * memory-rich introductions (who they are + daily habits + shared moments), and reliable audio.
 */
export function FamilyTreeView({ store, initialTab = "tree" }: FamilyTreeViewProps) {
  const { t, speechLocale, lang } = useI18n();
  const isHi = lang === "hi";
  const shouldReduceMotion = useAppReducedMotion(store.profile?.reduced_motion);
  const [activeTab, setActiveTab] = useState<"tree" | "greetings" | "cues" | "journal">(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const contactsList = Array.isArray(store?.contacts) ? store.contacts : [];
  const socialFeedList = Array.isArray(store?.socialFeed)
    ? store.socialFeed
    : Array.isArray((store as unknown as { socialPosts?: unknown[] })?.socialPosts)
      ? ((store as unknown as { socialPosts: unknown[] }).socialPosts)
      : [];
  const cuesList = Array.isArray(store?.memoryCues) ? store.memoryCues : [];
  const journalList = Array.isArray(store?.journal)
    ? store.journal
    : Array.isArray((store as unknown as { memoryJournal?: unknown[] })?.memoryJournal)
      ? ((store as unknown as { memoryJournal: unknown[] }).memoryJournal)
      : [];

  const contacts = contactsList.filter((contact) => {
    if (!contact) return false;
    const q = (searchQuery || "").trim().toLowerCase();
    if (!q) return true;
    return (
      (contact.name || "").toLowerCase().includes(q) ||
      (contact.relationship || "").toLowerCase().includes(q) ||
      (contact.voice_memory || "").toLowerCase().includes(q)
    );
  });

  const handleSpeakMember = (person: (typeof contactsList)[number]) => {
    if (speakingId === person.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    stopSpeaking();
    try {
      window.speechSynthesis?.resume?.();
    } catch { /* ignore */ }
    setSpeakingId(person.id);
    const richText = buildRichFamilyMemoryText(person, lang);
    speakText(richText, speechLocale || (isHi ? "hi-IN" : "en-IN"), () => {
      setSpeakingId((prev) => (prev === person.id ? null : prev));
    });
  };

  const tabs: Array<{
    id: "tree" | "greetings" | "cues" | "journal";
    label: string;
    count: number;
    icon: typeof Users;
  }> = [
    {
      id: "tree",
      label: isHi ? "परिवार के सदस्य" : t("familyMembers") || "Family Members",
      count: contactsList.length,
      icon: Users,
    },
    {
      id: "greetings",
      label: isHi ? "परिवार के संदेश" : "Family Greetings",
      count: socialFeedList.length,
      icon: MessageCircle,
    },
    {
      id: "cues",
      label: isHi ? "याददाश्त संकेत" : t("cues") || "Memory Cues",
      count: cuesList.length,
      icon: Sparkles,
    },
    {
      id: "journal",
      label: isHi ? "यादों की डायरी" : t("journal") || "Memory Journal",
      count: journalList.length,
      icon: BookOpen,
    },
  ];

  return (
    <div className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6 select-none box-border pb-36">
      {/* Warm Family & Memory Hub Header Banner */}
      <div className="rounded-[28px] bg-gradient-to-br from-rose-50 via-white to-amber-50/70 border-2 border-rose-200/80 p-5 sm:p-8 shadow-[0_12px_34px_-16px_rgba(225,29,72,0.16)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500 to-rose-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Users className="h-9 w-9" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-200">
                  {isHi ? "परिवार और यादें" : "Family & Memory Hub"}
                </span>
                <span className="text-xs text-[#486581] font-bold inline-flex items-center gap-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  {isHi ? "विश्वसनीय अपने" : "Verified Loved Ones"}
                </span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black text-[#0F243E] tracking-tight">
                {isHi ? "मेरा परिवार" : t("qaFamilyTree") || "Family Tree"}
              </h1>
              <p className="text-sm sm:text-base text-[#486581] font-medium">
                {isHi
                  ? "अपने प्रियजनों की बड़ी तस्वीरें, रिश्ते, यादें और एक-टैप कॉल एक ही जगह।"
                  : t("familyCareDesc") || "Your loved ones, warm shared memories, and 1-tap calling in one caring place."}
              </p>
            </div>
          </div>
        </div>

        {/* Full Untruncated Navigation Pills */}
        <div
          role="tablist"
          aria-label="Family hub sections"
          className="flex flex-wrap items-center gap-2.5 mt-6 pt-5 border-t border-rose-200/70"
        >
          {tabs.map((tabItem) => {
            const Icon = tabItem.icon;
            const active = activeTab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tabItem.id)}
                className={`min-h-11 inline-flex items-center gap-2 py-2.5 px-4 rounded-2xl font-black text-xs sm:text-sm transition-all cursor-pointer border ${
                  active
                    ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                    : "bg-white hover:bg-rose-50 text-[#0F243E] border-rose-200/80"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{tabItem.label}</span>
                <span
                  className={`px-2 py-0.5 text-[11px] rounded-full font-black ${
                    active ? "bg-white/25 text-white" : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {tabItem.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: FAMILY MEMBERS VISUAL TREE */}
      {activeTab === "tree" && (
        <div className="space-y-5">
          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[#5B728D]" aria-hidden="true" />
            <input
              type="text"
              placeholder={
                isHi
                  ? "नाम, रिश्ता या याद खोजें (जैसे सुनीता, बेटा, पोता)..."
                  : "Search family member, relation, or memory..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-13 pl-12 pr-4 rounded-2xl border-2 border-rose-200/80 bg-white text-[#0F243E] placeholder:text-[#627D98] text-sm sm:text-base font-semibold focus:outline-none focus:border-rose-500 shadow-2xs transition-colors"
            />
          </div>

          {/* Spacious 2-Column Family Portrait Cards */}
          <motion.div
            variants={shouldReduceMotion ? undefined : staggerContainerVariants}
            initial={shouldReduceMotion ? undefined : "hidden"}
            animate={shouldReduceMotion ? undefined : "show"}
            className="grid grid-cols-1 md:grid-cols-2 gap-6"
          >
            {contacts.map((contact) => {
              const richMemory = buildRichFamilyMemoryText(contact, lang);
              const isSpeaking = speakingId === contact.id;

              return (
                <motion.article
                  key={contact.id}
                  variants={shouldReduceMotion ? undefined : staggerItemVariants}
                  whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                  className="rounded-[26px] border-2 border-rose-100 bg-white p-5 sm:p-6 shadow-[0_8px_28px_-12px_rgba(15,36,62,0.12)] hover:border-rose-300 transition-all flex flex-col justify-between gap-4"
                >
                  {/* Top Identity Row: Large Portrait + Full Untruncated Name & Role */}
                  <div className="flex items-start gap-4">
                    <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-gradient-to-br from-rose-50 to-amber-50 border-2 border-rose-200 shadow-sm shrink-0 flex items-center justify-center">
                      {contact.photo_url ? (
                        <img
                          src={contact.photo_url}
                          alt={`${contact.name} — ${contact.relationship}`}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <span className="text-3xl font-black text-rose-600">
                          {contact.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                      {contact.is_emergency && (
                        <span
                          className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-rose-600 text-white shadow-sm"
                          title="Trusted Emergency Contact"
                        >
                          <Heart className="h-3.5 w-3.5 fill-white" aria-hidden="true" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-rose-50 text-rose-800 border border-rose-200">
                        {contact.relationship}
                      </span>
                      <h2 className="text-2xl font-black text-[#0F243E] leading-tight">
                        {contact.name}
                      </h2>
                      {contact.phone && (
                        <div className="text-sm font-bold text-[#334E68] whitespace-nowrap">
                          📞 {contact.phone}
                        </div>
                      )}
                      {contact.birthday && (
                        <div className="text-xs font-bold text-[#5B728D] inline-flex items-center gap-1">
                          <Cake className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                          {contact.birthday}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Warm Memory & Bond Story Box */}
                  <div className="rounded-2xl bg-[#FFF8F8] border border-rose-100 p-4 text-sm sm:text-base font-medium text-[#334E68] leading-relaxed">
                    “{richMemory}”
                  </div>

                  {/* Big Accessible Action Buttons */}
                  <div className="grid grid-cols-12 gap-2.5 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleSpeakMember(contact)}
                      className={`col-span-7 min-h-12 rounded-2xl text-xs sm:text-sm font-black gap-2 cursor-pointer transition-all ${
                        isSpeaking
                          ? "bg-rose-600 hover:bg-rose-700 text-white border-rose-600"
                          : "border-rose-200 bg-white hover:bg-rose-50 text-[#0F243E]"
                      }`}
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="h-4 w-4 fill-white" aria-hidden="true" />
                          {isHi ? "बोल रहे… (रोकें)" : "Speaking… (Stop)"}
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                          {isHi ? "यादें और परिचय सुनें" : "Hear Story & Memories"}
                        </>
                      )}
                    </Button>

                    {contact.phone ? (
                      <a
                        href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                        className="col-span-5 min-h-12 px-4 rounded-2xl text-xs sm:text-sm font-black bg-[#16A34A] hover:bg-[#15803D] text-white shadow-xs transition-all flex items-center justify-center gap-1.5"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        {isHi ? "कॉल करें" : "Call Now"}
                      </a>
                    ) : (
                      <div className="col-span-5 min-h-12 rounded-2xl bg-slate-100 text-slate-500 text-xs font-bold flex items-center justify-center">
                        {isHi ? "नंबर नहीं" : "No Phone"}
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </motion.div>

          {contacts.length === 0 && (
            <div className="rounded-3xl border-2 border-dashed border-rose-200 bg-white p-10 text-center text-base font-semibold text-[#5B728D]">
              {isHi ? "कोई मेल खाने वाला परिवार सदस्य नहीं मिला।" : "No matching family members found."}
            </div>
          )}
        </div>
      )}

      {activeTab === "greetings" && <SocialEngagementModule store={store} />}
      {activeTab === "cues" && <MemoryCuesView store={store} />}
      {activeTab === "journal" && <MemoryJournalView store={store} />}
    </div>
  );
}
