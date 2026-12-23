import { useRef, useState } from "react";
import {
  Mic,
  Square,
  Send,
  ClipboardList,
  Trash2,
  AlertTriangle,
  TrendingUp,
  FileText,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { MemoryBondStore } from "@/lib/memoryBondStore";

export function CaregiverExtrasSection({
  store,
  onOpenDoctorSummary,
}: {
  store: MemoryBondStore;
  onOpenDoctorSummary: () => void;
}) {
  // Voice Postcard Composer
  const [fromName, setFromName] = useState(store.profile.full_name || "Family");
  const [relationship, setRelationship] = useState("Family Caregiver");
  const [messageText, setMessageText] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [postcardSent, setPostcardSent] = useState(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Shift Handover Composer
  const [handoverText, setHandoverText] = useState("");

  // Compute LIVE Routine Drift / Early Gentle Alerts (Non-Diagnostic)
  const missedCount = store.medicineLogs.filter((l) => l.status === "missed").length;
  const unverifiedCount = store.alerts.filter(
    (a) => !a.resolved && a.title.toLowerCase().includes("unverified"),
  ).length;
  const lowHydration = (store.hydrationGlasses || 0) < Math.ceil((store.hydrationTarget || 8) * 0.4);
  const recentSessions = store.gameSessions.slice(0, 5);
  const avgAccuracy =
    recentSessions.length > 0
      ? Math.round(
          recentSessions.reduce((acc, s) => acc + (s.accuracy ?? (s.total > 0 ? (s.score / s.total) * 100 : 0)), 0) /
            recentSessions.length,
        )
      : null;

  const driftSignals: Array<{ tone: "warn" | "ok"; text: string }> = [];
  if (missedCount > 0) {
    driftSignals.push({ tone: "warn", text: `${missedCount} missed medicine dose(s) logged — consider a gentle check-in call.` });
  }
  if (unverifiedCount > 0) {
    driftSignals.push({ tone: "warn", text: `${unverifiedCount} dose(s) marked without wrapper photo (camera unavailable).` });
  }
  if (lowHydration) {
    driftSignals.push({
      tone: "warn",
      text: `Hydration is ${store.hydrationGlasses}/${store.hydrationTarget} glasses today — remind for water.`,
    });
  }
  if (avgAccuracy !== null && avgAccuracy < 60) {
    driftSignals.push({
      tone: "warn",
      text: `Recent game engagement average is ${avgAccuracy}% — try an easier calming activity together.`,
    });
  }
  if (driftSignals.length === 0) {
    driftSignals.push({
      tone: "ok",
      text: "Routine, hydration, and activity look steady today. No gentle drift alerts.",
    });
  }

  const toggleRecording = async () => {
    setRecordError(null);
    if (recording) {
      try {
        mediaRef.current?.stop();
      } catch { /* ignore */ }
      setRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecordError("Voice recording is not supported in this browser. You can still type a message.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "";
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      mediaRef.current = rec;
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") setAudioDataUrl(reader.result);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((tr) => tr.stop());
      };
      rec.start();
      setRecording(true);
    } catch {
      setRecording(false);
      setRecordError("Microphone permission denied or unavailable. Please allow microphone access to record your voice.");
    }
  };

  const handleSendPostcard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() && !audioDataUrl) return;
    store.addVoicePostcard({
      from_name: fromName.trim() || "Family",
      relationship: relationship.trim() || "Family",
      message_text: messageText.trim() || "A warm recorded voice wish for you today.",
      audio_data_url: audioDataUrl || undefined,
    });
    setMessageText("");
    setAudioDataUrl(null);
    setPostcardSent(true);
    setTimeout(() => setPostcardSent(false), 3000);
  };

  const handleAddHandover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverText.trim()) return;
    store.addHandoverNote(store.profile.full_name || "Caregiver", "Caregiver", handoverText);
    setHandoverText("");
  };

  return (
    <div className="space-y-5">
      {/* Row 1: Routine Drift + 1-Click Doctor Visit Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-[28px] border-2 border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#EEF2FF]/60 p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-black text-[#0F243E] font-display flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#0284C7]" /> Gentle Routine Trend Check
            </h3>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-[#BAE6FD] text-[#0369A1]">
              Non-diagnostic
            </span>
          </div>
          <div className="space-y-2">
            {driftSignals.map((sig, idx) => (
              <div
                key={idx}
                className={`rounded-2xl p-3 text-xs sm:text-sm font-semibold flex items-start gap-2 border ${
                  sig.tone === "warn"
                    ? "bg-[#FEF3C7]/60 border-[#FDE68A] text-[#92400E]"
                    : "bg-[#DCFCE7]/60 border-[#86EFAC] text-[#15803D]"
                }`}
              >
                {sig.tone === "warn" ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span>{sig.text}</span>
              </div>
            ))}
          </div>
          <Button
            type="button"
            onClick={onOpenDoctorSummary}
            className="w-full h-12 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm gap-2 cursor-pointer"
          >
            <FileText className="h-4 w-4" /> 1-Click Doctor Visit Summary (PDF)
          </Button>
        </div>

        {/* Send Family Voice Postcard */}
        <form
          onSubmit={handleSendPostcard}
          className="rounded-[28px] border-2 border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] via-white to-[#FFF1F2]/60 p-5 sm:p-6 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-black text-[#78350F] font-display flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#D97706]" /> Send Family Voice Postcard
            </h3>
            {postcardSent && (
              <span className="text-xs font-black text-[#15803D] bg-[#DCFCE7] px-2.5 py-0.5 rounded-full">
                Sent to Home!
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="Your name"
              className="h-10 rounded-xl text-xs font-bold"
            />
            <Input
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              placeholder="Relationship"
              className="h-10 rounded-xl text-xs font-bold"
            />
          </div>
          <Textarea
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Write a warm note (Senior can tap Play to hear it aloud)..."
            rows={2}
            className="rounded-xl text-sm"
          />
          {recordError && (
            <p className="text-xs font-bold text-destructive bg-destructive/10 px-3 py-2 rounded-xl">
              {recordError}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={recording ? "destructive" : "outline"}
              onClick={toggleRecording}
              className="h-11 px-4 rounded-xl font-bold text-xs gap-1.5 cursor-pointer"
            >
              {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {recording ? "Stop Recording" : audioDataUrl ? "Re-record Voice" : "Record My Voice"}
            </Button>
            {audioDataUrl && (
              <div className="flex items-center gap-1.5">
                <audio controls src={audioDataUrl} className="h-9 max-w-[170px]" />
                <button
                  type="button"
                  onClick={() => setAudioDataUrl(null)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive cursor-pointer"
                  aria-label="Remove voice recording"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )}
            <Button
              type="submit"
              disabled={!messageText.trim() && !audioDataUrl}
              className="h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-black text-xs gap-1.5 ml-auto cursor-pointer"
            >
              <Send className="h-4 w-4" /> Send Wish
            </Button>
          </div>
        </form>
      </div>

      {/* Row 2: Multi-Caregiver Shift Handover Notes */}
      <div className="rounded-[28px] border-2 border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF]/80 via-white to-[#EEF2FF]/50 p-5 sm:p-6 shadow-xs space-y-3">
        <h3 className="text-lg font-black text-[#4C1D95] font-display flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-[#6D28D9]" /> Multi-Caregiver Shift Handover Log
        </h3>
        <form onSubmit={handleAddHandover} className="flex flex-col sm:flex-row gap-2">
          <Input
            value={handoverText}
            onChange={(e) => setHandoverText(e.target.value)}
            placeholder="Add shift note (e.g. 'Morning BP normal, evening clinic at 4 PM')..."
            className="h-11 rounded-2xl text-sm flex-1"
          />
          <Button
            type="submit"
            disabled={!handoverText.trim()}
            className="h-11 px-5 rounded-2xl bg-[#1E6FD9] hover:bg-[#1D4ED8] text-white font-black text-sm cursor-pointer"
          >
            Add Note
          </Button>
        </form>
        <div className="space-y-2 max-h-52 overflow-y-auto">
          {(store.handoverNotes || []).map((n) => (
            <div
              key={n.id}
              className="rounded-2xl border border-[#E2EAF5] bg-[#F8FAFD] px-4 py-3 flex items-start justify-between gap-3"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#0F243E]">{n.note}</p>
                <p className="text-[11px] font-bold text-[#5B728D]">
                  {n.author_name} • {new Date(n.created_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => store.deleteHandoverNote(n.id)}
                aria-label="Delete note"
                className="p-1.5 rounded-lg text-[#5B728D] hover:text-[#DC2626] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
