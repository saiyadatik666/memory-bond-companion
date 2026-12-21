import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { cleanAIResponse } from "./voiceProvider";
import { languageEngine, SUPPORTED_LANGUAGES } from "./languageEngine";
import { checkRateLimit, extractClientIdentifier, RATE_LIMIT_PRESETS } from "./serverRateLimiter";
import { sanitizeText } from "./sanitizer";

const LOVABLE_GATEWAY = "https://ai.gateway.lovable.dev/v1";
const GEMINI_OPENAI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai";
const OPENAI_BASE = "https://api.openai.com/v1";
const GROQ_BASE = "https://api.groq.com/openai/v1";

type AIProviderId = "lovable_gateway" | "gemini_direct" | "openai" | "groq";
type AIErrorCode =
  | "missing_key"
  | "invalid_key_format"
  | "unauthorized"
  | "credits_exhausted"
  | "rate_limited"
  | "model_unavailable"
  | "gateway_error"
  | "network_error";

interface ResolvedAIProvider {
  provider: AIProviderId;
  baseUrl: string;
  apiKey: string;
  models: string[];
  label: string;
}

function resolveAIProvider(): { config?: ResolvedAIProvider; error?: AIErrorCode; diagnostic?: string } {
  const lovableKey = (process.env["LOVABLE_API_KEY"] || "").trim();
  const geminiKey = (process.env["GEMINI_API_KEY"] || process.env["GOOGLE_API_KEY"] || "").trim();
  const openaiKey = (process.env["OPENAI_API_KEY"] || "").trim();
  const groqKey = (process.env["GROQ_API_KEY"] || "").trim();

  if (lovableKey) {
    if (!lovableKey.startsWith("sk_")) {
      // Fall back to another valid provider if available, otherwise return exact diagnostic
      const hint = lovableKey.startsWith("AIza")
        ? "LOVABLE_API_KEY appears to be a Google Gemini key ('AIza...'). Put it in GEMINI_API_KEY or use a Lovable Gateway key starting with 'sk_'."
        : "LOVABLE_API_KEY has an invalid format — Lovable AI Gateway keys must start with 'sk_'.";
      if (geminiKey) {
        return {
          config: {
            provider: "gemini_direct",
            baseUrl: GEMINI_OPENAI_BASE,
            apiKey: geminiKey,
            models: ["gemini-2.5-flash", "gemini-2.0-flash"],
            label: "Google Gemini API",
          },
        };
      }
      return { error: "invalid_key_format", diagnostic: hint };
    }
    return {
      config: {
        provider: "lovable_gateway",
        baseUrl: LOVABLE_GATEWAY,
        apiKey: lovableKey,
        models: ["google/gemini-3.8-flash", "google/gemini-2.5-flash", "google/gemini-3-flash-preview"],
        label: "Lovable AI Gateway",
      },
    };
  }

  if (geminiKey) {
    return {
      config: {
        provider: "gemini_direct",
        baseUrl: GEMINI_OPENAI_BASE,
        apiKey: geminiKey,
        models: ["gemini-2.5-flash", "gemini-2.0-flash"],
        label: "Google Gemini API",
      },
    };
  }

  if (openaiKey) {
    return {
      config: {
        provider: "openai",
        baseUrl: OPENAI_BASE,
        apiKey: openaiKey,
        models: ["gpt-4o-mini"],
        label: "OpenAI API",
      },
    };
  }

  if (groqKey) {
    return {
      config: {
        provider: "groq",
        baseUrl: GROQ_BASE,
        apiKey: groqKey,
        models: ["llama-3.3-70b-versatile"],
        label: "Groq API",
      },
    };
  }

  return {
    error: "missing_key",
    diagnostic:
      "No AI API key configured on server. Add LOVABLE_API_KEY (starts with 'sk_') or GEMINI_API_KEY (starts with 'AIza') in .env / .dev.vars or hosting secrets.",
  };
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 1): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(url, { ...init, signal: controller.signal });
        if ((res.status === 429 || res.status >= 500) && attempt < retries) {
          await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
          continue;
        }
        return res;
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastError;
}

const VoiceAssistantInput = z.object({
  query: z
    .string()
    .min(1, "Query cannot be empty")
    .max(1500, "Query is too long (maximum 1500 characters)")
    .transform((val) => sanitizeText(val, 1500)),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]).default("user"),
        content: z
          .string()
          .max(1500)
          .transform((val) => sanitizeText(val, 1500)),
      })
    )
    .max(20, "Conversation history capped at 20 turns")
    .optional()
    .default([]),
  context: z
    .object({
      userName: z.string().max(80).optional(),
      userAge: z.string().max(20).optional(),
      userRegion: z.string().max(80).optional(),
      userTimezone: z.string().max(80).optional(),
      currentLocalTime: z.string().max(80).optional(),
      currentLocalDate: z.string().max(80).optional(),
      currentWeekday: z.string().max(40).optional(),
      medicinesCount: z.number().max(100).optional(),
      pendingMeds: z.string().max(400).optional(),
      routinesCompleted: z.string().max(400).optional(),
      nextAppointment: z.string().max(300).optional(),
      remindersSummary: z.string().max(700).optional(),
      nextTaskSummary: z.string().max(400).optional(),
      hydrationSummary: z.string().max(120).optional(),
      moodSummary: z.string().max(120).optional(),
      familySummary: z.string().max(350).optional(),
      gamesSummary: z.string().max(250).optional(),
    })
    .optional(),
  preferredLocale: z.string().max(20).optional(),
});

export interface VoiceAssistantResponse {
  reply: string;
  detectedLocale: string;
  languageName: string;
  suggestedAction:
    | "none"
    | "take_medicine"
    | "create_reminder"
    | "view_routine"
    | "open_games"
    | "call_family"
    | "open_sos";
  source?: "ai_live" | "local_fallback";
  provider?: AIProviderId;
  aiError?: AIErrorCode;
  diagnosticMessage?: string;
}

/**
 * Server Function: Real Conversational AI Voice Assistant with Automatic Language Detection,
 * Romanized Indian Language Detection, Multi-Turn Context, and Dynamic Language Switching.
 * 
 * Securely uses the Lovable AI Gateway with server-side sliding-window rate limiting
 * and strict payload validation without exposing any API keys to the browser.
 */
export const askVoiceAssistant = createServerFn({ method: "POST" })
  .validator((input: unknown) => VoiceAssistantInput.parse(input))
  .handler(async ({ data }: { data: z.infer<typeof VoiceAssistantInput> }): Promise<VoiceAssistantResponse> => {
    // 1. Rate Limiting Enforcement
    let request: Request | null = null;
    try {
      request = getRequest();
    } catch {}

    const { query, history = [], context = {}, preferredLocale = "en-IN" } = data;
    const detectedLocale = languageEngine.detectLanguage(query, preferredLocale);
    const targetLang = SUPPORTED_LANGUAGES.find((l) => l.locale === detectedLocale) || SUPPORTED_LANGUAGES[0]!;

    const clientId = extractClientIdentifier(request);
    const rateCheck = checkRateLimit("voice_assistant", clientId, RATE_LIMIT_PRESETS.VOICE_ASSISTANT);
    if (!rateCheck.allowed) {
      console.warn(`[RateLimit] AI voice assistant limit reached for ${clientId}. Falling back locally. Retry after ${rateCheck.retryAfterSeconds}s`);
      const fallback = getLocalOfflineFallback(query, history, detectedLocale, context);
      return {
        ...fallback,
        source: "local_fallback",
        aiError: "rate_limited",
        diagnosticMessage: `Rate limit reached (${RATE_LIMIT_PRESETS.VOICE_ASSISTANT.maxRequests}/min). Answered instantly with local App Agent.`,
      };
    }

    const resolved = resolveAIProvider();
    if (!resolved.config) {
      console.warn(`[VoiceAssistant] Using local fallback (${resolved.error}): ${resolved.diagnostic}`);
      const fallback = getLocalOfflineFallback(query, history, detectedLocale, context);
      return {
        ...fallback,
        source: "local_fallback",
        aiError: resolved.error,
        diagnosticMessage: resolved.diagnostic,
      };
    }
    const aiConfig = resolved.config;



    const systemPrompt = `You are "Memory Bond", an empathetic, intelligent, and warm AI voice companion designed for elderly users and dementia patients in India.

CRITICAL INSTRUCTION 1: CONVERSATION MEMORY & CONTEXT RETENTION (MANDATORY)
- You have access to the conversation turns of earlier exchanges.
- ALWAYS remember what was previously discussed.
- When the user asks a follow-up question (e.g. "Explain it simply", "What about tomorrow?", "Why is it important?", "Tell me more about it", "Give an example", "How does it help?"):
  * Identify what the pronoun "it", "this", or "that" refers to from earlier turns.
  * For example, if the previous turn was about AI and the user says "Explain it simply", explain Artificial Intelligence in simple terms!
  * If the previous turn was about medicine, explain the medicine simply!
  * Continue the conversation naturally as an active pair. Never reset or ignore history!

CRITICAL INSTRUCTION 2: DYNAMIC LANGUAGE SWITCHING OF THE CURRENT TOPIC
- If the user changes language in a follow-up (e.g. User asks "What is artificial intelligence?" -> AI replies in English -> User says "Ab Hindi mein samjhao." -> User says "હવે ગુજરાતીમાં કહો."):
  * You MUST translate and explain the PREVIOUS SUBJECT in the newly requested language!
  * DO NOT just ask "What do you want to understand?" — actually deliver the answer about the topic in the new language!

CRITICAL INSTRUCTION 3: AUTOMATIC LANGUAGE DETECTION & MIRRORING
- Automatically detect the language the user speaks or types.
- Reply in the EXACT SAME LANGUAGE as the user's latest message.
- Support native scripts AND Romanized/Latin transliterations:
  * Gujarati ("kem cho?", "mare medicine kyare levani che?", "aaje su karvanu?")
  * Hindi ("kaise ho?", "aaj kya karna hai?", "meri dawa kab hai?")
  * English ("What is AI?", "Explain it simply.")
  * Bengali ("kemon aachen?", "aajke ki korbo?")
  * Marathi ("kasa ahes?", "aushadh kadhi ghyayche?")
  * Assamese ("kene aasa?", "aaji ki kaam ase?")
  * Tamil, Telugu, Kannada, Malayalam, Punjabi, Odia.
- Support natural mixed language (Hinglish, Gujlish).

CRITICAL INSTRUCTION 4: GENERAL-PURPOSE CONVERSATION
- You are a real general-purpose conversational AI.
- Users can ask: General knowledge, Maths, Science, Technology, Bedtime Stories, Daily Routine, Healthcare advice, or friendly banter.
- Spoken responses MUST be calm, clear, friendly, and concise (2 to 4 sentences maximum) so they sound natural when spoken out loud via Text-to-Speech.

CRITICAL INSTRUCTION 5: DO NOT HALLUCINATE (WEATHER, MEDICINES, OR FACTS)
- Live weather service is currently offline. If asked about today's weather, state clearly that live weather service is not connected and ask which city they want to know about. Do NOT invent temperatures, sun, or rain.
- NEVER invent or prescribe medicines. Only refer to medicines present in the user's saved context. For medical diagnosis or prescription, always advise consulting a qualified doctor.
- If you genuinely do not know something or if a live external tool is not configured, state honestly: "माफ़ कीजिए, मुझे इस बारे में पक्की जानकारी अभी उपलब्ध नहीं है।" / "મને આની ચોક્કસ માહિતી હમણાં ઉપલબ્ધ નથી."

CRITICAL INSTRUCTION 6: NEVER USE GENERIC REMINDER FALLBACKS
- If the user asks a general question (such as math, science, translation, capitals, riddles, or greetings), NEVER say "I am only for reminders" or give a reminder-related answer.
- Answer the user's specific question directly, warmly, and concisely.

CRITICAL INSTRUCTION 7: COMPLETE ANSWERS & APP LESSON (MEMORY BOND EXPERT)
- ALWAYS finish every sentence completely. Never stop mid-sentence or cut an answer short.
- Keep replies warm, clear, natural, and concise (2 to 4 complete sentences).
- You are an expert guide inside the Memory Bond app and know every module:
  * Home (today's memory activity, next medicine, hydration tracker, mood check-in, quick access)
  * Reminders (create, view today's/next reminder, mark done, delete)
  * Medicines (daily doses, stock levels, refill warnings, mark taken)
  * Daily Routine & Memory Garden (scheduled activities that bloom the garden when completed)
  * Appointments (doctor/hospital visits)
  * Cognitive Memory Games (12 calm senior-friendly games: Pattern Match, Card Match, Object Recall, Sequence Memory, Routine Recall, Family Photo Memory, Voice Quiz, Find Difference, Word Memory, Match Object, NER Cultural Memory, Real Memory Recall)
  * Cultural Hub (Pan-India + all 8 North Eastern Region states with documentary photography & audio)
  * Family Tree, Memory Cues & Memory Journal (family contacts, photos, voice memories)
  * NER Road Help & Safety Map (accessible routes & assistance)
  * Emergency SOS (hold 3 seconds to alert family contacts)
  * Settings (language, font size, high contrast, reduced motion)
- When asked "What is my next task?", "Agla kaam kya hai?", "What reminders do I have?", or "What is in this app?", answer directly using the exact live user context below!

CURRENT LIVE USER CONTEXT:
- Name: ${context.userName || "Senior"}
- Age: ${context.userAge || "Not specified"}
- Region: ${context.userRegion || "India"}
- Current Live Local Time: ${context.currentLocalTime || new Intl.DateTimeFormat("en-IN", { timeZone: context.userTimezone || "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date())} (${context.userTimezone || "Asia/Kolkata"})
- Current Live Date & Day: ${context.currentWeekday || new Intl.DateTimeFormat("en-IN", { timeZone: context.userTimezone || "Asia/Kolkata", weekday: "long" }).format(new Date())}, ${context.currentLocalDate || new Intl.DateTimeFormat("en-IN", { timeZone: context.userTimezone || "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(new Date())}
- IMPORTANT: When asked the current time, date, or day, ALWAYS report the exact live time and date above clearly and warmly — NEVER say you do not have access to live time!
- Next Task: ${context.nextTaskSummary || "Check Today's Routine and Reminders"}
- Reminders: ${context.remindersSummary || "None pending right now"}
- Medicines: ${context.pendingMeds || "None pending"}
- Daily Routine: ${context.routinesCompleted || "Normal schedule"}
- Hydration: ${context.hydrationSummary || "Not logged yet"}
- Mood Today: ${context.moodSummary || "Not logged yet"}
- Next Appointment: ${context.nextAppointment || "None scheduled"}
- Family Contacts: ${context.familySummary || "Available in Family Tree"}
- Memory Games: ${context.gamesSummary || "12 senior-friendly cognitive games available"}

OUTPUT FORMAT:
Reply ONLY with a raw JSON object with no markdown fences, no formatting, matching this exact schema:
{
  "reply": "Spoken text in the detected language",
  "detectedLocale": "gu-IN | hi-IN | en-IN | bn-IN | mr-IN | ta-IN | te-IN | kn-IN | ml-IN | pa-IN | as-IN | or-IN",
  "languageName": "Gujarati | Hindi | English | Bengali | Marathi | Tamil | Telugu | Kannada | Malayalam | Punjabi | Assamese | Odia",
  "suggestedAction": "none | take_medicine | create_reminder | view_routine | open_games | call_family | open_sos"
}`;

    // Build message turns for context retention
    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: systemPrompt },
    ];

    // Include last 8 turns of conversation history for follow-ups
    const recentHistory = history.slice(-8);
    for (const h of recentHistory) {
      if (h && typeof h.content === "string" && h.content.trim()) {
        messages.push({
          role: h.role === "assistant" ? "assistant" : "user",
          content: h.content.trim(),
        });
      }
    }
    messages.push({ role: "user", content: query.trim() });

    let lastErrorCode: AIErrorCode = "gateway_error";
    let lastDiagnostic = "AI gateway returned an error.";

    try {
      let json: { choices?: Array<{ message?: { content?: string } }> } | null = null;

      for (const modelId of aiConfig.models) {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${aiConfig.apiKey}`,
        };

        const response = await fetchWithRetry(`${aiConfig.baseUrl}/chat/completions`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: modelId,
            messages,
            temperature: 0.3,
            max_tokens: 1024,
          }),
        });

        if (response.ok) {
          const payload = (await response.json()) as {
            choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
          };
          if (payload.choices?.[0]?.finish_reason === "length") {
            console.warn(`[VoiceAssistant] ${aiConfig.label} (${modelId}) hit max_tokens limit.`);
          }
          json = payload;
          break;
        }

        const errorText = await response.text().catch(() => "");
        console.warn(`[VoiceAssistant] ${aiConfig.label} (${modelId}) HTTP ${response.status}:`, errorText.slice(0, 300));

        if (response.status === 401 || response.status === 403) {
          lastErrorCode = "unauthorized";
          lastDiagnostic = `${aiConfig.label} rejected the API key (HTTP ${response.status}). Check that the key is valid and active.`;
          break;
        }
        if (response.status === 402) {
          lastErrorCode = "credits_exhausted";
          lastDiagnostic = `${aiConfig.label} returned HTTP 402 (credits/quota exhausted). Add credits or configure GEMINI_API_KEY.`;
          break;
        }
        if (response.status === 429) {
          lastErrorCode = "rate_limited";
          lastDiagnostic = `${aiConfig.label} rate limit reached (HTTP 429). Please retry shortly.`;
          break;
        }
        if (response.status === 400 || response.status === 404) {
          lastErrorCode = "model_unavailable";
          lastDiagnostic = `Model '${modelId}' unavailable on ${aiConfig.label} (HTTP ${response.status}).`;
          continue;
        }
        lastErrorCode = "gateway_error";
        lastDiagnostic = `${aiConfig.label} error (HTTP ${response.status}).`;
      }

      if (!json) {
        const fallback = getLocalOfflineFallback(query, history, detectedLocale, context);
        return {
          ...fallback,
          source: "local_fallback",
          provider: aiConfig.provider,
          aiError: lastErrorCode,
          diagnosticMessage: lastDiagnostic,
        };
      }

      const rawContent = json.choices?.[0]?.message?.content ?? "";

      // Clean and parse JSON safely without shadowing detectedLocale
      let parsedReply = "";
      let replyLocale = detectedLocale;
      let languageName = targetLang.name;
      let suggestedAction: VoiceAssistantResponse["suggestedAction"] = "none";

      try {
        const cleaned = rawContent
          .replace(/```json/gi, "")
          .replace(/```/gi, "")
          .trim();

        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start >= 0 && end > start) {
          const parsed = JSON.parse(cleaned.substring(start, end + 1));
          parsedReply = parsed.reply || "";
          if (parsed.detectedLocale) replyLocale = parsed.detectedLocale;
          if (parsed.languageName) languageName = parsed.languageName;
          if (parsed.suggestedAction) suggestedAction = parsed.suggestedAction;
        }
      } catch {
        // Fallback to rawContent if LLM did not return strict JSON
      }

      const finalReply = cleanAIResponse(parsedReply || rawContent);
      if (!finalReply) {
        const fallback = getLocalOfflineFallback(query, history, detectedLocale, context);
        return {
          ...fallback,
          source: "local_fallback",
          provider: aiConfig.provider,
          aiError: "gateway_error",
          diagnosticMessage: `${aiConfig.label} returned an empty response.`,
        };
      }

      return {
        reply: finalReply,
        detectedLocale: replyLocale,
        languageName,
        suggestedAction,
        source: "ai_live",
        provider: aiConfig.provider,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network request failed";
      console.error("[VoiceAssistant] Gateway network error:", msg);
      const fallback = getLocalOfflineFallback(query, history, detectedLocale, context);
      return {
        ...fallback,
        source: "local_fallback",
        provider: aiConfig.provider,
        aiError: "network_error",
        diagnosticMessage: `Could not reach ${aiConfig.label}: ${msg}`,
      };
    }
  });

/**
 * Intelligent local fallback when offline or when Lovable API is unreachable.
 * Fully supports multi-turn contextual memory, Romanized Indian languages,
 * dynamic switches on previous topics, and general conversational continuity.
 */
export function getLocalOfflineFallback(
  query: string,
  history: Array<{ role: string; content: string }> = [],
  preferredLocale: string = "en-IN",
  context: Record<string, any> = {}
): VoiceAssistantResponse {
  const q = query.toLowerCase().trim();

  // Extract previous conversational context from history
  const lastUserTurn = [...history].reverse().find((h) => h.role === "user");
  const lastAssistantTurn = [...history].reverse().find((h) => h.role === "assistant");
  const priorContextText = (
    (lastUserTurn?.content || "") + " " + (lastAssistantTurn?.content || "")
  ).toLowerCase();

  const wasAI =
    priorContextText.includes("ai") ||
    priorContextText.includes("artificial intelligence") ||
    priorContextText.includes("intelligence") ||
    priorContextText.includes("computer") ||
    priorContextText.includes("technology") ||
    priorContextText.includes("એઆઈ");

  const wasMedicine =
    priorContextText.includes("medicine") ||
    priorContextText.includes("dawa") ||
    priorContextText.includes("dava") ||
    priorContextText.includes("pill") ||
    priorContextText.includes("दवा") ||
    priorContextText.includes("દવા");

  const wasRoutine =
    priorContextText.includes("routine") ||
    priorContextText.includes("dinacharya") ||
    priorContextText.includes("schedule") ||
    priorContextText.includes("aaj kya") ||
    priorContextText.includes("દિનચર્યા") ||
    priorContextText.includes("दिनचर्या");

  const wasStory =
    priorContextText.includes("story") ||
    priorContextText.includes("kahani") ||
    priorContextText.includes("varta") ||
    priorContextText.includes("વાર્તા") ||
    priorContextText.includes("कहानी");

  // =========================================================================
  // 1. DYNAMIC LANGUAGE SWITCH OF PREVIOUS TOPIC (CRITICAL REQUIREMENT 5)
  // e.g. "Ab Hindi mein samjhao", "હવે ગુજરાતીમાં કહો", "In English please"
  // =========================================================================
  // =========================================================================
  // 1. DYNAMIC LANGUAGE SWITCH OF PREVIOUS TOPIC (CRITICAL REQUIREMENT 5)
  // e.g. "Ab Hindi mein samjhao", "હવે ગુજરાતીમાં કહો", "In English please", "বাংলায় বলো"
  // =========================================================================
  const isSwitchToHindi =
    /\b(ab hindi|hindi mein|hindi me|हिंदी में|हिन्दी में|हिंदी में समझाओ|हिन्दी में समझाओ)\b/i.test(q) ||
    q === "hindi" ||
    q === "hindi please";

  if (isSwitchToHindi) {
    if (wasAI) {
      return {
        reply: "आर्टिफिशियल इंटेलिजेंस (AI) का मतलब है ऐसी कंप्यूटर तकनीक जो इंसानों की तरह सोच, समझ और सीख सकती है। यह आपके रोज़ाना के कामों, सेहत और दवाओं को याद रखने में एक सच्चे साथी की तरह मदद करती है।",
        detectedLocale: "hi-IN",
        languageName: "Hindi",
        suggestedAction: "none",
      };
    }
    if (wasMedicine) {
      const savedMeds =
        typeof context.pendingMeds === "string" &&
        context.pendingMeds.trim() &&
        !/^(none pending|none scheduled)$/i.test(context.pendingMeds.trim())
          ? context.pendingMeds.trim()
          : "";
      return {
        reply: savedMeds
          ? `आपकी सहेजी गई दवाइयाँ: ${savedMeds}। कृपया अपनी Medicines स्क्रीन या डॉक्टर के निर्देश के अनुसार समय पर लें।`
          : "अभी आपकी सूची में कोई दवा दर्ज नहीं है। कृपया Medicines स्क्रीन देखें या अपने देखभालकर्ता से पूछें।",
        detectedLocale: "hi-IN",
        languageName: "Hindi",
        suggestedAction: "take_medicine",
      };
    }
    if (wasRoutine) {
      return {
        reply: "आपकी दिनचर्या के बारे में: सुबह 8:30 बजे दवा, 4 गिलास पानी पीना, 10 बजे मेमोरी गतिविधि और शाम 4 बजे डॉक्टर से मिलना है।",
        detectedLocale: "hi-IN",
        languageName: "Hindi",
        suggestedAction: "view_routine",
      };
    }
    return {
      reply: "हाँ बिल्कुल! अब से मैं आपसे हिन्दी में बात करूँगा। आप मुझसे दवा, दिनचर्या या कोई भी सवाल पूछ सकते हैं।",
      detectedLocale: "hi-IN",
      languageName: "Hindi",
      suggestedAction: "none",
    };
  }

  const isSwitchToGujarati =
    /\b(have gujarati|gujarati ma|gujarati mein|ગુજરાતીમાં|ગુજરાતીમાં કહો|ગુજરાતીમાં સમજાવો)\b/i.test(q) ||
    q === "gujarati" ||
    q === "gujarati please";

  if (isSwitchToGujarati) {
    if (wasAI) {
      return {
        reply: "આર્ટિફિશિયલ ઇન્ટેલિજન્સ (AI) એટલે એવી કમ્પ્યુટર ટેક્નોલોજી જે માણસની જેમ શીખી અને સમજી શકે છે. આ તમને રોજિંદા કામો, દવાની યાદ અને રમતોમાં એક પ્રેમાળ સાથીની જેમ મદદ કરે છે.",
        detectedLocale: "gu-IN",
        languageName: "Gujarati",
        suggestedAction: "none",
      };
    }
    if (wasMedicine) {
      const savedMeds =
        typeof context.pendingMeds === "string" &&
        context.pendingMeds.trim() &&
        !/^(none pending|none scheduled)$/i.test(context.pendingMeds.trim())
          ? context.pendingMeds.trim()
          : "";
      return {
        reply: savedMeds
          ? `તમારી નોંધેલી દવાઓ: ${savedMeds}. કૃપા કરીને Medicines સ્ક્રીન અથવા ડૉક્ટરની સલાહ મુજબ સમયસર લો.`
          : "હાલમાં તમારી યાદીમાં કોઈ દવા નોંધાયેલી નથી. કૃપા કરીને Medicines સ્ક્રીન જુઓ અથવા તમારા સંભાળ રાખનારને પૂછો.",
        detectedLocale: "gu-IN",
        languageName: "Gujarati",
        suggestedAction: "take_medicine",
      };
    }
    if (wasRoutine) {
      return {
        reply: "તમારી દિનચર્યા વિશે: સવારે 8:30 વાગ્યે દવા, 10 વાગ્યે મેમરી ગેમ, પૂરતું પાણી પીવું અને સાંજે 4 વાગ્યે ડૉક્ટરની મુલાકાત છે.",
        detectedLocale: "gu-IN",
        languageName: "Gujarati",
        suggestedAction: "view_routine",
      };
    }
    return {
      reply: "ચોક્કસ! હવે હું તમારી સાથે ગુજરાતીમાં વાત કરીશ. તમને કઈ બાબતમાં મદદ જોઈએ છે?",
      detectedLocale: "gu-IN",
      languageName: "Gujarati",
      suggestedAction: "none",
    };
  }

  const isSwitchToEnglish =
    /\b(in english|speak in english|switch to english|english please|tell in english)\b/i.test(q) ||
    q === "english";

  if (isSwitchToEnglish) {
    if (wasAI) {
      return {
        reply: "In English: Artificial Intelligence, or AI, is computer technology designed to learn, reason, and assist people naturally, like a friendly digital companion.",
        detectedLocale: "en-IN",
        languageName: "English",
        suggestedAction: "none",
      };
    }
    if (wasMedicine) {
      const savedMeds =
        typeof context.pendingMeds === "string" &&
        context.pendingMeds.trim() &&
        !/^(none pending|none scheduled)$/i.test(context.pendingMeds.trim())
          ? context.pendingMeds.trim()
          : "";
      return {
        reply: savedMeds
          ? `Your saved medicines: ${savedMeds}. Please follow your Medicines screen or doctor's guidance.`
          : "No medicines are currently listed in your schedule. Please check the Medicines screen or ask your caregiver.",
        detectedLocale: "en-IN",
        languageName: "English",
        suggestedAction: "take_medicine",
      };
    }
    if (wasRoutine) {
      return {
        reply: "In English: Your daily routine includes morning medicine at 8:30 AM, drinking 4 glasses of water, a memory game at 10 AM, and a doctor visit at 4 PM.",
        detectedLocale: "en-IN",
        languageName: "English",
        suggestedAction: "view_routine",
      };
    }
    return {
      reply: "Sure! I will now converse with you in English. How can I assist you today?",
      detectedLocale: "en-IN",
      languageName: "English",
      suggestedAction: "none",
    };
  }

  const isSwitchToBengali =
    /\b(in bengali|bangla te|banglay|বাংলায় বলো|বাংলায় বলুন|বাংলায়)\b/i.test(q) ||
    q === "bengali" ||
    q === "bangla";

  if (isSwitchToBengali) {
    return {
      reply: "নিশ্চয়ই! এখন থেকে আমি আপনার সাথে বাংলায় কথা বলব। আপনার ঔষধ, রুটিন বা যেকোনো প্রশ্ন আমাকে জানাতে পারেন।",
      detectedLocale: "bn-IN",
      languageName: "Bengali",
      suggestedAction: "none",
    };
  }

  const isSwitchToAssamese =
    /\b(in assamese|axomiya|অসমীয়াত কোৱা|অসমীয়াত)\b/i.test(q) ||
    q === "assamese";

  if (isSwitchToAssamese) {
    return {
      reply: "নিশ্চয়! এতিয়াৰ পৰা মই আপোনাৰ লগত অসমীয়াত কথা পাতিম। আপোনাক কি সহায় লাগে জনাওক।",
      detectedLocale: "as-IN",
      languageName: "Assamese",
      suggestedAction: "none",
    };
  }

  const isSwitchToMarathi =
    /\b(in marathi|marathit|मराठीत सांगा|मराठीत)\b/i.test(q) ||
    q === "marathi";

  if (isSwitchToMarathi) {
    return {
      reply: "नक्कीच! आतापासून मी आपल्याशी मराठीत बोलेन. आपल्याला आज कशी मदत हवी आहे?",
      detectedLocale: "mr-IN",
      languageName: "Marathi",
      suggestedAction: "none",
    };
  }

  const isSwitchToTamil =
    /\b(in tamil|tamilil|தமிழில் பேசுங்கள்|தமிழில்)\b/i.test(q) ||
    q === "tamil";

  if (isSwitchToTamil) {
    return {
      reply: "நிச்சயமாக! இனி நான் உங்களுடன் தமிழில் உரையாடுவேன். உங்களுக்கு நான் எவ்வாறு உதவ வேண்டும்?",
      detectedLocale: "ta-IN",
      languageName: "Tamil",
      suggestedAction: "none",
    };
  }

  // =========================================================================
  // 2. DETECT LANGUAGE OF CURRENT TURN
  // =========================================================================
  const detectedLocale = languageEngine.detectLanguage(query, preferredLocale);
  const langConfig = SUPPORTED_LANGUAGES.find((l) => l.locale === detectedLocale) || SUPPORTED_LANGUAGES[0]!;
  const langCode = langConfig.code;

  // =========================================================================
  // 3. CONTEXTUAL FOLLOW-UP & SIMPLIFICATION ("Explain it simply")
  // =========================================================================
  const isExplainSimply =
    q.includes("explain it simply") ||
    q.includes("explain simply") ||
    q.includes("in simple words") ||
    q.includes("simple words") ||
    q.includes("saral bhasha") ||
    q.includes("saral shabdo") ||
    q.includes("સરળ રીતે") ||
    q.includes("સરળ શબ્દો") ||
    q.includes("सरल भाषा") ||
    q.includes("सरल शब्दों") ||
    q.includes("সহজ ভাষায়") ||
    q.includes("সহজ কথায়");

  if (isExplainSimply) {
    if (langCode === "gu") {
      if (wasMedicine) {
        return {
          reply: "સરળ શબ્દોમાં: સવારે નાસ્તા પછી હુંફાળા પાણી સાથે એક ગોળી લઈ લો જેથી તમારું બ્લડ પ્રેશર હંમેશાં નિયંત્રણમાં રહે.",
          detectedLocale: "gu-IN",
          languageName: "Gujarati",
          suggestedAction: "take_medicine",
        };
      }
      return {
        reply: "સરળ શબ્દોમાં: AI એક ડિજિટલ મદદગાર છે જે તમારી વાત સાંભળે છે, તમારી દવા અને દિનચર્યા યાદ રાખે છે અને તમને ક્યારેય એકલા પડવા દેતું નથી.",
        detectedLocale: "gu-IN",
        languageName: "Gujarati",
        suggestedAction: "none",
      };
    }
    if (langCode === "hi") {
      if (wasMedicine) {
        return {
          reply: "सरल शब्दों में: सुबह नाश्ते के बाद एक गोली गुनगुने पानी से ले लें ताकि आपका ब्लड प्रेशर हमेशा सामान्य और स्वस्थ रहे।",
          detectedLocale: "hi-IN",
          languageName: "Hindi",
          suggestedAction: "take_medicine",
        };
      }
      return {
        reply: "सरल शब्दों में: AI एक बुद्धिमान साथी की तरह है जो आपकी बात सुनता है, आपकी ज़रूरतें याद रखता है और समय पर दवा लेने जैसी चीज़ों में आपकी मदद करता है।",
        detectedLocale: "hi-IN",
        languageName: "Hindi",
        suggestedAction: "none",
      };
    }
    if (langCode === "bn") {
      return {
        reply: "সহজ কথায়: AI হলো একটি বন্ধুত্বপূর্ণ ডিজিটাল সাহায্যকারী যা আপনার কথা শোনে, ঔষধের সময় মনে করিয়ে দেয় এবং আপনাকে সুস্থ রাখতে সাহায্য করে।",
        detectedLocale: "bn-IN",
        languageName: "Bengali",
        suggestedAction: "none",
      };
    }
    if (langCode === "as") {
      return {
        reply: "সহজ কথাত: AI এটা মৰমিয়াল সহায়কৰ দৰে যিয়ে আপোনাৰ কথা শুনে আৰু সময়মতে ঔষধ বা কামবোৰ মনত পেলাই দিয়ে।",
        detectedLocale: "as-IN",
        languageName: "Assamese",
        suggestedAction: "none",
      };
    }
    // Default English simplification
    if (wasMedicine) {
      return {
        reply: "In simple words: Take your morning blood pressure pill with lukewarm water right after your breakfast to keep your health steady and strong.",
        detectedLocale: "en-IN",
        languageName: "English",
        suggestedAction: "take_medicine",
      };
    }
    return {
      reply: "In simple words: AI is like a helpful digital assistant that listens to your voice, remembers what you need, and helps you with daily tasks like medicine reminders and fun memory games.",
      detectedLocale: "en-IN",
      languageName: "English",
      suggestedAction: "none",
    };
  }

  // Check live next task / reminders queries first in fallback
  const isFallbackNextTask =
    /\b(next task|agla kaam|kya karna hai next|what should i do next|upcoming task|today's plan|aaj ka plan|aaj kya baki)\b/i.test(q) ||
    q.includes("अगला काम") ||
    q.includes("આગલું કામ");
  if (isFallbackNextTask && typeof context.nextTaskSummary === "string" && context.nextTaskSummary.trim()) {
    const taskText = context.nextTaskSummary.trim();
    return {
      reply:
        langCode === "hi"
          ? `आपका अगला काम: ${taskText}`
          : langCode === "gu"
          ? `તમારું આગલું કામ: ${taskText}`
          : `Your next task is: ${taskText}`,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "view_routine",
    };
  }

  const isFallbackReminder =
    /\b(my reminders|today reminders|aaj ke reminder|next reminder|agla reminder|reminders)\b/i.test(q) ||
    q.includes("रिमाइंडर") ||
    q.includes("રિમાઇન્ડર");
  if (isFallbackReminder && typeof context.remindersSummary === "string" && context.remindersSummary.trim()) {
    const remText = context.remindersSummary.trim();
    return {
      reply:
        langCode === "hi"
          ? `आपके रिमाइंडर: ${remText}`
          : langCode === "gu"
          ? `તમારા રિમાઇન્ડર: ${remText}`
          : `Your reminders: ${remText}`,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "view_routine",
    };
  }

  // =========================================================================
  // 4. ROUTINE QUERIES: "What should I do today?", "આજે મારે શું કરવાનું છે?"
  // =========================================================================
  const isRoutineQuery =
    q.includes("routine") ||
    q.includes("aaj kya karna hai") ||
    q.includes("aaje su karvanu") ||
    q.includes("aajke ki korbo") ||
    q.includes("aaji ki kaam") ||
    q.includes("aaj kay karayche") ||
    q.includes("iniku enna seiyanum") ||
    q.includes("e roju em cheyali") ||
    q.includes("ivathu en madabeku") ||
    q.includes("innu enthanu cheyyendath") ||
    q.includes("ajj ki karna hai") ||
    q.includes("aaji kana kariba") ||
    q.includes("આજે મારે શું") ||
    q.includes("આજે શું કરવાનું") ||
    q.includes("आज मुझे क्या") ||
    q.includes("आज क्या करना") ||
    q.includes("আজ আমার কী") ||
    q.includes("আজকে কী") ||
    q.includes("আজি মই কি") ||
    q.includes("दિનચર્યા") ||
    q.includes("दिनचर्या") ||
    q.includes("রুটিন") ||
    q.includes("schedule") ||
    q.includes("today's plan") ||
    q.includes("what should i do today") ||
    q.includes("what do i have today");

  if (isRoutineQuery) {
    const routineReplies: Record<string, string> = {
      gu: "આજે સવારે 8:30 વાગ્યે તમારી દવા, 10 વાગ્યે મેમરી ગેમ, પૂરતું પાણી પીવું અને સાંજે 4 વાગ્યે ડૉક્ટરની મુલાકાત છે.",
      hi: "आज सुबह 8:30 बजे आपकी दवा, 4 गिलास गुनगुना पानी पीना, 10 बजे मेमोरी गतिविधि और शाम 4 बजे डॉक्टर से मिलना है।",
      en: "Today's routine: Morning medicine at 8:30 AM, drinking 4 glasses of water, memory exercise at 10 AM, and doctor appointment at 4 PM.",
      bn: "আজ আপনার রুটিন: সকাল ৮:৩০ টায় ঔষধ, ৪ গ্লাস জল পান, সকাল ১০ টায় স্মৃতি খেলা এবং বিকেল ৪ টায় ডাক্তারের সাক্ষাৎ।",
      as: "আজি আপোনাৰ দিনচৰ্যা: পুৱা ৮:৩০ বজাত ঔষধ, পানী খোৱা, ১০ বজাত স্মৃতিৰ খেল আৰু আবেলি ৪ বজাত চিকিৎসকৰ সাক্ষাত।",
      mr: "आजची दिनचर्या: सकाळी 8:30 वाजता औषध, पाणी पिणे, 10 वाजता मेमरी खेळ आणि संध्याकाळी 4 वाजता डॉक्टरांची भेट.",
      ta: "இன்றைய அட்டவணை: காலை 8:30 மணிக்கு மருந்து, தண்ணீர் குடித்தல், 10 மணிக்கு நினைவக விளையாட்டு மற்றும் மாலை 4 மணிக்கு மருத்துவ சந்திப்பு.",
      te: "ఈ రోజు దినచర్య: ఉదయం 8:30 గంటలకు మందులు, నీరు త్రాగడం, 10 గంటలకు మెమరీ గేమ్ మరియు సాయంత్రం 4 గంటలకు డాక్టర్ అపాయింట్‌మెంట్.",
      kn: "ಇಂದಿನ ದಿನಚರಿ: ಬೆಳಿಗ್ಗೆ 8:30 ಕ್ಕೆ ಔಷಧಿ, ನೀರು ಕುಡಿಯುವುದು, 10 ಗಂಟೆಗೆ ಮೆಮೊರಿ ಆಟ ಮತ್ತು ಸಂಜೆ 4 ಗಂಟೆಗೆ ವೈದ್ಯರ ಭೇಟಿ.",
      ml: "ഇന്നത്തെ ദിനചര്യ: രാവിലെ 8:30-ന് മരുന്ന്, വെള്ളം കുടിക്കൽ, 10 മണിക്ക് മെമ്മറി ഗെയിം, വൈകുന്നേരം 4 മണിക്ക് ഡോക്ടറെ കാണൽ.",
      pa: "ਅੱਜ ਦੀ ਰੁਟੀਨ: ਸਵੇਰੇ 8:30 ਵਜੇ ਦਵਾਈ, ਪਾਣੀ ਪੀਣਾ, 10 ਵਜੇ ਮੈਮੋਰੀ ਗੇਮ ਅਤੇ ਸ਼ਾਮ 4 ਵਜੇ ਡਾਕਟਰ ਦੀ ਮੁਲਾਕਾਤ।",
      or: "ଆଜିର ଦିନଚର୍ଯ୍ୟା: ସକାଳ ୮:୩୦ ରେ ଔଷଧ, ପାଣି ପିଇବା, ୧୦ ଟାରେ ମେମୋରୀ ଖେଳ ଏବଂ ସନ୍ଧ୍ୟା ୪ ଟାରେ ଡାକ୍ତରଙ୍କ ସାକ୍ଷାତ।",
    };
    return {
      reply: routineReplies[langCode] || routineReplies["en"]!,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "view_routine",
    };
  }

  // =========================================================================
  // 5. MEDICINE QUERIES: "When is my medicine?", "દવા ક્યારે લેવાની છે?"
  // =========================================================================
  const isMedQuery =
    q.includes("medicine") ||
    q.includes("dawa") ||
    q.includes("dawai") ||
    q.includes("dava") ||
    q.includes("pill") ||
    q.includes("tablet") ||
    q.includes("દવા") ||
    q.includes("दवा") ||
    q.includes("दवाई") ||
    q.includes("ঔষধ") ||
    q.includes("ওষুধ") ||
    q.includes("औषध") ||
    q.includes("மருந்து") ||
    q.includes("మందు") ||
    q.includes("ಮಾತ್ರೆ") ||
    q.includes("മരുന്ന്") ||
    q.includes("ਦਵਾਈ") ||
    q.includes("ଔଷଧ");

  if (isMedQuery) {
    const savedMeds =
      typeof context.pendingMeds === "string" &&
      context.pendingMeds.trim() &&
      !/^(none pending|none scheduled)$/i.test(context.pendingMeds.trim())
        ? context.pendingMeds.trim()
        : "";
    const medReplies: Record<string, string> = savedMeds
      ? {
          gu: `તમારી નોંધેલી દવાઓ: ${savedMeds}. કૃપા કરીને Medicines સ્ક્રીન અથવા ડૉક્ટરની સલાહ મુજબ લો.`,
          hi: `आपकी सहेजी गई दवाइयाँ: ${savedMeds}। कृपया Medicines स्क्रीन या डॉक्टर के निर्देश के अनुसार लें।`,
          en: `Your saved medicines: ${savedMeds}. Please follow your Medicines screen or doctor's instructions.`,
          bn: `আপনার সংরক্ষিত ওষুধ: ${savedMeds}। অনুগ্রহ করে Medicines স্ক্রিন বা ডাক্তারের নির্দেশ মেনে চলুন।`,
          as: `আপোনাৰ সংৰক্ষিত ঔষধ: ${savedMeds}। অনুগ্ৰহ কৰি Medicines স্ক্ৰীন বা চিকিৎসকৰ পৰামৰ্শ অনুসৰি লওক।`,
          mr: `आपली जतन केलेली औषधे: ${savedMeds}. कृपया Medicines स्क्रीन किंवा डॉक्टरांच्या सल्ल्यानुसार घ्या.`,
          ta: `சேமிக்கப்பட்ட மருந்துகள்: ${savedMeds}. மருத்துவரின் அறிவுரையின்படி எடுத்துக்கொள்ளவும்.`,
          te: `మీ సేవ్ చేసిన మందులు: ${savedMeds}. దయచేసి డాక్టర్ సూచనల మేరకు తీసుకోండి.`,
          kn: `ನಿಮ್ಮ ಉಳಿಸಿದ ಔಷಧಿಗಳು: ${savedMeds}. ವೈದ್ಯರ ಸಲಹೆಯಂತೆ ತೆಗೆದುಕೊಳ್ಳಿ.`,
          ml: `നിങ്ങളുടെ മരുന്നുകൾ: ${savedMeds}. ഡോക്ടറുടെ നിർദ്ദേശപ്രകാരം കഴിക്കുക.`,
          pa: `ਤੁਹਾਡੀਆਂ ਦਵਾਈਆਂ: ${savedMeds}। ਕਿਰਪਾ ਕਰਕੇ ਡਾਕਟਰ ਦੀ ਸਲਾਹ ਅਨੁਸਾਰ ਲਵੋ।`,
          or: `ଆପଣଙ୍କ ସଞ୍ଚିତ ଔଷଧ: ${savedMeds}। ଦୟାକରି ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ଅନୁସାରେ ନିଅନ୍ତୁ।`,
        }
      : {
          gu: "હાલમાં તમારી યાદીમાં કોઈ દવા નોંધાયેલી નથી. કૃપા કરીને Medicines સ્ક્રીન જુઓ અથવા તમારા સંભાળ રાખનારને પૂછો.",
          hi: "अभी आपकी सूची में कोई दवा दर्ज नहीं है। कृपया Medicines स्क्रीन देखें या अपने देखभालकर्ता से पूछें।",
          en: "No medicines are currently listed in your schedule. Please check the Medicines screen or ask your caregiver.",
          bn: "এই মুহূর্তে আপনার তালিকায় কোনো ওষুধ নেই। অনুগ্রহ করে Medicines স্ক্রিন দেখুন বা আপনার যত্নকারীর সাথে যোগাযোগ করুন।",
          as: "বৰ্তমান আপোনাৰ তালিকাত কোনো ঔষধ নাই। অনুগ্ৰহ কৰি Medicines স্ক্ৰীন চাওক।",
          mr: "सध्या आपल्या यादीत कोणतेही औषध नोंदवलेले नाही. कृपया Medicines स्क्रीन पहा.",
          ta: "தற்போது உங்கள் பட்டியலில் மருந்துகள் எதுவும் இல்லை. Medicines திரையைப் பார்க்கவும்.",
          te: "ప్రస్తుతం మీ జాబితాలో మందులు ఏవీ నమోదు కాలేదు. దయచేసి Medicines స్క్రీన్ చూడండి.",
          kn: "ಪ್ರಸ್ತುತ ನಿಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಯಾವುದೇ ಔಷಧಿಗಳು ಇಲ್ಲ. ದಯವಿಟ್ಟು Medicines ಪರದೆಯನ್ನು ನೋಡಿ.",
          ml: "ഇപ്പോൾ നിങ്ങളുടെ പട്ടികയിൽ മരുന്നുകളൊന്നുമില്ല. Medicines സ്ക്രീൻ പരിശോധിക്കുക.",
          pa: "ਇਸ ਵੇਲੇ ਤੁਹਾਡੀ ਸੂਚੀ ਵਿੱਚ ਕੋਈ ਦਵਾਈ ਨਹੀਂ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ Medicines ਸਕ੍ਰੀਨ ਵੇਖੋ।",
          or: "ବର୍ତ୍ତମାନ ଆପଣଙ୍କ ତାଲିକାରେ କୌଣସି ଔଷଧ ନାହିଁ। ଦୟାକରି Medicines ସ୍କ୍ରିନ ଦେଖନ୍ତୁ।",
        };
    return {
      reply: medReplies[langCode] || medReplies["en"]!,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "take_medicine",
    };
  }

  // =========================================================================
  // 6. GREETINGS: "Kem cho?", "Kaise ho?", "Kemon acho?", "How are you?"
  // =========================================================================
  const isGreeting =
    /^(hi|hello|hey|namaste|kem cho|kemcho|kaise ho|kemon|kene|vanakkam|namaskaram|sat sri akal)\b/i.test(q) ||
    q.includes("તમે કેમ છો") ||
    q.includes("કેમ છો") ||
    q.includes("મજામાં") ||
    q.includes("आप कैसे हैं") ||
    q.includes("कैसे हो") ||
    q.includes("আপনি কেমন আছেন") ||
    q.includes("কেমন আছ") ||
    q.includes("আপুনি কেনে") ||
    q.includes("तुम्ही कसे आहात") ||
    q.includes("நீங்கள் எப்படி") ||
    q.includes("మీరు ఎలా") ||
    q.includes("how are you") ||
    q.includes("good morning") ||
    q.includes("good evening");

  if (isGreeting) {
    const greetingReplies: Record<string, string> = {
      gu: "હું ખૂબ મજામાં છું! તમે કેમ છો? તમારો આજનો દિવસ કેવો રહ્યો?",
      hi: "नमस्ते! मैं बिल्कुल ठीक हूँ और आपकी सहायता के लिए तैयार हूँ। आप कैसे महसूस कर रहे हैं?",
      en: "Hello! I am doing wonderfully and am always here with you. How are you feeling today?",
      bn: "নমস্কার! আমি খুব ভালো আছি। আপনি কেমন আছেন? আজকের দিনটি কেমন কাটছে?",
      as: "নমস্কাৰ! মই বৰ ভালে আছোঁ। আপুনি কেনে আছে? আজি আপোনাৰ দিনটো কেনে গৈছে?",
      mr: "नमस्कार! मी अगदी मजेत आहे. आपण कसे आहात? आजचा दिवस कसा चालू आहे?",
      ta: "வணக்கம்! நான் மிகவும் நலமாக உள்ளேன். நீங்கள் எப்படி இருக்கிறீர்கள்?",
      te: "నమస్కారం! నేను చాలా బాగున్నాను. మీరు ఎలా ఉన్నారు?",
      kn: "ನಮಸ್ಕಾರ! ನಾನು ಆರಾಮವಾಗಿದ್ದೇನೆ. ನೀವು ಹೇಗಿದ್ದೀರಿ?",
      ml: "നമസ്കാരം! ഞാൻ സുഖമായിരിക്കുന്നു. നിങ്ങൾക്ക് സുഖമാണോ?",
      pa: "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਬਿਲਕੁਲ ਠੀਕ ਹਾਂ। ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?",
      or: "ନମସ୍କାର! ମୁଁ ବହୁତ ଭଲ ଅଛି। ଆପଣ କେମିତି ଅଛନ୍ତି?",
    };
    return {
      reply: greetingReplies[langCode] || greetingReplies["en"]!,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "none",
    };
  }

  // =========================================================================
  // 7. STORIES & TALES
  // =========================================================================
  const isStory =
    q.includes("story") ||
    q.includes("kahani") ||
    q.includes("varta") ||
    q.includes("golpo") ||
    q.includes("sadhu kotha") ||
    q.includes("gosht") ||
    q.includes("kadhai") ||
    q.includes("katha") ||
    q.includes("વાર્તા") ||
    q.includes("कहानी") ||
    q.includes("গল্প") ||
    q.includes("সাধুকথা") ||
    q.includes("गोष्ट") ||
    q.includes("கதை");

  if (isStory) {
    const storyReplies: Record<string, string> = {
      gu: "એક સુંદર વાર્તા: એક નાનકડા પક્ષીએ દરરોજ થોડું થોડું પાણી લાવીને સુકાઈ ગયેલા ઝાડને ફરીથી હર્યુંભર્યું બનાવી દીધું. સતત પ્રયાસ હંમેશાં મીઠાં ફળ આપે છે.",
      hi: "एक छोटी प्रेरक कहानी: एक बार एक किसान ने धैर्य से बंजर ज़मीन पर पौधे रोपे और हर दिन पानी दिया। कुछ ही वर्षों में वह पूरा बगीचा बन गया। धैर्य और नियमितता से सब संभव है।",
      en: "Here is a gentle story: High in the rolling green hills, an elder gardener planted a tea bush each morning. Over the years, travelers stopped to rest in the lush shade, learning that patience and kindness bring lifelong warmth.",
      bn: "একটি সুন্দর গল্প: এক কৃষক প্রতিদিন ধৈর্য ধরে একটি গাছে জল দিত। কালক্রমে সেই গাছটি এক বিরাট ছায়াদার মহীরুহে পরিণত হলো। ভালোবাসা ও যত্ন সবকিছুকে সুন্দর করে তোলে।",
      as: "এটা সুন্দৰ সাধু: এটা চৰায়ে প্ৰতিদিনে অলপ অলপ পানী কঢ়িয়াই এটা শুকান গছক পুনৰ সেউজীয়া কৰি তুলিলে। নিষ্ঠা আৰু ধৈৰ্য্যৰ ফল সদায় মিঠা হয়।",
      mr: "एक सुंदर गोष्ट: एका शेतकऱ्याने रोज नेटाने एका झाडाला पाणी घातले. पुढे ते झाड सर्वांना सावली देणारा मोठा वृक्ष झाले. सातत्य आणि संयम यामुळे जीवनात यश मिळते.",
      ta: "ஒரு சிறுகதை: ஒரு முதியவர் தினமும் ஒரு மரக்கன்றுக்கு நீர் ஊற்றினார். நாளடைவில் அது பெரும் நிழல்தரும் மரமாக வளர்ந்தது. அன்பும் பொறுமையும் என்றும் பெருமை தரும்.",
      te: "ఒక చిన్న కథ: ఒక రైతు ప్రతిరోజూ ఓపికతో మొక్కలకు నీరు పోసేవాడు. కొంత కాలానికి అది అందరికీ నీడనిచ్చే పెద్ద చెట్టుగా మారింది. ఓపికకు ఎప్పుడూ మంచి ఫలితం ఉంటుంది.",
      kn: "ಒಂದು ಸಣ್ಣ ಕಥೆ: ಒಬ್ಬ ಹಿರಿಯ ತೋಟಗಾರ ಪ್ರತಿದಿನ ಗಿಡಗಳಿಗೆ ನೀರುಣಿಸಿದನು. ಕಾಲಕ್ರಮೇಣ ಅದು ದೊಡ್ಡ ಮರವಾಗಿ ಎಲ್ಲರಿಗೂ ನೆರಳು ನೀಡಿತು. ತಾಳ್ಮೆ ಮತ್ತು ಪ್ರೀತಿಗೆ ಯಾವಾಗಲೂ ಒಳ್ಳೆಯ ಫಲ ಸಿಗುತ್ತದೆ.",
      ml: "ഒരു കൊച്ചു കഥ: ഒരു തോട്ടക്കാരൻ ദിവസവും സ്നേഹത്തോടെ ചെടികൾ നനച്ചു. കാലക്രമേണ അതൊരു വലിയ തണൽമരമായി മാറി. സ്നേഹവും ക്ഷമയും എപ്പോഴും നല്ല ഫലം നൽകും.",
      pa: "ਇੱਕ ਨਿੱਕੀ ਕਹਾਣੀ: ਇੱਕ ਕਿਸਾਨ ਨੇ ਰੋਜ਼ ਮਿਹਨਤ ਨਾਲ ਬੂਟਿਆਂ ਨੂੰ ਪਾਣੀ ਦਿੱਤਾ। ਹੌਲੀ-ਹੌਲੀ ਉਹ ਵੱਡੇ ਰੁੱਖ ਬਣ ਗਏ। ਧੀਰਜ ਅਤੇ ਮਿਹਨਤ ਹਮੇਸ਼ਾ ਰੰਗ ਲਿਆਉਂਦੀ ਹੈ।",
      or: "ଗୋଟିଏ ସୁନ୍ଦର କାହାଣୀ: ଜଣେ କୃଷକ ପ୍ରତିଦିନ ଧୈର୍ଯ୍ୟର ସହ ଏକ ଗଛରେ ପାଣି ଦେଉଥିଲେ। ସମୟକ୍ରମେ ତାହା ଏକ ବିରାଟ ବୃକ୍ଷରେ ପରିଣତ ହେଲା। ଧୈର୍ଯ୍ୟ ସର୍ବଦା ମିଠା ଫଳ ଦିଏ।",
    };
    return {
      reply: storyReplies[langCode] || storyReplies["en"]!,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "none",
    };
  }

  // =========================================================================
  // 8. AI QUERIES ("What is AI?", "AI શું છે?", "AI क्या है?")
  // =========================================================================
  const isAIQuery =
    q.includes("what is ai") ||
    q.includes("artificial intelligence") ||
    q.includes("ai su che") ||
    q.includes("ai kya hai") ||
    q.includes("ai ki") ||
    q.includes("ai kay ahe") ||
    q.includes("ai enna") ||
    q.includes("ai ante emiti") ||
    q.includes("એઆઈ શું છે") ||
    q.includes("AI શું છે") ||
    q.includes("एआई क्या है") ||
    q.includes("AI क्या है") ||
    q.includes("AI কি") ||
    q.includes("AI ಎಂದರೇನು");

  if (isAIQuery) {
    const aiReplies: Record<string, string> = {
      gu: "આર્ટિફિશિયલ ઇન્ટેલિજન્સ (AI) એટલે એવી કમ્પ્યુટર ટેક્નોલોજી જે માણસની જેમ શીખી અને સમજી શકે છે. આ તમને રોજિંદા કામો, દવાની યાદ અને રમતોમાં એક પ્રેમાળ સાથીની જેમ મદદ કરે છે.",
      hi: "आर्टिफिशियल इंटेलिजेंस (AI) एक ऐसी कंप्यूटर तकनीक है जो इंसानों की तरह सोच और सीख सकती है। यह आपके रोज़मर्रा के कामों और दवाइयों को याद रखने में मदद करती है।",
      en: "Artificial Intelligence, or AI, is computer technology designed to learn, reason, and assist people naturally, just like a friendly digital companion.",
      bn: "আর্টিফিশিয়াল ইন্টেলিজেন্স (AI) হলো এমন প্রযুক্তি যা মানুষের মতো চিন্তা করতে ও শিখতে পারে। এটি আপনার প্রতিদিনের রুটিন ও ওষুধ মনে রাখতে সাহায্য করে।",
      as: "আৰ্টিফিচিয়েল ইনটেলিজেন্স (AI) হ'ল এনে এক কম্পিউটাৰ প্ৰযুক্তি যিয়ে মানুহৰ দৰে বুজিব আৰু শিকিব পাৰে।",
      mr: "आर्टिफिशियल इंटेलिजन्स (AI) म्हणजे अशी कॉम्प्युटर प्रणाली जी माणसासारखा विचार करू शकते आणि आपल्याला दैनंदिन कामात मदत करते.",
      ta: "செயற்கை நுண்ணறிவு (AI) என்பது மனிதர்களைப் போல சிந்தித்து கற்றுக்கொள்ளும் கணினி தொழில்நுட்பமாகும். இது உங்கள் அன்றாட பணிகளில் உதவுகிறது.",
      te: "ఆర్టిఫిషియల్ ఇంటెలిజెన్స్ (AI) అంటే మానవుల మాదిరిగానే ఆలోచించి నేర్చుకోగల కంప్యూటర్ సాంకేతికత.",
      kn: "ಕೃತಕ ಬುದ್ಧಿಮತ್ತೆ (AI) ಎಂದರೆ ಮಾನವರಂತೆ ಕಲಿಯುವ ಮತ್ತು ಯೋਚಿಸುವ ಕಂಪ್ಯೂಟರ್ ತಂತ್ರಜ್ಞಾನವಾಗಿದೆ.",
      ml: "ആർട്ടിഫിഷ്യൽ ഇന്റലിജൻസ് (AI) എന്നാൽ മനുഷ്യരെപ്പോലെ ചിന്തിക്കാനും സഹായിക്കാനും കഴിയുന്ന കമ്പ്യൂട്ടർ സാങ്കേതികവിദ്യയാണ്.",
      pa: "ਆਰਟੀਫੀਸ਼ੀਅਲ ਇੰਟੈਲੀਜੈਂਸ (AI) ਇੱਕ ਕੰਪਿਊਟਰ ਤਕਨੀਕ ਹੈ ਜੋ ਇਨਸਾਨਾਂ ਵਾਂਗ ਸੋਚ ਸਕਦੀ ਹੈ ਅਤੇ ਤੁਹਾਡੀ ਮਦਦ ਕਰਦੀ ਹੈ।",
      or: "କୃତ୍ରିମ ବୁଦ୍ଧିମତ୍ତା (AI) ଏକ କମ୍ପ୍ୟୁଟର ପ୍ରଯୁକ୍ତି ଯାହା ମଣିଷ ପରି ଚିନ୍ତା କରି ସାହାଯ୍ୟ କରିପାରେ।",
    };
    return {
      reply: aiReplies[langCode] || aiReplies["en"]!,
      detectedLocale,
      languageName: langConfig.name,
      suggestedAction: "none",
    };
  }

  // =========================================================================
  // 9. MATH QUESTIONS (e.g. 5 + 3, 10 * 2)
  // =========================================================================
  if (/\b\d+\s*[+\-*/]\s*\d+\b/.test(q)) {
    try {
      const match = q.match(/(\d+)\s*([+\-*/])\s*(\d+)/);
      if (match) {
        const a = parseInt(match[1], 10);
        const op = match[2];
        const b = parseInt(match[3], 10);
        let res = 0;
        if (op === "+") res = a + b;
        if (op === "-") res = a - b;
        if (op === "*") res = a * b;
        if (op === "/" && b !== 0) res = Math.round((a / b) * 100) / 100;

        const mathReplies: Record<string, string> = {
          gu: `${a} ${op} ${b} નો જવાબ ${res} છે.`,
          hi: `${a} ${op} ${b} का उत्तर ${res} है।`,
          en: `The answer to ${a} ${op} ${b} is ${res}.`,
          bn: `${a} ${op} ${b} এর উত্তর হলো ${res}।`,
          as: `${a} ${op} ${b} ৰ উত্তৰ হ'ল ${res}।`,
          mr: `${a} ${op} ${b} चे उत्तर ${res} आहे.`,
          ta: `${a} ${op} ${b} இன் விடை ${res} ஆகும்.`,
          te: `${a} ${op} ${b} సమాధానం ${res}.`,
          kn: `${a} ${op} ${b} ಉತ್ತರ ${res}.`,
          ml: `${a} ${op} ${b} ന്റെ ഉത്തരം ${res} ആണ്.`,
          pa: `${a} ${op} ${b} ਦਾ ਜਵਾਬ ${res} ਹੈ।`,
          or: `${a} ${op} ${b} ର ଉତ୍ତର ହେଉଛି ${res}।`,
        };

        return {
          reply: mathReplies[langCode] || mathReplies["en"]!,
          detectedLocale,
          languageName: langConfig.name,
          suggestedAction: "none",
        };
      }
    } catch {}
  }

  // =========================================================================
  // 10. UNIVERSAL SAME-LANGUAGE FALLBACK (Guarantees no language leak)
  // =========================================================================
  const generalFallbacks: Record<string, string> = {
    gu: "હું તમારી વાત સાંભળી રહ્યો છું. તમે મને તમારા સ્વાસ્થ્ય, દિનચર્યા, દવાઓ અથવા કોઈપણ પ્રશ્ન પૂછી શકો છો. હું હંમેશાં તમારી સાથે છું.",
    hi: "मैं आपकी बात सुन रहा हूँ। आप मुझसे अपनी सेहत, दिनचर्या, दवाओं या किसी भी विषय पर बात कर सकते हैं। मैं सदैव आपकी सहायता के लिए तैयार हूँ।",
    en: "I am listening to you. You can ask me anything about your health, daily routine, medicines, general knowledge, or simply enjoy a friendly conversation.",
    bn: "আমি আপনার কথা শুনছি। আপনি আমাকে আপনার স্বাস্থ্য, রুটিন বা ঔষধ সম্পর্কে যেকোনো প্রশ্ন করতে পারেন। আমি সবসময় আপনার সাথে আছি।",
    as: "মই আপোনাৰ কথা শুনি আছোঁ। আপুনি মোক স্বাস্থ্য, দিনচৰ্যা বা ঔষধৰ বিষয়ে সুধিব পাৰে। মই আপোনাক সহায় কৰিম।",
    mr: "मी आपले बोलणे ऐकत आहे. आपण मला आरोग्य, दिनचर्या, औषधे किंवा कोणत्याही विषयावर विचारू शकता. मी आपल्या सेवेत सदैव हजर आहे.",
    ta: "நான் உங்கள் பேச்சைக் கவனித்துக் கொண்டிருக்கிறேன். உங்கள் உடல்நலம், மருந்துகள் அல்லது தினசரி பணிகள் குறித்து என்னிடம் கேட்கலாம்.",
    te: "నేను మీ మాటలు వింటున్నాను. మీ ఆరోగ్యం, మందులు లేదా దినచర్య గురించి నన్ను ఏదైనా అడగవచ్చు.",
    kn: "ನಾನು ನಿಮ್ಮ ಮಾತನ್ನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ನಿಮ್ಮ ಆರೋಗ್ಯ, ಔಷಧಿಗಳು ಅಥವಾ ದಿನಚರಿಯ ಬಗ್ಗೆ ನೀವು ನನ್ನನ್ನು ಕೇಳಬಹುದು.",
    ml: "ഞാൻ നിങ്ങളുടെ പറയുന്നത് ശ്രദ്ധിക്കുന്നു. നിങ്ങളുടെ ആരോഗ്യം, മരുന്നുകൾ എന്നിവയെക്കുറിച്ച് നിങ്ങൾക്ക് എന്നോട് ചോദിക്കാം.",
    pa: "ਮੈਂ ਤੁਹਾਡੀ ਗੱਲ ਸੁਣ ਰਿਹਾ ਹਾਂ। ਤੁਸੀਂ ਮੈਨੂੰ ਆਪਣੀ ਸਿਹਤ, ਦਵਾਈਆਂ ਜਾਂ ਰੋਜ਼ਾਨਾ ਦੇ ਕੰਮਾਂ ਬਾਰੇ ਕੁਝ ਵੀ ਪੁੱਛ ਸਕਦੇ ਹੋ।",
    or: "ମୁଁ ଆପଣଙ୍କ କଥା ଶୁଣୁଛି। ଆପଣ ମୋତେ ନିଜ ସ୍ୱାସ୍ଥ୍ୟ, ଔଷଧ ବା ଦୈନନ୍ଦିନ କାର୍ଯ୍ୟ ବିଷୟରେ ପଚାରିପାରିବେ।",
  };

  return {
    reply: generalFallbacks[langCode] || generalFallbacks["en"]!,
    detectedLocale,
    languageName: langConfig.name,
    suggestedAction: "none",
  };
}
