// Tiny static file server for local preview of Digital Saathi.
// No build step: the site is plain HTML, CSS and JavaScript.
//
// It also exposes same-origin endpoints, so the browser never sees a
// third-party URL or any credential:
//   GET  /api/tts        text -> speech audio in the chosen language
//   POST /api/ask        the AI Teacher's question -> answer
//   POST /api/stt        recorded speech -> text in the spoken language
//   GET  /api/ai-status  which AI provider is active (for the UI)
//
// AI providers (a local .env file is read automatically by Bun):
//   1. AI_API_KEY        an OpenAI-compatible key. Works with OpenAI,
//                        Groq, OpenRouter, Together, Z.ai and similar.
//      AI_BASE_URL       optional, e.g. https://api.groq.com/openai/v1
//      AI_MODEL          optional chat model
//      AI_STT_MODEL      optional transcription model
//   2. GEMINI_API_KEY    Google AI Studio key (free tier); chat and audio
//                        transcription both use Gemini.
//   3. No key at all:    the public Kilo AI Gateway (free models, about
//                        200 requests/hour per IP) answers typed questions,
//                        clearly reported as "free-fallback" by /api/ai-status.
//                        Reliable microphone transcription needs a key above;
//                        without one the browser's own recogniser is used.
//   Set AI_FREE_FALLBACK=0 to disable the keyless chat fallback.
import { join, normalize } from "node:path";
import { tmpdir } from "node:os";
import { existsSync, unlinkSync } from "node:fs";
import { handleAuth } from "./auth.ts";

const root = import.meta.dir;
// Prefer an explicit fixed port so the preview URL is predictable.
const ports = (process.env.PORT || "4173")
  .split(",")
  .map((value) => Number(value.trim()))
  .filter((value) => Number.isInteger(value) && value > 0 && value < 65536);
if (!ports.length) ports.push(4173);
// Loopback by default. Set HOST=0.0.0.0 only to test from a phone on the
// same Wi-Fi; the browser must then open http://<computer-ip>:<port>/.
const hostname = process.env.HOST || "127.0.0.1";

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogg": "video/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".vtt": "text/vtt; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

/* ---------------- shared language facts ---------------- */

const LANGS = new Set(["en", "hi", "kn", "te", "ta"]);
const LANG_NAME: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  kn: "Kannada",
  te: "Telugu",
  ta: "Tamil",
};
const LANG_SCRIPT: Record<string, string> = {
  en: "English (Latin letters)",
  hi: "Hindi (Devanagari script, हिंदी)",
  kn: "Kannada (Kannada script, ಕನ್ನಡ)",
  te: "Telugu (Telugu script, తెలుగు)",
  ta: "Tamil (Tamil script, தமிழ்)",
};

/* Letter ranges of the four Indian scripts, used to verify the answer language. */
const SCRIPT_RANGE: Record<string, [number, number]> = {
  hi: [0x0900, 0x097f],
  kn: [0x0c80, 0x0cff],
  te: [0x0c00, 0x0c7f],
  ta: [0x0b80, 0x0bff],
};

function scriptCounts(text: string) {
  let latin = 0;
  const indic: Record<string, number> = { hi: 0, kn: 0, te: 0, ta: 0 };
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      latin++;
      continue;
    }
    for (const key of Object.keys(SCRIPT_RANGE)) {
      const [from, to] = SCRIPT_RANGE[key];
      if (code >= from && code <= to) {
        indic[key]++;
        break;
      }
    }
  }
  return { latin, indic };
}

/*
 * True when the reply is not written in the selected language.
 * Product names such as UPI or WhatsApp are Latin and that is fine; the check
 * only fails when another script is the main one or no target letter appears.
 */
function languageMiss(lang: string, text: string): boolean {
  const { latin, indic } = scriptCounts(text);
  const indicTotal = indic.hi + indic.kn + indic.te + indic.ta;
  // English answers must not contain another script.
  if (lang === "en") return indicTotal > 0;
  const target = indic[lang] || 0;
  if (target === 0) return true;
  // Any reply in another Indian script is a miss, even one stray word.
  const other = indicTotal - target;
  if (other > 0) return true;
  // English instructions must not dominate the answer.
  return target < latin;
}

/* Old question/answer pairs in another language must not pull the model to that language. */
function keepTurnsForLanguage(lang: string, turns: Turn[]): Turn[] {
  const out: Turn[] = [];
  for (const turn of turns) {
    if (turn.role === "user") {
      out.push(turn);
    } else if (!languageMiss(lang, turn.content)) {
      out.push(turn);
    } else if (out.length && out[out.length - 1].role === "user") {
      // Drop the old user question that belongs to this wrong-language answer.
      out.pop();
    }
  }
  return out;
}

/* ---------------- speech synthesis ---------------- */

const TTS_MAX_TEXT = 900;
const TTS_CHUNK = 170;
const TTS_SPEED_DEFAULT = 0.85;
const TTS_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Repeat answers and "Repeat" play instantly from here.
const ttsCache = new Map<string, Uint8Array>();
const TTS_CACHE_LIMIT = 120;

function clampSpeed(value: string | null): string {
  const n = Number(value);
  if (!isFinite(n) || n <= 0) return String(TTS_SPEED_DEFAULT);
  return String(Math.min(1.2, Math.max(0.6, Math.round(n * 100) / 100)));
}

function splitForSpeech(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.split(/(?<=[.!?।॥])\s+/);
  const parts: string[] = [];
  for (const sentence of sentences) {
    let rest = sentence.trim();
    if (!rest) continue;
    while (rest.length > TTS_CHUNK) {
      let cut = rest.lastIndexOf(" ", TTS_CHUNK);
      if (cut < 60) cut = TTS_CHUNK;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) parts.push(rest);
  }
  return parts;
}

async function synthesize(lang: string, text: string, speed: string): Promise<Uint8Array | null> {
  const url =
    "https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx" +
    `&tl=${encodeURIComponent(lang)}&ttsspeed=${encodeURIComponent(speed)}` +
    `&q=${encodeURIComponent(text)}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        // No Referer header: the speech service rejects requests that carry one.
        headers: { "user-agent": TTS_UA, accept: "audio/mpeg,*/*" },
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength > 1000) return bytes;
      }
    } catch {
      // Fall through to the retry, then report unavailability.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

/* Natural neural voices for the AI Teacher (edge-tts, one voice per language). */
const EDGE_VOICES: Record<string, string> = {
  en: "en-IN-NeerjaNeural",
  hi: "hi-IN-SwaraNeural",
  kn: "kn-IN-SapnaNeural",
  te: "te-IN-ShrutiNeural",
  ta: "ta-IN-PallaviNeural",
};
let edgePython: string | null = null;

function edgePythonCandidates(): string[] {
  const list: string[] = [];
  const explicit = process.env.EDGE_TTS_PYTHON;
  if (explicit) list.push(explicit);
  const win = join(root, ".tools", "venv", "Scripts", "python.exe");
  const nix = join(root, ".tools", "venv", "bin", "python");
  if (existsSync(win)) list.push(win);
  if (existsSync(nix)) list.push(nix);
  list.push("python", "python3");
  return list;
}

async function synthesizeNeural(lang: string, text: string, speed: string): Promise<Uint8Array | null> {
  const voice = EDGE_VOICES[lang];
  if (!voice || !text.trim()) return null;
  const n = Number(speed);
  const pct = Math.round(((isFinite(n) && n > 0 ? n : Number(TTS_SPEED_DEFAULT)) - 1) * 100);
  const rate = `${pct >= 0 ? "+" : ""}${pct}%`;
  const candidates = edgePython ? [edgePython] : edgePythonCandidates();
  for (const py of candidates) {
    const out = join(tmpdir(), `ds-tts-${crypto.randomUUID()}.mp3`);
    try {
      const proc = Bun.spawn(
        [py, "-m", "edge_tts", `--voice=${voice}`, `--rate=${rate}`, `--text=${text}`, `--write-media=${out}`],
        { stdout: "ignore", stderr: "ignore", stdin: "ignore" },
      );
      const timer = setTimeout(() => { try { proc.kill(); } catch { /* already ended */ } }, 20000);
      const code = await proc.exited;
      clearTimeout(timer);
      if (code === 0) {
        const file = Bun.file(out);
        if (await file.exists()) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          if (bytes.byteLength > 800) {
            edgePython = py;
            try { unlinkSync(out); } catch { /* temp file */ }
            return bytes;
          }
        }
      }
    } catch {
      // Try the next Python candidate, then fall back to the standard voice.
    }
    try { unlinkSync(out); } catch { /* temp file */ }
    if (edgePython === py) edgePython = null;
  }
  return null;
}

function audioResponse(bytes: Uint8Array, provider = "google-translate"): Response {
  return new Response(bytes, {
    headers: {
      "content-type": "audio/mpeg",
      "cache-control": "private, max-age=86400",
      "x-tts-provider": provider,
    },
  });
}

async function handleTTS(url: URL): Promise<Response> {
  const lang = (url.searchParams.get("lang") || "").toLowerCase();
  if (!LANGS.has(lang)) {
    return Response.json({ error: "unsupported_language" }, { status: 400 });
  }
  const text = (url.searchParams.get("text") || "").slice(0, TTS_MAX_TEXT).trim();
  if (!text) return Response.json({ error: "empty_text" }, { status: 400 });
  const speed = clampSpeed(url.searchParams.get("speed"));
  const neural = url.searchParams.get("engine") === "neural";

  const key = `${neural ? "neural" : "std"}|${lang}|${speed}|${text}`;
  const cached = ttsCache.get(key);
  if (cached) return audioResponse(cached, neural ? "edge-neural" : "google-translate");

  let joined: Uint8Array | null = null;
  let provider = "google-translate";
  if (neural) {
    // The AI Teacher uses one natural neural voice in the answer's own language.
    joined = await synthesizeNeural(lang, text, speed);
    if (joined) provider = "edge-neural";
  }

  if (!joined) {
    const chunks = splitForSpeech(text);
    if (!chunks.length) return Response.json({ error: "empty_text" }, { status: 400 });
    const pieces: Uint8Array[] = [];
    for (const chunk of chunks) {
      const bytes = await synthesize(lang, chunk, speed);
      if (!bytes) {
        return Response.json({ error: "tts_unavailable", lang }, { status: 502 });
      }
      pieces.push(bytes);
    }
    const total = pieces.reduce((sum, piece) => sum + piece.byteLength, 0);
    joined = new Uint8Array(total);
    let offset = 0;
    for (const piece of pieces) {
      joined.set(piece, offset);
      offset += piece.byteLength;
    }
  }

  ttsCache.set(key, joined);
  if (ttsCache.size > TTS_CACHE_LIMIT) {
    const oldest = ttsCache.keys().next().value;
    if (oldest) ttsCache.delete(oldest);
  }
  return audioResponse(joined, provider);
}

/* ---------------- AI teacher ---------------- */

// 1. OpenAI-compatible provider (OpenAI, Groq, OpenRouter, Together, Z.ai...).
const AI_KEY = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY || "";
const GROQ_ONLY = !process.env.AI_API_KEY && !process.env.OPENAI_API_KEY && !!process.env.GROQ_API_KEY;
const AI_BASE = (
  process.env.AI_BASE_URL || (GROQ_ONLY ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1")
).replace(/\/+$/, "");
const IS_GROQ = /groq\.com/i.test(AI_BASE);
const AI_MODEL = process.env.AI_MODEL || (IS_GROQ ? "llama-3.3-70b-versatile" : "gpt-4o-mini");
const AI_STT_MODEL = process.env.AI_STT_MODEL || (IS_GROQ ? "whisper-large-v3-turbo" : "whisper-1");

// 2. Google Gemini (free AI Studio key), used for chat and audio transcription.
const GEMINI_KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// 3. Real keyless fallback so the teacher still answers typed questions with no
//    configuration. Kilo AI Gateway offers free models without a key (about
//    200 requests/hour per IP). The free models may log prompts, so a server
//    key above is recommended for regular use.
const FREE_FALLBACK = process.env.AI_FREE_FALLBACK !== "0";
const FREE_BASE = (process.env.AI_FREE_BASE_URL || "https://ai-gateway.kilo.ai/api/v1").replace(/\/+$/, "");
const FREE_MODEL = process.env.AI_FREE_MODEL || "kilo-auto/free";
const FREE_PATH = process.env.AI_FREE_PATH || "/chat/completions";
// The free router may spend tokens on hidden reasoning before the answer.
const FREE_MAX_TOKENS = 2500;

const AI_TIMEOUT = 45000;

type Turn = { role: "user" | "assistant"; content: string };
type ChatResult = { text: string; model: string } | { error: string; status?: number };

function providerInfo() {
  if (AI_KEY) {
    return { configured: true, provider: "openai-compatible", model: AI_MODEL, speech: true, free: false };
  }
  if (GEMINI_KEY) {
    return { configured: true, provider: "gemini", model: GEMINI_MODEL, speech: true, free: false };
  }
  if (FREE_FALLBACK) {
    return { configured: true, provider: "free-fallback", model: FREE_MODEL, speech: false, free: true };
  }
  return { configured: false, provider: null, model: null, speech: false, free: false };
}

/*
 * Used to detect the language of transcribed speech. For AI answers the
 * selected website language is always the required response language.
 */
function detectTextLanguage(text: string, hint?: unknown): string {
  const { latin, indic } = scriptCounts(text);
  let best = "";
  let max = 0;
  for (const key of ["hi", "kn", "te", "ta"]) {
    if (indic[key] > max) {
      max = indic[key];
      best = key;
    }
  }
  if (max > 0 && max * 2 >= latin) return best;
  if (latin > 0) return "en";
  const h = typeof hint === "string" ? hint.toLowerCase() : "";
  return LANGS.has(h) ? h : "en";
}

function whisperLanguageName(name: unknown): string {
  const s = String(name || "").toLowerCase();
  if (s.includes("kannada")) return "kn";
  if (s.includes("telugu")) return "te";
  if (s.includes("tamil")) return "ta";
  if (s.includes("hindi")) return "hi";
  if (s.includes("english")) return "en";
  return "";
}

function systemPrompt(lang: string, strict = false): string {
  const name = LANG_NAME[lang] || "English";
  const script = LANG_SCRIPT[lang] || LANG_SCRIPT.en;
  const lines = [
    "You are Digital Saathi, a patient digital teacher for senior citizens in India.",
    `OUTPUT LANGUAGE RULE, the most important rule: the learner selected ${name} as the website language, so write the whole answer in ${name}, using ${script}.`,
    `The selected website language is ${name}. It is the mandatory response language, even when the question, an earlier question or an earlier answer is in another language.`,
    `Understand the question in its own language, then explain the complete answer in ${name}. Do not translate only the question and return an English answer.`,
    `Never write an English sentence, greeting, heading, step list or error message when ${name} is not English. Translate and explain everything in ${name}, and keep the facts.`,
    "Use very simple everyday words, short sentences and a calm, friendly tone.",
    "Explain smartphone and internet tasks: saving contacts, video calls, Wi-Fi, WhatsApp, Google search, UPI, YouTube, spotting suspicious messages, and similar.",
    "Answer the actual question that was asked; do not repeat a previous answer for a new question.",
    "Give a short simple explanation, then the steps. When the answer is a procedure, give at most 5 short numbered steps, one per line, starting with '1. '.",
    "Keep the whole answer under 110 words. Never invent bank details, OTPs or links.",
    "If the question is unclear, ask one short clarifying question in the same language instead of guessing.",
    `If the question is outside everyday digital help, say kindly in ${name} that you can help with phones and the internet.`,
    `Every reply, including a short clarification question, must be in ${name} only.`,
  ];
  if (strict) {
    lines.push(
      `Your previous reply was not in ${name}. Answer the question again from the start, fully in ${name} with ${script}, and keep the same facts and steps.`,
    );
  }
  return lines.join(" ");
}

/* The last user message carries the language rule again: most models weight it highly. */
function languageDirective(lang: string): string {
  return `Write the whole answer in ${LANG_NAME[lang]}, using ${LANG_SCRIPT[lang]}.`;
}

function trimTurns(input: unknown): Turn[] {
  if (!Array.isArray(input)) return [];
  const out: Turn[] = [];
  for (const turn of input.slice(-8)) {
    if (!turn || typeof turn !== "object") continue;
    const role = (turn as Turn).role;
    const content = (turn as Turn).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const text = content.replace(/\s+/g, " ").trim().slice(0, 700);
    if (text) out.push({ role, content: text });
  }
  return out;
}

function upstreamError(status: number): ChatResult {
  if (status === 401 || status === 403) return { error: "ai_auth", status };
  if (status === 429) return { error: "ai_quota", status };
  return { error: "ai_unavailable", status };
}

/* OpenAI-compatible chat (also used for Groq/OpenRouter/etc.). */
async function openAiChat(
  base: string,
  key: string | null,
  model: string,
  messages: Array<{ role: string; content: string }>,
  path = "/chat/completions",
  maxTokens = 600,
): Promise<ChatResult> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (key) headers.authorization = `Bearer ${key}`;
  let upstream: Response;
  try {
    upstream = await fetch(`${base}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, messages, temperature: 0.4, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(AI_TIMEOUT),
    });
  } catch {
    return { error: "ai_unreachable" };
  }
  if (!upstream.ok) {
    // The keyless gateway reports its limit as 429/402.
    if (!key && (upstream.status === 429 || upstream.status === 402)) {
      return { error: "free_limit", status: upstream.status };
    }
    return upstreamError(upstream.status);
  }
  let data: any;
  try {
    data = await upstream.json();
  } catch {
    return { error: "ai_bad_response" };
  }
  const raw = data?.choices?.[0]?.message?.content;
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return { error: "ai_bad_response" };
  return { text, model };
}

/* Google Gemini chat. */
async function geminiChat(system: string, turns: Turn[], question: string): Promise<ChatResult> {
  const contents = turns.map((turn) => ({
    role: turn.role === "assistant" ? "model" : "user",
    parts: [{ text: turn.content }],
  }));
  contents.push({ role: "user", parts: [{ text: question }] });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT),
    });
  } catch {
    return { error: "ai_unreachable" };
  }
  if (!upstream.ok) {
    // 400 is usually a rejected key or model, 403 a disabled API.
    if (upstream.status === 400 || upstream.status === 403) return { error: "ai_auth", status: upstream.status };
    return upstreamError(upstream.status);
  }
  let data: any;
  try {
    data = await upstream.json();
  } catch {
    return { error: "ai_bad_response" };
  }
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts.map((part: any) => (typeof part?.text === "string" ? part.text : "")).join("").trim()
    : "";
  if (!text) return { error: "ai_bad_response" };
  return { text, model: GEMINI_MODEL };
}

async function runChat(system: string, turns: Turn[], question: string): Promise<ChatResult> {
  if (AI_KEY) {
    return openAiChat(AI_BASE, AI_KEY, AI_MODEL, [
      { role: "system", content: system },
      ...turns,
      { role: "user", content: question },
    ]);
  }
  if (GEMINI_KEY) return geminiChat(system, turns, question);
  // Keyless free router. It sometimes returns a short 5xx or an empty body;
  // one quick retry turns most of those into a real answer instead of an error.
  const messages = [
    { role: "system", content: system },
    ...turns,
    { role: "user", content: question },
  ];
  let result = await openAiChat(FREE_BASE, null, FREE_MODEL, messages, FREE_PATH, FREE_MAX_TOKENS);
  if ("error" in result && (result.error === "ai_unreachable" || result.error === "ai_bad_response" || result.error === "ai_unavailable")) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    result = await openAiChat(FREE_BASE, null, FREE_MODEL, messages, FREE_PATH, FREE_MAX_TOKENS);
  }
  return result;
}

/* Split a wrong-language answer into translation-sized pieces, keeping line breaks. */
function translationChunks(text: string, max = 1400): string[] {
  const lines = text.split(/\r?\n/);
  const chunks: string[] = [];
  let current = "";
  for (const line of lines) {
    const next = current ? `${current}\n${line}` : line;
    if (next.length > max && current) {
      chunks.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  const out: string[] = [];
  for (const chunk of chunks) {
    let rest = chunk;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(" ", max);
      if (cut < max / 2) cut = max;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut).trimStart();
    }
    if (rest) out.push(rest);
  }
  return out;
}

function readTranslated(data: any): string {
  if (!Array.isArray(data)) return "";
  return data
    .map((row: any) => {
      if (typeof row === "string") return row;
      return Array.isArray(row) && typeof row[0] === "string" ? row[0] : "";
    })
    .join("");
}

/* Public translation endpoint used only to repair a wrong-language reply. */
async function translateOnline(lang: string, text: string): Promise<string | null> {
  if (!LANGS.has(lang)) return null;
  const chunks = translationChunks(text);
  if (!chunks.length) return null;
  const pieces: string[] = [];
  for (const chunk of chunks) {
    const url =
      "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=" +
      encodeURIComponent(lang) + "&q=" + encodeURIComponent(chunk);
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { "user-agent": TTS_UA, accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      return null;
    }
    if (!res.ok) return null;
    let data: any;
    try {
      data = await res.json();
    } catch {
      return null;
    }
    const out = readTranslated(data).trim();
    if (!out) return null;
    pieces.push(out);
  }
  const joined = pieces.join("\n").trim();
  return joined && !languageMiss(lang, joined) ? joined : null;
}

/* Last resort: keep the facts, change the language. Used only after a miss. */
async function translateAnswer(lang: string, text: string): Promise<string | null> {
  const name = LANG_NAME[lang];
  const system = `You are a careful translator. Translate the text into ${name} and write only ${LANG_SCRIPT[lang]}. Keep every step, number and name. Output the translation only.`;
  const result = await runChat(system, [], `Translate into ${name}:\n\n${text}`);
  if (!("error" in result)) {
    const out = result.text.trim();
    if (out && !languageMiss(lang, out)) return out;
  }
  return translateOnline(lang, text);
}

async function handleAsk(request: Request): Promise<Response> {
  const info = providerInfo();
  if (!info.configured) return Response.json({ error: "ai_not_configured" }, { status: 503 });

  let body: { question?: unknown; lang?: unknown; selectedLang?: unknown; uiLang?: unknown; history?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const question = typeof body.question === "string" ? body.question.replace(/\s+/g, " ").trim() : "";
  if (!question) return Response.json({ error: "empty_question" }, { status: 400 });
  if (question.length > 1000) return Response.json({ error: "question_too_long" }, { status: 400 });

  // The selected website language is mandatory. Question text never changes
  // the answer language. Detect the question language only for old clients
  // that do not send a supported selected language.
  const requested = [body.selectedLang, body.lang, body.uiLang]
    .map((value) => (typeof value === "string" ? value.trim().toLowerCase() : ""))
    .find((value) => LANGS.has(value));
  const lang = requested || detectTextLanguage(question);
  const turns = keepTurnsForLanguage(lang, trimTurns(body.history));
  const system = systemPrompt(lang);
  const prompt = `${question}\n\n${languageDirective(lang)}`;

  let result = await runChat(system, turns, prompt);

  // Verify the answer script, then repair it: re-ask once, then translate.
  if (!("error" in result) && languageMiss(lang, result.text)) {
    console.warn(`AI answer language miss: wanted=${lang} trying a strict retry`);
    const again = await runChat(systemPrompt(lang, true), [], prompt);
    if (!("error" in again)) result = again;
  }
  if (!("error" in result) && languageMiss(lang, result.text)) {
    const translated = await translateAnswer(lang, result.text);
    if (translated) result = { text: translated, model: result.model };
  }
  // Never display an answer in the wrong language.
  if (!("error" in result) && languageMiss(lang, result.text)) {
    console.warn(`AI answer language could not be repaired: wanted=${lang}`);
    result = { error: "ai_bad_response" };
  }

  if ("error" in result) {
    console.warn(`AI answer failed: provider=${info.provider} error=${result.error} upstream=${result.status ?? "-"}`);
    let status = 502;
    if (result.error === "ai_quota" || result.error === "free_limit") status = 429;
    else if (result.error === "ai_auth" || result.error === "ai_not_configured") status = 503;
    return Response.json({ error: result.error, upstream: result.status }, { status });
  }

  return Response.json(
    { answer: result.text.slice(0, 2000), lang, model: result.model, provider: info.provider },
    { headers: { "cache-control": "no-store" } },
  );
}

/* ---------------- speech recognition ---------------- */

const STT_MAX_BYTES = 8 * 1024 * 1024;
const STT_MIME_EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

/* OpenAI/Groq Whisper transcription. */
async function whisperTranscribe(
  audio: ArrayBuffer,
  type: string,
  lang: string,
): Promise<{ text: string; lang: string } | { error: string; status?: number }> {
  const ext = STT_MIME_EXT[type] || "webm";
  const form = new FormData();
  form.append("file", new Blob([audio], { type }), `speech.${ext}`);
  form.append("model", AI_STT_MODEL);
  // Whisper detects the spoken language for the editable question text. The
  // selected website language still controls the AI answer and its voice.
  if (lang) form.append("language", lang);
  // verbose_json also reports the language Whisper detected.
  form.append("response_format", "verbose_json");

  let upstream: Response;
  try {
    upstream = await fetch(`${AI_BASE}/audio/transcriptions`, {
      method: "POST",
      headers: { authorization: `Bearer ${AI_KEY}` },
      body: form,
      signal: AbortSignal.timeout(AI_TIMEOUT),
    });
  } catch {
    return { error: "stt_unreachable" };
  }
  if (!upstream.ok) {
    return { error: upstreamError(upstream.status).error, status: upstream.status };
  }
  let data: any;
  try {
    data = await upstream.json();
  } catch {
    return { error: "stt_bad_response" };
  }
  const text = typeof data?.text === "string" ? data.text.trim() : "";
  if (!text) return { error: "no_speech", status: 422 };
  const detected = whisperLanguageName(data?.language) || detectTextLanguage(text, lang);
  return { text, lang: detected };
}

/* Gemini accepts recorded audio directly and transcribes the spoken language. */
async function geminiTranscribe(
  audio: ArrayBuffer,
  type: string,
  lang: string,
): Promise<{ text: string; lang: string } | { error: string; status?: number }> {
  const base64 = Buffer.from(audio).toString("base64");
  const prompt = lang
    ? `Transcribe the speech in this audio exactly as spoken in ${LANG_NAME[lang]} (${lang}). ` +
      "Return only the spoken words in that language's own script. Do not translate, explain or add notes."
    : "Transcribe the speech in this audio exactly as spoken. Detect the spoken language yourself: English, Hindi, Kannada, Telugu or Tamil. " +
      "Return only the spoken words in that language's own script. Do not translate, explain or add notes.";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }, { inline_data: { mime_type: type, data: base64 } }],
          },
        ],
        generationConfig: { temperature: 0 },
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT),
    });
  } catch {
    return { error: "stt_unreachable" };
  }
  if (!upstream.ok) {
    if (upstream.status === 400 || upstream.status === 403) return { error: "ai_auth", status: upstream.status };
    return { error: upstreamError(upstream.status).error, status: upstream.status };
  }
  let data: any;
  try {
    data = await upstream.json();
  } catch {
    return { error: "stt_bad_response" };
  }
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts.map((part: any) => (typeof part?.text === "string" ? part.text : "")).join("").trim()
    : "";
  if (!text) return { error: "no_speech", status: 422 };
  return { text, lang: detectTextLanguage(text, lang) };
}

async function handleSTT(url: URL, request: Request): Promise<Response> {
  if (!AI_KEY && !GEMINI_KEY) return Response.json({ error: "stt_not_configured" }, { status: 503 });
  // ?lang=xx is only an optional hint. No hint (or ?auto=1) means "detect the
  // spoken language", so speech and answer language stay independent.
  const asked = (url.searchParams.get("lang") || "").toLowerCase();
  const auto = url.searchParams.get("auto") === "1" || !LANGS.has(asked);
  if (url.searchParams.has("lang") && !auto && !LANGS.has(asked)) {
    return Response.json({ error: "unsupported_language" }, { status: 400 });
  }
  const lang = auto ? "" : asked;

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > STT_MAX_BYTES) {
    return Response.json({ error: "audio_too_large" }, { status: 413 });
  }
  let audio: ArrayBuffer;
  try {
    audio = await request.arrayBuffer();
  } catch {
    return Response.json({ error: "bad_audio" }, { status: 400 });
  }
  if (audio.byteLength < 1200) return Response.json({ error: "audio_too_short" }, { status: 400 });
  if (audio.byteLength > STT_MAX_BYTES) {
    return Response.json({ error: "audio_too_large" }, { status: 413 });
  }

  const type = (request.headers.get("content-type") || "audio/webm").split(";")[0].trim();
  const result = AI_KEY ? await whisperTranscribe(audio, type, lang) : await geminiTranscribe(audio, type, lang);

  if ("error" in result) {
    const status = result.error === "ai_auth" ? 503 : result.error === "no_speech" ? 422 : 502;
    return Response.json({ error: result.error }, { status });
  }
  return Response.json(
    { text: result.text.slice(0, 600), lang: result.lang || lang || "auto" },
    { headers: { "cache-control": "no-store" } },
  );
}

/* ---------------- server ---------------- */

async function handleRequest(request: Request): Promise<Response> {
  {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/") || url.pathname === "/api/modules") {
      // Accounts, sessions and per-user progress.
      const authResponse = await handleAuth(request, url);
      if (authResponse) return authResponse;
      if (url.pathname === "/api/tts") {
        if (request.method !== "GET") {
          return Response.json({ error: "method_not_allowed" }, { status: 405 });
        }
        return handleTTS(url);
      }
      if (url.pathname === "/api/ai-status") {
        return Response.json(providerInfo(), { headers: { "cache-control": "no-store" } });
      }
      if (url.pathname === "/api/ask") {
        if (request.method !== "POST") {
          return Response.json({ error: "method_not_allowed" }, { status: 405 });
        }
        return handleAsk(request);
      }
      if (url.pathname === "/api/stt") {
        if (request.method !== "POST") {
          return Response.json({ error: "method_not_allowed" }, { status: 405 });
        }
        return handleSTT(url, request);
      }
      return Response.json({ error: "not_found" }, { status: 404 });
    }

    let path = decodeURIComponent(url.pathname);
    // Never serve server code or the database that holds password hashes.
    const blocked = /(\.tsx?|\.db|\.db-wal|\.db-shm|\.sqlite|\.sqlite3|\.sql)$/i;
    if (blocked.test(path) || path === "/data" || path.startsWith("/data/")) {
      return new Response("Not found", { status: 404 });
    }
    // Never serve dotfiles: .env holds the AI key and .freebuff is local state.
    if (path.split("/").some((part) => part.startsWith("."))) {
      return new Response("Not found", { status: 404 });
    }
    if (path.endsWith("/")) path += "index.html";
    const safe = normalize(join(root, path));
    if (!safe.startsWith(root)) {
      return new Response("Forbidden", { status: 403 });
    }
    const file = Bun.file(safe);
    if (await file.exists()) {
      const ext = safe.slice(safe.lastIndexOf(".")).toLowerCase();
      return new Response(file, {
        headers: {
          "content-type": mime[ext] ?? "application/octet-stream",
          "cache-control": "no-cache",
        },
      });
    }
    // Single page app: unknown paths fall back to the shell.
    return new Response(Bun.file(join(root, "index.html")), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
    });
  }
}

// One process can answer on more than one port, for example PORT=4173,4180.
// This keeps pages that were opened on another local port connected to the
// same account database.
const started: number[] = [];
for (const port of ports) {
  try {
    Bun.serve({ hostname, port, fetch: handleRequest });
    started.push(port);
  } catch (error) {
    console.error(`Port ${port} is not available:`, error instanceof Error ? error.message : error);
  }
}
if (!started.length) {
  console.error("No port could be opened. Stop the other process and try again.");
  process.exit(1);
}

const info = providerInfo();
console.log(
  `Digital Saathi running at ${started
    .map((port) => `http://${hostname === "0.0.0.0" ? "127.0.0.1" : hostname}:${port}`)
    .join("  and  ")}`,
);
console.log(
  info.configured
    ? `AI teacher: ${info.provider} · ${info.model}${info.free ? " (keyless free fallback, about 200 requests/hour per IP; add GROQ_API_KEY or GEMINI_API_KEY for voice input)" : ""}` +
        `${info.speech ? " · speech-to-text on" : " · speech-to-text off"}`
    : "AI teacher: no provider configured (set AI_API_KEY or GEMINI_API_KEY in .env)",
);
