import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { checkRateLimit, extractClientIdentifier, RATE_LIMIT_PRESETS, RateLimitExceededError } from "./serverRateLimiter";

const ALLOWED_MIME_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/aac",
] as const;

const ProcessInput = z.object({
  // Maximum 8MB base64 audio payload to prevent memory inflation / buffer DoS
  audioBase64: z
    .string()
    .min(32, "Recording is too short")
    .max(8 * 1024 * 1024, "Recording exceeds maximum size (8MB)"),
  mimeType: z.enum(ALLOWED_MIME_TYPES).default("audio/webm"),
  language: z.string().max(10).optional(),
});

const GATEWAY = "https://ai.gateway.lovable.dev/v1";
const OPENAI_BASE = "https://api.openai.com/v1";
const GEMINI_OPENAI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai";

function resolveVoiceMemoryConfig() {
  const lovableKey = (process.env["LOVABLE_API_KEY"] || "").trim();
  const openaiKey = (process.env["OPENAI_API_KEY"] || "").trim();
  const geminiKey = (process.env["GEMINI_API_KEY"] || process.env["GOOGLE_API_KEY"] || "").trim();

  if (lovableKey) {
    if (!lovableKey.startsWith("sk_")) {
      const hint = lovableKey.startsWith("AIza")
        ? "LOVABLE_API_KEY appears to be a Google Gemini key ('AIza...'). Move it to GEMINI_API_KEY or set a Lovable Gateway key starting with 'sk_'."
        : "LOVABLE_API_KEY is invalid — Lovable AI Gateway keys must start with 'sk_'.";
      if (!openaiKey) {
        throw new Error(`AI transcription config error: ${hint}`);
      }
    } else {
      return {
        sttUrl: `${GATEWAY}/audio/transcriptions`,
        sttKey: lovableKey,
        sttModel: "google/gemini-3.5-transcribe",
        chatUrl: `${GATEWAY}/chat/completions`,
        chatKey: lovableKey,
        chatModels: ["google/gemini-3.8-flash", "google/gemini-2.5-flash", "google/gemini-3-flash-preview"],
        providerLabel: "Lovable AI Gateway",
      };
    }
  }

  if (openaiKey) {
    return {
      sttUrl: `${OPENAI_BASE}/audio/transcriptions`,
      sttKey: openaiKey,
      sttModel: "whisper-1",
      chatUrl: `${OPENAI_BASE}/chat/completions`,
      chatKey: openaiKey,
      chatModels: ["gpt-4o-mini"],
      providerLabel: "OpenAI API",
    };
  }

  if (geminiKey) {
    throw new Error(
      "AI transcription requires LOVABLE_API_KEY ('sk_...') or OPENAI_API_KEY ('sk-...'). GEMINI_API_KEY alone does not support the /audio/transcriptions upload endpoint.",
    );
  }

  throw new Error(
    "AI transcription is not configured. Add LOVABLE_API_KEY (starts with 'sk_') or OPENAI_API_KEY in .env / .dev.vars or hosting secrets.",
  );
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 1): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, init);
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
    }
  }
  throw lastErr;
}

function extFor(mime: string): string {
  const base = mime.split(";")[0];
  const map: Record<string, string> = {
    "audio/webm": "webm",
    "audio/mp4": "mp4",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/ogg": "ogg",
  };
  return map[base ?? ""] ?? "webm";
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.includes(",") ? b64.slice(b64.indexOf(",") + 1) : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Transcribe a recorded voice memory in any supported language and return a
 * short Gujarati summary of what was said.
 * 
 * Protected by sliding-window rate limiting, audio payload bounds, and MIME verification.
 */
export const processVoiceMemory = createServerFn({ method: "POST" })
  .validator((input: unknown) => ProcessInput.parse(input))
  .handler(async ({ data }: { data: z.infer<typeof ProcessInput> }) => {
    // 1. Rate Limiting Check
    let request: Request | null = null;
    try {
      request = getRequest();
    } catch {}

    const clientId = extractClientIdentifier(request);
    const rateCheck = checkRateLimit("voice_memory", clientId, RATE_LIMIT_PRESETS.VOICE_TRANSCRIPTION);
    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(
        `Too many audio recordings sent. Please wait ${rateCheck.retryAfterSeconds} seconds before saving another voice memory.`,
        rateCheck.retryAfterSeconds
      );
    }

    const config = resolveVoiceMemoryConfig();

    const bytes = base64ToBytes(data.audioBase64);
    if (bytes.byteLength < 2048) {
      throw new Error("That recording was too short — please try again.");
    }

    const form = new FormData();
    form.append("model", config.sttModel);
    form.append(
      "file",
      new Blob([bytes as unknown as BlobPart], { type: data.mimeType }),
      `memory.${extFor(data.mimeType)}`,
    );
    // Bare ISO-639-1 only; skip anything else so the model auto-detects.
    const lang = (data.language ?? "").slice(0, 2).toLowerCase();
    if (/^(en|hi|as|bn|gu|mr|or|pa|ta|te|kn|ml)$/.test(lang)) {
      form.append("language", lang);
    }

    const sttRes = await fetchWithRetry(config.sttUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.sttKey}` },
      body: form,
    });
    if (!sttRes.ok) {
      const errBody = await sttRes.text().catch(() => "");
      console.warn(`[VoiceMemory] ${config.providerLabel} STT error (${sttRes.status}):`, errBody.slice(0, 300));
      if (sttRes.status === 401 || sttRes.status === 403) {
        throw new Error(`API key rejected by ${config.providerLabel} (HTTP ${sttRes.status}). Check that your key is valid and active.`);
      }
      if (sttRes.status === 402) {
        throw new Error(`${config.providerLabel} credits exhausted (HTTP 402). Please add credits to continue transcribing.`);
      }
      if (sttRes.status === 429) {
        throw new Error(`${config.providerLabel} rate limit reached (HTTP 429). Please wait a moment and try again.`);
      }
      throw new Error(`Voice transcription failed on ${config.providerLabel} (HTTP ${sttRes.status}). Please try again.`);
    }
    const sttJson = (await sttRes.json()) as { text?: string };
    const transcript = (sttJson.text ?? "").trim();
    if (!transcript) {
      return { transcript: "", summaryGu: "", title: "" };
    }

    const geminiFallbackKey = (process.env["GEMINI_API_KEY"] || process.env["GOOGLE_API_KEY"] || "").trim();
    const summaryTargets = [
      ...config.chatModels.map((model) => ({
        url: config.chatUrl,
        key: config.chatKey,
        model,
        label: config.providerLabel,
      })),
      ...(geminiFallbackKey && config.chatUrl !== `${GEMINI_OPENAI_BASE}/chat/completions`
        ? [
            {
              url: `${GEMINI_OPENAI_BASE}/chat/completions`,
              key: geminiFallbackKey,
              model: "gemini-2.5-flash",
              label: "Google Gemini API",
            },
          ]
        : []),
    ];

    let chatJson: { choices?: { message?: { content?: string } }[] } | null = null;
    let lastChatStatus = 0;
    for (const target of summaryTargets) {
      const chatRes = await fetchWithRetry(target.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${target.key}`,
        },
        body: JSON.stringify({
          model: target.model,
          messages: [
            {
              role: "system",
              content:
                "You help elderly users keep a memory journal. You receive a spoken memory in any Indian language. Reply ONLY with JSON: {\"title\": string, \"summary_gu\": string}. 'title' is a short 3-6 word title in Gujarati. 'summary_gu' is a warm 2-3 sentence summary of the memory written in Gujarati script. Never add extra keys or text.",
            },
            { role: "user", content: transcript },
          ],
        }),
      });
      if (chatRes.ok) {
        chatJson = (await chatRes.json()) as { choices?: { message?: { content?: string } }[] };
        break;
      }
      lastChatStatus = chatRes.status;
      console.warn(`[VoiceMemory] ${target.label} (${target.model}) summary error (${chatRes.status})`);
      if (chatRes.status === 401 || chatRes.status === 402 || chatRes.status === 403 || chatRes.status === 429) {
        continue;
      }
    }
    if (!chatJson) {
      throw new Error(
        `Could not generate memory summary (HTTP ${lastChatStatus || "error"}). Your audio was recorded safely — please try again.`,
      );
    }
    const raw = chatJson.choices?.[0]?.message?.content ?? "";
    let title = "";
    let summaryGu = "";
    try {
      const jsonText = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
      const parsed = JSON.parse(jsonText) as { title?: string; summary_gu?: string };
      title = (parsed.title ?? "").trim();
      summaryGu = (parsed.summary_gu ?? "").trim();
    } catch {
      summaryGu = raw.trim();
    }

    return { transcript, summaryGu, title };
  });
