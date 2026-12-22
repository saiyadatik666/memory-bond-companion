/**
 * Memory Bond — Rich Interactive Yoga, Gym, Breathing & Movement Learning Catalog.
 *
 * Media Honesty Notice (Rule 11):
 * - Verified YouTube video IDs below come strictly from search results in this session.
 * - Exercises without a directly verified embed ID show videoUrl: null and offer
 *   a safe direct YouTube search link + caregiver "Add Approved Video URL" option.
 * - Preview/step photographs are clearly marked isIllustrativeVisual: true when generated
 *   for visual layout; confirm proper posture with a qualified doctor or instructor.
 */

import { getLocalDateKey } from "./careLogic";

export type FitnessCategory =
  | "all"
  | "yoga"
  | "gym"
  | "breathing"
  | "stretching"
  | "meditation"
  | "chair"
  | "senior_friendly";

export interface FitnessStep {
  stepNumber: number;
  title: string;
  titleHi: string;
  titleGu: string;
  instruction: string;
  instructionHi: string;
  instructionGu: string;
  breathingCue?: string;
  breathingCueHi?: string;
  image?: string;
  isIllustrativeVisual?: boolean;
}

export interface CommonMistake {
  correctTitle: string;
  correctTitleHi: string;
  correctDesc: string;
  correctDescHi: string;
  incorrectTitle: string;
  incorrectTitleHi: string;
  incorrectDesc: string;
  incorrectDescHi: string;
}

export interface FitnessActivity {
  id: string;
  name: string;
  nameHi: string;
  nameGu: string;
  categories: Exclude<FitnessCategory, "all">[];
  difficulty: "Beginner" | "Gentle";
  equipment: string;
  equipmentHi: string;
  estimatedMinutes: number;
  videoDuration: string;
  targetCount: number;
  unit: "rounds" | "reps" | "minutes";
  preferredTime: string;
  previewImage?: string;
  isIllustrativePreview?: boolean;
  verifiedYoutubeId?: string | null;
  videoSourceLabel?: string;
  youtubeSearchQuery: string;
  safetyNote: string;
  safetyNoteHi: string;
  steps: FitnessStep[];
  commonMistakes: CommonMistake[];
  captionsEn: string[];
  captionsHi: string[];
}

export const FITNESS_CATEGORIES: Array<{
  id: FitnessCategory;
  labelEn: string;
  labelHi: string;
  labelGu: string;
}> = [
  { id: "all", labelEn: "All Activities", labelHi: "सभी अभ्यास", labelGu: "બધી પ્રવૃત્તિઓ" },
  { id: "yoga", labelEn: "Yoga", labelHi: "योग", labelGu: "યોગ" },
  { id: "gym", labelEn: "Gym", labelHi: "जिम / स्ट्रेंथ", labelGu: "જિમ" },
  { id: "breathing", labelEn: "Breathing", labelHi: "प्राणायाम", labelGu: "શ્વાસ" },
  { id: "stretching", labelEn: "Stretching", labelHi: "स्ट्रेचिंग", labelGu: "સ્ટ્રેચિંગ" },
  { id: "meditation", labelEn: "Meditation", labelHi: "ध्यान", labelGu: "ધ્યાન" },
  { id: "chair", labelEn: "Chair Exercises", labelHi: "कुर्सी अभ्यास", labelGu: "ખુરશી કસરત" },
  { id: "senior_friendly", labelEn: "Senior Friendly", labelHi: "वरिष्ठ अनुकूल", labelGu: "વરિષ્ઠ માટે" },
];

export const FITNESS_LIBRARY: FitnessActivity[] = [
  {
    id: "yoga-1",
    name: "Gentle Surya Namaskar",
    nameHi: "सरल सूर्य नमस्कार",
    nameGu: "સરળ સૂર્ય નમસ્કાર",
    categories: ["yoga", "stretching", "senior_friendly"],
    difficulty: "Beginner",
    equipment: "Yoga mat (optional chair/wall support)",
    equipmentHi: "योग मैट (कुर्सी या दीवार का सहारा)",
    estimatedMinutes: 5,
    videoDuration: "02:30",
    targetCount: 3,
    unit: "rounds",
    preferredTime: "07:30",
    previewImage: "/images/yoga/surya_step1.jpg",
    isIllustrativePreview: true,
    verifiedYoutubeId: null, // No verified embed ID from search; UI offers safe search + caregiver URL
    youtubeSearchQuery: "Art of Living Surya Namaskar steps for beginners slow",
    safetyNote: "Move slowly with natural breaths. Use wall or chair support; skip deep forward bends if dizzy or having back discomfort.",
    safetyNoteHi: "धीमी गहरी साँस के साथ धीरे करें। चक्कर या कमर दर्द में गहरा आगे न झुकें।",
    steps: [
      {
        stepNumber: 1,
        title: "Starting Position (Pranamasana)",
        titleHi: "प्रारंभिक स्थिति (प्रणामासन)",
        titleGu: "શરૂઆતની સ્થિતિ",
        instruction: "Stand tall with feet hip-width apart and palms pressed softly together at your chest.",
        instructionHi: "कमर सीधी रखकर खड़े हों और दोनों हथेलियों को छाती के सामने हल्के से जोड़ें।",
        instructionGu: "સીધા ઊભા રહો અને બંને હથેળીઓ છાતી પાસે જોડો.",
        breathingCue: "Inhale & exhale calmly",
        breathingCueHi: "शांत साँस लें और छोड़ें",
        image: "/images/yoga/surya_step1.jpg",
        isIllustrativeVisual: true,
      },
      {
        stepNumber: 2,
        title: "Gentle Reach Up (Hasta Uttanasana)",
        titleHi: "दोनों हाथ ऊपर उठाएँ",
        titleGu: "બંને હાથ ઉપર કરો",
        instruction: "Raise both arms slowly overhead with shoulders relaxed and gaze softly forward.",
        instructionHi: "कंधों को ढीला रखते हुए दोनों हाथ धीरे से ऊपर उठाएँ और सामने देखें।",
        instructionGu: "ખભા ઢીલા રાખી બંને હાથ ધીમેથી ઉપર લઈ જાઓ.",
        breathingCue: "Inhale slowly as arms lift",
        breathingCueHi: "हाथ उठाते हुए धीरे साँस लें",
        image: "/images/yoga/surya_step2.jpg",
        isIllustrativeVisual: true,
      },
      {
        stepNumber: 3,
        title: "Half Forward Fold (Modified)",
        titleHi: "आधा आगे झुकें (आरामदायक)",
        titleGu: "અડધું આગળ ઝૂકો",
        instruction: "Keep knees softly bent and hinge gently from the hips, resting hands comfortably on your thighs or shins.",
        instructionHi: "घुटनों को हल्का मोड़ते हुए कूल्हों से धीरे आगे झुकें और हाथ जाँघों या घुटनों के नीचे टिकाएँ।",
        instructionGu: "ઘૂંટણ થોડા વાળીને ધીમેથી આગળ ઝૂકો અને હાથ પગ પર મૂકો.",
        breathingCue: "Exhale softly while folding",
        breathingCueHi: "झुकते हुए धीरे साँस छोड़ें",
        image: "/images/yoga/surya_step3.jpg",
        isIllustrativeVisual: true,
      },
    ],
    commonMistakes: [
      {
        correctTitle: "Softly bent knees & flat back",
        correctTitleHi: "घुटने हल्के मुड़े और पीठ सीधी",
        correctDesc: "Keep knees soft and bend from your hips to protect your lower back.",
        correctDescHi: "पीठ की सुरक्षा के लिए घुटनों को हल्का मोड़कर कूल्हों से झुकें।",
        incorrectTitle: "Locking knees or rounding spine hard",
        incorrectTitleHi: "घुटने कड़े करना या कमर गोल करना",
        incorrectDesc: "Avoid forcing fingertips to the floor with a heavily rounded back.",
        incorrectDescHi: "कमर को ज़्यादा झुकाकर ज़बरदस्ती फ़र्श छूने की कोशिश न करें।",
      },
      {
        correctTitle: "Smooth steady breath",
        correctTitleHi: "सहज और धीमी साँस",
        correctDesc: "Breathe steadily through every pose; pause whenever needed.",
        correctDescHi: "हर मुद्रा में आराम से साँस लेते रहें और ज़रूरत पर रुकें।",
        incorrectTitle: "Holding breath or rushing",
        incorrectTitleHi: "साँस रोकना या जल्दबाज़ी",
        incorrectDesc: "Never hold your breath or race through rounds.",
        incorrectDescHi: "साँस कभी न रोकें और तेज़ी न करें।",
      },
    ],
    captionsEn: [
      "Welcome to Gentle Surya Namaskar.",
      "Stand tall, palms together at heart center.",
      "Inhale and reach your arms gently up.",
      "Exhale, bend knees slightly, fold gently forward.",
    ],
    captionsHi: [
      "सरल सूर्य नमस्कार में आपका स्वागत है।",
      "सीधे खड़े होकर हथेलियाँ छाती के सामने जोड़ें।",
      "साँस लेते हुए हाथ धीरे ऊपर उठाएँ।",
      "साँस छोड़ते हुए हल्के से आगे झुकें।",
    ],
  },
  {
    id: "chair-squat",
    name: "Chair Squat",
    nameHi: "चेयर स्क्वाट (कुर्सी अभ्यास)",
    nameGu: "ચેર સ્ક્વોટ",
    categories: ["gym", "chair", "senior_friendly"],
    difficulty: "Beginner",
    equipment: "Sturdy non-slip chair against wall",
    equipmentHi: "दीवार से सटी मज़बूत कुर्सी",
    estimatedMinutes: 4,
    videoDuration: "01:45",
    targetCount: 6,
    unit: "reps",
    preferredTime: "10:30",
    previewImage: "/images/yoga/chair_squat_step2.jpg",
    isIllustrativePreview: true,
    verifiedYoutubeId: null,
    youtubeSearchQuery: "How to perform a safe chair squat for seniors physical therapy",
    safetyNote: "Use a sturdy, wheel-free chair placed against a wall. Stop if knees hurt or you feel unsteady; use armrests for balance.",
    safetyNoteHi: "बिना पहियों वाली मज़बूत कुर्सी दीवार से लगाकर रखें। घुटने में दर्द होने पर तुरंत रुक जाएँ।",
    steps: [
      {
        stepNumber: 1,
        title: "Stand Tall in Front of Chair",
        titleHi: "कुर्सी के सामने सीधे खड़े हों",
        titleGu: "ખુરશી સામે સીધા ઊભા રહો",
        instruction: "Stand a few inches in front of a sturdy chair with feet shoulder-width apart and chest lifted.",
        instructionHi: "मज़बूत कुर्सी से थोड़ा आगे पैरों को कंधों के बराबर चौड़ा रखकर सीधे खड़े हों।",
        instructionGu: "ખુરશીની આગળ પગ ખભા જેટલા પહોળા રાખી ઊભા રહો.",
        breathingCue: "Inhale steadily before lowering",
        breathingCueHi: "नीचे जाने से पहले धीरे साँस लें",
        image: "/images/yoga/chair_squat_step1.jpg",
        isIllustrativeVisual: true,
      },
      {
        stepNumber: 2,
        title: "Lower Hips Slowly Back",
        titleHi: "कूल्हे धीरे से पीछे की ओर झुकाएँ",
        titleGu: "ધીમેથી નીચે બેસવાની જેમ ઝૂકો",
        instruction: "Push hips gently backward toward the seat while extending arms forward for balance. Keep knees aligned over toes.",
        instructionHi: "संतुलन के लिए हाथ आगे रखें और कूल्हे धीरे से पीछे कुर्सी की ओर ले जाएँ। घुटने पंजों की सीध में रखें।",
        instructionGu: "સંતુલન માટે હાથ આગળ રાખી ધીમેથી પાછળ બેસો.",
        breathingCue: "Exhale softly while lowering",
        breathingCueHi: "नीचे जाते समय धीरे साँस छोड़ें",
        image: "/images/yoga/chair_squat_step2.jpg",
        isIllustrativeVisual: true,
      },
      {
        stepNumber: 3,
        title: "Touch Down & Pause Gently",
        titleHi: "कुर्सी पर आराम से बैठकर रुकें",
        titleGu: "ખુરશી પર આરામથી બેસો",
        instruction: "Sit softly onto the chair with feet flat on the floor and spine tall, pausing for one calm breath before rising through your heels.",
        instructionHi: "दोनों पैर ज़मीन पर टिकाकर कुर्सी पर हल्के से बैठें, एक शांत साँस लें, फिर एड़ियों के बल धीरे से उठें।",
        instructionGu: "પગ જમીન પર રાખી એક શાંત શ્વાસ લો અને પછી ઊભા થાઓ.",
        breathingCue: "Inhale to stand back up smoothly",
        breathingCueHi: "उठते समय धीरे साँस लें",
        image: "/images/yoga/chair_squat_step3.jpg",
        isIllustrativeVisual: true,
      },
    ],
    commonMistakes: [
      {
        correctTitle: "Hips move back, knees stay aligned",
        correctTitleHi: "कूल्हे पीछे, घुटने पंजों की सीध में",
        correctDesc: "Hinge gently from the hips and press up evenly through your heels.",
        correctDescHi: "कूल्हों से पीछे झुकें और एड़ियों पर समान वज़न रखकर उठें।",
        incorrectTitle: "Knees caving inward or slamming down",
        incorrectTitleHi: "घुटने अंदर मुड़ना या झटके से बैठना",
        incorrectDesc: "Avoid letting knees collapse inward or dropping rapidly onto the seat.",
        incorrectDescHi: "घुटनों को अंदर की तरफ़ न मोड़ें और झटके से कुर्सी पर न गिरें।",
      },
    ],
    captionsEn: [
      "Place a sturdy chair against a wall.",
      "Stand tall, feet shoulder-width apart.",
      "Reach hips back slowly, arms forward.",
      "Sit softly, then stand smoothly through your heels.",
    ],
    captionsHi: [
      "मज़बूत कुर्सी को दीवार के सहारे रखें।",
      "पैर कंधों के बराबर रखकर सीधे खड़े हों।",
      "हाथ आगे रखकर कूल्हे धीरे पीछे ले जाएँ।",
      "आराम से बैठें और फिर एड़ियों के बल उठें।",
    ],
  },
  {
    id: "yoga-2",
    name: "Anulom Vilom Breathing",
    nameHi: "अनुलोम-विलोम प्राणायाम",
    nameGu: "અનુલોમ વિલોમ પ્રાણાયામ",
    categories: ["breathing", "yoga", "meditation", "senior_friendly"],
    difficulty: "Gentle",
    equipment: "Comfortable chair or cushion",
    equipmentHi: "आरामदायक कुर्सी या आसन",
    estimatedMinutes: 5,
    videoDuration: "04:00",
    targetCount: 5,
    unit: "minutes",
    preferredTime: "08:00",
    previewImage: "/images/yoga/anulom_vilom_step2.jpg",
    isIllustrativePreview: true,
    verifiedYoutubeId: "FjV55s4rG2o", // Directly returned from search_web: Siddhi Yoga beginner guide
    videoSourceLabel: "Siddhi Yoga — Beginner Guide (YouTube)",
    youtubeSearchQuery: "Anulom Vilom pranayama step by step beginners",
    safetyNote: "Never force or hold your breath tightly. Stop immediately if you feel light-headed.",
    safetyNoteHi: "साँस जबरदस्ती न रोकें। चक्कर जैसा लगे तो तुरंत सामान्य साँस लें।",
    steps: [
      {
        stepNumber: 1,
        title: "Sit Upright & Relax Shoulders",
        titleHi: "सीधे बैठें व कंधे ढीले छोड़ें",
        titleGu: "સીધા બેસો અને ખભા ઢીલા રાખો",
        instruction: "Sit comfortably on a chair or cushion with your spine straight and shoulders relaxed.",
        instructionHi: "कुर्सी या आसन पर कमर सीधी रखकर आराम से बैठें।",
        instructionGu: "ખુરશી અથવા આસન પર આરામથી સીધા બેસો.",
        breathingCue: "2 slow natural breaths",
        breathingCueHi: "2 शांत सामान्य साँस लें",
        image: "/images/yoga/anulom_vilom_step1.jpg",
        isIllustrativeVisual: true,
      },
      {
        stepNumber: 2,
        title: "Alternate Nostril Flow",
        titleHi: "बारी-बारी नासिका से साँस",
        titleGu: "એક પછી એક નસકોરાથી શ્વાસ",
        instruction: "Gently close right nostril with thumb, inhale slowly through left. Switch and exhale smoothly through right. Reverse.",
        instructionHi: "अंगूठे से दायाँ नथुना हल्के से बंद कर बाएँ से साँस लें। फिर दाएँ से छोड़ें और दोहराएँ।",
        instructionGu: "જમણું નસકોરું બંધ કરી ડાબાથી શ્વાસ લો, પછી જમણાથી છોડો.",
        breathingCue: "Smooth, silent, unforced breath",
        breathingCueHi: "कोमल, बिना आवाज़ की साँस",
        image: "/images/yoga/anulom_vilom_step2.jpg",
        isIllustrativeVisual: true,
      },
    ],
    commonMistakes: [
      {
        correctTitle: "Feather-light nostril touch",
        correctTitleHi: "नाक पर बहुत हल्का स्पर्श",
        correctDesc: "Rest your thumb lightly with relaxed face and jaw muscles.",
        correctDescHi: "चेहरे और जबड़े को ढीला रखकर बहुत हल्के हाथ से छुएँ।",
        incorrectTitle: "Pinching nose or gasping",
        incorrectTitleHi: "नाक जोर से दबाना या तेज़ साँस",
        incorrectDesc: "Avoid pressing hard against the nose or forcing deep noisy inhales.",
        incorrectDescHi: "नाक जोर से न दबाएँ और ज़ोर लगाकर साँस न खींचें।",
      },
    ],
    captionsEn: [
      "Sit upright and relax your jaw and shoulders.",
      "Close right nostril gently and inhale through the left.",
      "Switch gently and exhale through the right nostril.",
      "Keep breathing quiet, smooth, and comfortable.",
    ],
    captionsHi: [
      "सीधे बैठकर कंधे और चेहरा ढीला छोड़ें।",
      "दायाँ नथुना हल्के से बंद कर बाएँ से साँस लें।",
      "अब दाएँ नथुने से धीरे-धीरे साँस छोड़ें।",
      "साँस की गति बिल्कुल शांत व सहज रखें।",
    ],
  },
  {
    id: "yoga-3",
    name: "Seated Shoulder & Arm Rolls",
    nameHi: "कुर्सी पर कंधे व बाँह घुमाएँ",
    nameGu: "ખુરશી પર ખભા ફેરવવા",
    categories: ["chair", "stretching", "senior_friendly"],
    difficulty: "Gentle",
    equipment: "Sturdy chair",
    equipmentHi: "मज़बूत कुर्सी",
    estimatedMinutes: 3,
    videoDuration: "01:30",
    targetCount: 8,
    unit: "reps",
    preferredTime: "11:00",
    previewImage: "/images/yoga/shoulder_rolls_step1.jpg",
    isIllustrativePreview: true,
    verifiedYoutubeId: null,
    youtubeSearchQuery: "Seated shoulder roll exercise for seniors physical therapy",
    safetyNote: "Move smoothly within a pain-free range. Stop if you feel sharp shoulder or neck pain.",
    safetyNoteHi: "दर्द-रहित दायरे में धीरे घुमाएँ। कंधे या गर्दन में दर्द हो तो रुक जाएँ।",
    steps: [
      {
        stepNumber: 1,
        title: "Sit Tall & Lift Gently",
        titleHi: "सीधे बैठें और कंधे हल्के उठाएँ",
        titleGu: "સીધા બેસો અને ખભા હળવા ઊંચા કરો",
        instruction: "Sit upright with feet flat and hands resting comfortably on your thighs.",
        instructionHi: "दोनों पैर ज़मीन पर रखकर सीधे बैठें और हाथ जाँघों पर टिकाएँ।",
        instructionGu: "પગ જમીન પર રાખી હાથ ખોળામાં મૂકી સીધા બેસો.",
        breathingCue: "Inhale as shoulders rise",
        breathingCueHi: "कंधे उठाते हुए साँस लें",
        image: "/images/yoga/shoulder_rolls_step1.jpg",
        isIllustrativeVisual: true,
      },
      {
        stepNumber: 2,
        title: "Roll Backward Slowly",
        titleHi: "कंधों को धीरे पीछे घुमाएँ",
        titleGu: "ખભા ધીમેથી પાછળ ફેરવો",
        instruction: "Circle shoulders gently backward and down, squeezing shoulder blades softly together.",
        instructionHi: "कंधों को धीरे से पीछे और नीचे गोल घुमाएँ ताकि अकड़न खुले।",
        instructionGu: "ખભા ધીમેથી પાછળ અને નીચે ગોળ ફેરવો.",
        breathingCue: "Exhale as shoulders drop down",
        breathingCueHi: "नीचे छोड़ते समय साँस छोड़ें",
        image: "/images/yoga/shoulder_rolls_step2.jpg",
        isIllustrativeVisual: true,
      },
    ],
    commonMistakes: [
      {
        correctTitle: "Slow, relaxed full circles",
        correctTitleHi: "धीमे और सहज गोल चक्र",
        correctDesc: "Keep your head steady and neck long while only the shoulders glide.",
        correctDescHi: "गर्दन सीधी रखकर केवल कंधों को आराम से गोल घुमाएँ।",
        incorrectTitle: "Jerking neck forward",
        incorrectTitleHi: "गर्दन आगे झटकना",
        incorrectDesc: "Avoid pushing your chin forward or rushing each circle.",
        incorrectDescHi: "ठुड्डी आगे न निकालें और झटके से न घुमाएँ।",
      },
    ],
    captionsEn: [
      "Sit upright with feet flat on the floor.",
      "Inhale and lift shoulders softly toward ears.",
      "Roll shoulders backward and down as you exhale.",
    ],
    captionsHi: [
      "दोनों पैर ज़मीन पर रखकर सीधे बैठें।",
      "साँस लेते हुए कंधे धीरे ऊपर उठाएँ।",
      "साँस छोड़ते हुए कंधे पीछे और नीचे लाएँ।",
    ],
  },
  {
    id: "yoga-4",
    name: "Calm Evening Balcony Walk",
    nameHi: "शाम की शांत सैर",
    nameGu: "સાંજની શાંત લટાર",
    categories: ["senior_friendly", "meditation"],
    difficulty: "Gentle",
    equipment: "Comfortable non-slip footwear",
    equipmentHi: "आरामदायक चप्पल/जूते",
    estimatedMinutes: 15,
    videoDuration: "02:00",
    targetCount: 15,
    unit: "minutes",
    preferredTime: "17:00",
    previewImage: "/images/cultural/assam_tea.jpg",
    isIllustrativePreview: false,
    verifiedYoutubeId: null,
    youtubeSearchQuery: "mindful gentle indoor walking exercise for seniors",
    safetyNote: "Walk on flat, well-lit surfaces with water nearby. Rest immediately if tired.",
    safetyNoteHi: "सपाट और रोशनी वाली जगह पर धीरे टहलें और पानी पास रखें।",
    steps: [
      {
        stepNumber: 1,
        title: "Check Footwear & Space",
        titleHi: "जूते और रास्ता जाँच लें",
        titleGu: "પગરખાં અને જગ્યા તપાસો",
        instruction: "Ensure your path is clear, dry, and well-lit, and wear sturdy comfortable footwear.",
        instructionHi: "चलने की जगह सूखी और साफ़ रखें तथा आरामदायक जूते पहनें।",
        instructionGu: "ચાલવાનો રસ્તો સાફ અને પ્રકાશિત રાખો.",
        breathingCue: "Easy natural breath",
        breathingCueHi: "सामान्य शांत साँस",
        image: "/images/cultural/assam_tea.jpg",
        isIllustrativeVisual: false,
      },
    ],
    commonMistakes: [
      {
        correctTitle: "Relaxed upright stride",
        correctTitleHi: "आरामदायक सीधी चाल",
        correctDesc: "Look slightly ahead, swing arms lightly, and enjoy calm steps.",
        correctDescHi: "सामने हल्के देखकर आराम से कदम रखें।",
        incorrectTitle: "Looking down at feet continuously",
        incorrectTitleHi: "लगातार नीचे देखकर चलना",
        incorrectDesc: "Avoid hunching forward or walking on uneven wet paths.",
        incorrectDescHi: "गीले या असमतल रास्ते पर झुककर न चलें।",
      },
    ],
    captionsEn: [
      "Wear supportive footwear and keep water close.",
      "Take calm, steady steps at a comfortable pace.",
    ],
    captionsHi: [
      "आरामदायक जूते पहनें और पानी पास रखें।",
      "आराम से धीमे और संतुलित कदम रखें।",
    ],
  },
];

// ---------------------------------------------------------------------------
// Local Progress & Custom Video URL Storage (watching video NEVER auto-completes!)
// ---------------------------------------------------------------------------

export interface FitnessHistoryEntry {
  id: string;
  activityId: string;
  activityName: string;
  minutes: number;
  repsCompleted: number;
  dateKey: string;
  completedAt: string;
}

export interface FitnessProgressState {
  dailyGoal: number;
  history: FitnessHistoryEntry[];
  lastActivityId: string | null;
  customVideoUrls: Record<string, string>;
}

const DEFAULT_PROGRESS: FitnessProgressState = {
  dailyGoal: 3,
  history: [],
  lastActivityId: null,
  customVideoUrls: {},
};

function storageKey(userId?: string) {
  return `mb_fitness_progress_v1_${userId || "default"}`;
}

export function loadFitnessProgress(userId?: string): FitnessProgressState {
  if (typeof window === "undefined") return DEFAULT_PROGRESS;
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw);
    return {
      dailyGoal: Number(parsed?.dailyGoal) > 0 ? Number(parsed.dailyGoal) : 3,
      history: Array.isArray(parsed?.history) ? parsed.history : [],
      lastActivityId: typeof parsed?.lastActivityId === "string" ? parsed.lastActivityId : null,
      customVideoUrls: parsed?.customVideoUrls && typeof parsed.customVideoUrls === "object" ? parsed.customVideoUrls : {},
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveFitnessProgress(state: FitnessProgressState, userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch { /* ignore quota errors */ }
}

export function getWeeklyPracticeSummary(
  history: FitnessHistoryEntry[],
  now: Date = new Date(),
): Array<{ dateKey: string; label: string; count: number; minutes: number }> {
  const days: Array<{ dateKey: string; label: string; count: number; minutes: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = getLocalDateKey(d);
    const matching = history.filter((h) => h.dateKey === key);
    days.push({
      dateKey: key,
      label: d.toLocaleDateString("en-IN", { weekday: "short" }),
      count: matching.length,
      minutes: matching.reduce((sum, h) => sum + (h.minutes || 0), 0),
    });
  }
  return days;
}
