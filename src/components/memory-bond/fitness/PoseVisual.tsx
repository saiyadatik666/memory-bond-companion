import { useI18n } from "@/lib/i18n";

/**
 * Renders either a real/uploaded photograph OR a crisp, cohesive sunlit-studio
 * instructional SVG pose diagram (distinct per exercise and step — zero broken images,
 * zero misleading fake photo claims).
 */

export function PoseVisual({
  activityId,
  stepNumber = 1,
  photoUrl,
  alt,
  className = "",
  showLabel = false,
}: {
  activityId: string;
  stepNumber?: number;
  photoUrl?: string | null;
  alt: string;
  className?: string;
  showLabel?: boolean;
}) {
  const { lang } = useI18n();
  const isHi = lang === "hi";
  // Only render <img> for verified uploaded/local photos that actually exist in /public.
  // Never emit broken image paths for ungenerated assets.
  const AVAILABLE_YOGA_IMAGES = new Set([
    "/images/yoga/surya_step1.jpg",
    "/images/yoga/surya_step2.jpg",
    "/images/yoga/surya_step3.jpg",
    "/images/yoga/chair_squat_step1.jpg",
    "/images/yoga/chair_squat_step2.jpg",
    "/images/yoga/chair_squat_step3.jpg",
    "/images/yoga/anulom_vilom_step1.jpg",
    "/images/yoga/anulom_vilom_step2.jpg",
    "/images/yoga/shoulder_rolls_step1.jpg",
    "/images/yoga/shoulder_rolls_step2.jpg",
  ]);
  const isYogaGuideImage = Boolean(photoUrl && AVAILABLE_YOGA_IMAGES.has(photoUrl));
  const isRealLocalOrUpload = Boolean(
    photoUrl &&
      (photoUrl.startsWith("data:") ||
        photoUrl.startsWith("https://") ||
        photoUrl.startsWith("/images/cultural/") ||
        photoUrl.startsWith("/images/family/") ||
        isYogaGuideImage),
  );

  if (isRealLocalOrUpload && photoUrl) {
    const labelText = isYogaGuideImage
      ? isHi ? "उदाहरण चित्र" : "Illustrated Guide"
      : photoUrl.startsWith("/images/cultural/")
        ? isHi ? "सांस्कृतिक फ़ोटो" : "Cultural Photo"
        : isHi ? "प्रमाणित फ़ोटो" : "Verified Photo";
    return (
      <div className={`relative overflow-hidden bg-emerald-50 ${className}`}>
        <img src={photoUrl} alt={alt} className="w-full h-full object-cover" loading="lazy" />
        {showLabel && (
          <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-white/95 border border-emerald-200/80 text-[10px] font-bold text-[#0F243E] shadow-2xs">
            {labelText}
          </span>
        )}
      </div>
    );
  }

  // Cohesive sunlit living room backdrop matching the user's wellness aesthetic
  const renderScene = () => (
    <g>
      <defs>
        <linearGradient id={`bg-${activityId}-${stepNumber}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ECFDF5" />
          <stop offset="55%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#FFF7ED" />
        </linearGradient>
        <linearGradient id={`floor-${activityId}-${stepNumber}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F1E5D1" />
          <stop offset="100%" stopColor="#E6D5BC" />
        </linearGradient>
      </defs>
      {/* Wall */}
      <rect width="400" height="225" fill={`url(#bg-${activityId}-${stepNumber})`} />
      {/* Sunlit window left */}
      <rect x="20" y="18" width="84" height="122" rx="6" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="3" />
      <line x1="62" y1="18" x2="62" y2="140" stroke="#CBD5E1" strokeWidth="2.5" />
      <line x1="20" y1="78" x2="104" y2="78" stroke="#CBD5E1" strokeWidth="2.5" />
      {/* Framed lotus art right */}
      <rect x="312" y="28" width="60" height="50" rx="5" fill="#FFFFFF" stroke="#D1FAE5" strokeWidth="3" />
      <path d="M342 40 C349 50 349 62 342 68 C335 62 335 50 342 40 Z" fill="#A7F3D0" />
      <path d="M342 68 C328 63 324 54 324 47 C332 51 338 59 342 68 Z" fill="#6EE7B7" />
      <path d="M342 68 C356 63 360 54 360 47 C352 51 346 59 342 68 Z" fill="#6EE7B7" />
      {/* Wood floor */}
      <rect x="0" y="170" width="400" height="55" fill={`url(#floor-${activityId}-${stepNumber})`} />
      {/* Plant */}
      <rect x="116" y="150" width="24" height="26" rx="5" fill="#D4A373" />
      <path d="M128 150 C112 132 108 110 120 96 C126 112 128 130 128 150 Z" fill="#10B981" />
      <path d="M128 150 C144 134 150 112 138 98 C132 114 128 130 128 150 Z" fill="#059669" />
      <path d="M128 150 C122 122 126 98 128 84 C132 98 134 122 128 150 Z" fill="#34D399" />
      {/* Sage yoga mat */}
      <ellipse cx="215" cy="192" rx="92" ry="12" fill="#6EE7B7" opacity="0.45" />
      <rect x="132" y="182" width="166" height="14" rx="7" fill="#5F9A8A" />
    </g>
  );

  // Sturdy wooden chair helper
  const renderChair = (x = 248) => (
    <g>
      <rect x={x} y="128" width="48" height="8" rx="3" fill="#B07D52" />
      <rect x={x + 40} y="76" width="8" height="114" rx="3" fill="#8D5F3A" />
      <rect x={x + 4} y="136" width="7" height="54" rx="2" fill="#8D5F3A" />
      <rect x={x + 2} y="158" width="42" height="5" rx="2" fill="#A06F47" />
    </g>
  );

  // Distinct figure posture per activity + step
  const renderFigure = () => {
    if (activityId === "yoga-1") {
      // Gentle Surya Namaskar — 3 distinct steps!
      if (stepNumber === 1) {
        // Pranamasana: standing tall, palms together at heart
        return (
          <g>
            <circle cx="215" cy="60" r="14" fill="#F1C27D" />
            <path d="M201 58 C201 44 229 44 229 58 C224 51 206 51 201 58 Z" fill="#1E293B" />
            {/* Torso (mauve top) */}
            <path d="M197 78 Q215 72 233 78 L229 124 L201 124 Z" fill="#9D6B8E" />
            {/* Legs (navy) */}
            <rect x="203" y="122" width="10" height="62" rx="5" fill="#334155" />
            <rect x="217" y="122" width="10" height="62" rx="5" fill="#334155" />
            {/* Arms bent into prayer hands */}
            <path d="M197 82 L190 104 L211 98" stroke="#9D6B8E" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M233 82 L240 104 L219 98" stroke="#9D6B8E" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="215" cy="96" r="6" fill="#F1C27D" />
            {/* Gentle inhale cue */}
            <circle cx="215" cy="96" r="24" stroke="#10B981" strokeWidth="2" strokeDasharray="4 4" fill="none" opacity="0.55" />
          </g>
        );
      }
      if (stepNumber === 2) {
        // Hasta Uttanasana: arms reaching straight up overhead
        return (
          <g>
            <circle cx="215" cy="66" r="14" fill="#F1C27D" />
            <path d="M201 64 C201 50 229 50 229 64 C224 57 206 57 201 64 Z" fill="#1E293B" />
            {/* Arms lifted high */}
            <path d="M199 84 L199 28" stroke="#9D6B8E" strokeWidth="9" strokeLinecap="round" />
            <path d="M231 84 L231 28" stroke="#9D6B8E" strokeWidth="9" strokeLinecap="round" />
            <circle cx="199" cy="24" r="5" fill="#F1C27D" />
            <circle cx="231" cy="24" r="5" fill="#F1C27D" />
            {/* Upward motion arrows */}
            <path d="M180 56 L180 30 M174 36 L180 30 L186 36" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M250 56 L250 30 M244 36 L250 30 L256 36" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Torso */}
            <path d="M197 82 Q215 76 233 82 L229 128 L201 128 Z" fill="#9D6B8E" />
            {/* Legs */}
            <rect x="203" y="126" width="10" height="58" rx="5" fill="#334155" />
            <rect x="217" y="126" width="10" height="58" rx="5" fill="#334155" />
          </g>
        );
      }
      // Step 3: Gentle half-forward fold (hands on thighs/shins, knees softly bent)
      return (
        <g>
          {/* Legs softly bent */}
          <path d="M202 184 L208 148 L200 120" stroke="#334155" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Torso hinged gently forward (~50°) */}
          <path d="M198 118 L244 98" stroke="#9D6B8E" strokeWidth="20" strokeLinecap="round" />
          {/* Head neutral */}
          <circle cx="260" cy="96" r="12" fill="#F1C27D" />
          <path d="M252 88 C258 82 270 84 270 94" fill="#1E293B" />
          {/* Arms resting safely on knees/shins */}
          <path d="M236 108 L216 146" stroke="#9D6B8E" strokeWidth="8" strokeLinecap="round" />
          <circle cx="215" cy="148" r="5" fill="#F1C27D" />
          {/* Gentle fold arc */}
          <path d="M230 62 Q256 64 268 80" stroke="#059669" strokeWidth="3" strokeDasharray="4 3" fill="none" strokeLinecap="round" />
        </g>
      );
    }

    if (activityId === "chair-squat") {
      // Chair Squat — 3 distinct steps matching reference screenshot!
      if (stepNumber === 1) {
        return (
          <g>
            {renderChair(246)}
            {/* Standing tall facing left */}
            <circle cx="204" cy="58" r="13" fill="#E6B88A" />
            <path d="M192 54 C194 42 214 42 216 54" fill="#1E293B" />
            <path d="M194 74 L214 74 L214 126 L194 126 Z" rx="6" fill="#1E3A5F" />
            <rect x="197" y="124" width="12" height="60" rx="5" fill="#64748B" />
            {/* Feet */}
            <rect x="188" y="180" width="22" height="7" rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
          </g>
        );
      }
      if (stepNumber === 2) {
        return (
          <g>
            {renderChair(248)}
            {/* Lowering hips toward chair, arms straight forward */}
            <circle cx="212" cy="76" r="13" fill="#E6B88A" />
            <path d="M200 72 C202 60 222 60 224 72" fill="#1E293B" />
            {/* Forward arms for balance */}
            <path d="M218 96 L160 96" stroke="#E6B88A" strokeWidth="8" strokeLinecap="round" />
            <path d="M218 96 L192 96" stroke="#1E3A5F" strokeWidth="10" strokeLinecap="round" />
            {/* Angled torso */}
            <path d="M218 92 L242 128" stroke="#1E3A5F" strokeWidth="20" strokeLinecap="round" />
            {/* Bent knees over ankles */}
            <path d="M242 132 L198 140 L198 182" stroke="#64748B" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <rect x="182" y="180" width="24" height="7" rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
            {/* Downward hip arrow */}
            <path d="M258 92 L258 118 M252 112 L258 118 L264 112" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        );
      }
      // Step 3: Seated upright softly on chair
      return (
        <g>
          {renderChair(240)}
          <circle cx="262" cy="68" r="13" fill="#E6B88A" />
          <path d="M250 64 C252 52 272 52 274 64" fill="#1E293B" />
          <rect x="252" y="84" width="20" height="48" rx="7" fill="#1E3A5F" />
          {/* Hands resting on thighs */}
          <path d="M258 96 L226 124" stroke="#1E3A5F" strokeWidth="9" strokeLinecap="round" />
          <path d="M262 128 L206 132 L206 182" stroke="#64748B" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <rect x="190" y="180" width="24" height="7" rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
          <path d="M224 72 L224 46 M218 52 L224 46 L230 52" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      );
    }

    if (activityId === "yoga-2") {
      // Anulom Vilom — distinct SVG poses for Step 1 (seated calm upright) vs Step 2 (alternate nostril breath)
      if (stepNumber === 1) {
        return (
          <g>
            {renderChair(196)}
            <circle cx="218" cy="70" r="15" fill="#F1C27D" />
            <path d="M203 68 C203 52 233 52 233 68 C227 59 209 59 203 68 Z" fill="#334155" />
            <rect x="199" y="88" width="38" height="44" rx="10" fill="#0F766E" />
            {/* Both hands resting calmly on thighs */}
            <path d="M202 98 L192 128" stroke="#0F766E" strokeWidth="9" strokeLinecap="round" />
            <path d="M234 98 L244 128" stroke="#0F766E" strokeWidth="9" strokeLinecap="round" />
            <circle cx="191" cy="130" r="4.5" fill="#F1C27D" />
            <circle cx="245" cy="130" r="4.5" fill="#F1C27D" />
            {/* Seated legs */}
            <path d="M214 132 L182 142 L182 182" stroke="#334155" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Calm posture cue */}
            <line x1="258" y1="54" x2="258" y2="128" stroke="#10B981" strokeWidth="2.5" strokeDasharray="4 4" />
            <circle cx="218" cy="70" r="24" stroke="#14B8A6" strokeWidth="2" strokeDasharray="3 4" fill="none" opacity="0.6" />
          </g>
        );
      }
      return (
        <g>
          {renderChair(196)}
          <circle cx="218" cy="70" r="15" fill="#F1C27D" />
          <path d="M203 68 C203 52 233 52 233 68 C227 59 209 59 203 68 Z" fill="#334155" />
          <rect x="199" y="88" width="38" height="44" rx="10" fill="#0F766E" />
          {/* Right hand raised softly near nostril */}
          <path d="M234 98 L244 82 L226 74" stroke="#F1C27D" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Left hand resting on thigh */}
          <path d="M202 98 L194 126" stroke="#0F766E" strokeWidth="9" strokeLinecap="round" />
          {/* Seated legs */}
          <path d="M214 132 L182 142 L182 182" stroke="#334155" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Calm breath wave arcs */}
          <path d="M148 70 Q168 58 188 70" stroke="#14B8A6" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M250 70 Q270 58 290 70" stroke="#059669" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      );
    }

    // Default / Seated Shoulder Rolls — distinct Step 1 (lift up) vs Step 2 (roll back & down)
    if (stepNumber === 1) {
      return (
        <g>
          {renderChair(196)}
          <circle cx="218" cy="70" r="15" fill="#E6B88A" />
          <path d="M204 66 C206 53 230 53 232 66" fill="#64748B" />
          {/* Shoulders softly raised */}
          <rect x="196" y="84" width="44" height="46" rx="10" fill="#15803D" />
          <path d="M196 92 L186 126" stroke="#15803D" strokeWidth="9" strokeLinecap="round" />
          <path d="M240 92 L250 126" stroke="#15803D" strokeWidth="9" strokeLinecap="round" />
          <path d="M204 132 L182 142 L182 182" stroke="#334155" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M232 132 L212 144 L212 182" stroke="#334155" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Upward lift arrows */}
          <path d="M180 96 L180 68 M174 74 L180 68 L186 74" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M256 96 L256 68 M250 74 L256 68 L262 74" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      );
    }
    return (
      <g>
        {renderChair(196)}
        <circle cx="218" cy="70" r="15" fill="#E6B88A" />
        <path d="M204 66 C206 53 230 53 232 66" fill="#64748B" />
        <rect x="198" y="88" width="40" height="44" rx="10" fill="#15803D" />
        <path d="M198 98 L188 128" stroke="#15803D" strokeWidth="9" strokeLinecap="round" />
        <path d="M238 98 L248 128" stroke="#15803D" strokeWidth="9" strokeLinecap="round" />
        <path d="M204 132 L182 142 L182 182" stroke="#334155" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M232 132 L212 144 L212 182" stroke="#334155" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* Circular shoulder roll arrows */}
        <path d="M178 86 A16 16 0 1 1 190 98" stroke="#059669" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M258 86 A16 16 0 1 0 246 98" stroke="#059669" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    );
  };

  return (
    <div className={`relative overflow-hidden bg-[#ECFDF5] ${className}`}>
      <svg viewBox="0 0 400 225" className="w-full h-full object-cover" role="img" aria-label={alt}>
        {renderScene()}
        {renderFigure()}
      </svg>
      {showLabel && (
        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/95 border border-emerald-200 text-[10px] font-bold text-[#0F243E] shadow-2xs">
          {isHi ? "उदाहरण चित्र" : "Illustrated Guide"}
        </span>
      )}
    </div>
  );
}
