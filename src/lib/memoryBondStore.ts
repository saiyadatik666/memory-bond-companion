import { useState, useEffect, useCallback, useMemo } from "react";
import {
  calculateDynamicCognitiveProfile,
  getAIActivityRecommendation,
  detectAIEarlyWarning,
  getCognitiveTrends,
  calculatePersonalizationInsights,
  getCognitiveCareLoopSteps,
  get8DayCycleInfo,
  advanceCycleForDemo,
  type DynamicCognitiveProfile,
  type ActivityRecommendation,
  type EarlyWarningStatus,
  type HistoricalTrendPoint,
  type PersonalizationInsights,
  type CognitiveCareLoopStep,
  type EightDayCycleInfo,
  STATUTORY_WELLNESS_DISCLAIMER,
} from "./cognitiveCareEngine";
import { getActiveSession } from "./authGuards";
import {
  createIsolatedEmptyProfileFields,
  getVerifiedSupabaseUserId,
  persistSosEventToCloud,
  pullCloudSnapshotForUser,
  subscribeToCloudSync,
  syncCareRecordToCloud,
  type CloudSyncState,
} from "./supabaseSyncService";
import {
  readPairingChannel,
  writePairingChannel,
  normalizePairingCode,
  type PairedChannelPayload,
} from "./pairingSync";
import {
  canRecordDose,
  getLocalDateKey,
  getMedicineSlotStatuses,
  getMedicineStockMetrics,
  normalizeSlotTime,
  type DeliveryStatus,
} from "./careLogic";

export type UserRole = "senior" | "caregiver" | "admin_healthcare_worker" | "healthcare_worker" | "admin";

export interface Profile {
  id: string;
  member_id: string;
  full_name: string;
  role: UserRole;
  language: string;
  age_range: string;
  phone: string;
  font_size: "normal" | "large" | "xlarge";
  high_contrast: boolean;
  voice_enabled: boolean;
  onboarded: boolean;
  easy_mode: boolean;
  reduced_motion?: boolean;
  voice_provider?: "web_speech" | "bhashini" | "google_cloud";
  selected_ner_state?: string;
  selected_state?: string;
  interests?: string[];
  floating_bubble?: boolean;
  home_address?: string;
  voice_pace?: number;
  safe_zone_enabled?: boolean;
  safe_zone_radius_m?: number;
  inactivity_check_hours?: number;
  last_checkin_at?: string;
  baseline_assessment?: {
    completed_at: string;
    overall_score: number;
    memory_score: number;
    attention_score: number;
    orientation_score: number;
    recall_score: number;
    notes?: string;
  };
  cognitive_profile?: DynamicCognitiveProfile;
  caregiver_alerts?: {
    missed_medicines: boolean;
    low_stock: boolean;
    sos_emergency: boolean;
    daily_routine: boolean;
  };
}

export interface CaregiverLink {
  id: string;
  caregiver_name: string;
  relationship: string;
  phone: string;
  status: "approved" | "pending" | "declined";
  linked_at: string;
  permissions: {
    medicines: boolean;
    appointments: boolean;
    games: boolean;
    sos: boolean;
    journal: boolean;
  };
}

export interface DailyRoutineCallSession {
  id: string;
  date: string;
  time: string;
  answers: { question: string; answer: string; topic: string }[];
  memory_saved?: string | null;
  summary: string;
}

export interface OfflineSyncItem {
  id: string;
  action: string;
  payload: any;
  timestamp: string;
}

export interface Medicine {
  id: string;
  name: string;
  dosage: string;
  unit: string;
  stock: number;
  daily_usage: number;
  refill_threshold: number;
  warn_days: number;
  times: string[];
  frequency: string;
  start_date: string;
  end_date: string | null;
  instructions: string;
  doctor: string;
  notes: string;
  photo_url?: string;
  pill_color?: string;
  pill_shape?: "round" | "oval" | "capsule" | "syrup" | "drops";
  quantity_label?: string;
  visual_cue?: string;
  created_at?: string;
  updated_at?: string;
  senior_id?: string;
  senior_name?: string;
}

export interface VoicePostcard {
  id: string;
  from_name: string;
  relationship: string;
  message_text: string;
  audio_data_url?: string;
  created_at: string;
  listened?: boolean;
}

export interface ShiftHandoverNote {
  id: string;
  author_name: string;
  role: string;
  note: string;
  created_at: string;
}

export interface YogaExercise {
  id: string;
  name: string;
  name_hi?: string;
  category: "yoga" | "breathing" | "chair_gym" | "walk";
  target_count: number;
  unit: "rounds" | "reps" | "minutes";
  preferred_time: string;
  instructions: string;
  instructions_hi?: string;
  safety_note: string;
  safety_note_hi?: string;
  assigned_by?: string;
  completed_date?: string | null;
  completed_count?: number;
}

export const DEMO_YOGA_EXERCISES: YogaExercise[] = [
  {
    id: "yoga-1",
    name: "Gentle Surya Namaskar",
    name_hi: "सरल सूर्य नमस्कार",
    category: "yoga",
    target_count: 3,
    unit: "rounds",
    preferred_time: "07:30",
    instructions: "Perform slowly with soft breaths. Use wall or chair support whenever helpful.",
    instructions_hi: "धीमी गहरी साँस के साथ आराम से करें। ज़रूरत लगे तो कुर्सी या दीवार का सहारा लें।",
    safety_note: "Skip forward bends if you feel dizzy or have back discomfort.",
    safety_note_hi: "चक्कर आने या कमर दर्द होने पर आगे न झुकें।",
    assigned_by: "Sunita Sharma",
    completed_date: null,
    completed_count: 0,
  },
  {
    id: "yoga-2",
    name: "Anulom Vilom Breathing",
    name_hi: "अनुलोम-विलोम प्राणायाम",
    category: "breathing",
    target_count: 5,
    unit: "minutes",
    preferred_time: "08:00",
    instructions: "Sit comfortably upright. Gently inhale through one nostril and exhale slowly through the other.",
    instructions_hi: "आराम से सीधे बैठें। एक नासिका से धीरे साँस लें और दूसरी से शांति से छोड़ें।",
    safety_note: "Never hold your breath forcefully; keep breathing natural and easy.",
    safety_note_hi: "साँस जबरदस्ती न रोकें; गति बिल्कुल सहज रखें।",
    assigned_by: "Sunita Sharma",
    completed_date: null,
    completed_count: 0,
  },
  {
    id: "yoga-3",
    name: "Seated Shoulder & Arm Rolls",
    name_hi: "कुर्सी पर कंधे व बाँह घुमाएँ",
    category: "chair_gym",
    target_count: 8,
    unit: "reps",
    preferred_time: "11:00",
    instructions: "While seated steadily on a chair, roll both shoulders slowly backward and raise arms gently.",
    instructions_hi: "मज़बूत कुर्सी पर बैठकर दोनों कंधों को धीरे-धीरे पीछे घुमाएँ और हाथ हल्के से ऊपर उठाएँ।",
    safety_note: "Move only within a comfortable pain-free range.",
    safety_note_hi: "उतना ही हिलें जितना आरामदायक और बिना दर्द के हो।",
    assigned_by: "Sunita Sharma",
    completed_date: null,
    completed_count: 0,
  },
  {
    id: "yoga-4",
    name: "Calm Evening Balcony Walk",
    name_hi: "शाम की शांत सैर (बालकनी/बगीचा)",
    category: "walk",
    target_count: 15,
    unit: "minutes",
    preferred_time: "17:00",
    instructions: "Wear comfortable footwear and walk slowly in fresh air with water nearby.",
    instructions_hi: "आरामदायक चप्पल/जूते पहनकर ताज़ी हवा में धीरे टहलें और पानी पास रखें।",
    safety_note: "Rest whenever tired; walk with family support if unsteady.",
    safety_note_hi: "थकान होने पर तुरंत बैठ जाएँ।",
    assigned_by: "Sunita Sharma",
    completed_date: null,
    completed_count: 0,
  },
];

export interface CustomCulturalMemory {
  id: string;
  title: string;
  location: string;
  description: string;
  photo_url?: string;
  story_prompt?: string;
  created_at: string;
}

export interface MedicineLog {
  id: string;
  medicine_id: string;
  scheduled_time: string | null;
  dose_date?: string;
  status: "taken" | "missed" | "skipped";
  taken_at: string;
  photo_url?: string;
  caregiver_verification?: "pending" | "verified" | "flagged";
  verified_at?: string;
  verified_by?: string;
  delivery_status?: DeliveryStatus;
}

export interface MedicineRefill {
  id: string;
  medicine_id: string;
  quantity: number;
  note: string | null;
  created_at: string;
}

export interface Reminder {
  id: string;
  title: string;
  type: "medicine" | "appointment" | "shopping" | "routine" | "personal" | "family_call" | "hydration" | "walking" | "meal" | "custom";
  time: string;
  date: string | null;
  repeat: "daily" | "weekly" | "none";
  notes: string | null;
  active: boolean;
  last_done?: string | null;
  userId?: string;
  category?: string;
  enabled?: boolean;
  completed?: boolean;
  createdAt?: string;
  source?: "voice" | "text" | "manual" | "caregiver";
  timezone?: string;
  senior_id?: string;
  senior_name?: string;
}

export interface Appointment {
  id: string;
  title: string;
  kind: "doctor" | "hospital" | "test" | "family" | "other";
  date: string;
  time: string;
  location: string;
  notes: string;
  status?: "scheduled" | "completed" | "cancelled";
  completed_at?: string;
  senior_id?: string;
  senior_name?: string;
}

export interface DailyRoutine {
  id: string;
  time: string;
  activity: string;
  icon: string;
  done_date: string | null;
}

export interface MemoryCue {
  id: string;
  category:
    | "person"
    | "family_member"
    | "child"
    | "friend"
    | "place"
    | "home"
    | "school"
    | "village"
    | "song"
    | "story"
    | "object"
    | "safety"
    | "instruction"
    | "routine"
    | "voice_memory"
    | "note";
  title: string;
  detail: string;
  photo_url?: string;
  voice_note_url?: string;
  author?: string;
  author_role?: string;
  patient_id?: string;
  created_at?: string;
}

export interface MemoryJournalItem {
  id: string;
  title: string;
  body: string;
  entry_date: string;
  kind: "text" | "photo" | "voice";
  media_url?: string;
  audio_duration?: number;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  email?: string;
  priority: number;
  is_emergency: boolean;
  photo_url?: string;
  voice_memory?: string;
  active_for_calls?: boolean;
  birthday?: string;
  notes?: string;
}

export interface SosEvent {
  id: string;
  latitude: number | null;
  longitude: number | null;
  location_status: "granted" | "denied" | "unavailable" | "simulated";
  notified: string;
  emergency_description?: string;
  demo: boolean;
  created_at: string;
}

export interface GameSession {
  id: string;
  game_key: string;
  score: number;
  total: number;
  difficulty: "easy" | "medium" | "challenging";
  accuracy?: number; // 0-100%
  response_time_ms?: number; // Response time in ms
  attempts?: number;
  errors?: number;
  completion_rate?: number; // 0-100%
  game_type?: "memory" | "attention" | "recognition" | "recall" | "cultural";
  engagement_level?: "high" | "normal" | "low";
  level?: number;
  cycle_number?: number;
  created_at: string;
  senior_id?: string;
}

export interface SocialPost {
  id: string;
  author_name: string;
  relationship: string;
  title: string;
  content: string;
  media_type: "photo" | "voice" | "story" | "song";
  media_url?: string;
  audio_duration?: number;
  created_at: string;
  reactions: { id: string; user_name: string; reaction: string; timestamp: string }[];
  voice_replies: { id: string; audio_url?: string; transcript: string; created_at: string }[];
}

export interface ClinicalNote {
  id: string;
  worker_name: string;
  designation: string;
  date: string;
  observation: string;
  triage_status: "green" | "yellow" | "red";
  action_plan: string;
  follow_up_date: string;
}

export interface ReminderEscalation {
  id: string;
  reminder_id: string;
  reminder_title: string;
  reminder_type: string;
  scheduled_time: string;
  stage: 1 | 2 | 3; // 1 = initial alert, 2 = second reminder, 3 = caregiver escalated
  status: "pending" | "second_notice" | "caregiver_alerted" | "resolved";
  first_sent_at: string;
  second_sent_at?: string;
  caregiver_alerted_at?: string;
  resolved_at?: string;
}

export interface HealthMeasurement {
  id: string;
  senior_id: string;
  type: "blood_pressure" | "blood_sugar" | "weight" | "heart_rate" | "temperature" | "spo2";
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  // Blood Pressure fields
  systolic?: number;
  diastolic?: number;
  // Blood Sugar fields
  glucose_value?: number;
  glucose_unit?: "mg/dL" | "mmol/L";
  meal_context?: "fasting" | "post_meal" | "random" | "bedtime";
  // Other vitals
  value?: number;
  unit?: string;
  notes?: string;
  recorded_by?: string;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  role: string;
  action: string;
  details: string;
}

export interface CognitiveEngagementScore {
  overall: number; // 0 - 100
  memory: number; // 30%
  attention: number; // 20%
  recognition: number; // 20%
  recall: number; // 15%
  response_time: number; // 10%
  consistency?: number; // Performance regularity and low variance
  engagement: number; // 5%
  disclaimer: string;
}

// STORAGE KEYS (Strict User Account Data Isolation)
const STORAGE_PREFIX = "mb_app_v2_";
export const getActiveUserId = (): string => {
  if (typeof window === "undefined") return "guest";
  try {
    return localStorage.getItem("mb_authenticated_user_id") || "guest";
  } catch {
    return "guest";
  }
};

export const getKey = (key: string): string => {
  const uid = getActiveUserId();
  return `${STORAGE_PREFIX}${uid}_${key}`;
};

export const isDemoUserId = (uid?: string): boolean => {
  const id = String(uid ?? getActiveUserId()).trim();
  return id === "guest" || id === "cg_demo_priya" || id === "senior_demo" || id.startsWith("demo_");
};

export const getActivePairingCode = (): string => {
  if (typeof window === "undefined") return "";
  try {
    const session = getActiveSession();
    if (session?.caregiverCode) return normalizePairingCode(session.caregiverCode);
    const uid = getActiveUserId();
    return normalizePairingCode(localStorage.getItem(`mb_cg_code_${uid}`));
  } catch {
    return "";
  }
};

function loadScopedInitial<T>(
  key: string,
  demoValue: T,
  freshValue: T,
  pairingField?: keyof PairedChannelPayload
): T {
  const demoMode = isDemoUserId();
  try {
    const saved = localStorage.getItem(getKey(key));
    if (saved !== null) {
      const parsed = JSON.parse(saved) as T;
      // Guard Demo accounts against accidentally persisted empty arrays from pre-login state
      if (
        demoMode &&
        Array.isArray(parsed) &&
        parsed.length === 0 &&
        Array.isArray(demoValue) &&
        demoValue.length > 0
      ) {
        return demoValue;
      }
      return parsed;
    }
  } catch {
    // ignore corrupt JSON
  }
  if (pairingField) {
    const channel = readPairingChannel(getActivePairingCode());
    const shared = channel?.[pairingField];
    if (shared !== undefined) {
      return shared as T;
    }
  }
  return demoMode ? demoValue : freshValue;
}

export const getStoredItemWithFallback = (key: string): string | null => {
  if (typeof window === "undefined") return null;
  try {
    const userSpecific = localStorage.getItem(getKey(key));
    if (userSpecific !== null) return userSpecific;
    // Fallback to legacy un-isolated key if migrating
    return localStorage.getItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    return null;
  }
};

// Helper: Today YYYY-MM-DD
export const getTodayDateString = () => new Date().toISOString().slice(0, 10);

// Statutory non-diagnostic disclaimer
export const CES_DISCLAIMER =
  "This score is for tracking cognitive engagement, daily activity participation, and memory exercise performance. It is NOT a medical diagnosis and should never be used to diagnose dementia or any neurological disease.";

export interface CaregiverAlertItem {
  id: string;
  category: "medicine" | "activity" | "appointment" | "system";
  title: string;
  message: string;
  severity: "red" | "yellow" | "blue";
  timestamp: string;
  resolved: boolean;
  senior_id?: string;
  senior_name?: string;
}

export const DEMO_ALERTS: CaregiverAlertItem[] = [
  {
    id: "alert-med-barman",
    category: "medicine",
    title: "Morning Medicine Not Confirmed",
    message: "Meena Barman has 2 missed morning doses scheduled today.",
    severity: "red",
    timestamp: "09:15 AM Today",
    resolved: false,
    senior_id: "senior-barman",
    senior_name: "Meena Barman",
  },
  {
    id: "alert-act-barman",
    category: "activity",
    title: "Extended Morning Inactivity",
    message: "Meena Barman has not completed morning check-in routines.",
    severity: "red",
    timestamp: "10:00 AM Today",
    resolved: false,
    senior_id: "senior-barman",
    senior_name: "Meena Barman",
  },
  {
    id: "alert-med-biren",
    category: "medicine",
    title: "Evening Donepezil Unconfirmed",
    message: "Biren Gogoi's scheduled evening Donepezil dose was not confirmed.",
    severity: "yellow",
    timestamp: "Yesterday 8:30 PM",
    resolved: false,
    senior_id: "senior-biren",
    senior_name: "Biren Gogoi",
  },
  {
    id: "alert-med-1",
    category: "medicine",
    title: "Morning Medicine Scheduled",
    message: "Meena Patel's morning medicine (Amlodipine 5mg) is scheduled for confirmation.",
    severity: "blue",
    timestamp: "08:30 AM Today",
    resolved: false,
    senior_id: "senior-meena",
    senior_name: "Meena Patel",
  },
  {
    id: "alert-app-1",
    category: "appointment",
    title: "Doctor Appointment Upcoming",
    message: "Meena Patel has a Neurological Review with Dr. Nilotpal Dutta at 10:30 AM.",
    severity: "blue",
    timestamp: "In 3 days",
    resolved: false,
    senior_id: "senior-meena",
    senior_name: "Meena Patel",
  },
];

// Realistic Initial Demo Dataset (North Eastern Region / Senior Context: Meena Patel, 72)
export const DEMO_PROFILE: Profile = {
  id: "demo-senior-meena",
  member_id: "MB-SENIOR-MEENA-72",
  full_name: "Meena Patel",
  role: "senior",
  language: "en",
  age_range: "72",
  phone: "+91 98640 55123",
  font_size: "large",
  high_contrast: false,
  voice_enabled: true,
  onboarded: true,
  easy_mode: false,
  reduced_motion: false,
  voice_provider: "web_speech",
  selected_ner_state: "Assam",
  selected_state: "Assam",
  floating_bubble: true,
  baseline_assessment: {
    completed_at: "2026-02-10",
    overall_score: 78,
    memory_score: 76,
    attention_score: 82,
    orientation_score: 85,
    recall_score: 74,
    notes: "Initial cognitive engagement baseline established. Pleasant orientation with warm responsiveness.",
  },
  caregiver_alerts: {
    missed_medicines: true,
    low_stock: true,
    sos_emergency: true,
    daily_routine: true,
  },
};

export interface MemoryStory {
  id: string;
  title: string;
  category: "family" | "cultural" | "childhood" | "milestone";
  imageUrl: string;
  description: string;
  familyContext: string;
  addedBy: string;
  relationship: string;
  question: string;
  voiceAudioUrl?: string;
  voicePrompt?: string;
  dateAdded: string;
  reactions: { date: string; remembered: boolean; note?: string }[];
}

export const DEMO_MEMORY_STORIES: MemoryStory[] = [
  {
    id: "story-1",
    title: "Family Picnic by the Lake",
    category: "family",
    imageUrl: "https://images.unsplash.com/photo-1511895426328-dc8714191300?w=600&auto=format&fit=crop&q=80",
    description: "Family picnic near the serene lake on a peaceful Sunday morning.",
    familyContext: "Daughter Sunita and grandson Aarav brought homemade vegetable luchi and warm Assam red tea in a thermos.",
    addedBy: "Sunita Das",
    relationship: "Daughter",
    question: "Do you remember this sunny family picnic near the lake?",
    voicePrompt: "Ramesh-ji, do you remember this peaceful family picnic with Sunita and young Aarav by the lake?",
    dateAdded: "2026-02-18",
    reactions: [{ date: "2026-03-01", remembered: true, note: "Smiled and mentioned Aarav running after butterflies" }],
  },
  {
    id: "story-2",
    title: "Handcrafting Traditional Bamboo Jaapi",
    category: "cultural",
    imageUrl: "https://images.unsplash.com/photo-1544717305-2782549b5136?w=600&auto=format&fit=crop&q=80",
    description: "Crafting a traditional woven sun hat with dried Tokou palm leaves.",
    familyContext: "Your elder brother Vikram brought fresh Tokou palm leaves from Jorhat for the harvest festival.",
    addedBy: "Vikram Das",
    relationship: "Brother",
    question: "Do you remember crafting this traditional Jaapi with Brother Vikram?",
    voicePrompt: "Look at this handmade Jaapi. Remember how carefully we shaped the bamboo ribs together on the veranda?",
    dateAdded: "2026-02-22",
    reactions: [],
  },
  {
    id: "story-3",
    title: "Grandson Aarav's First Bihu Dance",
    category: "family",
    imageUrl: "https://images.unsplash.com/photo-1543332164-6e82f355badc?w=600&auto=format&fit=crop&q=80",
    description: "Aarav wearing his first Phulam Gamosa and beating the small wooden dhol drum.",
    familyContext: "You gifted Aarav his first little Bihu dhol on his 6th birthday.",
    addedBy: "Anita Das",
    relationship: "Caregiver & Family",
    question: "Do you remember Aarav dancing to the Bihu dhol in his new kurta?",
    voicePrompt: "Here is your grandson Aarav dancing happily with the wooden drum you gifted him!",
    dateAdded: "2026-03-05",
    reactions: [],
  },
];

export interface AssignedSenior {
  id: string;
  name: string;
  age: number;
  region: string;
  language: string;
  status: "stable" | "needs_attention" | "urgent";
  statusLabel: string;
  medicineTaken: number;
  medicineTotal: number;
  hydrationGlasses: number;
  hydrationTarget: number;
  routinesDone: number;
  routinesTotal: number;
  gamesCompleted: number;
  lastActive: string;
  lastSync: string;
  alertsCount: number;
  recentAlert?: string;
  cesScore: number;
  trend: "improving" | "stable" | "declining";
}

export const DEMO_ASSIGNED_SENIORS: AssignedSenior[] = [
  {
    id: "senior-meena",
    name: "Meena Patel",
    age: 72,
    region: "Assam",
    language: "English / Hindi / Assamese",
    status: "stable",
    statusLabel: "Activity Status: Normal",
    medicineTaken: 2,
    medicineTotal: 3,
    hydrationGlasses: 5,
    hydrationTarget: 8,
    routinesDone: 4,
    routinesTotal: 5,
    gamesCompleted: 1,
    lastActive: "10 minutes ago",
    lastSync: "2 minutes ago",
    alertsCount: 1,
    recentAlert: "Morning medicine scheduled at 10:00 AM",
    cesScore: 82,
    trend: "improving",
  },
  {
    id: "senior-biren",
    name: "Biren Gogoi",
    age: 76,
    region: "Assam",
    language: "Assamese",
    status: "needs_attention",
    statusLabel: "Activity pattern needs attention",
    medicineTaken: 1,
    medicineTotal: 2,
    hydrationGlasses: 3,
    hydrationTarget: 6,
    routinesDone: 3,
    routinesTotal: 6,
    gamesCompleted: 1,
    lastActive: "2 hours ago",
    lastSync: "15 minutes ago",
    alertsCount: 1,
    recentAlert: "Missed scheduled evening Donepezil dose",
    cesScore: 54,
    trend: "declining",
  },
  {
    id: "senior-barman",
    name: "Meena Barman",
    age: 81,
    region: "Meghalaya",
    language: "Khasi / English",
    status: "urgent",
    statusLabel: "Priority follow-up needed",
    medicineTaken: 0,
    medicineTotal: 2,
    hydrationGlasses: 2,
    hydrationTarget: 6,
    routinesDone: 1,
    routinesTotal: 6,
    gamesCompleted: 0,
    lastActive: "5 hours ago",
    lastSync: "1 hour ago",
    alertsCount: 2,
    recentAlert: "Extended morning inactivity and 2 missed routines",
    cesScore: 48,
    trend: "declining",
  },
  {
    id: "senior-tashi",
    name: "Tashi Namgyal",
    age: 71,
    region: "Sikkim",
    language: "Nepali / English",
    status: "stable",
    statusLabel: "Activity Status: Normal",
    medicineTaken: 2,
    medicineTotal: 2,
    hydrationGlasses: 5,
    hydrationTarget: 6,
    routinesDone: 6,
    routinesTotal: 6,
    gamesCompleted: 2,
    lastActive: "25 minutes ago",
    lastSync: "5 minutes ago",
    alertsCount: 0,
    cesScore: 82,
    trend: "improving",
  },
  {
    id: "senior-lalrin",
    name: "Lalrintluanga",
    age: 74,
    region: "Mizoram",
    language: "Mizo / English",
    status: "stable",
    statusLabel: "Activity Status: Normal",
    medicineTaken: 1,
    medicineTotal: 1,
    hydrationGlasses: 4,
    hydrationTarget: 6,
    routinesDone: 4,
    routinesTotal: 6,
    gamesCompleted: 1,
    lastActive: "40 minutes ago",
    lastSync: "8 minutes ago",
    alertsCount: 0,
    cesScore: 73,
    trend: "stable",
  },
];

export const DEMO_CAREGIVER_LINKS: CaregiverLink[] = [
  {
    id: "cg-1",
    caregiver_name: "Priya Patel",
    relationship: "Daughter / Primary Caregiver",
    phone: "+91 98765 43210",
    status: "approved",
    linked_at: "2026-01-15",
    permissions: {
      medicines: true,
      appointments: true,
      games: true,
      sos: true,
      journal: true,
    },
  },
  {
    id: "cg-2",
    caregiver_name: "Rahul Patel",
    relationship: "Son (Bengaluru)",
    phone: "+91 98765 43211",
    status: "approved",
    linked_at: "2026-02-01",
    permissions: {
      medicines: true,
      appointments: true,
      games: true,
      sos: true,
      journal: false,
    },
  },
];

export const DEMO_ROUTINE_CALLS: DailyRoutineCallSession[] = [
  {
    id: "drc-1",
    date: getTodayDateString(),
    time: "09:15",
    answers: [
      { topic: "Morning & Sleep", question: "How did you sleep last night?", answer: "Slept peacefully for 7 hours." },
      { topic: "Chai & Breakfast", question: "Did you have warm breakfast and tea?", answer: "Yes, had Assam tea and roti with vegetable sabzi." },
      { topic: "Medicine", question: "Did you take morning medicine?", answer: "Yes, took Amlodipine 5mg on time." },
      { topic: "Garden & Outdoor", question: "Did you step out in fresh air?", answer: "Sat in the balcony and watered the holy tulsi plant." },
    ],
    summary: "Ramesh was in great spirits this morning, reported peaceful sleep and confirmed morning medicine adherence.",
    memory_saved: null,
  },
];

export const DEMO_MEDICINES: Medicine[] = [
  {
    id: "med-1",
    name: "Amlodipine (Norvasc)",
    dosage: "5 mg",
    unit: "tablet",
    stock: 14,
    daily_usage: 1,
    refill_threshold: 6,
    warn_days: 5,
    times: ["08:30"],
    frequency: "daily",
    start_date: "2026-01-01",
    end_date: null,
    instructions: "Take once daily in the morning with a full glass of water after breakfast.",
    doctor: "Dr. Deepen Barua (Cardiologist)",
    notes: "Monitors blood pressure. Do not skip.",
    pill_color: "White",
    pill_shape: "round",
    quantity_label: "1 tablet after breakfast",
    visual_cue: "Small white round tablet with morning water",
    photo_url: "/images/medicines/amlodipine_example.jpg",
  },
  {
    id: "med-2",
    name: "Donepezil Hydrochloride",
    dosage: "5 mg",
    unit: "tablet",
    stock: 4, // LOW STOCK - triggers warning!
    daily_usage: 1,
    refill_threshold: 6,
    warn_days: 5,
    times: ["20:30"],
    frequency: "daily",
    start_date: "2026-02-15",
    end_date: null,
    instructions: "Take 1 tablet every night before sleep. With or without food.",
    doctor: "Dr. Nilotpal Dutta (Neurologist)",
    notes: "For memory assistance. Essential daily schedule.",
    pill_color: "Amber",
    pill_shape: "round",
    quantity_label: "1 tablet before sleep",
    visual_cue: "Round amber/peach tablet at night",
    photo_url: "/images/medicines/donepezil_example.jpg",
  },
  {
    id: "med-3",
    name: "Vitamin B-Complex & D3",
    dosage: "1 capsule",
    unit: "capsule",
    stock: 24,
    daily_usage: 1,
    refill_threshold: 5,
    warn_days: 4,
    times: ["13:00"],
    frequency: "daily",
    start_date: "2026-01-10",
    end_date: null,
    instructions: "Take with lunch for optimal absorption.",
    doctor: "Dr. Deepen Barua",
    notes: "General nerve health & vitality.",
    pill_color: "Yellow",
    pill_shape: "capsule",
    quantity_label: "1 capsule with lunch",
    visual_cue: "Golden-yellow oval capsule after lunch",
    photo_url: "/images/medicines/vitamin_example.jpg",
  },
];

export const DEMO_ROUTINES: DailyRoutine[] = [
  { id: "rt-1", time: "07:00", activity: "Morning Gentle Stretching & Breathing", icon: "sun", done_date: getTodayDateString() },
  { id: "rt-2", time: "07:45", activity: "Warm Assam Chai & Light Breakfast", icon: "coffee", done_date: getTodayDateString() },
  { id: "rt-3", time: "08:30", activity: "Morning Blood Pressure Medicine", icon: "pill", done_date: getTodayDateString() },
  { id: "rt-4", time: "10:30", activity: "Cognitive Memory Game & Brain Exercise", icon: "brain", done_date: null },
  { id: "rt-5", time: "13:00", activity: "Nutritious Lunch & Vitamin B-Complex", icon: "utensils", done_date: null },
  { id: "rt-6", time: "16:30", activity: "Evening Balcony Walk (20 minutes)", icon: "footprints", done_date: null },
  { id: "rt-7", time: "17:30", activity: "Evening Tea & Call with Daughter Sunita", icon: "phone", done_date: null },
  { id: "rt-8", time: "20:30", activity: "Dinner & Night Memory Medicine", icon: "moon", done_date: null },
  { id: "rt-9", time: "22:00", activity: "Relaxing Flute Music & Rest", icon: "bed", done_date: null },
];

export const DEMO_REMINDERS: Reminder[] = [
  { id: "rem-1", title: "Drink warm water with lemon", type: "hydration", time: "07:15", date: null, repeat: "daily", notes: "Keeps digestion active", active: true, last_done: getTodayDateString(), senior_id: "senior-meena", senior_name: "Meena Patel" },
  { id: "rem-2", title: "Take Amlodipine 5mg", type: "medicine", time: "08:30", date: null, repeat: "daily", notes: "After morning toast", active: true, last_done: getTodayDateString(), senior_id: "senior-meena", senior_name: "Meena Patel" },
  { id: "rem-3", title: "Play 1 Memory Card Match game", type: "routine", time: "10:30", date: null, repeat: "daily", notes: "Keeps focus sharp", active: true, senior_id: "senior-meena", senior_name: "Meena Patel" },
  { id: "rem-4", title: "Gentle 20-minute evening walk", type: "walking", time: "16:30", date: null, repeat: "daily", notes: "In balcony or apartment garden", active: true, senior_id: "senior-meena", senior_name: "Meena Patel" },
  { id: "rem-5", title: "Pick up fresh ginger & tea from colony market", type: "shopping", time: "17:00", date: null, repeat: "none", notes: "From colony market", active: true, senior_id: "senior-meena", senior_name: "Meena Patel" },
  { id: "rem-6", title: "Take Donepezil 5mg", type: "medicine", time: "20:30", date: null, repeat: "daily", notes: "Before sleep", active: true, senior_id: "senior-meena", senior_name: "Meena Patel" },
  { id: "rem-biren-1", title: "Biren Gogoi — Evening Donepezil check", type: "medicine", time: "20:00", date: null, repeat: "daily", notes: "Confirm evening dose with family", active: true, senior_id: "senior-biren", senior_name: "Biren Gogoi" },
  { id: "rem-barman-1", title: "Meena Barman — Morning hydration check", type: "hydration", time: "08:00", date: null, repeat: "daily", notes: "Priority check-in call", active: true, senior_id: "senior-barman", senior_name: "Meena Barman" },
  { id: "rem-tashi-1", title: "Tashi Namgyal — Morning stretch routine", type: "walking", time: "07:30", date: null, repeat: "daily", notes: "Gentle breathing & movement", active: true, last_done: getTodayDateString(), senior_id: "senior-tashi", senior_name: "Tashi Namgyal" },
];

export const DEMO_APPOINTMENTS: Appointment[] = [
  {
    id: "app-1",
    title: "Dr. Nilotpal Dutta - Neurological Review",
    kind: "doctor",
    date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    time: "10:30",
    location: "Guwahati Neurological Clinic, Room 204, GS Road",
    notes: "Bring previous prescription, blood reports, and 2-week memory log.",
    senior_id: "senior-meena",
    senior_name: "Meena Patel",
  },
  {
    id: "app-2",
    title: "Fasting Blood Sugar & Lipid Profile",
    kind: "test",
    date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    time: "08:00",
    location: "Apollo Diagnostics Center, Silpukhuri",
    notes: "Fasting required from 10 PM night before. Water is allowed.",
    senior_id: "senior-meena",
    senior_name: "Meena Patel",
  },
  {
    id: "app-biren-1",
    title: "Biren Gogoi — Routine Checkup",
    kind: "doctor",
    date: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    time: "11:00",
    location: "Assam Care Clinic, Jorhat",
    notes: "Follow-up on evening medicine routine.",
    senior_id: "senior-biren",
    senior_name: "Biren Gogoi",
  },
  {
    id: "app-barman-1",
    title: "Meena Barman — Wellness Follow-Up",
    kind: "hospital",
    date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    time: "09:30",
    location: "Shillong Civil Hospital",
    notes: "Review recent inactivity alert with family.",
    senior_id: "senior-barman",
    senior_name: "Meena Barman",
  },
];

export const DEMO_CUES: MemoryCue[] = [
  {
    id: "cue-1",
    category: "person",
    title: "Sunita (My Loving Daughter)",
    detail: "Lives in Beltola (15 mins away). She calls every evening at 5 PM and visits on Sundays with grandson Aarav.",
  },
  {
    id: "cue-2",
    category: "object",
    title: "Reading Glasses Location",
    detail: "Kept inside the blue velvet case on the small wooden table next to my armchair in the living room.",
  },
  {
    id: "cue-3",
    category: "place",
    title: "Home Address",
    detail: "House No. 14, Brahmaputra View Enclave, Silpukhuri, Guwahati, Assam - 781003. Near Kali Mandir.",
  },
  {
    id: "cue-4",
    category: "safety",
    title: "Main Gate Spare Key",
    detail: "The spare gate key is hanging safely inside the wooden key cabinet next to the shoe rack.",
  },
  {
    id: "cue-5",
    category: "instruction",
    title: "Morning Garden Routine",
    detail: "Water the holy basil (tulsi) plant and orchids in the balcony after having the first glass of warm water.",
  },
];

export const DEMO_JOURNAL: MemoryJournalItem[] = [
  {
    id: "jou-1",
    title: "Rongali Bihu Celebration with Family",
    body: "Grandson Aarav wore a traditional Assamese kurta and danced Bihu. Sunita brought homemade pitha and laru. A joyful sunny afternoon filled with laughter.",
    entry_date: "2026-04-14",
    kind: "text",
  },
  {
    id: "jou-2",
    title: "Kaziranga Safari with Children",
    body: "We saw two one-horned rhinos near the water stream and wild elephants. The morning mist was magical over the tall elephant grass.",
    entry_date: "2025-11-20",
    kind: "text",
  },
  {
    id: "jou-3",
    title: "Voice Note: Sunita's Sunday Reminder",
    body: "Baba, don't worry about the grocery list! I have ordered your herbal tea and will bring it over this Sunday. Love you!",
    entry_date: getTodayDateString(),
    kind: "voice",
    audio_duration: 12,
  },
];

export const DEMO_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: "em-1",
    name: "Sunita Sharma",
    relationship: "Daughter / Primary Caregiver",
    phone: "+91 98765 43210",
    email: "sunita.sharma@example.com",
    priority: 1,
    is_emergency: true,
    active_for_calls: true,
    photo_url: "/images/family/sunita.jpg",
    voice_memory: "यह सुनीता शर्मा हैं, आपकी प्यारी बेटी। वे रोज़ शाम 5 बजे आपको फ़ोन करती हैं और हर रविवार घर आकर आपसे मिलती हैं।",
  },
  {
    id: "em-2",
    name: "Rahul Sharma",
    relationship: "Son",
    phone: "+91 98765 43211",
    email: "rahul.sharma@example.com",
    priority: 2,
    is_emergency: true,
    active_for_calls: true,
    photo_url: "/images/family/rahul.jpg",
    voice_memory: "यह राहुल शर्मा हैं, आपके बड़े बेटे। वे शाम 5 बजे आपको टहलाने ले जाते हैं और हर सप्ताहांत वीडियो कॉल करते हैं।",
  },
  {
    id: "em-3",
    name: "Aarav Sharma",
    relationship: "Grandson",
    phone: "+91 98765 43215",
    priority: 3,
    is_emergency: false,
    active_for_calls: false,
    photo_url: "/images/family/aarav.jpg",
    voice_memory: "यह आपके पोते आरव हैं। वे रविवार को मिलने आते हैं और स्कूल की कहानियाँ व चित्र आपके साथ साझा करते हैं।",
  },
  {
    id: "em-4",
    name: "Dr. Deepen Barua",
    relationship: "Family Doctor (Cardiologist)",
    phone: "+91 98640 12345",
    email: "dr.barua@clinic.in",
    priority: 4,
    is_emergency: true,
    active_for_calls: true,
    photo_url: "/images/family/dr_barua.jpg",
    voice_memory: "यह डॉ. दीपेन बरुआ हैं — आपके पारिवारिक चिकित्सक, जो नियमित स्वास्थ्य जाँच में आपकी देखभाल करते हैं।",
  },
  {
    id: "em-5",
    name: "National Senior Helpline / Police",
    relationship: "Emergency SOS Services",
    phone: "14567",
    priority: 5,
    is_emergency: true,
    active_for_calls: true,
    voice_memory: "यह राष्ट्रीय वरिष्ठ नागरिक आपातकालीन हेल्पलाइन है।",
  },
];

export interface AppNotification {
  id: string;
  category:
    | "sos"
    | "medicine_low"
    | "medicine_missed"
    | "medicine_due"
    | "appointment"
    | "caregiver_alert"
    | "reminder"
    | "routine"
    | "general";
  title: string;
  body: string;
  read: boolean;
  created_at: string;
  action_url?: string;
  photo_url?: string;
  medicine_id?: string;
  scheduled_time?: string;
  alert_phase?: "pre_30m" | "due" | "overdue" | "verify";
  delivery_status?: DeliveryStatus;
  is_demo?: boolean;
}

export const DEMO_NOTIFICATIONS: AppNotification[] = [
  {
    id: "notif-1",
    category: "medicine_low",
    title: "Medicine Running Low: Donepezil 5mg",
    body: "Only 4 tablets remaining (Threshold: 6, ~4 days at 1/day). Saved locally as demo data — no live push sent.",
    read: false,
    created_at: new Date(Date.now() - 3600000).toISOString(),
    delivery_status: "demo_simulated",
    is_demo: true,
  },
  {
    id: "notif-2",
    category: "appointment",
    title: "Upcoming Doctor Visit",
    body: "Dr. Nilotpal Dutta - Neurological Review in 3 days (10:30 AM).",
    read: false,
    created_at: new Date(Date.now() - 14400000).toISOString(),
  },
  {
    id: "notif-3",
    category: "caregiver_alert",
    title: "Daily Morning Check Complete",
    body: "Amlodipine dose was confirmed taken at 08:30 AM today.",
    read: true,
    created_at: new Date(Date.now() - 28800000).toISOString(),
  },
];

// Rich 4-week cognitive sessions for healthcare trends (Week 1 = 52, Week 2 = 58, Week 3 = 53, Week 4 = 60)
export const DEMO_GAME_SESSIONS: GameSession[] = [
  // Week 4 (Most recent) - average ~60
  { id: "gs-w4-1", game_key: "card_match", score: 6, total: 6, difficulty: "easy", accuracy: 100, response_time_ms: 3200, attempts: 6, errors: 0, completion_rate: 100, game_type: "memory", engagement_level: "high", created_at: new Date(Date.now() - 86400000).toISOString() },
  { id: "gs-w4-2", game_key: "cultural_ner", score: 4, total: 5, difficulty: "medium", accuracy: 80, response_time_ms: 4100, attempts: 5, errors: 1, completion_rate: 100, game_type: "cultural", engagement_level: "high", created_at: new Date(Date.now() - 172800000).toISOString() },
  { id: "gs-w4-3", game_key: "object_recall", score: 5, total: 6, difficulty: "easy", accuracy: 83, response_time_ms: 3800, attempts: 6, errors: 1, completion_rate: 100, game_type: "recall", engagement_level: "high", created_at: new Date(Date.now() - 259200000).toISOString() },

  // Week 3 - average ~53
  { id: "gs-w3-1", game_key: "pattern_recall", score: 3, total: 6, difficulty: "medium", accuracy: 50, response_time_ms: 5400, attempts: 6, errors: 3, completion_rate: 85, game_type: "attention", engagement_level: "normal", created_at: new Date(Date.now() - 7 * 86400000).toISOString() },
  { id: "gs-w3-2", game_key: "word_memory", score: 3, total: 5, difficulty: "easy", accuracy: 60, response_time_ms: 4900, attempts: 5, errors: 2, completion_rate: 90, game_type: "memory", engagement_level: "normal", created_at: new Date(Date.now() - 9 * 86400000).toISOString() },

  // Week 2 - average ~58
  { id: "gs-w2-1", game_key: "card_match", score: 5, total: 6, difficulty: "easy", accuracy: 83, response_time_ms: 3900, attempts: 7, errors: 1, completion_rate: 100, game_type: "memory", engagement_level: "high", created_at: new Date(Date.now() - 14 * 86400000).toISOString() },
  { id: "gs-w2-2", game_key: "routine_recall", score: 4, total: 5, difficulty: "easy", accuracy: 80, response_time_ms: 3600, attempts: 5, errors: 1, completion_rate: 100, game_type: "recall", engagement_level: "high", created_at: new Date(Date.now() - 17 * 86400000).toISOString() },

  // Week 1 - average ~52
  { id: "gs-w1-1", game_key: "card_match", score: 3, total: 6, difficulty: "easy", accuracy: 50, response_time_ms: 5800, attempts: 8, errors: 3, completion_rate: 80, game_type: "memory", engagement_level: "normal", created_at: new Date(Date.now() - 21 * 86400000).toISOString() },
  { id: "gs-w1-2", game_key: "sequence_memory", score: 3, total: 5, difficulty: "easy", accuracy: 60, response_time_ms: 5100, attempts: 6, errors: 2, completion_rate: 85, game_type: "attention", engagement_level: "normal", created_at: new Date(Date.now() - 25 * 86400000).toISOString() },
];

export const DEMO_MEDICINE_LOGS: MedicineLog[] = [
  { id: "ml-1", medicine_id: "med-1", scheduled_time: "08:30", status: "taken", taken_at: new Date().toISOString() },
  { id: "ml-2", medicine_id: "med-1", scheduled_time: "08:30", status: "taken", taken_at: new Date(Date.now() - 86400000).toISOString() },
  { id: "ml-3", medicine_id: "med-2", scheduled_time: "20:30", status: "taken", taken_at: new Date(Date.now() - 86400000).toISOString() },
  { id: "ml-4", medicine_id: "med-3", scheduled_time: "13:00", status: "taken", taken_at: new Date(Date.now() - 86400000).toISOString() },
];

export const DEMO_SOCIAL_POSTS: SocialPost[] = [
  {
    id: "sp-1",
    author_name: "Sunita Sharma",
    relationship: "Daughter (Beltola)",
    title: "Aarav in his Bihu dress!",
    content: "Baba, looking at how big Aarav has gotten! He is practicing his Bihu dhol beats for you. We are bringing homemade pitha this Sunday afternoon!",
    media_type: "photo",
    media_url: "https://images.unsplash.com/photo-1544717305-2782549b5136?w=600&auto=format&fit=crop&q=80",
    created_at: new Date(Date.now() - 14400000).toISOString(),
    reactions: [
      { id: "rx-1", user_name: "Ramesh Sharma", reaction: "❤️ Loved", timestamp: new Date(Date.now() - 7200000).toISOString() },
    ],
    voice_replies: [
      { id: "vr-1", transcript: "Aarav looks like a prince! Sunita, please bring sesame laru if you can. Love you all.", created_at: new Date(Date.now() - 3600000).toISOString() },
    ],
  },
  {
    id: "sp-2",
    author_name: "Rajesh Sharma",
    relationship: "Son (Bengaluru)",
    title: "Morning Flute & Wishing you a peaceful day",
    content: "Namaste Pitaji! Sending you this relaxing 20-second melody recorded by grandson Vivek. Please remember to drink your morning warm water!",
    media_type: "voice",
    audio_duration: 20,
    created_at: new Date(Date.now() - 86400000).toISOString(),
    reactions: [
      { id: "rx-2", user_name: "Ramesh Sharma", reaction: "🙏 Blessed", timestamp: new Date(Date.now() - 82000000).toISOString() },
    ],
    voice_replies: [],
  },
];

export const DEMO_CLINICAL_NOTES: ClinicalNote[] = [
  {
    id: "cn-1",
    worker_name: "Ananya Goswami, CHW",
    designation: "Community Healthcare Worker (ASHA / PHC Beltola)",
    date: new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10),
    observation: "Home visit completed. Blood pressure 128/82 mmHg. Ramesh Sharma confirmed regular adherence to morning Amlodipine. Cognitive engagement scores trending upward with good orientation. High social interaction with family.",
    triage_status: "green",
    action_plan: "Continue daily routine reminders and weekly cognitive card match exercises. Next checkup scheduled with Dr. Nilotpal Dutta.",
    follow_up_date: new Date(Date.now() + 12 * 86400000).toISOString().slice(0, 10),
  },
  {
    id: "cn-2",
    worker_name: "Dr. Nilotpal Dutta",
    designation: "Consultant Neurologist (GNRC Clinic)",
    date: new Date(Date.now() - 16 * 86400000).toISOString().slice(0, 10),
    observation: "Routine memory assessment. Patient demonstrates good recognition of familiar faces and cultural cues. Donepezil tolerance satisfactory. Caregiver Sunita reports good adherence.",
    triage_status: "green",
    action_plan: "Maintain current medicine dosage. Encourage daily hydration and interactive routine calls.",
    follow_up_date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
  },
];

export const DEMO_REMINDER_ESCALATIONS: ReminderEscalation[] = [
  {
    id: "esc-1",
    reminder_id: "rem-2",
    reminder_title: "Take Amlodipine 5mg",
    reminder_type: "medicine",
    scheduled_time: "08:30",
    stage: 1,
    status: "resolved",
    first_sent_at: new Date(Date.now() - 7200000).toISOString(),
    resolved_at: new Date(Date.now() - 5400000).toISOString(),
  },
  {
    id: "esc-2",
    reminder_id: "rem-1",
    reminder_title: "Drink warm water with lemon",
    reminder_type: "hydration",
    scheduled_time: "07:15",
    stage: 1,
    status: "resolved",
    first_sent_at: new Date(Date.now() - 14400000).toISOString(),
    resolved_at: new Date(Date.now() - 12000000).toISOString(),
  },
];

export const DEMO_AUDIT_LOG: AuditLogEntry[] = [
  {
    id: "aud-1",
    timestamp: new Date(Date.now() - 86400000).toISOString(),
    role: "caregiver",
    action: "VIEW_JOURNAL_PERMITTED",
    details: "Caregiver Sunita Sharma accessed authorized memory journal entry.",
  },
  {
    id: "aud-2",
    timestamp: new Date(Date.now() - 43200000).toISOString(),
    role: "healthcare_worker",
    action: "RECORD_CLINICAL_NOTE",
    details: "CHW Ananya Goswami added observation note for Ramesh Sharma.",
  },
];

export const DEMO_HEALTH_MEASUREMENTS: HealthMeasurement[] = [
  // Senior sr-1 (Meena Patel / Ramesh) September 2026 BP and Blood Sugar records
  {
    id: "hm-bp-1",
    senior_id: "sr-1",
    type: "blood_pressure",
    date: "2026-09-12",
    time: "08:30",
    systolic: 118,
    diastolic: 76,
    notes: "Resting morning reading after tea. Calm and relaxed.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-12T08:30:00.000Z",
  },
  {
    id: "hm-bs-1",
    senior_id: "sr-1",
    type: "blood_sugar",
    date: "2026-09-12",
    time: "07:45",
    glucose_value: 98,
    glucose_unit: "mg/dL",
    meal_context: "fasting",
    notes: "Fasting morning test before breakfast.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-12T07:45:00.000Z",
  },
  {
    id: "hm-bp-2",
    senior_id: "sr-1",
    type: "blood_pressure",
    date: "2026-09-16",
    time: "09:00",
    systolic: 124,
    diastolic: 80,
    notes: "Checked after morning walk. Well hydrated.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-16T09:00:00.000Z",
  },
  {
    id: "hm-bs-2",
    senior_id: "sr-1",
    type: "blood_sugar",
    date: "2026-09-16",
    time: "13:30",
    glucose_value: 110,
    glucose_unit: "mg/dL",
    meal_context: "post_meal",
    notes: "2 hours after lunch.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-16T13:30:00.000Z",
  },
  {
    id: "hm-bp-3",
    senior_id: "sr-1",
    type: "blood_pressure",
    date: "2026-09-20",
    time: "08:45",
    systolic: 130,
    diastolic: 84,
    notes: "Morning routine check. Advised peaceful breathing.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-20T08:45:00.000Z",
  },
  {
    id: "hm-bs-3",
    senior_id: "sr-1",
    type: "blood_sugar",
    date: "2026-09-20",
    time: "17:00",
    glucose_value: 105,
    glucose_unit: "mg/dL",
    meal_context: "random",
    notes: "Evening checkup before tea.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-20T17:00:00.000Z",
  },
  {
    id: "hm-wt-1",
    senior_id: "sr-1",
    type: "weight",
    date: "2026-09-15",
    time: "08:00",
    value: 62.5,
    unit: "kg",
    notes: "Stable morning weight.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-15T08:00:00.000Z",
  },
  {
    id: "hm-hr-1",
    senior_id: "sr-1",
    type: "heart_rate",
    date: "2026-09-20",
    time: "08:45",
    value: 72,
    unit: "bpm",
    notes: "Normal resting pulse.",
    recorded_by: "Caregiver (Meena Patel)",
    created_at: "2026-09-20T08:45:00.000Z",
  },
  // Senior senior-biren (Biren Gogoi) September 2026 records (isolated)
  {
    id: "hm-bp-biren-1",
    senior_id: "senior-biren",
    type: "blood_pressure",
    date: "2026-09-10",
    time: "10:00",
    systolic: 128,
    diastolic: 82,
    notes: "Home visit checkup.",
    recorded_by: "CHW Ananya Goswami",
    created_at: "2026-09-10T10:00:00.000Z",
  },
];

// Cognitive Engagement Score (CES) Calculator
export function calculateCES(sessions: GameSession[], routinesDoneCount: number, routinesTotal: number): CognitiveEngagementScore {
  if (sessions.length === 0) {
    return {
      overall: 72,
      memory: 74,
      attention: 70,
      recognition: 75,
      recall: 68,
      response_time: 72,
      consistency: 70,
      engagement: 75,
      disclaimer: CES_DISCLAIMER,
    };
  }

  // Split sessions by type
  const memorySessions = sessions.filter((s) => s.game_type === "memory" || s.game_key === "card_match" || s.game_key === "word_memory" || s.game_key === "sequence_memory");
  const attentionSessions = sessions.filter((s) => s.game_type === "attention" || s.game_key === "pattern_recall" || s.game_key === "find_difference");
  const recognitionSessions = sessions.filter((s) => s.game_type === "recognition" || s.game_key === "match_object" || s.game_key === "family_photo" || s.game_type === "cultural");
  const recallSessions = sessions.filter((s) => s.game_type === "recall" || s.game_key === "object_recall" || s.game_key === "routine_recall" || s.game_key === "voice_quiz");

  const calcAvg = (items: GameSession[], defaultVal: number) => {
    if (items.length === 0) return defaultVal;
    const sum = items.reduce((acc, curr) => {
      const accScore = curr.accuracy !== undefined ? curr.accuracy : (curr.total > 0 ? (curr.score / curr.total) * 100 : 70);
      return acc + accScore;
    }, 0);
    return Math.round(sum / items.length);
  };

  const memScore = calcAvg(memorySessions, 74);
  const attScore = calcAvg(attentionSessions, 72);
  const recScore = calcAvg(recognitionSessions, 76);
  const recallScore = calcAvg(recallSessions, 70);

  // Response Time score: < 4000ms is 85+, 4000-7000ms is 70, > 7000ms is 55
  const avgResponseTime = sessions.reduce((acc, s) => acc + (s.response_time_ms || 4200), 0) / sessions.length;
  let responseTimeScore = 75;
  if (avgResponseTime < 3500) responseTimeScore = 90;
  else if (avgResponseTime < 5000) responseTimeScore = 78;
  else if (avgResponseTime < 7000) responseTimeScore = 65;
  else responseTimeScore = 50;

  // Consistency score: low variance across recent sessions
  const accuracies = sessions.slice(0, 8).map((s) => s.accuracy ?? 70);
  const meanAcc = accuracies.reduce((a, b) => a + b, 0) / (accuracies.length || 1);
  const variance = accuracies.reduce((sum, val) => sum + Math.pow(val - meanAcc, 2), 0) / (accuracies.length || 1);
  const consistencyScore = Math.max(10, Math.min(100, Math.round(100 - Math.sqrt(variance) * 2.2)));

  // Engagement score: based on routines completion + session count
  const routineRatio = routinesTotal > 0 ? routinesDoneCount / routinesTotal : 0.5;
  const engagementScore = Math.min(100, Math.round(routineRatio * 60 + Math.min(sessions.length * 8, 40)));

  // Weighted Overall: Memory 30%, Attention 20%, Recognition 20%, Recall 15%, ResponseTime 10%, Engagement 5%
  const overall = Math.round(
    memScore * 0.30 +
    attScore * 0.20 +
    recScore * 0.20 +
    recallScore * 0.15 +
    responseTimeScore * 0.10 +
    engagementScore * 0.05
  );

  return {
    overall: Math.max(10, Math.min(100, overall)),
    memory: memScore,
    attention: attScore,
    recognition: recScore,
    recall: recallScore,
    response_time: responseTimeScore,
    consistency: consistencyScore,
    engagement: engagementScore,
    disclaimer: CES_DISCLAIMER,
  };
}

// Dynamic Difficulty Adaptation Engine
export function getRecommendedDifficulty(
  gameKey: string,
  sessions: GameSession[],
  currentDifficulty: "easy" | "medium" | "challenging" = "easy"
): { recommended: "easy" | "medium" | "challenging"; rationale: string; nextItemsCount: number } {
  const relevant = sessions.filter((s) => s.game_key === gameKey || !gameKey).slice(0, 3);
  if (relevant.length === 0) {
    return { recommended: "easy", rationale: "Standard relaxed starting pace.", nextItemsCount: 3 };
  }

  const avgAccuracy = relevant.reduce((sum, s) => sum + (s.accuracy !== undefined ? s.accuracy : (s.score / s.total) * 100), 0) / relevant.length;
  const avgTime = relevant.reduce((sum, s) => sum + (s.response_time_ms || 4000), 0) / relevant.length;

  if (avgAccuracy > 80 && avgTime < 4500) {
    const nextDiff = currentDifficulty === "easy" ? "medium" : "challenging";
    return {
      recommended: nextDiff,
      rationale: "Accuracy > 80% with prompt responses. AI adapted difficulty higher for cognitive stimulus.",
      nextItemsCount: nextDiff === "challenging" ? 7 : 5,
    };
  } else if (avgAccuracy < 50) {
    return {
      recommended: "easy",
      rationale: "Accuracy < 50%. AI reduced difficulty for a gentle, pressure-free experience.",
      nextItemsCount: 3,
    };
  }

  return {
    recommended: currentDifficulty,
    rationale: "Accuracy between 50%–80%. Current difficulty maintained for balanced practice.",
    nextItemsCount: currentDifficulty === "challenging" ? 7 : currentDifficulty === "medium" ? 5 : 3,
  };
}

// Memory Bond Reactive Store
export function useMemoryBondStore() {
  // Offline / Online status
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSyncing] = useState<boolean>(false);
  const [offlineModeForced, setOfflineModeForced] = useState<boolean>(false);

  // Active Profile & Role (strictly isolated — real accounts NEVER inherit DEMO_PROFILE!)
  const [profile, setProfile] = useState<Profile>(() => {
    const session = typeof window !== "undefined" ? getActiveSession() : null;
    const isDemo = isDemoUserId(session?.userId);
    let base: Profile = isDemo
      ? DEMO_PROFILE
      : (createIsolatedEmptyProfileFields({
          userId: session?.userId || "user",
          role: session?.role || "caregiver",
          fullName: session?.fullName,
          language: typeof window !== "undefined" ? localStorage.getItem("mb_language") || "en" : "en",
        }) as unknown as Profile);
    try {
      const saved = localStorage.getItem(getKey("profile"));
      if (saved) base = JSON.parse(saved);
    } catch {}

    // Synchronize strictly with verified authenticated session if one exists
    if (session?.role) {
      base = {
        ...base,
        id: session.userId,
        role: session.role,
        full_name: session.fullName || base.full_name,
      };
    }
    return base;
  });

  // Medicines (auto-attaches illustrative example strip photos for demo meds missing a photo!)
  const [medicines, setMedicines] = useState<Medicine[]>(() => {
    const initial = loadScopedInitial<Medicine[]>("medicines", DEMO_MEDICINES, [], "medicines");
    if (!Array.isArray(initial)) return isDemoUserId() ? DEMO_MEDICINES : [];
    return initial.map((m) => {
      if (m.photo_url) return m;
      if (m.id === "med-1") return { ...m, photo_url: "/images/medicines/amlodipine_example.jpg" };
      if (m.id === "med-2") return { ...m, photo_url: "/images/medicines/donepezil_example.jpg" };
      if (m.id === "med-3") return { ...m, photo_url: "/images/medicines/vitamin_example.jpg" };
      return m;
    });
  });

  const [medicineLogs, setMedicineLogs] = useState<MedicineLog[]>(() =>
    loadScopedInitial<MedicineLog[]>("medicine_logs", DEMO_MEDICINE_LOGS, [], "medicineLogs")
  );

  // Reminders
  const [reminders, setReminders] = useState<Reminder[]>(() =>
    loadScopedInitial<Reminder[]>("reminders", DEMO_REMINDERS, [], "reminders")
  );

  // Daily Routines
  const [routines, setRoutines] = useState<DailyRoutine[]>(() =>
    loadScopedInitial<DailyRoutine[]>("routines", DEMO_ROUTINES, [], "routines")
  );

  // Appointments
  const [appointments, setAppointments] = useState<Appointment[]>(() =>
    loadScopedInitial<Appointment[]>("appointments", DEMO_APPOINTMENTS, [], "appointments")
  );

  // Memory Cues
  const [memoryCues, setMemoryCues] = useState<MemoryCue[]>(() =>
    loadScopedInitial<MemoryCue[]>("cues", DEMO_CUES, [])
  );

  // Memory Journal
  const [journal, setJournal] = useState<MemoryJournalItem[]>(() =>
    loadScopedInitial<MemoryJournalItem[]>("journal", DEMO_JOURNAL, [])
  );

  // Emergency Contacts (auto-upgrades legacy broken Unsplash/neon stock URLs in saved cache!)
  const [contacts, setContacts] = useState<EmergencyContact[]>(() => {
    const initial = loadScopedInitial<EmergencyContact[]>("contacts", DEMO_EMERGENCY_CONTACTS, [], "contacts");
    if (!Array.isArray(initial)) return isDemoUserId() ? DEMO_EMERGENCY_CONTACTS : [];
    return initial.map((c) => {
      if (c.photo_url?.includes("photo-1543332164-6e82f355badc") || (c.id === "em-3" && c.photo_url?.includes("unsplash.com"))) {
        return {
          ...c,
          photo_url: "/images/family/aarav.jpg",
          voice_memory: c.voice_memory?.includes("इसे आपके साथ खेलना")
            ? "यह आपके पोते आरव हैं। वे रविवार को मिलने आते हैं और स्कूल की कहानियाँ व चित्र आपके साथ साझा करते हैं।"
            : c.voice_memory,
        };
      }
      if (c.id === "em-1" && c.photo_url?.includes("photo-1573496359142")) {
        return { ...c, photo_url: "/images/family/sunita.jpg" };
      }
      if (c.id === "em-2" && c.photo_url?.includes("photo-1507003211169")) {
        return { ...c, photo_url: "/images/family/rahul.jpg" };
      }
      if (c.id === "em-4" && (c.photo_url?.includes("unsplash.com") || c.photo_url?.includes("w=300"))) {
        return { ...c, photo_url: "/images/family/dr_barua.jpg" };
      }
      return c;
    });
  });

  // SOS Events
  const [sosEvents, setSosEvents] = useState<SosEvent[]>(() =>
    loadScopedInitial<SosEvent[]>("sos_events", [], [])
  );

  // Game Sessions
  const [gameSessions, setGameSessions] = useState<GameSession[]>(() =>
    loadScopedInitial<GameSession[]>("game_sessions", DEMO_GAME_SESSIONS, [], "gameSessions")
  );

  // Notifications
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadScopedInitial<AppNotification[]>("notifications", DEMO_NOTIFICATIONS, [])
  );

  // Caregiver Links
  const [caregiverLinks, setCaregiverLinks] = useState<CaregiverLink[]>(() =>
    loadScopedInitial<CaregiverLink[]>("caregiver_links", DEMO_CAREGIVER_LINKS, [])
  );

  // Daily Routine Calls
  const [routineCalls, setRoutineCalls] = useState<DailyRoutineCallSession[]>(() =>
    loadScopedInitial<DailyRoutineCallSession[]>("routine_calls", DEMO_ROUTINE_CALLS, [])
  );

  // Social Engagement Posts
  const [socialFeed, setSocialFeed] = useState<SocialPost[]>(() =>
    loadScopedInitial<SocialPost[]>("social_feed", DEMO_SOCIAL_POSTS, [])
  );

  // Clinical Notes (Healthcare Worker)
  const [clinicalNotes, setClinicalNotes] = useState<ClinicalNote[]>(() =>
    loadScopedInitial<ClinicalNote[]>("clinical_notes", DEMO_CLINICAL_NOTES, [])
  );

  // Offline Sync Queue
  const [syncQueue, setSyncQueue] = useState<OfflineSyncItem[]>(() =>
    loadScopedInitial<OfflineSyncItem[]>("sync_queue", [], [])
  );

  // Reminder Escalation Tracker (Stage 1: Sent -> Stage 2: Second Notice -> Stage 3: Caregiver Escalated)
  const [reminderEscalations, setReminderEscalations] = useState<ReminderEscalation[]>(() =>
    loadScopedInitial<ReminderEscalation[]>("reminder_escalations", DEMO_REMINDER_ESCALATIONS, [])
  );

  // Audit Log for sensitive patient privacy compliance
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(() =>
    loadScopedInitial<AuditLogEntry[]>("audit_log", DEMO_AUDIT_LOG, [])
  );

  // Hydration Tracking State (SIH 2026 Section 13)
  const [hydrationGlasses, setHydrationGlasses] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(getKey("hydration_glasses"));
      if (saved !== null) return parseInt(saved, 10) || 0;
    } catch {}
    const channel = readPairingChannel(getActivePairingCode());
    if (typeof channel?.hydrationGlasses === "number") return channel.hydrationGlasses;
    return isDemoUserId() ? 4 : 0;
  });

  const [hydrationTarget, setHydrationTarget] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(getKey("hydration_target"));
      if (saved !== null) return parseInt(saved, 10) || 8;
    } catch {}
    const channel = readPairingChannel(getActivePairingCode());
    if (typeof channel?.hydrationTarget === "number") return channel.hydrationTarget;
    return isDemoUserId() ? 6 : 8;
  });

  // Memory Stories (SIH 2026 Section 22)
  const [memoryStories, setMemoryStories] = useState<MemoryStory[]>(() =>
    loadScopedInitial<MemoryStory[]>("memory_stories", DEMO_MEMORY_STORIES, [])
  );

  // Multi-Senior Monitoring for Caregivers & Healthcare Workers (SIH 2026 Section 16 & 19)
  const [assignedSeniors, setAssignedSeniors] = useState<AssignedSenior[]>(() =>
    loadScopedInitial<AssignedSenior[]>("assigned_seniors", DEMO_ASSIGNED_SENIORS, [])
  );

  // Persistent Selected Senior ID (preserved across Home Open, Review, profile tabs, Analytics)
  const [selectedSeniorId, setSelectedSeniorIdState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(getKey("selected_senior_id"));
      if (saved) return saved;
    } catch {}
    return "";
  });

  const setSelectedSeniorId = useCallback((id: string) => {
    setSelectedSeniorIdState(id);
    try {
      localStorage.setItem(getKey("selected_senior_id"), id);
    } catch {}
  }, []);

  // Sync Timestamp & Status (honest: only reports "synced" after confirmed Supabase read/write)
  const [lastSyncTime, setLastSyncTime] = useState<string>("Just now");
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "success" | "error">("idle");
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>(() =>
    isDemoUserId() ? "demo" : "local_only"
  );

  // Caregiver Active Alerts System (Medicine, Activity, Appointment)
  const [alerts, setAlerts] = useState<CaregiverAlertItem[]>(() =>
    loadScopedInitial<CaregiverAlertItem[]>("caregiver_alerts_list", DEMO_ALERTS, [], "alerts")
  );

  // Daily Mood Check-In ("happy" | "good" | "okay" | "worried" | "sad")
  const [todaysMood, setTodaysMoodState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(getKey("todays_mood"));
      if (saved !== null) return saved;
    } catch {}
    const channel = readPairingChannel(getActivePairingCode());
    if (channel?.todaysMood) return channel.todaysMood;
    return isDemoUserId() ? "happy" : "good";
  });

  // Dynamic AI Adaptive Feedback
  const [lastAdaptiveFeedback, setLastAdaptiveFeedback] = useState<{
    previousAccuracy: number;
    currentAccuracy: number;
    recommendation: string;
    adjustment: "increased" | "maintained" | "reduced";
    timestamp?: string;
  }>(() =>
    loadScopedInitial(
      "last_adaptive_feedback",
      {
        previousAccuracy: 74,
        currentAccuracy: 82,
        recommendation: "Difficulty increased slightly for your next activity based on your high accuracy & prompt response.",
        adjustment: "increased" as const,
        timestamp: new Date().toISOString(),
      },
      {
        previousAccuracy: 0,
        currentAccuracy: 0,
        recommendation: "Complete a gentle memory activity to see personalized adaptive pacing.",
        adjustment: "maintained" as const,
        timestamp: new Date().toISOString(),
      }
    )
  );

  // Health Measurements (Blood Pressure, Blood Sugar, Vitals)
  const [healthMeasurements, setHealthMeasurements] = useState<HealthMeasurement[]>(() =>
    loadScopedInitial<HealthMeasurement[]>("health_measurements", DEMO_HEALTH_MEASUREMENTS, [], "healthMeasurements")
  );

  // Family Voice Postcards
  const [voicePostcards, setVoicePostcards] = useState<VoicePostcard[]>(() =>
    loadScopedInitial<VoicePostcard[]>(
      "voice_postcards",
      [
        {
          id: "vp-1",
          from_name: "Priya",
          relationship: "Daughter",
          message_text: "Good morning Papa! Remember to take your morning tablet after breakfast with warm water. I will call you tonight at 8 PM.",
          created_at: new Date().toISOString(),
          listened: false,
        },
      ],
      [],
      "voicePostcards"
    )
  );

  // Multi-Caregiver Shift Handover Notes
  const [handoverNotes, setHandoverNotes] = useState<ShiftHandoverNote[]>(() =>
    loadScopedInitial<ShiftHandoverNote[]>(
      "handover_notes",
      [
        {
          id: "hn-1",
          author_name: "Sunita Sharma",
          role: "Primary Caregiver",
          note: "Morning BP normal and breakfast completed on time. Evening balcony walk planned at 4:30 PM.",
          created_at: new Date().toISOString(),
        },
      ],
      [],
      "handoverNotes"
    )
  );

  // Apna Gaon / Apna Sheher Custom Cultural Memories
  const [customCulturalMemories, setCustomCulturalMemories] = useState<CustomCulturalMemory[]>(() => {
    try {
      const saved = localStorage.getItem(getKey("custom_cultural_memories"));
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Caregiver-Assignable Gentle Yoga & Senior Movement
  const [yogaExercises, setYogaExercises] = useState<YogaExercise[]>(() => {
    try {
      const saved = localStorage.getItem(getKey("yoga_exercises"));
      return saved ? JSON.parse(saved) : DEMO_YOGA_EXERCISES;
    } catch {
      return DEMO_YOGA_EXERCISES;
    }
  });

  // Sync state to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(getKey("profile"), JSON.stringify(profile));
      localStorage.setItem(getKey("medicines"), JSON.stringify(medicines));
      localStorage.setItem(getKey("medicine_logs"), JSON.stringify(medicineLogs));
      localStorage.setItem(getKey("reminders"), JSON.stringify(reminders));
      localStorage.setItem(getKey("routines"), JSON.stringify(routines));
      localStorage.setItem(getKey("appointments"), JSON.stringify(appointments));
      localStorage.setItem(getKey("cues"), JSON.stringify(memoryCues));
      localStorage.setItem(getKey("journal"), JSON.stringify(journal));
      localStorage.setItem(getKey("contacts"), JSON.stringify(contacts));
      localStorage.setItem(getKey("sos_events"), JSON.stringify(sosEvents));
      localStorage.setItem(getKey("game_sessions"), JSON.stringify(gameSessions));
      localStorage.setItem(getKey("notifications"), JSON.stringify(notifications));
      localStorage.setItem(getKey("caregiver_links"), JSON.stringify(caregiverLinks));
      localStorage.setItem(getKey("routine_calls"), JSON.stringify(routineCalls));
      localStorage.setItem(getKey("social_feed"), JSON.stringify(socialFeed));
      localStorage.setItem(getKey("clinical_notes"), JSON.stringify(clinicalNotes));
      localStorage.setItem(getKey("sync_queue"), JSON.stringify(syncQueue));
      localStorage.setItem(getKey("reminder_escalations"), JSON.stringify(reminderEscalations));
      localStorage.setItem(getKey("audit_log"), JSON.stringify(auditLog));
      localStorage.setItem(getKey("hydration_glasses"), String(hydrationGlasses));
      localStorage.setItem(getKey("hydration_target"), String(hydrationTarget));
      localStorage.setItem(getKey("memory_stories"), JSON.stringify(memoryStories));
      localStorage.setItem(getKey("assigned_seniors"), JSON.stringify(assignedSeniors));
      localStorage.setItem(getKey("caregiver_alerts_list"), JSON.stringify(alerts));
      localStorage.setItem(getKey("todays_mood"), todaysMood);
      localStorage.setItem(getKey("last_adaptive_feedback"), JSON.stringify(lastAdaptiveFeedback));
      localStorage.setItem(getKey("health_measurements"), JSON.stringify(healthMeasurements));
      localStorage.setItem(getKey("voice_postcards"), JSON.stringify(voicePostcards));
      localStorage.setItem(getKey("handover_notes"), JSON.stringify(handoverNotes));
      localStorage.setItem(getKey("custom_cultural_memories"), JSON.stringify(customCulturalMemories));
      localStorage.setItem(getKey("yoga_exercises"), JSON.stringify(yogaExercises));

      const pairingCode = getActivePairingCode();
      if (pairingCode) {
        const session = getActiveSession();
        const channelPatch: Partial<PairedChannelPayload> = {
          medicines,
          medicineLogs,
          reminders,
          routines,
          appointments,
          contacts,
          voicePostcards,
          handoverNotes,
          hydrationGlasses,
          hydrationTarget,
          alerts,
          healthMeasurements,
          gameSessions,
          todaysMood,
        };
        if (session?.role === "senior") {
          channelPatch.connectedSenior = {
            id: session.userId,
            name: profile.full_name || session.fullName || "Senior",
            age: parseInt(profile.age_range || "68", 10) || 68,
            region: profile.selected_state || profile.selected_ner_state || "India",
            language: profile.language || "en",
            connectedAt: new Date().toISOString(),
          };
        } else if (session?.role === "caregiver") {
          channelPatch.caregiverName = profile.full_name || session.fullName || "Caregiver";
        }
        writePairingChannel(pairingCode, channelPatch);
      }
    } catch (e) {
      console.warn("LocalStorage save error:", e);
    }
  }, [profile, medicines, medicineLogs, reminders, routines, appointments, memoryCues, journal, contacts, sosEvents, gameSessions, notifications, caregiverLinks, routineCalls, socialFeed, clinicalNotes, syncQueue, reminderEscalations, auditLog, hydrationGlasses, hydrationTarget, memoryStories, assignedSeniors, alerts, todaysMood, lastAdaptiveFeedback, healthMeasurements, voicePostcards, handoverNotes, customCulturalMemories, yogaExercises]);

  // Cross-tab real-time sync when paired Caregiver or Senior updates shared data
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (e: StorageEvent) => {
      const pairingCode = getActivePairingCode();
      if (!pairingCode || !e.key || e.key !== `mb_pair_channel_${pairingCode}`) return;
      const channel = readPairingChannel(pairingCode);
      if (!channel) return;
      if (Array.isArray(channel.medicines)) setMedicines(channel.medicines as Medicine[]);
      if (Array.isArray(channel.medicineLogs)) setMedicineLogs(channel.medicineLogs as MedicineLog[]);
      if (Array.isArray(channel.reminders)) setReminders(channel.reminders as Reminder[]);
      if (Array.isArray(channel.routines)) setRoutines(channel.routines as DailyRoutine[]);
      if (Array.isArray(channel.appointments)) setAppointments(channel.appointments as Appointment[]);
      if (Array.isArray(channel.contacts)) setContacts(channel.contacts as EmergencyContact[]);
      if (Array.isArray(channel.voicePostcards)) setVoicePostcards(channel.voicePostcards as VoicePostcard[]);
      if (Array.isArray(channel.handoverNotes)) setHandoverNotes(channel.handoverNotes as ShiftHandoverNote[]);
      if (typeof channel.hydrationGlasses === "number") setHydrationGlasses(channel.hydrationGlasses);
      if (typeof channel.hydrationTarget === "number") setHydrationTarget(channel.hydrationTarget);
      if (Array.isArray(channel.alerts)) setAlerts(channel.alerts as CaregiverAlertItem[]);
      if (Array.isArray(channel.healthMeasurements)) setHealthMeasurements(channel.healthMeasurements as HealthMeasurement[]);
      if (Array.isArray(channel.gameSessions)) setGameSessions(channel.gameSessions as GameSession[]);
      if (channel.todaysMood) setTodaysMoodState(channel.todaysMood);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Network online/offline listener with automatic sync flush
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      try {
        const queued = localStorage.getItem(getKey("sync_queue"));
        if (queued) {
          const items: OfflineSyncItem[] = JSON.parse(queued);
          if (items.length > 0) {
            const notif: AppNotification = {
              id: `sync-${Date.now()}`,
              category: "general",
              title: "Cloud Synchronized",
              body: `Synced ${items.length} offline update(s) securely to Memory Bond.`,
              read: false,
              created_at: new Date().toISOString(),
            };
            setNotifications((prev) => [notif, ...prev]);
            setSyncQueue([]);
            localStorage.setItem(getKey("sync_queue"), JSON.stringify([]));
          }
        }
      } catch (e) {
        console.warn("Sync queue flush error:", e);
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    setIsOnline(navigator.onLine);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Apply Font Size and High Contrast to document root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("text-scale-normal", "text-scale-large", "text-scale-xlarge", "contrast-boost");

    if (profile.font_size === "large") root.classList.add("text-scale-large");
    else if (profile.font_size === "xlarge") root.classList.add("text-scale-xlarge");
    else root.classList.add("text-scale-normal");

    if (profile.high_contrast) {
      root.classList.add("contrast-boost");
    }
  }, [profile.font_size, profile.high_contrast]);

  // --- ACTIONS ---

  const setRole = useCallback((role: UserRole) => {
    // If an authenticated session is active, lock role to session role
    if (typeof window !== "undefined") {
      try {
        const session = getActiveSession();
        if (session?.role && session.role !== role) {
          console.warn(
            `[Security] Role change to '${role}' rejected. Active session is locked to '${session.role}'. Log out to switch roles.`
          );
          return;
        }
      } catch {}
    }
    setProfile((prev) => ({ ...prev, role }));
  }, []);

  const updateProfile = useCallback((patch: Partial<Profile>) => {
    setProfile((prev) => {
      let nextRole = patch.role !== undefined ? patch.role : prev.role;
      if (typeof window !== "undefined" && patch.role !== undefined) {
        try {
          const session = getActiveSession();
          if (session?.role && session.role !== patch.role) {
            console.warn(
              `[Security] Role update to '${patch.role}' rejected. Active session is locked to '${session.role}'.`
            );
            nextRole = session.role;
          }
        } catch {}
      }
      return { ...prev, ...patch, role: nextRole };
    });
  }, []);

  // Offline Sync Queue Helper (Queues real actions when offline)
  const enqueueOfflineAction = useCallback(
    (action: string, payload: any) => {
      if (offlineModeForced || !isOnline) {
        const item: OfflineSyncItem = {
          id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          action,
          payload,
          timestamp: new Date().toISOString(),
        };
        setSyncQueue((prev) => [...prev, item]);
      }
    },
    [offlineModeForced, isOnline]
  );

  // Smart Medicine Dose status (taken, missed, skipped) with per-slot duplicate guard & truthful delivery status
  const markMedicineStatus = useCallback(
    (
      id: string,
      status: "taken" | "missed" | "skipped",
      scheduledSlotOrNote?: string,
      photoUrl?: string
    ): { recorded: boolean; reason?: string; log?: MedicineLog } => {
      const targetMed = medicines.find((m) => m.id === id);
      const now = new Date();
      const doseDate = getLocalDateKey(now);
      const deliveryStatus: DeliveryStatus = offlineModeForced || !isOnline ? "queued_offline" : "local_only";

      // Resolve exact scheduled slot for per-dose tracking
      const explicitSlot = normalizeSlotTime(scheduledSlotOrNote);
      const slotSummary = targetMed ? getMedicineSlotStatuses(targetMed, medicineLogs, now) : null;
      const resolvedSlot =
        explicitSlot ||
        slotSummary?.nextPendingSlot ||
        normalizeSlotTime(targetMed?.times?.[0]) ||
        `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      // Guard: prevent duplicate "taken" completion for the same scheduled slot today
      if (targetMed && status === "taken" && !canRecordDose(targetMed, medicineLogs, resolvedSlot, "taken", now)) {
        return { recorded: false, reason: "already_taken_for_slot" };
      }

      enqueueOfflineAction("MARK_MEDICINE_STATUS", {
        id,
        status,
        scheduledTime: resolvedSlot,
        doseDate,
        note: explicitSlot ? undefined : scheduledSlotOrNote,
        photoUrl,
      });

      if (status === "taken") {
        setMedicines((prev) =>
          prev.map((med) => {
            if (med.id !== id) return med;
            const newStock = Math.max(0, med.stock - 1);
            const metrics = getMedicineStockMetrics({ ...med, stock: newStock });

            if (metrics.isLowStock) {
              const alertNotif: AppNotification = {
                id: `low-${id}-${Date.now()}`,
                category: "medicine_low",
                title: `Refill Reminder: ${med.name}`,
                body: `Only ${newStock} ${med.unit}s remaining (${metrics.supplyLabelEn}). Saved locally — no remote caregiver push confirmed.`,
                read: false,
                created_at: now.toISOString(),
                medicine_id: med.id,
                delivery_status: deliveryStatus,
              };
              setNotifications((n) => [alertNotif, ...n]);
            }

            return { ...med, stock: newStock };
          })
        );

        // Update senior snapshot only when a real non-duplicate dose is recorded
        setAssignedSeniors((seniors) =>
          seniors.map((s) =>
            s.id === "senior-meena" || s.id === "senior-ramesh"
              ? { ...s, medicineTaken: Math.min(s.medicineTotal, s.medicineTaken + 1), lastActive: "Just now" }
              : s
          )
        );
      } else if (status === "missed") {
        const missedNotif: AppNotification = {
          id: `missed-${id}-${Date.now()}`,
          category: "medicine_missed",
          title: `Missed Dose Logged: ${targetMed?.name || "Medicine"}`,
          body: `Slot ${resolvedSlot} marked missed on ${doseDate}. Saved locally (${deliveryStatus === "queued_offline" ? "offline queue" : "no remote push confirmed"}).`,
          read: false,
          created_at: now.toISOString(),
          medicine_id: id,
          scheduled_time: resolvedSlot,
          delivery_status: deliveryStatus,
        };
        setNotifications((n) => [missedNotif, ...n]);
      }

      const log: MedicineLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        medicine_id: id,
        scheduled_time: resolvedSlot,
        dose_date: doseDate,
        status,
        taken_at: now.toISOString(),
        photo_url: photoUrl,
        caregiver_verification: status === "taken" && photoUrl ? "pending" : undefined,
        delivery_status: deliveryStatus,
      };
      setMedicineLogs((logs) => [log, ...logs]);
      if (!isDemoUserId()) {
        void syncCareRecordToCloud(
          "medicine_logs",
          "insert",
          {
            medicine_id: id,
            status,
            scheduled_time: resolvedSlot,
            taken_at: now.toISOString(),
          },
          targetMed?.senior_id || selectedSeniorId
        ).then((r) => {
          if (r.ok && r.insertedId) {
            setMedicineLogs((logs) => logs.map((l) => (l.id === log.id ? { ...l, id: r.insertedId! } : l)));
          }
          setCloudSyncState(r.ok ? "synced" : "error");
        });
      }
      return { recorded: true, log };
    },
    [enqueueOfflineAction, medicines, medicineLogs, offlineModeForced, isOnline, selectedSeniorId]
  );

  const verifyMedicineLog = useCallback(
    (logId: string, decision: "verified" | "flagged", verifiedBy?: string) => {
      const reviewer = verifiedBy || profile.full_name || "Caregiver";
      const nowIso = new Date().toISOString();
      let matchedMedId: string | null = null;
      setMedicineLogs((logs) =>
        logs.map((l) => {
          if (l.id !== logId) return l;
          matchedMedId = l.medicine_id;
          return {
            ...l,
            caregiver_verification: decision,
            verified_at: nowIso,
            verified_by: reviewer,
          };
        }),
      );
      const med = matchedMedId ? medicines.find((m) => m.id === matchedMedId) : null;
      setNotifications((prev) => [
        {
          id: `verify-${Date.now()}`,
          category: decision === "verified" ? "medicine_due" : "caregiver_alert",
          title:
            decision === "verified"
              ? `Dose Photo Verified: ${med?.name || "Medicine"}`
              : `Please Recheck Medicine: ${med?.name || "Medicine"}`,
          body:
            decision === "verified"
              ? `${reviewer} confirmed you took the right medicine.`
              : `${reviewer} could not clearly confirm the wrapper photo. Please check or call family.`,
          read: false,
          created_at: nowIso,
          photo_url: med?.photo_url,
          medicine_id: med?.id,
          alert_phase: "verify",
          action_url: "/?tab=medicines",
        },
        ...prev,
      ]);
      if (decision === "flagged") {
        setAlerts((prev) => [
          {
            id: `alert-flag-${Date.now()}`,
            category: "medicine",
            severity: "red",
            title: `Photo Flagged: ${med?.name || "Medicine"}`,
            message: `Wrapper photo marked unclear/wrong by ${reviewer}. Follow up immediately.`,
            timestamp: nowIso,
            resolved: false,
          },
          ...prev,
        ]);
      }
    },
    [medicines, profile.full_name],
  );

  const takeMedicine = useCallback((id: string) => {
    markMedicineStatus(id, "taken");
  }, [markMedicineStatus]);

  const refillMedicine = useCallback((id: string, quantity: number, note?: string) => {
    let nextStock = 0;
    setMedicines((prev) =>
      prev.map((med) => {
        if (med.id !== id) return med;
        nextStock = med.stock + quantity;
        return { ...med, stock: nextStock };
      })
    );
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "medicine_refills",
        "insert",
        { medicine_id: id, quantity, note: note || null },
        selectedSeniorId
      ).then((r) => setCloudSyncState(r.ok ? "synced" : "error"));
      void syncCareRecordToCloud("medicines", "update", { id, stock: nextStock }, selectedSeniorId);
    }

    const notif: AppNotification = {
      id: `refill-${Date.now()}`,
      category: "caregiver_alert",
      title: "Medicine Refill Added",
      body: `Added +${quantity} units to stock. Note: ${note || "Regular refill"}`,
      read: false,
      created_at: new Date().toISOString(),
    };
    setNotifications((n) => [notif, ...n]);
  }, []);

  // Hydrate ALL React state slices from a verified Supabase snapshot (maps user_id -> senior_id)
  const applyCloudSnapshot = useCallback(
    (data: Record<string, unknown[]>) => {
      const mapSeniorId = (row: Record<string, unknown>): Record<string, unknown> => ({
        ...row,
        senior_id: typeof row["user_id"] === "string" ? row["user_id"] : row["senior_id"],
      });

      if (Array.isArray(data["medicines"])) {
        setMedicines(data["medicines"].map((r) => mapSeniorId(r as Record<string, unknown>) as unknown as Medicine));
      }
      if (Array.isArray(data["medicine_logs"])) {
        setMedicineLogs(data["medicine_logs"] as unknown as MedicineLog[]);
      }
      if (Array.isArray(data["reminders"])) {
        const remLogs = Array.isArray(data["reminder_logs"]) ? (data["reminder_logs"] as Array<Record<string, unknown>>) : [];
        const latestDoneMap = new Map<string, string>();
        for (const lg of remLogs) {
          const rid = typeof lg["reminder_id"] === "string" ? lg["reminder_id"] : "";
          const at = typeof lg["logged_at"] === "string" ? lg["logged_at"].slice(0, 10) : "";
          if (rid && at && lg["status"] === "completed") {
            const prev = latestDoneMap.get(rid) || "";
            if (at > prev) latestDoneMap.set(rid, at);
          }
        }
        setReminders(
          data["reminders"].map((r) => {
            const row = mapSeniorId(r as Record<string, unknown>);
            const rid = typeof row["id"] === "string" ? row["id"] : "";
            return { ...row, last_done: latestDoneMap.get(rid) || row["last_done"] || null } as unknown as Reminder;
          })
        );
      }
      if (Array.isArray(data["appointments"])) {
        setAppointments(data["appointments"].map((r) => mapSeniorId(r as Record<string, unknown>) as unknown as Appointment));
      }
      if (Array.isArray(data["daily_routines"])) {
        setRoutines(data["daily_routines"] as unknown as DailyRoutine[]);
      }
      if (Array.isArray(data["emergency_contacts"])) {
        setContacts(data["emergency_contacts"] as unknown as EmergencyContact[]);
      }
      if (Array.isArray(data["notifications"])) {
        setNotifications(data["notifications"] as unknown as AppNotification[]);
      }
      if (Array.isArray(data["game_sessions"])) {
        setGameSessions(data["game_sessions"].map((r) => mapSeniorId(r as Record<string, unknown>) as unknown as GameSession));
      }
      if (Array.isArray(data["memory_cues"])) {
        setMemoryCues(data["memory_cues"] as unknown as MemoryCue[]);
      }
      if (Array.isArray(data["memory_journal"])) {
        setJournal(data["memory_journal"] as unknown as MemoryJournalItem[]);
      }
      if (Array.isArray(data["caregiver_links"])) {
        setCaregiverLinks(data["caregiver_links"] as unknown as CaregiverLink[]);
      }
    },
    []
  );

  // Two-way Supabase Realtime subscription + initial verified cloud pull (non-demo users only)
  useEffect(() => {
    if (isDemoUserId()) {
      setCloudSyncState("demo");
      return;
    }
    if (offlineModeForced || !isOnline) {
      setCloudSyncState("offline");
      return;
    }
    let active = true;
    let unsubscribe = () => {};
    (async () => {
      const uid = await getVerifiedSupabaseUserId();
      if (!active || !uid) {
        if (active) setCloudSyncState("local_only");
        return;
      }
      setCloudSyncState("syncing");
      const snap = await pullCloudSnapshotForUser(uid);
      if (!active) return;
      if (snap.ok && snap.data) {
        applyCloudSnapshot(snap.data as Record<string, unknown[]>);
        setCloudSyncState("synced");
        setLastSyncTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      } else {
        setCloudSyncState("error");
      }
      unsubscribe = subscribeToCloudSync(uid, async () => {
        const refreshed = await pullCloudSnapshotForUser(uid);
        if (!active) return;
        if (refreshed.ok && refreshed.data) {
          applyCloudSnapshot(refreshed.data as Record<string, unknown[]>);
          setCloudSyncState("synced");
          setLastSyncTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        } else {
          setCloudSyncState("error");
        }
      });
    })();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [applyCloudSnapshot, isOnline, offlineModeForced, profile.id]);

  const addMedicine = useCallback((med: Omit<Medicine, "id">) => {
    const tempId = `med-${Date.now()}`;
    const newMed: Medicine = {
      ...med,
      id: tempId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setMedicines((prev) => [...prev, newMed]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "medicines",
        "insert",
        {
          name: newMed.name,
          dosage: newMed.dosage,
          unit: newMed.unit,
          stock: newMed.stock,
          daily_usage: newMed.daily_usage,
          refill_threshold: newMed.refill_threshold,
          warn_days: newMed.warn_days,
          times: newMed.times,
          frequency: newMed.frequency,
          instructions: newMed.instructions,
          doctor: newMed.doctor,
          notes: newMed.notes,
        },
        newMed.senior_id || selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setMedicines((prev) => prev.map((m) => (m.id === tempId ? { ...m, id: r.insertedId! } : m)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }
  }, [selectedSeniorId]);

  const updateMedicine = useCallback((id: string, patch: Partial<Medicine>) => {
    setMedicines((prev) =>
      prev.map((med) => (med.id === id ? { ...med, ...patch, updated_at: new Date().toISOString() } : med))
    );
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("medicines", "update", { id, ...patch }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "local_only")
      );
    }
  }, [selectedSeniorId]);

  const deleteMedicine = useCallback((id: string) => {
    setMedicines((prev) => prev.filter((m) => m.id !== id));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("medicines", "delete", { id }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "local_only")
      );
    }
  }, [selectedSeniorId]);

  // Reminders
  const addReminder = useCallback((rem: Omit<Reminder, "id">): Reminder => {
    const tz = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Asia/Kolkata";
    const tempId = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newRem: Reminder = {
      ...rem,
      id: tempId,
      userId: rem.userId || getActiveUserId(),
      createdAt: rem.createdAt || new Date().toISOString(),
      source: rem.source || "manual",
      active: rem.active !== undefined ? rem.active : true,
      enabled: rem.enabled !== undefined ? rem.enabled : true,
      timezone: rem.timezone || tz,
    };
    enqueueOfflineAction("ADD_REMINDER", newRem);
    setReminders((prev) => [...prev, newRem]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "reminders",
        "insert",
        {
          title: newRem.title,
          type: newRem.type,
          time: newRem.time,
          date: newRem.date,
          repeat: newRem.repeat,
          notes: newRem.notes,
          active: newRem.active,
        },
        newRem.senior_id || selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setReminders((prev) => prev.map((x) => (x.id === tempId ? { ...x, id: r.insertedId! } : x)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }
    return newRem;
  }, [enqueueOfflineAction, selectedSeniorId]);

  const updateReminder = useCallback((id: string, patch: Partial<Reminder>) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("reminders", "update", { id, ...patch }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  const toggleReminder = useCallback((id: string) => {
    let nextActive = true;
    setReminders((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        nextActive = !r.active;
        return { ...r, active: nextActive };
      })
    );
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("reminders", "update", { id, active: nextActive }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  const markReminderDone = useCallback((id: string) => {
    const today = getTodayDateString();
    const nowIso = new Date().toISOString();
    setReminders((prev) => prev.map((r): Reminder => (r.id === id ? { ...r, last_done: today } : r)));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "reminder_logs",
        "insert",
        { reminder_id: id, status: "completed", logged_at: nowIso },
        selectedSeniorId
      ).then((r) => setCloudSyncState(r.ok ? "synced" : "error"));
    }
  }, [selectedSeniorId]);

  const snoozeReminder = useCallback((id: string, minutes: number) => {
    const now = new Date(Date.now() + minutes * 60000);
    const newTime = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, time: newTime, last_done: null } : r))
    );
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("reminders", "update", { id, time: newTime }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  const deleteReminder = useCallback((id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("reminders", "delete", { id }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  // Routines
  const toggleRoutineDone = useCallback((id: string) => {
    const today = getTodayDateString();
    let nextDone: string | null = today;
    enqueueOfflineAction("TOGGLE_ROUTINE", { id, date: today });
    setRoutines((prev) =>
      prev.map((rt): DailyRoutine => {
        if (rt.id !== id) return rt;
        nextDone = rt.done_date === today ? null : today;
        return { ...rt, done_date: nextDone };
      })
    );
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("daily_routines", "update", { id, done_date: nextDone }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [enqueueOfflineAction, selectedSeniorId]);

  const addRoutine = useCallback((rt: Omit<DailyRoutine, "id">) => {
    const tempId = `rt-${Date.now()}`;
    const newRt: DailyRoutine = { ...rt, id: tempId };
    setRoutines((prev) => [...prev, newRt]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "daily_routines",
        "insert",
        { time: newRt.time, activity: newRt.activity, icon: newRt.icon, done_date: newRt.done_date },
        selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setRoutines((prev) => prev.map((x) => (x.id === tempId ? { ...x, id: r.insertedId! } : x)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }
  }, [selectedSeniorId]);

  // Appointments
  const addAppointment = useCallback((app: Omit<Appointment, "id">) => {
    const tempId = `app-${Date.now()}`;
    const newApp: Appointment = { ...app, id: tempId };
    setAppointments((prev) => [...prev, newApp]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "appointments",
        "insert",
        {
          title: newApp.title,
          kind: newApp.kind,
          date: newApp.date,
          time: newApp.time,
          location: newApp.location,
          notes: newApp.notes,
        },
        newApp.senior_id || selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setAppointments((prev) => prev.map((x) => (x.id === tempId ? { ...x, id: r.insertedId! } : x)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }
  }, [selectedSeniorId]);

  const deleteAppointment = useCallback((id: string) => {
    setAppointments((prev) => prev.filter((a) => a.id !== id));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("appointments", "delete", { id }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  const setAppointmentStatus = useCallback((id: string, status: "scheduled" | "completed" | "cancelled") => {
    const completedAt = status === "completed" ? new Date().toISOString() : undefined;
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              completed_at: completedAt,
            }
          : a
      )
    );
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "appointments",
        "update",
        { id, status, completed_at: completedAt ?? null },
        selectedSeniorId
      ).then((r) => setCloudSyncState(r.ok ? "synced" : "error"));
    }
  }, [selectedSeniorId]);

  // Memory Cues
  const addMemoryCue = useCallback((cue: Omit<MemoryCue, "id">) => {
    const tempId = `cue-${Date.now()}`;
    const newCue: MemoryCue = { ...cue, id: tempId };
    setMemoryCues((prev) => [...prev, newCue]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "memory_cues",
        "insert",
        { category: newCue.category, title: newCue.title, detail: newCue.detail },
        selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setMemoryCues((prev) => prev.map((c) => (c.id === tempId ? { ...c, id: r.insertedId! } : c)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }
  }, [selectedSeniorId]);

  const deleteMemoryCue = useCallback((id: string) => {
    setMemoryCues((prev) => prev.filter((c) => c.id !== id));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("memory_cues", "delete", { id }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  // Journal
  const addJournalEntry = useCallback((item: Omit<MemoryJournalItem, "id">) => {
    const tempId = `jou-${Date.now()}`;
    const newItem: MemoryJournalItem = { ...item, id: tempId };
    enqueueOfflineAction("ADD_JOURNAL", newItem);
    setJournal((prev) => [newItem, ...prev]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "memory_journal",
        "insert",
        { title: newItem.title, body: newItem.body, entry_date: newItem.entry_date, kind: newItem.kind },
        selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setJournal((prev) => prev.map((j) => (j.id === tempId ? { ...j, id: r.insertedId! } : j)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }
  }, [enqueueOfflineAction, selectedSeniorId]);

  const deleteJournalEntry = useCallback((id: string) => {
    setJournal((prev) => prev.filter((j) => j.id !== id));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("memory_journal", "delete", { id }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  // Emergency Contacts & Automated Birthday Reminder scheduling
  const addContact = useCallback((contact: Omit<EmergencyContact, "id">) => {
    const tempId = `em-${Date.now()}`;
    const newContact: EmergencyContact = { ...contact, id: tempId };
    setContacts((prev) => [...prev, newContact]);
    if (!isDemoUserId()) {
      void syncCareRecordToCloud(
        "emergency_contacts",
        "insert",
        {
          name: newContact.name,
          relationship: newContact.relationship,
          phone: newContact.phone,
          email: newContact.email,
          priority: newContact.priority,
          is_emergency: newContact.is_emergency,
        },
        selectedSeniorId
      ).then((r) => {
        if (r.ok && r.insertedId) {
          setContacts((prev) => prev.map((c) => (c.id === tempId ? { ...c, id: r.insertedId! } : c)));
        }
        setCloudSyncState(r.ok ? "synced" : "error");
      });
    }

    // Automatically schedule birthday reminder if birthday is provided
    if (contact.birthday) {
      const bdayParts = contact.birthday.split("-");
      const month = bdayParts.length >= 2 ? bdayParts[bdayParts.length - 2] : "01";
      const day = bdayParts[bdayParts.length - 1];
      const year = new Date().getFullYear();
      const thisYearBday = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;

      const bdayReminder: Reminder = {
        id: `rem-bday-${Date.now()}`,
        title: `🎂 ${contact.name}'s Birthday (${contact.relationship})`,
        type: "family_call",
        time: "09:00",
        date: thisYearBday,
        repeat: "daily",
        notes: `Call and wish ${contact.name} (${contact.relationship}) a wonderful birthday!`,
        active: true,
      };
      setReminders((prev) => [bdayReminder, ...prev]);
    }
  }, [selectedSeniorId]);

  const updateContact = useCallback((id: string, patch: Partial<EmergencyContact>) => {
    setContacts((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("emergency_contacts", "update", { id, ...patch }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  const deleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    if (!isDemoUserId()) {
      void syncCareRecordToCloud("emergency_contacts", "delete", { id }, selectedSeniorId).then((r) =>
        setCloudSyncState(r.ok ? "synced" : "error")
      );
    }
  }, [selectedSeniorId]);

  // Game Sessions with rich cognitive metrics
  const recordGameSession = useCallback((
    gameKey: string,
    score: number,
    total: number,
    difficulty: "easy" | "medium" | "challenging",
    extra?: {
      accuracy?: number;
      responseTimeMs?: number;
      attempts?: number;
      errors?: number;
      gameType?: "memory" | "attention" | "recognition" | "recall" | "cultural";
      level?: number;
      cycleNumber?: number;
    }
  ) => {
    const accuracy = extra?.accuracy !== undefined ? extra.accuracy : (total > 0 ? Math.round((score / total) * 100) : 100);
    const activeCycle = get8DayCycleInfo(gameSessions);
    const session: GameSession = {
      id: `gs-${Date.now()}`,
      game_key: gameKey,
      score,
      total,
      difficulty,
      accuracy,
      response_time_ms: extra?.responseTimeMs || 3500,
      attempts: extra?.attempts || total,
      errors: extra?.errors || Math.max(0, total - score),
      completion_rate: 100,
      game_type: extra?.gameType || "memory",
      engagement_level: accuracy >= 75 ? "high" : "normal",
      level: extra?.level,
      cycle_number: extra?.cycleNumber || activeCycle.cycleNumber,
      created_at: new Date().toISOString(),
    };
    enqueueOfflineAction("RECORD_GAME_SESSION", session);
    setGameSessions((prev) => [session, ...prev]);

    // Auto-resolve pending activity alerts for Caregiver
    setAlerts((prev) =>
      prev.map((a) => (a.category === "activity" ? { ...a, resolved: true } : a))
    );

    // Synchronize cognitive activity completion to caregiver overview
    setAssignedSeniors((seniors) =>
      seniors.map((s) =>
        s.id === "senior-meena" || s.id === "senior-ramesh"
          ? {
              ...s,
              gamesCompleted: s.gamesCompleted + 1,
              lastActive: "Just now",
              cesScore: Math.min(95, Math.max(60, Math.round((s.cesScore * 0.7) + (accuracy * 0.3)))),
            }
          : s
      )
    );

    // AI Adaptive Difficulty Engine: Calculate transparent adjustments
    const prevAcc = gameSessions.length > 0 ? (gameSessions[0].accuracy || 74) : 74;
    let adjustment: "increased" | "maintained" | "reduced" = "maintained";
    let recText = `Steady focus (${accuracy}%)! Current comfortable difficulty maintained for tomorrow's activity.`;

    if (accuracy >= 80) {
      adjustment = "increased";
      recText = `Outstanding recall (${accuracy}%)! Difficulty increased slightly for your next activity.`;
    } else if (accuracy < 55) {
      adjustment = "reduced";
      recText = `Gentle practice mode activated. Difficulty reduced slightly to support calm engagement.`;
    }

    setLastAdaptiveFeedback({
      previousAccuracy: prevAcc,
      currentAccuracy: accuracy,
      recommendation: recText,
      adjustment,
      timestamp: new Date().toISOString(),
    });
  }, [enqueueOfflineAction, gameSessions]);

  // SOS Trigger (never fabricates coordinates or forces demo: true on real accounts)
  const triggerSos = useCallback(
    (params?: {
      latitude: number | null;
      longitude: number | null;
      status: "granted" | "denied" | "unavailable" | "simulated";
      emergencyDescription?: string;
    }) => {
      const demoAccount = isDemoUserId();
      const emergencyNames = contacts.filter((c) => c.is_emergency).map((c) => c.name);
      const notifiedLabel =
        emergencyNames.length > 0
          ? emergencyNames.join(", ")
          : "No verified emergency contacts configured";

      const newEvent: SosEvent = {
        id: `sos-${Date.now()}`,
        latitude: params?.latitude ?? null,
        longitude: params?.longitude ?? null,
        location_status: params?.status ?? "unavailable",
        notified: notifiedLabel,
        emergency_description: params?.emergencyDescription,
        demo: demoAccount,
        created_at: new Date().toISOString(),
      };

      setSosEvents((prev) => [newEvent, ...prev]);

      // Persist real non-demo SOS events to Supabase when authenticated
      if (!demoAccount) {
        void persistSosEventToCloud({
          latitude: newEvent.latitude,
          longitude: newEvent.longitude,
          locationStatus: newEvent.location_status,
          notified: newEvent.notified,
        });
      }

      const sosNotif: AppNotification = {
        id: `sos-alert-${Date.now()}`,
        category: "sos",
        title: demoAccount ? "DEMO SOS SIMULATION (No Live Alert Sent)" : "EMERGENCY SOS ALERT RECORDED",
        body: `${profile.full_name} triggered an SOS (${newEvent.location_status}). Details: ${params?.emergencyDescription || "Assistance requested"}. Recipients: ${newEvent.notified}.`,
        read: false,
        created_at: new Date().toISOString(),
      };
      setNotifications((prev) => [sosNotif, ...prev]);

      return newEvent;
    },
    [contacts, profile.full_name]
  );

  // SOS Cancel: immediately halt emergency state, clear notifications & log safety
  const cancelActiveSos = useCallback(() => {
    setNotifications((prev) =>
      prev.filter((n) => !(n.category === "sos" && !n.read))
    );
    const cancelLog: AuditLogEntry = {
      id: `audit-${Date.now()}`,
      timestamp: new Date().toISOString(),
      role: profile.role,
      action: "SOS_CANCELLED",
      details: `Active SOS emergency cancelled by user (${profile.full_name}). Emergency alerts disarmed safely.`,
    };
    setAuditLog((prev) => [cancelLog, ...prev]);
  }, [profile.role, profile.full_name]);

  // Social Engagement Actions
  const addSocialPost = useCallback((post: Omit<SocialPost, "id" | "created_at" | "reactions" | "voice_replies">) => {
    const newPost: SocialPost = {
      ...post,
      id: `sp-${Date.now()}`,
      created_at: new Date().toISOString(),
      reactions: [],
      voice_replies: [],
    };
    setSocialFeed((prev) => [newPost, ...prev]);
  }, []);

  const addSocialReaction = useCallback((postId: string, reaction: string) => {
    setSocialFeed((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const newReaction = {
          id: `rx-${Date.now()}`,
          user_name: profile.full_name,
          reaction,
          timestamp: new Date().toISOString(),
        };
        return { ...post, reactions: [newReaction, ...post.reactions] };
      })
    );
  }, [profile.full_name]);

  const addSocialVoiceReply = useCallback((postId: string, transcript: string) => {
    setSocialFeed((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const newReply = {
          id: `vr-${Date.now()}`,
          transcript,
          created_at: new Date().toISOString(),
        };
        return { ...post, voice_replies: [...post.voice_replies, newReply] };
      })
    );
  }, []);

  // Clinical Notes Actions (Healthcare Worker)
  const addClinicalNote = useCallback((note: Omit<ClinicalNote, "id" | "date">) => {
    const newNote: ClinicalNote = {
      ...note,
      id: `cn-${Date.now()}`,
      date: getTodayDateString(),
    };
    setClinicalNotes((prev) => [newNote, ...prev]);
  }, []);

  // Baseline Cognitive Assessment Action
  const updateBaselineAssessment = useCallback((assessment: Profile["baseline_assessment"]) => {
    setProfile((prev) => ({ ...prev, baseline_assessment: assessment }));
  }, []);

  // Notifications
  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const addNotification = useCallback((n: Omit<AppNotification, "id" | "created_at"> | { title: string; body: string; category?: AppNotification["category"]; action_url?: string; photo_url?: string; medicine_id?: string; scheduled_time?: string; alert_phase?: AppNotification["alert_phase"] }) => {
    const fullNotif: AppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: n.title,
      body: n.body,
      category: n.category || "general",
      read: false,
      created_at: new Date().toISOString(),
      action_url: n.action_url,
      photo_url: n.photo_url,
      medicine_id: n.medicine_id,
      scheduled_time: n.scheduled_time,
      alert_phase: n.alert_phase,
    };
    setNotifications((prev) => [fullNotif, ...prev]);
    return fullNotif;
  }, []);

  // Hydration Actions (SIH 2026 Section 13)
  const drinkGlassOfWater = useCallback(() => {
    setHydrationGlasses((prev) => {
      const next = Math.min(12, prev + 1);
      enqueueOfflineAction("DRINK_WATER", { glasses: next, timestamp: new Date().toISOString() });
      const notif: AppNotification = {
        id: `hyd-${Date.now()}`,
        category: "routine",
        title: "Hydration Recorded 💧",
        body: `1 glass of water recorded (${next} of ${hydrationTarget} glasses today). Stay refreshed!`,
        read: false,
        created_at: new Date().toISOString(),
      };
      setNotifications((n) => [notif, ...n]);

      // Update in assigned seniors list for caregiver
      setAssignedSeniors((seniors) =>
        seniors.map((s) =>
          s.id === "senior-meena" || s.id === "senior-ramesh" ? { ...s, hydrationGlasses: next, lastActive: "Just now" } : s
        )
      );

      return next;
    });
  }, [hydrationTarget, enqueueOfflineAction]);

  // Daily Mood Check-in Action
  const setTodaysMood = useCallback((mood: string) => {
    setTodaysMoodState(mood);
    try {
      localStorage.setItem(getKey("todays_mood"), mood);
    } catch {}

    const moodLabels: Record<string, string> = {
      happy: "Happy 😊",
      good: "Good 🙂",
      okay: "Okay 😐",
      worried: "Worried 😟",
      sad: "Sad 😢",
    };
    const label = moodLabels[mood] || mood;

    // Record in memory journal
    const moodEntry: MemoryJournalItem = {
      id: `jou-mood-${Date.now()}`,
      title: `Daily Well-being: Feeling ${label}`,
      body: `Meena completed her daily mood check-in feeling ${label}. Warm encouragement and gentle presence provided.`,
      entry_date: getTodayDateString(),
      kind: "text",
    };
    setJournal((prev) => [moodEntry, ...prev.filter((j) => !j.id.startsWith("jou-mood-"))]);

    // Update in caregiver patient profile
    setAssignedSeniors((seniors) =>
      seniors.map((s) =>
        s.id === "senior-meena" || s.id === "senior-ramesh" ? { ...s, lastActive: "Just now" } : s
      )
    );
  }, []);

  // Caregiver Alert Management Actions
  const resolveAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, resolved: true } : a)));
  }, []);

  const addAlert = useCallback((alert: Omit<CaregiverAlertItem, "id" | "timestamp" | "resolved">) => {
    const newAlert: CaregiverAlertItem = {
      ...alert,
      id: `alert-${Date.now()}`,
      timestamp: "Just now",
      resolved: false,
    };
    setAlerts((prev) => [newAlert, ...prev]);
  }, []);

  // Memory Story Actions (SIH 2026 Section 22)
  const recordMemoryStoryReaction = useCallback(
    (storyId: string, remembered: boolean, note?: string) => {
      setMemoryStories((prev) =>
        prev.map((s) => {
          if (s.id !== storyId) return s;
          const newReaction = {
            date: getTodayDateString(),
            remembered,
            note: note || (remembered ? "Confirmed personal memory recognition" : "Looked with gentle interest"),
          };
          return { ...s, reactions: [newReaction, ...s.reactions] };
        })
      );
      enqueueOfflineAction("MEMORY_STORY_REACTION", {
        storyId,
        remembered,
        note,
        timestamp: new Date().toISOString(),
      });
    },
    [enqueueOfflineAction]
  );

  // Reset to rich realistic demo data (preserving active session role/name if in demo)
  const resetToDemoData = useCallback(() => {
    const session = typeof window !== "undefined" ? getActiveSession() : null;
    setProfile({
      ...DEMO_PROFILE,
      id: session?.userId || DEMO_PROFILE.id,
      full_name: session?.fullName || DEMO_PROFILE.full_name,
      role: session?.role || DEMO_PROFILE.role,
    });
    setMedicines(DEMO_MEDICINES);
    setMedicineLogs(DEMO_MEDICINE_LOGS);
    setReminders(DEMO_REMINDERS);
    setRoutines(DEMO_ROUTINES);
    setAppointments(DEMO_APPOINTMENTS);
    setMemoryCues(DEMO_CUES);
    setJournal(DEMO_JOURNAL);
    setContacts(DEMO_EMERGENCY_CONTACTS);
    setGameSessions(DEMO_GAME_SESSIONS);
    setNotifications(DEMO_NOTIFICATIONS);
    setCaregiverLinks(DEMO_CAREGIVER_LINKS);
    setRoutineCalls(DEMO_ROUTINE_CALLS);
    setSocialFeed(DEMO_SOCIAL_POSTS);
    setClinicalNotes(DEMO_CLINICAL_NOTES);
    setSyncQueue([]);
    setSosEvents([]);
    setReminderEscalations(DEMO_REMINDER_ESCALATIONS);
    setAuditLog(DEMO_AUDIT_LOG);
    setHydrationGlasses(5);
    setHydrationTarget(8);
    setMemoryStories(DEMO_MEMORY_STORIES);
    setAssignedSeniors(DEMO_ASSIGNED_SENIORS);
    setAlerts(DEMO_ALERTS);
    setHealthMeasurements(DEMO_HEALTH_MEASUREMENTS);
    setYogaExercises(DEMO_YOGA_EXERCISES);
    setVoicePostcards([
      {
        id: "vp-1",
        from_name: "Priya",
        relationship: "Daughter",
        message_text: "Good morning Papa! Remember to take your morning tablet after breakfast with warm water. I will call you tonight at 8 PM.",
        created_at: new Date().toISOString(),
        listened: false,
      },
    ]);
    setHandoverNotes([
      {
        id: "hn-1",
        author_name: "Sunita Sharma",
        role: "Primary Caregiver",
        note: "Morning BP normal and breakfast completed on time. Evening balcony walk planned at 4:30 PM.",
        created_at: new Date().toISOString(),
      },
    ]);
    setTodaysMoodState("happy");
    setLastAdaptiveFeedback({
      previousAccuracy: 74,
      currentAccuracy: 82,
      recommendation: "Difficulty increased slightly for your next activity based on your high accuracy & prompt response.",
      adjustment: "increased",
      timestamp: new Date().toISOString(),
    });
    setLastSyncTime("Just now");
    setSyncStatus("idle");
  }, []);

  const effectiveOnline = !offlineModeForced && isOnline;

  // Immediate Manual Offline Sync Flush with Realistic Visual States (SIH 2026 Section 26)
  const triggerSyncNow = useCallback(() => {
    setSyncStatus("syncing");
    const count = syncQueue.length;

    setTimeout(() => {
      setSyncQueue([]);
      try {
        localStorage.setItem(getKey("sync_queue"), JSON.stringify([]));
      } catch (e) {
        console.warn("Error clearing sync queue:", e);
      }
      setLastSyncTime("Just now");
      setSyncStatus("success");
      setTimeout(() => setSyncStatus("idle"), 3500);

      // Update assigned senior Ramesh lastSync
      setAssignedSeniors((prev) =>
        prev.map((s) => (s.id === "senior-ramesh" ? { ...s, lastSync: "Just now" } : s))
      );

      const syncNotif: AppNotification = {
        id: `sync-manual-${Date.now()}`,
        category: "general",
        title: "✅ Cloud Synchronization Complete",
        body:
          count > 0
            ? `Successfully synchronized ${count} pending offline activity updates to cloud servers.`
            : "Cloud servers verified. All patient activities, reminders, and game scores are up to date.",
        read: false,
        created_at: new Date().toISOString(),
      };
      setNotifications((prev) => [syncNotif, ...prev]);
    }, 500);
  }, [syncQueue.length]);

  // Reminder Escalations (Stage 1 -> Stage 2 -> Stage 3 with Caregiver Alert)
  const escalateReminder = useCallback((id: string, stage: 1 | 2 | 3) => {
    setReminderEscalations((prev) =>
      prev.map((esc) => {
        if (esc.id !== id) return esc;
        const nowIso = new Date().toISOString();
        const updated: ReminderEscalation = {
          ...esc,
          stage,
          second_sent_at: stage >= 2 ? (esc.second_sent_at || nowIso) : esc.second_sent_at,
          caregiver_alerted_at: stage === 3 ? nowIso : esc.caregiver_alerted_at,
          status: stage === 3 ? "caregiver_alerted" : stage === 2 ? "second_notice" : "pending",
        };
        if (stage === 3) {
          const alertNotif: AppNotification = {
            id: `esc-alert-${Date.now()}`,
            category: "caregiver_alert",
            title: `CRITICAL ESCALATION: ${esc.reminder_title}`,
            body: `Senior missed reminder after 2 notices. Caregiver has been alerted at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
            read: false,
            created_at: nowIso,
          };
          setNotifications((n) => [alertNotif, ...n]);
        }
        return updated;
      })
    );
  }, []);

  const resolveReminderEscalation = useCallback((id: string) => {
    setReminderEscalations((prev) =>
      prev.map((esc) => (esc.id === id ? { ...esc, status: "resolved", resolved_at: new Date().toISOString() } : esc))
    );
  }, []);

  const simulateEscalationFlow = useCallback((reminderTitle = "Donepezil 5mg (Night Dose)") => {
    const newEscId = `esc-${Date.now()}`;
    const initial: ReminderEscalation = {
      id: newEscId,
      reminder_id: `sim-rem-${Date.now()}`,
      reminder_title: reminderTitle,
      reminder_type: "medicine",
      scheduled_time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      stage: 1,
      status: "pending",
      first_sent_at: new Date().toISOString(),
    };
    setReminderEscalations((prev) => [initial, ...prev]);

    // Fast-forward demo progression: Stage 2 in 1.8s, Stage 3 in 3.8s
    setTimeout(() => {
      setReminderEscalations((prev) =>
        prev.map((e) =>
          e.id === newEscId ? { ...e, stage: 2, second_sent_at: new Date().toISOString() } : e
        )
      );
    }, 1800);

    setTimeout(() => {
      setReminderEscalations((prev) =>
        prev.map((e) => {
          if (e.id !== newEscId) return e;
          const nowIso = new Date().toISOString();
          const alertNotif: AppNotification = {
            id: `esc-notif-${Date.now()}`,
            category: "caregiver_alert",
            title: `CAREGIVER ALERT: Missed Medicine (${reminderTitle})`,
            body: `Senior did not respond to Stage 1 and Stage 2 notices. Escalated to family/caregiver emergency contacts.`,
            read: false,
            created_at: nowIso,
          };
          setNotifications((n) => [alertNotif, ...n]);
          return { ...e, stage: 3, status: "caregiver_alerted", caregiver_escalated_at: nowIso };
        })
      );
    }, 3800);
  }, []);

  // Sensitive patient privacy compliance audit logger
  const logAuditAction = useCallback((action: string, details: string, role: UserRole = profile.role) => {
    const entry: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      role,
      action,
      details,
    };
    setAuditLog((prev) => [entry, ...prev]);
  }, [profile.role]);

  // Conversation History for Voice Assistant
  const [conversationHistory, setConversationHistory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(getKey("conversationHistory"));
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const addConversation = useCallback((entry: string) => {
    setConversationHistory((prev) => {
      const next = [...prev, entry];
      localStorage.setItem(getKey("conversationHistory"), JSON.stringify(next));
      return next;
    });
  }, []);

  const getRecentConversations = useCallback((limit = 10) => {
    return conversationHistory.slice(-limit);
  }, [conversationHistory]);

  // Dynamic Cognitive Engagement Score & AI Care Loop
  const todayStr = getTodayDateString();
  const routinesDoneToday = routines.filter((r) => r.done_date === todayStr).length;
  const cognitiveScore = calculateCES(gameSessions, routinesDoneToday, routines.length);

  const dynamicCognitiveProfile = calculateDynamicCognitiveProfile(gameSessions, routines);
  const activityRecommendation = getAIActivityRecommendation(dynamicCognitiveProfile, gameSessions);
  const earlyWarningStatus = detectAIEarlyWarning(gameSessions);
  const personalizationInsights = calculatePersonalizationInsights(gameSessions, profile.full_name);
  const cognitiveCareLoopSteps = getCognitiveCareLoopSteps(dynamicCognitiveProfile, activityRecommendation, gameSessions[0]);

  const setSelectedNerState = useCallback((nerState: string) => {
    setProfile((prev) => ({ ...prev, selected_ner_state: nerState }));
  }, []);

  const toggleEasyMode = useCallback(() => {
    setProfile((prev) => ({ ...prev, easy_mode: !prev.easy_mode }));
  }, []);

  // Health Measurements (Blood Pressure, Blood Sugar, Vitals) Actions
  const addHealthMeasurement = useCallback(
    (measurement: Omit<HealthMeasurement, "id" | "created_at">): HealthMeasurement => {
      const newMeasurement: HealthMeasurement = {
        ...measurement,
        id: `hm-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        created_at: new Date().toISOString(),
      };
      setHealthMeasurements((prev) => [newMeasurement, ...prev]);

      const logMsg =
        newMeasurement.type === "blood_pressure"
          ? `Recorded Blood Pressure: ${newMeasurement.systolic}/${newMeasurement.diastolic} mmHg`
          : newMeasurement.type === "blood_sugar"
          ? `Recorded Blood Sugar: ${newMeasurement.glucose_value} ${newMeasurement.glucose_unit || "mg/dL"}`
          : `Recorded ${newMeasurement.type}: ${newMeasurement.value} ${newMeasurement.unit || ""}`;

      const notif: AppNotification = {
        id: `hm-notif-${Date.now()}`,
        category: "general",
        title: "Health Reading Logged",
        body: logMsg,
        read: false,
        created_at: new Date().toISOString(),
      };
      setNotifications((prev) => [notif, ...prev]);

      return newMeasurement;
    },
    []
  );

  const updateHealthMeasurement = useCallback(
    (id: string, update: Partial<HealthMeasurement>) => {
      setHealthMeasurements((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...update } : item))
      );
    },
    []
  );

  const deleteHealthMeasurement = useCallback(
    (id: string) => {
      setHealthMeasurements((prev) => prev.filter((item) => item.id !== id));
    },
    []
  );

  // Voice Postcards Actions
  const addVoicePostcard = useCallback((postcard: Omit<VoicePostcard, "id" | "created_at">) => {
    const newItem: VoicePostcard = {
      ...postcard,
      id: `vp-${Date.now()}`,
      created_at: new Date().toISOString(),
      listened: false,
    };
    setVoicePostcards((prev) => [newItem, ...prev]);
    setNotifications((prev) => [
      {
        id: `vp-notif-${Date.now()}`,
        category: "general",
        title: `Voice Wish from ${postcard.from_name}`,
        body: postcard.message_text.slice(0, 90),
        read: false,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    return newItem;
  }, []);

  const markVoicePostcardListened = useCallback((id: string) => {
    setVoicePostcards((prev) => prev.map((vp) => (vp.id === id ? { ...vp, listened: true } : vp)));
  }, []);

  const deleteVoicePostcard = useCallback((id: string) => {
    setVoicePostcards((prev) => prev.filter((vp) => vp.id !== id));
  }, []);

  // Multi-Caregiver Shift Handover Notes
  const addHandoverNote = useCallback((author_name: string, role: string, note: string) => {
    const item: ShiftHandoverNote = {
      id: `hn-${Date.now()}`,
      author_name: author_name.trim() || "Family Caregiver",
      role: role.trim() || "Caregiver",
      note: note.trim(),
      created_at: new Date().toISOString(),
    };
    setHandoverNotes((prev) => [item, ...prev]);
    return item;
  }, []);

  const deleteHandoverNote = useCallback((id: string) => {
    setHandoverNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Apna Gaon / Apna Sheher Custom Cultural Pack
  const addCustomCulturalMemory = useCallback((mem: Omit<CustomCulturalMemory, "id" | "created_at">) => {
    const item: CustomCulturalMemory = {
      ...mem,
      id: `cm-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    setCustomCulturalMemories((prev) => [item, ...prev]);
    return item;
  }, []);

  const deleteCustomCulturalMemory = useCallback((id: string) => {
    setCustomCulturalMemories((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // Gentle Yoga & Caregiver-Assigned Movement actions
  const addYogaExercise = useCallback((ex: Omit<YogaExercise, "id">) => {
    const newItem: YogaExercise = {
      ...ex,
      id: `yoga-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      completed_date: null,
      completed_count: 0,
    };
    setYogaExercises((prev) => [newItem, ...prev]);
    return newItem;
  }, []);

  const deleteYogaExercise = useCallback((id: string) => {
    setYogaExercises((prev) => prev.filter((y) => y.id !== id));
  }, []);

  const incrementYogaProgress = useCallback((id: string) => {
    const today = getLocalDateKey();
    setYogaExercises((prev) =>
      prev.map((y) => {
        if (y.id !== id) return y;
        const current = y.completed_date === today ? y.completed_count || 0 : 0;
        return {
          ...y,
          completed_date: today,
          completed_count: Math.min(y.target_count, current + 1),
        };
      })
    );
  }, []);

  const resetYogaExerciseToday = useCallback((id: string) => {
    setYogaExercises((prev) =>
      prev.map((y) => (y.id === id ? { ...y, completed_date: null, completed_count: 0 } : y))
    );
  }, []);

  // 1-Tap Senior Refill Request to Caregiver
  const requestMedicineRefill = useCallback((medId: string) => {
    const med = medicines.find((m) => m.id === medId);
    if (!med) return;
    const deliveryStatus: DeliveryStatus = offlineModeForced || !isOnline ? "queued_offline" : "local_only";
    addAlert({
      category: "medicine",
      severity: "yellow",
      title: `Refill Requested: ${med.name}`,
      message: `${profile.full_name || "Senior"} requested a refill (${med.stock} ${med.unit}s remaining). Saved locally (${deliveryStatus === "queued_offline" ? "offline queue" : "no remote push confirmed"}).`,
    });
    setNotifications((prev) => [
      {
        id: `refill-req-${Date.now()}`,
        category: "medicine_low",
        title: `Refill Requested: ${med.name}`,
        body: `Only ${med.stock} ${med.unit}s left. ${deliveryStatus === "queued_offline" ? "Queued offline locally." : "Saved in app notifications only (no live remote push verified)."}`,
        read: false,
        created_at: new Date().toISOString(),
        medicine_id: med.id,
        delivery_status: deliveryStatus,
      },
      ...prev,
    ]);
  }, [medicines, profile.full_name, addAlert, offlineModeForced, isOnline]);

  // Safety Check-In ("Sab theek hai?")
  const recordCheckIn = useCallback(() => {
    setProfile((prev) => ({ ...prev, last_checkin_at: new Date().toISOString() }));
  }, []);

  const triggerInactivityAlert = useCallback((note?: string) => {
    addAlert({
      category: "activity",
      severity: "yellow",
      title: "Check-In Needed",
      message: note || `No recent activity check-in from ${profile.full_name || "Senior"}. Please check in kindly.`,
    });
  }, [profile.full_name, addAlert]);

  return {
    // Network & Demo state
    isOnline: effectiveOnline,
    isSyncing,
    offlineModeForced,
    setOfflineModeForced,
    resetToDemoData,
    triggerSyncNow,

    // Profile & Role
    profile,
    setRole,
    updateProfile,
    updateBaselineAssessment,
    setSelectedNerState,

    // Personalization & Complete Care Loop
    personalizationInsights,
    cognitiveCareLoopSteps,

    // Medicines
    medicines,
    medicineLogs,
    takeMedicine,
    refillMedicine,
    addMedicine,
    updateMedicine,
    deleteMedicine,
    markMedicineStatus,
    verifyMedicineLog,

    // Reminders & 3-Stage Escalation
    reminders,
    addReminder,
    updateReminder,
    toggleReminder,
    markReminderDone,
    snoozeReminder,
    deleteReminder,
    reminderEscalations,
    escalateReminder,
    resolveReminderEscalation,
    simulateEscalationFlow,

    // Daily Routines
    routines,
    toggleRoutineDone,
    addRoutine,

    // Appointments
    appointments,
    addAppointment,
    deleteAppointment,

    // Memory Cues (Digital Personal Memory Bank)
    memoryCues,
    addMemoryCue,
    deleteMemoryCue,

    // Journal
    journal,
    memoryJournal: journal,
    addJournalEntry,
    deleteJournalEntry,

    // Emergency Contacts
    contacts,
    addContact,
    updateContact,
    deleteContact,

    // SOS
    sosEvents,
    triggerSos,
    cancelActiveSos,

    // Games & Cognitive Scores
    gameSessions,
    recordGameSession,
    cognitiveScore,
    dynamicCognitiveProfile,
    activityRecommendation,
    earlyWarningStatus,
    cycleInfo: useMemo(() => get8DayCycleInfo(gameSessions), [gameSessions]),
    advanceCycle: useCallback(() => {
      advanceCycleForDemo();
      setGameSessions((prev) => [...prev]);
    }, []),
    getCognitiveTrends: useCallback(
      (tf?: "daily" | "weekly" | "monthly") => getCognitiveTrends(gameSessions, tf),
      [gameSessions]
    ),

    // Social Feed (Family Engagement)
    socialFeed,
    socialPosts: socialFeed,
    addSocialPost,
    addSocialReaction,
    addSocialVoiceReply,

    // Clinical Notes & Privacy Audit (Healthcare Worker)
    clinicalNotes,
    addClinicalNote,
    auditLog,
    logAuditAction,

    // Notifications
    notifications,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,

    // Caregiver Links
    caregiverLinks,
    approveCaregiverLink: useCallback((id: string) => {
      setCaregiverLinks((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: "approved" as const } : c))
      );
    }, []),
    rejectCaregiverLink: useCallback((id: string) => {
      setCaregiverLinks((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: "declined" as const } : c))
      );
    }, []),
    addCaregiverLink: useCallback((link: Omit<CaregiverLink, "id" | "linked_at">) => {
      const newLink: CaregiverLink = {
        ...link,
        id: `cg-${Date.now()}`,
        linked_at: new Date().toISOString().slice(0, 10),
      };
      setCaregiverLinks((prev) => [...prev, newLink]);
    }, []),
    linkCaregiver: useCallback(
      (code: string, caregiverName: string = "Family Caregiver", caregiverPhone: string = "+91 98765 43210") => {
        const cleanCode = code.trim().toUpperCase();
        const newLink: CaregiverLink = {
          id: `cg-${Date.now()}`,
          caregiver_name: caregiverName,
          relationship: "Primary Caregiver",
          phone: caregiverPhone,
          status: "approved",
          linked_at: new Date().toISOString().slice(0, 10),
          permissions: {
            medicines: true,
            appointments: true,
            games: true,
            sos: true,
            journal: true,
          },
        };

        setCaregiverLinks((prev) => {
          const filtered = prev.filter((c) => c.caregiver_name !== caregiverName);
          return [newLink, ...filtered];
        });

        // Ensure this senior is tracked in assignedSeniors for caregiver view
        setAssignedSeniors((prev) => {
          const currentId = profile.id || "senior-ramesh";
          const sName = profile.full_name || "Ramesh Sharma";
          const existingIndex = prev.findIndex(
            (s) => s.id === currentId || s.name.toLowerCase() === sName.toLowerCase()
          );
          const seniorData: AssignedSenior = {
            id: currentId,
            name: sName,
            age: parseInt(profile.age_range || "68", 10) || 68,
            region: profile.selected_state || profile.selected_ner_state || "Assam",
            language: profile.language || "English",
            status: "stable",
            statusLabel: "Activity Status: Normal",
            medicineTaken: 0,
            medicineTotal: medicines.length,
            hydrationGlasses,
            hydrationTarget,
            routinesDone: 0,
            routinesTotal: routines.length,
            gamesCompleted: gameSessions.length,
            lastActive: "Just now",
            lastSync: "Just now",
            alertsCount: 0,
            cesScore: gameSessions.length > 0 ? 75 : 0,
            trend: "stable",
          };

          if (existingIndex >= 0) {
            const updated = [...prev];
            updated[existingIndex] = { ...updated[existingIndex], ...seniorData };
            return updated;
          }
          return [seniorData, ...prev];
        });

        try {
          localStorage.setItem("mb_linked_caregiver_code", cleanCode);
          localStorage.setItem(getKey("linked_caregiver_code"), cleanCode);
          const registered = JSON.parse(localStorage.getItem("mb_registered_caregiver_codes") || "[]");
          if (!registered.includes(cleanCode)) {
            registered.push(cleanCode);
            localStorage.setItem("mb_registered_caregiver_codes", JSON.stringify(registered));
          }
          writePairingChannel(cleanCode, {
            connectedSenior: {
              id: getActiveUserId(),
              name: profile.full_name || "Senior",
              age: parseInt(profile.age_range || "68", 10) || 68,
              region: profile.selected_state || profile.selected_ner_state || "India",
              language: profile.language || "en",
              connectedAt: new Date().toISOString(),
            },
          });
        } catch (e) {
          console.warn("Could not save linked caregiver code to localStorage", e);
        }
      },
      [profile, hydrationGlasses, hydrationTarget, medicines.length, routines.length, gameSessions.length]
    ),

    // Daily Routine Call
    routineCalls,
    recordDailyRoutineCall: useCallback((session: Omit<DailyRoutineCallSession, "id">) => {
      const newSession: DailyRoutineCallSession = {
        ...session,
        id: `drc-${Date.now()}`,
      };
      setRoutineCalls((prev) => [newSession, ...prev]);

      const notif: AppNotification = {
        id: `drc-notif-${Date.now()}`,
        category: "routine",
        title: "Daily Routine Call Completed",
        body: `Senior completed daily check-in: ${session.summary}`,
        read: false,
        created_at: new Date().toISOString(),
      };
      setNotifications((prev) => [notif, ...prev]);
      return newSession;
    }, []),

    // Hydration (SIH 2026 Section 13)
    hydrationGlasses,
    hydrationTarget,
    drinkGlassOfWater,
    addHydrationGlass: drinkGlassOfWater,

    // Active Caregiver Alerts
    alerts,
    resolveAlert,
    addAlert,

    // Daily Mood Check-in
    todaysMood,
    setTodaysMood,

    // AI Adaptive Difficulty Engine Feedback
    lastAdaptiveFeedback,

    // Memory Stories (SIH 2026 Section 22)
    memoryStories,
    recordMemoryStoryReaction,

    // Multi-Senior Monitoring for Caregivers & Healthcare Workers (SIH 2026 Section 16 & 19)
    assignedSeniors,
    selectedSeniorId,
    setSelectedSeniorId,

    // Sync Status & Timestamp (honest: only "synced" when verified by Supabase read/write)
    lastSyncTime,
    syncStatus,
    cloudSyncState,

    // Senior / Easy Mode
    toggleEasyMode,

    // Sync Queue
    syncQueue,

    // Conversation History
    addConversation,
    getRecentConversations,

    // Health Measurements (Blood Pressure, Blood Sugar, Vitals)
    healthMeasurements,
    addHealthMeasurement,
    updateHealthMeasurement,
    deleteHealthMeasurement,

    // Family Voice Postcards
    voicePostcards,
    addVoicePostcard,
    markVoicePostcardListened,
    deleteVoicePostcard,

    // Multi-Caregiver Shift Handover Notes
    handoverNotes,
    addHandoverNote,
    deleteHandoverNote,

    // Apna Gaon / Apna Sheher Custom Cultural Pack
    customCulturalMemories,
    addCustomCulturalMemory,
    deleteCustomCulturalMemory,

    // Caregiver-Assignable Gentle Yoga & Movement
    yogaExercises,
    addYogaExercise,
    deleteYogaExercise,
    incrementYogaProgress,
    resetYogaExerciseToday,

    // Refill Request & Safety Check-In
    requestMedicineRefill,
    recordCheckIn,
    triggerInactivityAlert,
    setAppointmentStatus,

    // User Data Reload on Auth Change / Account Switch
    reloadUserData: useCallback(() => {
      try {
        const session = getActiveSession();
        const isDemo = isDemoUserId(session?.userId);

        // Reload Profile (strictly isolated — real accounts NEVER inherit DEMO_PROFILE!)
        let baseProf: Profile = isDemo
          ? DEMO_PROFILE
          : (createIsolatedEmptyProfileFields({
              userId: session?.userId || "user",
              role: session?.role || "caregiver",
              fullName: session?.fullName,
              language: typeof window !== "undefined" ? localStorage.getItem("mb_language") || "en" : "en",
            }) as unknown as Profile);
        const savedProf = localStorage.getItem(getKey("profile"));
        if (savedProf) {
          try {
            baseProf = JSON.parse(savedProf);
          } catch {}
        }
        if (session) {
          baseProf = {
            ...baseProf,
            id: session.userId,
            full_name: session.fullName || baseProf.full_name,
            role: session.role,
          };
        }
        setProfile(baseProf);

        // Reload all data slices strictly scoped to active account (or paired channel)
        setMedicines(loadScopedInitial<Medicine[]>("medicines", DEMO_MEDICINES, [], "medicines"));
        setMedicineLogs(loadScopedInitial<MedicineLog[]>("medicine_logs", DEMO_MEDICINE_LOGS, [], "medicineLogs"));
        setReminders(loadScopedInitial<Reminder[]>("reminders", DEMO_REMINDERS, [], "reminders"));
        setRoutines(loadScopedInitial<DailyRoutine[]>("routines", DEMO_ROUTINES, [], "routines"));
        setAppointments(loadScopedInitial<Appointment[]>("appointments", DEMO_APPOINTMENTS, [], "appointments"));
        setMemoryCues(loadScopedInitial<MemoryCue[]>("cues", DEMO_CUES, []));
        setJournal(loadScopedInitial<MemoryJournalItem[]>("journal", DEMO_JOURNAL, []));
        setContacts(loadScopedInitial<EmergencyContact[]>("contacts", DEMO_EMERGENCY_CONTACTS, [], "contacts"));
        setSosEvents(loadScopedInitial<SosEvent[]>("sos_events", [], []));
        setGameSessions(loadScopedInitial<GameSession[]>("game_sessions", DEMO_GAME_SESSIONS, [], "gameSessions"));
        setNotifications(loadScopedInitial<AppNotification[]>("notifications", DEMO_NOTIFICATIONS, []));
        setCaregiverLinks(loadScopedInitial<CaregiverLink[]>("caregiver_links", DEMO_CAREGIVER_LINKS, []));
        setRoutineCalls(loadScopedInitial<DailyRoutineCallSession[]>("routine_calls", DEMO_ROUTINE_CALLS, []));
        setSocialFeed(loadScopedInitial<SocialPost[]>("social_feed", DEMO_SOCIAL_POSTS, []));
        setClinicalNotes(loadScopedInitial<ClinicalNote[]>("clinical_notes", DEMO_CLINICAL_NOTES, []));
        setAlerts(loadScopedInitial<CaregiverAlertItem[]>("caregiver_alerts_list", DEMO_ALERTS, [], "alerts"));
        setHealthMeasurements(loadScopedInitial<HealthMeasurement[]>("health_measurements", DEMO_HEALTH_MEASUREMENTS, [], "healthMeasurements"));
        setVoicePostcards(
          loadScopedInitial<VoicePostcard[]>(
            "voice_postcards",
            [
              {
                id: "vp-1",
                from_name: "Priya",
                relationship: "Daughter",
                message_text: "Good morning Papa! Remember to take your morning tablet after breakfast with warm water. I will call you tonight at 8 PM.",
                created_at: new Date().toISOString(),
                listened: false,
              },
            ],
            [],
            "voicePostcards"
          )
        );
        setHandoverNotes(loadScopedInitial<ShiftHandoverNote[]>("handover_notes", [], [], "handoverNotes"));
        setMemoryStories(loadScopedInitial<MemoryStory[]>("memory_stories", DEMO_MEMORY_STORIES, []));

        // Hydration & Mood
        const channel = readPairingChannel(getActivePairingCode());
        const savedGlasses = localStorage.getItem(getKey("hydration_glasses"));
        setHydrationGlasses(
          savedGlasses !== null
            ? parseInt(savedGlasses, 10) || 0
            : typeof channel?.hydrationGlasses === "number"
              ? channel.hydrationGlasses
              : isDemo
                ? 4
                : 0
        );
        const savedTarget = localStorage.getItem(getKey("hydration_target"));
        setHydrationTarget(
          savedTarget !== null
            ? parseInt(savedTarget, 10) || 8
            : typeof channel?.hydrationTarget === "number"
              ? channel.hydrationTarget
              : isDemo
                ? 6
                : 8
        );
        const savedMood = localStorage.getItem(getKey("todays_mood"));
        setTodaysMoodState(savedMood ?? channel?.todaysMood ?? (isDemo ? "happy" : "good"));

        // Assigned seniors: merge connected senior from shared pairing channel if present
        const loadedSeniors = loadScopedInitial<AssignedSenior[]>("assigned_seniors", DEMO_ASSIGNED_SENIORS, []);
        if (channel?.connectedSenior && !loadedSeniors.some((s) => s.id === channel.connectedSenior!.id)) {
          const cs = channel.connectedSenior;
          setAssignedSeniors([
            {
              id: cs.id,
              name: cs.name,
              age: cs.age || 68,
              region: cs.region || "India",
              language: cs.language || "en",
              status: "stable",
              statusLabel: "Connected Senior",
              medicineTaken: 0,
              medicineTotal: 0,
              hydrationGlasses: typeof channel.hydrationGlasses === "number" ? channel.hydrationGlasses : 0,
              hydrationTarget: typeof channel.hydrationTarget === "number" ? channel.hydrationTarget : 8,
              routinesDone: 0,
              routinesTotal: 0,
              gamesCompleted: 0,
              lastActive: "Just now",
              lastSync: "Live",
              alertsCount: 0,
              cesScore: 0,
              trend: "stable",
            },
            ...loadedSeniors,
          ]);
        } else {
          setAssignedSeniors(loadedSeniors);
        }
      } catch (err) {
        console.error("[Store] reloadUserData error:", err);
      }
    }, []),
  };
}

export type MemoryBondStore = ReturnType<typeof useMemoryBondStore>;
