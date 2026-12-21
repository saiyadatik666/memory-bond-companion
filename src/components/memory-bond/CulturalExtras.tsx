import { useMemo, useState } from "react";
import { Calendar, Plus, Trash2, Upload, Wifi, WifiOff, BookmarkPlus, Check, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryBondStore } from "@/lib/memoryBondStore";

const UPCOMING_FESTIVALS = [
  { name: "Magh Bihu (Bhogali Bihu)", region: "Assam", month: 1, day: 15, prompt: "Which traditional pitha or feast do you remember from Magh Bihu?" },
  { name: "Rongali Bihu (Bohag Bihu)", region: "Assam", month: 4, day: 14, prompt: "What Bihu song or dance brings back your happiest spring memory?" },
  { name: "Durga Puja", region: "East & North East India", month: 10, day: 18, prompt: "Who did you visit pandals with during Durga Puja?" },
  { name: "Diwali", region: "Pan-India", month: 11, day: 8, prompt: "What sweet dish or childhood lantern memory stands out on Diwali?" },
  { name: "Hornbill Festival", region: "Nagaland", month: 12, day: 1, prompt: "Have you seen traditional folk dances or handwoven shawls from Nagaland?" },
];

function getDaysUntilNext(month: number, day: number): number {
  const now = new Date();
  const target = new Date(now.getFullYear(), month - 1, day);
  if (target < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    target.setFullYear(now.getFullYear() + 1);
  }
  return Math.max(0, Math.round((target.getTime() - now.getTime()) / 86_400_000));
}

export function CulturalExtrasSection({ store }: { store: MemoryBondStore }) {
  const [promptAnswer, setPromptAnswer] = useState("");
  const [promptSaved, setPromptSaved] = useState(false);

  // Apna Gaon Personal Pack Composer
  const [isAddingPack, setIsAddingPack] = useState(false);
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);

  const nextFestival = useMemo(() => {
    return [...UPCOMING_FESTIVALS]
      .map((f) => ({ ...f, daysLeft: getDaysUntilNext(f.month, f.day) }))
      .sort((a, b) => a.daysLeft - b.daysLeft)[0]!;
  }, []);

  const handleSaveFestivalMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptAnswer.trim()) return;
    store.addJournalEntry({
      title: `${nextFestival.name} Memory`,
      body: promptAnswer.trim(),
      entry_date: new Date().toISOString().slice(0, 10),
      kind: "text",
    });
    setPromptAnswer("");
    setPromptSaved(true);
    setTimeout(() => setPromptSaved(false), 3000);
  };

  const handleSaveCustomPlace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    store.addCustomCulturalMemory({
      title: title.trim(),
      location: location.trim() || store.profile.selected_state || "My Hometown",
      description: description.trim(),
      photo_url: photoUrl,
    });
    setTitle("");
    setLocation("");
    setDescription("");
    setPhotoUrl(undefined);
    setIsAddingPack(false);
  };

  return (
    <div className="space-y-4">
      {/* Offline Readiness Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-2.5 text-xs font-bold text-[#0369A1]">
        <div className="flex items-center gap-2">
          {store.isOnline ? <Wifi className="h-4 w-4 text-[#15803D]" /> : <WifiOff className="h-4 w-4 text-[#B45309]" />}
          <span>
            {store.isOnline ? "Online & Synced" : "Offline Mode Ready"} • 26 local cultural photos cached in app • Browser TTS ready
          </span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#BAE6FD] text-[11px] font-black">
          Low-Network Friendly
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Festival Countdown & Nostalgic Prompt */}
        <form
          onSubmit={handleSaveFestivalMemory}
          className="rounded-3xl border-2 border-[#FDE68A] bg-[#FFFBEB] p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#92400E]">
              <Calendar className="h-4 w-4" /> Festival Countdown
            </span>
            <span className="px-3 py-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-xs font-black text-[#92400E]">
              {nextFestival.daysLeft === 0 ? "Today!" : `${nextFestival.daysLeft} days away`}
            </span>
          </div>
          <div>
            <h3 className="text-xl font-black text-[#0F243E]">{nextFestival.name}</h3>
            <p className="text-xs font-bold text-[#5B728D]">{nextFestival.region}</p>
            <p className="text-sm font-semibold text-[#486581] mt-1.5">{nextFestival.prompt}</p>
          </div>
          <div className="flex gap-2">
            <Input
              value={promptAnswer}
              onChange={(e) => setPromptAnswer(e.target.value)}
              placeholder="Write or dictate a memory..."
              className="h-11 rounded-2xl bg-white border-[#FDE68A] text-sm"
            />
            <Button
              type="submit"
              disabled={!promptAnswer.trim()}
              className="h-11 px-4 rounded-2xl bg-[#B45309] hover:bg-[#92400E] text-white font-black text-xs gap-1.5 shrink-0 cursor-pointer"
            >
              {promptSaved ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
              {promptSaved ? "Saved!" : "Save"}
            </Button>
          </div>
        </form>

        {/* Apna Gaon / Apna Sheher Personal Pack */}
        <div className="rounded-3xl border-2 border-[#E2EAF5] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-black text-[#0F243E] flex items-center gap-1.5">
                <MapPin className="h-5 w-5 text-[#1E6FD9]" /> Apna Gaon / Personal Pack
              </h3>
              <p className="text-xs font-semibold text-[#5B728D]">
                Family hometown photos, dishes & personal stories
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={isAddingPack ? "outline" : "default"}
              onClick={() => setIsAddingPack((v) => !v)}
              className="rounded-xl font-black text-xs gap-1 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> {isAddingPack ? "Close" : "Add Place"}
            </Button>
          </div>

          {isAddingPack && (
            <form onSubmit={handleSaveCustomPlace} className="space-y-2.5 pt-1 border-t border-[#E8EEF5]">
              <div className="grid grid-cols-2 gap-2">
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g. Old Veranda)"
                  className="h-10 rounded-xl text-xs font-bold"
                />
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Town / Village"
                  className="h-10 rounded-xl text-xs font-bold"
                />
              </div>
              <Textarea
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short story or cherished memory..."
                rows={2}
                className="rounded-xl text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F8FD] border border-[#E2EAF5] text-xs font-bold text-[#1E6FD9] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {photoUrl ? "Photo Added" : "Add Photo"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") setPhotoUrl(reader.result);
                      };
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
                <Button type="submit" size="sm" className="rounded-xl font-black text-xs cursor-pointer">
                  Save to Pack
                </Button>
              </div>
            </form>
          )}

          {(store.customCulturalMemories || []).length === 0 && !isAddingPack ? (
            <p className="text-xs font-semibold text-[#5B728D] bg-[#F8FAFD] rounded-2xl p-3">
              No personal hometown memories yet. Caregiver or family can add photos of your village, home, or favourite dish.
            </p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(store.customCulturalMemories || []).map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] p-2.5 flex items-center gap-3"
                >
                  {item.photo_url ? (
                    <img src={item.photo_url} alt={item.title} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-[#EBF3FC] text-[#1E6FD9] flex items-center justify-center shrink-0">
                      <MapPin className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-sm text-[#0F243E] truncate">{item.title}</div>
                    <div className="text-[11px] font-bold text-[#1E6FD9]">{item.location}</div>
                    <p className="text-xs text-[#486581] line-clamp-1">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => store.deleteCustomCulturalMemory(item.id)}
                    aria-label="Delete memory"
                    className="p-1.5 rounded-lg text-[#5B728D] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
