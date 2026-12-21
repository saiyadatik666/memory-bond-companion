import { useEffect, useState } from "react";
import { Users, Volume2, Phone, Search, X, Cake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MemoryBondStore } from "@/lib/memoryBondStore";
import { speakText, stopSpeaking } from "@/lib/voiceParser";
import { useI18n } from "@/lib/i18n";

export function PersonRecognitionModal({
  isOpen,
  onClose,
  store,
}: {
  isOpen: boolean;
  onClose: () => void;
  store: MemoryBondStore;
}) {
  const { speechLocale, lang } = useI18n();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopSpeaking();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const people = (store.contacts || []).filter((c) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.relationship.toLowerCase().includes(q) ||
      (c.notes || "").toLowerCase().includes(q)
    );
  });

  const speakPerson = (name: string, relationship: string, notes?: string, birthday?: string) => {
    stopSpeaking();
    const bday = birthday ? ` Birthday: ${birthday}.` : "";
    const msg =
      lang === "hi"
        ? `यह ${name} हैं, आपके ${relationship}। ${notes || ""}${bday}`
        : lang === "gu"
          ? `આ ${name} છે, તમારા ${relationship}. ${notes || ""}${bday}`
          : `This is ${name}, your ${relationship}. ${notes || ""}${bday}`;
    speakText(msg, speechLocale || "en-IN");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Who is this family member helper"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border-2 border-[#E2EAF5] bg-white text-[#0F243E] shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E8EEF5] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#EBF3FC] text-[#1E6FD9] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-black text-lg">
                {lang === "hi" ? "ये कौन हैं? (परिवार पहचान)" : lang === "gu" ? "આ કોણ છે?" : "Who is this? (Family Helper)"}
              </h3>
              <p className="text-xs font-semibold text-[#5B728D]">
                Tap Listen to hear their name, relation, and warm memory.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full hover:bg-[#F4F8FD] text-[#5B728D] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5B728D]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or relationship..."
            className="h-12 pl-10 rounded-2xl bg-[#F4F8FD] border-[#E2EAF5] text-sm font-semibold"
          />
        </div>

        {people.length === 0 ? (
          <div className="rounded-2xl bg-[#F4F8FD] p-6 text-center text-sm font-semibold text-[#5B728D]">
            No matching family members found. Add them in Family Tree.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {people.map((person) => (
              <div
                key={person.id}
                className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#EBF3FC] border border-[#D0E2FF] shrink-0 flex items-center justify-center">
                    {person.photo_url ? (
                      <img src={person.photo_url} alt={person.name} className="w-full h-full object-cover object-top" />
                    ) : (
                      <span className="text-xl font-black text-[#1E6FD9]">
                        {person.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-black text-base text-[#0F243E] truncate">{person.name}</h4>
                    <span className="inline-block text-xs font-bold text-[#1E6FD9] bg-[#EBF3FC] px-2.5 py-0.5 rounded-full mt-0.5">
                      {person.relationship}
                    </span>
                    {person.birthday && (
                      <div className="text-[11px] font-semibold text-[#5B728D] flex items-center gap-1 mt-1">
                        <Cake className="h-3 w-3" /> {person.birthday}
                      </div>
                    )}
                  </div>
                </div>

                {(person.voice_memory || person.notes) && (
                  <p className="text-xs font-semibold text-[#486581] leading-relaxed">
                    {person.voice_memory || person.notes}
                  </p>
                )}

                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => speakPerson(person.name, person.relationship, person.voice_memory || person.notes, person.birthday)}
                    className="flex-1 h-11 rounded-xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-xs gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4" /> Listen
                  </Button>
                  {person.phone && (
                    <a
                      href={`tel:${person.phone.replace(/\s+/g, "")}`}
                      className="h-11 px-4 rounded-xl bg-[#DCFCE7] text-[#15803D] font-black text-xs inline-flex items-center gap-1.5 hover:bg-[#BBF7D0]"
                    >
                      <Phone className="h-4 w-4" /> Call
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
