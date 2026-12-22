import { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Maximize2,
  RotateCcw,
  Volume2,
  VolumeX,
  Subtitles,
  ExternalLink,
  X,
  AlertCircle,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { FitnessActivity } from "@/lib/fitnessLibrary";
import { PoseVisual } from "./PoseVisual";
import { useI18n } from "@/lib/i18n";

/**
 * Interactive Exercise Video Learning Modal.
 * - Plays verified YouTube nocookie embed OR caregiver-approved direct MP4 video.
 * - Includes Play/Pause, Fullscreen, Replay, Speed (0.5x / 0.75x / 1x), Subtitles toggle,
 *   Volume controls, loading and error states.
 * - Watching alone NEVER marks an exercise completed!
 */
export function FitnessVideoModal({
  activity,
  customVideoUrl,
  onSaveCustomVideoUrl,
  onClose,
  onStartPractice,
}: {
  activity: FitnessActivity;
  customVideoUrl?: string;
  onSaveCustomVideoUrl: (activityId: string, url: string) => void;
  onClose: () => void;
  onStartPractice: () => void;
}) {
  const { lang } = useI18n();
  const isHi = lang === "hi";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 0.75 | 1>(1);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [captionIndex, setCaptionIndex] = useState(0);
  const [urlDraft, setUrlDraft] = useState(customVideoUrl || "");
  const [showUrlForm, setShowUrlForm] = useState(false);

  const youtubeId = (() => {
    if (customVideoUrl) {
      const m = customVideoUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
    }
    return activity.verifiedYoutubeId || null;
  })();

  const isDirectVideoFile =
    Boolean(customVideoUrl) && /\.(mp4|webm|ogg)(\?.*)?$/i.test(customVideoUrl || "");

  const captions = isHi ? activity.captionsHi : activity.captionsEn;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!showCaptions || captions.length === 0) return;
    const t = setInterval(() => {
      setCaptionIndex((i) => (i + 1) % captions.length);
    }, 4500);
    return () => clearInterval(t);
  }, [showCaptions, captions.length]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = muted;
    }
  }, [volume, muted]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      void videoRef.current.play().catch(() => setHasError(true));
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleReplay = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else {
      setIsLoading(true);
      setHasError(false);
      setCaptionIndex(0);
    }
  };

  const handleFullscreen = () => {
    if (containerRef.current?.requestFullscreen) {
      void containerRef.current.requestFullscreen().catch(() => {});
    }
  };

  const youtubeSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    activity.youtubeSearchQuery,
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activity.name} video tutorial`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F243E]/80 p-3 sm:p-5 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        className="w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-[28px] bg-white border-2 border-emerald-200 shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-emerald-100 pb-3">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-[#0F243E]">
              {isHi ? activity.nameHi : activity.name}
            </h3>
            <p className="text-xs sm:text-sm font-semibold text-[#486581]">
              {activity.videoDuration} •{" "}
              {isHi
                ? "वीडियो देखने से अभ्यास अपने आप पूर्ण नहीं होगा — नीचे 'अभ्यास शुरू करें' दबाएँ।"
                : "Watching alone will not mark this exercise complete."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isHi ? "बंद करें" : "Close video"}
            className="min-h-11 min-w-11 rounded-full bg-emerald-50 hover:bg-emerald-100 text-[#0F243E] flex items-center justify-center cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Video Frame */}
        <div className="relative aspect-video w-full rounded-3xl overflow-hidden bg-[#0F243E] border-2 border-emerald-100">
          {isDirectVideoFile && !hasError ? (
            <video
              ref={videoRef}
              src={customVideoUrl}
              className="w-full h-full object-contain bg-black"
              onLoadedData={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              playsInline
            />
          ) : youtubeId && !hasError ? (
            <>
              {isLoading && (
                <div
                  role="status"
                  className="absolute inset-0 flex items-center justify-center bg-emerald-950/90 text-white text-sm font-bold z-10"
                >
                  {isHi ? "वीडियो लोड हो रहा है…" : "Loading instructional video…"}
                </div>
              )}
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&cc_load_policy=${showCaptions ? 1 : 0}`}
                title={activity.name}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0"
                onLoad={() => setIsLoading(false)}
                onError={() => {
                  setIsLoading(false);
                  setHasError(true);
                }}
              />
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-center p-5 bg-gradient-to-br from-emerald-50 to-white space-y-3">
              <div className="w-48 h-28 rounded-2xl overflow-hidden border border-emerald-200 shadow-xs">
                <PoseVisual
                  activityId={activity.id}
                  stepNumber={1}
                  photoUrl={activity.previewImage}
                  alt={activity.name}
                  className="w-full h-full"
                />
              </div>
              <div className="flex items-center gap-2 text-amber-900 text-sm font-black">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {hasError
                    ? isHi ? "यह वीडियो अभी लोड नहीं हो पाया।" : "Video could not be loaded here."
                    : isHi
                      ? "इस अभ्यास के लिए प्रमाणित एम्बेडेड वीडियो अभी उपलब्ध नहीं है।"
                      : "Verified embedded video is not attached yet for this exercise."}
                </span>
              </div>
              <p className="text-xs font-medium text-[#486581] max-w-md">
                {isHi
                  ? "आप नीचे से YouTube पर सुरक्षित ट्यूटोरियल खोज सकते हैं, या केयरगिवर अनुमोदित लिंक जोड़ सकता है।"
                  : "Open the verified search on YouTube below, or paste an approved YouTube/MP4 URL."}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <a
                  href={youtubeSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {isHi ? "YouTube पर खोजें" : "Find Tutorial on YouTube"}
                </a>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowUrlForm((v) => !v)}
                  className="h-11 px-4 rounded-xl text-xs font-bold gap-1.5 cursor-pointer"
                >
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  {isHi ? "अनुमोदित लिंक जोड़ें" : "Add Approved URL"}
                </Button>
              </div>
            </div>
          )}

          {/* Captions Overlay */}
          {showCaptions && captions[captionIndex] && (isDirectVideoFile || !youtubeId) && (
            <div className="absolute bottom-3 inset-x-4 bg-black/75 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-xl text-center">
              {captions[captionIndex]}
            </div>
          )}
        </div>

        {/* Interactive Player Controls Bar */}
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {isDirectVideoFile && (
              <Button type="button" size="sm" onClick={togglePlay} className="min-h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1 cursor-pointer">
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {isPlaying ? "Pause" : "Play"}
              </Button>
            )}
            <Button type="button" size="sm" variant="outline" onClick={handleReplay} className="min-h-10 rounded-xl font-bold gap-1 cursor-pointer bg-white">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> {isHi ? "दोहराएँ" : "Replay"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowCaptions((c) => !c)}
              aria-pressed={showCaptions}
              className={`min-h-10 rounded-xl font-bold gap-1 cursor-pointer ${showCaptions ? "bg-emerald-100 border-emerald-400 text-emerald-950" : "bg-white"}`}
            >
              <Subtitles className="h-4 w-4" aria-hidden="true" /> {isHi ? "उपशीर्षक" : "CC"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={handleFullscreen} className="min-h-10 rounded-xl font-bold gap-1 cursor-pointer bg-white">
              <Maximize2 className="h-4 w-4" aria-hidden="true" /> {isHi ? "पूरी स्क्रीन" : "Fullscreen"}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#486581]">{isHi ? "गति:" : "Speed:"}</span>
            {([0.5, 0.75, 1] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setSpeed(spd)}
                aria-pressed={speed === spd}
                className={`min-h-9 px-2.5 rounded-lg text-xs font-black border cursor-pointer ${
                  speed === spd
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-[#0F243E] border-emerald-200"
                }`}
              >
                {spd}x
              </button>
            ))}

            {isDirectVideoFile && (
              <div className="flex items-center gap-1.5 pl-1">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label="Toggle mute"
                  className="p-1.5 rounded-lg bg-white border border-emerald-200 cursor-pointer"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={muted ? 0 : volume}
                  aria-label="Volume"
                  onChange={(e) => {
                    setVolume(Number(e.target.value));
                    setMuted(false);
                  }}
                  className="w-16 accent-emerald-600"
                />
              </div>
            )}
          </div>
        </div>

        {/* Caregiver Add/Update Approved Video URL */}
        {showUrlForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveCustomVideoUrl(activity.id, urlDraft.trim());
              setHasError(false);
              setIsLoading(true);
              setShowUrlForm(false);
            }}
            className="flex flex-wrap gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3"
          >
            <Input
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="Paste approved YouTube URL or direct .mp4 link"
              className="flex-1 min-w-[200px] min-h-11 rounded-xl bg-white"
            />
            <Button type="submit" className="min-h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">
              Save Link
            </Button>
          </form>
        )}

        {activity.videoSourceLabel && youtubeId && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#5B728D]">
            <span>{isHi ? "स्रोत:" : "Source:"} {activity.videoSourceLabel}</span>
            <a
              href={`https://www.youtube.com/watch?v=${youtubeId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 hover:underline font-black inline-flex items-center gap-1"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              {isHi ? "YouTube पर देखें" : "Open on YouTube"}
            </a>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose} className="min-h-12 px-5 rounded-2xl font-bold cursor-pointer">
            {isHi ? "बंद करें" : "Close"}
          </Button>
          <Button
            onClick={() => {
              onClose();
              onStartPractice();
            }}
            className="min-h-12 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
          >
            {isHi ? "अब अभ्यास शुरू करें →" : "Start Practice →"}
          </Button>
        </div>
      </div>
    </div>
  );
}
