// Digital Saathi — authentication, accounts and per-user progress.
//
// Storage: a real SQLite database (Bun's built-in driver) at data/saathi.db.
// Passwords: Argon2id hashes only (Bun.password), never plain text.
// Sessions: random tokens; only their SHA-256 hash is stored. The browser
//           receives an HttpOnly, SameSite=Lax cookie (Secure on HTTPS).
// CSRF:     double-submit token cookie + X-CSRF-Token header on every write.
//
// All routes return JSON and are same-origin only.
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/* ---------------- configuration ---------------- */

const DATA_DIR = process.env.AUTH_DATA_DIR || join(import.meta.dir, "data");
mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.AUTH_DB_PATH || join(DATA_DIR, "saathi.db");

const LANGS = new Set(["en", "hi", "kn", "te", "ta"]);

const COOKIE_SESSION = "ds_session";
const COOKIE_CSRF = "ds_csrf";

const SESSION_IDLE_MS = 30 * 60 * 1000; // 30 minutes without activity
const SESSION_IDLE_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const SESSION_MAX_MS = 12 * 60 * 60 * 1000; // 12 hours (browser session)
const SESSION_MAX_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const RESET_TTL_MS = 30 * 60 * 1000; // reset link valid for 30 minutes
const PROGRESS_LIMIT = 200_000; // bytes of JSON per user

const ADMIN_SETUP_KEY = process.env.ADMIN_SETUP_KEY || "";

// Extra web addresses that may call these routes from another origin, e.g.
// "https://saathi.example.com". Empty by default: same origin only.
const ALLOWED_ORIGINS = new Set(
  (process.env.AUTH_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean),
);
const MAIL_FROM = process.env.MAIL_FROM || "";
const RESEND_KEY = process.env.RESEND_API_KEY || "";

/* ---------------- database ---------------- */

const db = new Database(DB_PATH, { create: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    mobile TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    lang TEXT NOT NULL DEFAULT 'en',
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    idle_ms INTEGER NOT NULL,
    remember INTEGER NOT NULL DEFAULT 0,
    ua TEXT,
    ip TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_reset_user ON reset_tokens(user_id);
  CREATE TABLE IF NOT EXISTS progress (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS module_flags (
    module_id TEXT PRIMARY KEY,
    hidden INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    detail TEXT,
    ip TEXT,
    at INTEGER NOT NULL
  );
`);

type UserRow = {
  id: number;
  name: string;
  email: string;
  mobile: string | null;
  password_hash: string;
  role: string;
  lang: string;
  disabled: number;
  created_at: number;
  updated_at: number;
};

type SessionRow = {
  token_hash: string;
  user_id: number;
  created_at: number;
  last_seen: number;
  expires_at: number;
  idle_ms: number;
  remember: number;
};

/* ---------------- small helpers ---------------- */

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

function cookies(request: Request): Record<string, string> {
  const header = request.headers.get("cookie") || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const cut = part.indexOf("=");
    if (cut < 0) continue;
    const key = part.slice(0, cut).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(part.slice(cut + 1).trim());
    } catch {
      out[key] = part.slice(cut + 1).trim();
    }
  }
  return out;
}

function isSecure(request: Request): boolean {
  if (process.env.AUTH_COOKIE_SECURE === "1") return true;
  const proto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  if (proto === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

function setCookie(
  request: Request,
  name: string,
  value: string,
  opts: { httpOnly?: boolean; maxAge?: number } = {},
): string {
  let out = `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax`;
  if (opts.httpOnly !== false) out += "; HttpOnly";
  if (opts.maxAge && opts.maxAge > 0) out += `; Max-Age=${Math.floor(opts.maxAge / 1000)}`;
  if (isSecure(request)) out += "; Secure";
  return out;
}

function clearCookie(request: Request, name: string): string {
  return setCookie(request, name, "", { maxAge: 1 });
}

function clientIp(request: Request): string {
  const forwarded = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

function isLoopbackHost(host: string): boolean {
  const name = host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  return name === "localhost" || name === "127.0.0.1" || name === "::1" || name === "0.0.0.0";
}

// True when this server only accepts connections from this computer.
function servesThisComputer(): boolean {
  return isLoopbackHost(process.env.HOST || "127.0.0.1");
}

// A page on this computer can sit on another port (a preview or a plain file
// server). That is still the same person on the same machine, so the account
// API accepts it. This is what makes sign-up work when the page is opened on
// a different local port than the account server.
function localPageOrigin(origin: string): boolean {
  if (!servesThisComputer()) return false;
  try {
    return isLoopbackHost(new URL(origin).host);
  } catch {
    return false;
  }
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin fetch may omit Origin
  try {
    const from = new URL(origin);
    const to = new URL(request.url);
    if (from.host === to.host) return true;
    // Same name on a different port (localhost:4180 -> localhost:4173).
    if (from.hostname === to.hostname) return true;
  } catch {
    return false;
  }
  if (localPageOrigin(origin)) return true;
  return ALLOWED_ORIGINS.has(origin.replace(/\/+$/, ""));
}

function corsHeaders(request: Request): Record<string, string> {
  const origin = (request.headers.get("origin") || "").replace(/\/+$/, "");
  if (!origin) return {};
  const allowed = ALLOWED_ORIGINS.has(origin) || localPageOrigin(origin);
  if (!allowed) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "access-control-allow-headers": "accept, content-type, x-csrf-token",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function publicUser(row: UserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    mobile: row.mobile || "",
    role: row.role,
    lang: row.lang,
    createdAt: new Date(row.created_at).toISOString(),
    disabled: !!row.disabled,
  };
}

function audit(userId: number | null, action: string, detail: string, ip: string): void {
  try {
    db.query("INSERT INTO audit (user_id, action, detail, ip, at) VALUES (?, ?, ?, ?, ?)").run(
      userId,
      action,
      detail.slice(0, 300),
      ip,
      Date.now(),
    );
  } catch {
    /* logging must never break a request */
  }
}

/* ---------------- rate limiting ---------------- */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hit = buckets.get(key);
  if (!hit || hit.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  hit.count += 1;
  return hit.count <= limit;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}, 10 * 60 * 1000).unref?.();

/* ---------------- validation ---------------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanEmail(value: unknown): string {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && EMAIL_RE.test(email) ? email : "";
}

function cleanMobile(value: unknown): string {
  if (typeof value !== "string") return "";
  const digits = value.replace(/[^\d+]/g, "");
  return digits.length >= 7 && digits.length <= 16 ? digits : "";
}

const WEAK_PASSWORDS = new Set([
  "password", "password1", "12345678", "123456789", "qwerty123", "iloveyou",
  "admin123", "welcome1", "abc12345", "letmein1",
]);

function passwordProblem(password: unknown): string {
  if (typeof password !== "string" || password.length < 8) return "password_too_short";
  if (password.length > 128) return "password_too_long";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "password_too_weak";
  if (WEAK_PASSWORDS.has(password.toLowerCase())) return "password_too_weak";
  return "";
}

const MESSAGES: Record<string, string> = {
  email_invalid: "Please enter a valid email address.",
  email_taken: "An account with this email already exists. Please sign in instead.",
  name_required: "Please enter your full name.",
  mobile_invalid: "Please enter a valid mobile number, or leave it empty.",
  password_too_short: "Password must be at least 8 characters long.",
  password_too_long: "Password is too long. Use 128 characters or fewer.",
  password_too_weak: "Password must contain both letters and numbers.",
  password_mismatch: "The two passwords do not match.",
  invalid_credentials: "Incorrect email/username or password.",
  account_disabled: "This account has been disabled. Please contact the administrator.",
  not_authenticated: "Please sign in to continue.",
  forbidden: "You do not have permission to do this.",
  reset_invalid: "This reset link is invalid or has expired. Please request a new one.",
  current_wrong: "Your current password is incorrect.",
  csrf: "Your session expired. Please reload the page and try again.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  setup_unavailable: "Administrator setup is not available.",
  setup_key_wrong: "The setup key is incorrect.",
  bad_request: "The request could not be read. Please try again.",
};

function fail(code: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: code, message: MESSAGES[code] || "Something went wrong.", ...extra }, status);
}

/* ---------------- sessions ---------------- */

function createSession(request: Request, user: UserRow, remember: boolean): { token: string; cookie: string } {
  const token = randomToken(32);
  const now = Date.now();
  const idle = remember ? SESSION_IDLE_REMEMBER_MS : SESSION_IDLE_MS;
  const max = remember ? SESSION_MAX_REMEMBER_MS : SESSION_MAX_MS;
  db.query(
    `INSERT INTO sessions (token_hash, user_id, created_at, last_seen, expires_at, idle_ms, remember, ua, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sha256(token),
    user.id,
    now,
    now,
    now + max,
    idle,
    remember ? 1 : 0,
    (request.headers.get("user-agent") || "").slice(0, 200),
    clientIp(request),
  );
  const cookie = setCookie(request, COOKIE_SESSION, token, { maxAge: remember ? max : 0 });
  return { token, cookie };
}

function currentSession(request: Request): { user: UserRow; session: SessionRow } | null {
  const token = cookies(request)[COOKIE_SESSION];
  if (!token) return null;
  const hash = sha256(token);
  const session = db.query("SELECT * FROM sessions WHERE token_hash = ?").get(hash) as SessionRow | null;
  if (!session) return null;
  const now = Date.now();
  const idleDead = now - session.last_seen > session.idle_ms;
  if (session.expires_at <= now || idleDead) {
    db.query("DELETE FROM sessions WHERE token_hash = ?").run(hash);
    return null;
  }
  const user = db.query("SELECT * FROM users WHERE id = ?").get(session.user_id) as UserRow | null;
  if (!user || user.disabled) {
    db.query("DELETE FROM sessions WHERE token_hash = ?").run(hash);
    return null;
  }
  db.query("UPDATE sessions SET last_seen = ? WHERE token_hash = ?").run(now, hash);
  return { user, session };
}

function destroySession(request: Request): void {
  const token = cookies(request)[COOKIE_SESSION];
  if (token) db.query("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

function destroyAllSessions(userId: number, keep?: string): void {
  if (keep) {
    db.query("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?").run(userId, sha256(keep));
  } else {
    db.query("DELETE FROM sessions WHERE user_id = ?").run(userId);
  }
}

/* ---------------- csrf + cookies ---------------- */

// One token per request: the handler and withCsrf() must agree, and only one
// ds_csrf cookie must be sent.
const csrfCache = new WeakMap<Request, { token: string; cookie: string | null }>();

function csrfToken(request: Request): { token: string; cookie: string | null } {
  const cached = csrfCache.get(request);
  if (cached) return { token: cached.token, cookie: null };
  const existing = cookies(request)[COOKIE_CSRF];
  if (existing && existing.length >= 20) {
    const hit = { token: existing, cookie: null };
    csrfCache.set(request, hit);
    return hit;
  }
  const token = randomToken(24);
  const hit = {
    token,
    cookie: setCookie(request, COOKIE_CSRF, token, { httpOnly: false, maxAge: SESSION_MAX_REMEMBER_MS }),
  };
  csrfCache.set(request, hit);
  return hit;
}

function csrfOk(request: Request): boolean {
  if (!sameOrigin(request)) return false;
  const cookie = cookies(request)[COOKIE_CSRF] || "";
  const header = request.headers.get("x-csrf-token") || "";
  if (!cookie || !header) return false;
  return safeEqual(cookie, header);
}

/* ---------------- progress ---------------- */

const OBJECT_KEYS_MAX = 5000;

function sanitizeMap(value: unknown, limit = OBJECT_KEYS_MAX): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  let n = 0;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (n++ >= limit) break;
    if (!/^[\w.-]{1,64}$/.test(key)) continue;
    if (typeof raw === "string") out[key] = raw.slice(0, 120);
    else if (typeof raw === "number" && isFinite(raw)) out[key] = Math.round(raw);
    else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const rec: Record<string, unknown> = {};
      for (const field of ["best", "total", "attempts", "last"]) {
        const v = (raw as Record<string, unknown>)[field];
        if (typeof v === "number" && isFinite(v)) rec[field] = Math.max(0, Math.round(v));
      }
      const date = (raw as Record<string, unknown>).date;
      if (typeof date === "string") rec.date = date.slice(0, 30);
      out[key] = rec;
    }
  }
  return out;
}

type HistoryItem = { at: string; type: string; id: string; label: string };

function sanitizeHistory(value: unknown): HistoryItem[] {
  if (!Array.isArray(value)) return [];
  const out: HistoryItem[] = [];
  for (const item of value.slice(0, 300)) {
    if (!item || typeof item !== "object") continue;
    const any = item as Record<string, unknown>;
    const at = typeof any.at === "string" ? any.at.slice(0, 30) : "";
    const type = typeof any.type === "string" ? any.type.slice(0, 20) : "";
    const id = typeof any.id === "string" ? any.id.slice(0, 64) : "";
    const label = typeof any.label === "string" ? any.label.slice(0, 120) : "";
    if (at && type) out.push({ at, type, id, label });
  }
  return out;
}

function sanitizeProgress(input: unknown): Record<string, unknown> {
  const body = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const videos = (body.videos && typeof body.videos === "object" ? body.videos : {}) as Record<string, unknown>;
  const lang = typeof body.lang === "string" && LANGS.has(body.lang) ? body.lang : "en";
  const last = typeof body.last === "string" ? body.last.slice(0, 64) : "";
  const updated = typeof body.updated === "string" ? body.updated.slice(0, 30) : new Date().toISOString();
  return {
    lessons: sanitizeMap(body.lessons),
    quizzes: sanitizeMap(body.quizzes),
    practice: sanitizeMap(body.practice),
    videos: {
      done: sanitizeMap(videos.done),
      pos: sanitizeMap(videos.pos),
      last: typeof videos.last === "string" ? videos.last.slice(0, 64) : "",
    },
    last,
    lang,
    history: sanitizeHistory(body.history),
    updated,
  };
}

function readProgress(userId: number): Record<string, unknown> | null {
  const row = db.query("SELECT data, updated_at FROM progress WHERE user_id = ?").get(userId) as
    | { data: string; updated_at: number }
    | null;
  if (!row) return null;
  try {
    return JSON.parse(row.data);
  } catch {
    return null;
  }
}

function writeProgress(userId: number, data: Record<string, unknown>): void {
  const text = JSON.stringify(data);
  if (text.length > PROGRESS_LIMIT) return;
  db.query(
    `INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(userId, text, Date.now());
}

/* ---------------- email ---------------- */

function mailConfigured(): boolean {
  return !!(RESEND_KEY && MAIL_FROM);
}

async function sendResetMail(to: string, link: string): Promise<boolean> {
  if (!mailConfigured()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${RESEND_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [to],
        subject: "Digital Saathi — reset your password",
        text:
          "Namaste,\n\nUse this link to set a new password for your Digital Saathi account:\n\n" +
          `${link}\n\nThis link expires in 30 minutes. If you did not ask for it, ignore this email.\n\nDigital Saathi`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function baseUrl(request: Request): string {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/+$/, "");
  try {
    return new URL(request.url).origin;
  } catch {
    return "http://127.0.0.1:4173";
  }
}

/* ---------------- admin bootstrap ---------------- */

function adminCount(): number {
  const row = db.query("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND disabled = 0").get() as { n: number };
  return row?.n || 0;
}

async function bootstrapAdmin(): Promise<void> {
  const email = cleanEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || !password || adminCount() > 0) return;
  if (passwordProblem(password)) {
    console.warn("ADMIN_PASSWORD is too weak (8+ characters, letters and numbers). Admin not created.");
    return;
  }
  const existing = db.query("SELECT * FROM users WHERE email = ?").get(email) as UserRow | null;
  if (existing) return;
  const now = Date.now();
  const hash = await Bun.password.hash(password, { algorithm: "argon2id" });
  db.query(
    "INSERT INTO users (name, email, mobile, password_hash, role, lang, created_at, updated_at) VALUES (?, ?, ?, ?, 'admin', 'en', ?, ?)",
  ).run(cleanText(process.env.ADMIN_NAME || "Administrator", 80), email, "", hash, now, now);
  console.log(`Admin account created for ${email} (from ADMIN_EMAIL/ADMIN_PASSWORD).`);
}
await bootstrapAdmin();

/* ---------------- route handlers ---------------- */

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (Number(request.headers.get("content-length") || 0) > 300_000) return null;
  try {
    const data = await request.json();
    return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function withCsrf(request: Request, response: Response): Response {
  const cached = csrfCache.get(request);
  const cors = corsHeaders(request);
  const needsCsrf = !!cached && !!cached.cookie &&
    !(response.headers.get("set-cookie") || "").includes(COOKIE_CSRF + "=");
  if (!needsCsrf && !Object.keys(cors).length) return response;
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(cors)) headers.set(key, value);
  if (needsCsrf) headers.append("set-cookie", cached.cookie!);
  return new Response(response.body, { status: response.status, headers });
}

function loginResponse(request: Request, user: UserRow, remember: boolean): Response {
  const session = createSession(request, user, remember);
  const csrf = csrfToken(request);
  const headers = new Headers({
    "cache-control": "no-store",
    "content-type": "application/json; charset=utf-8",
  });
  headers.append("set-cookie", session.cookie);
  if (csrf.cookie) headers.append("set-cookie", csrf.cookie);
  return new Response(
    JSON.stringify({ user: publicUser(user), csrf: csrf.token, progress: readProgress(user.id) }),
    { status: 200, headers },
  );
}

async function handleAuthRoute(request: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;

  /* ---- public: current session ---- */
  if (path === "/api/auth/me") {
    if (request.method !== "GET") return fail("bad_request", 405);
    const hit = currentSession(request);
    const csrf = csrfToken(request);
    const headers: Record<string, string> = { "cache-control": "no-store" };
    if (csrf.cookie) headers["set-cookie"] = csrf.cookie;
    return json(
      {
        user: hit ? publicUser(hit.user) : null,
        csrf: csrf.token,
        progress: hit ? readProgress(hit.user.id) : null,
        mailConfigured: mailConfigured(),
        adminSetupAvailable: adminCount() === 0 && !!ADMIN_SETUP_KEY,
      },
      200,
      headers,
    );
  }

  if (path === "/api/modules") {
    const rows = db.query("SELECT module_id, hidden, note FROM module_flags").all() as Array<{
      module_id: string;
      hidden: number;
      note: string | null;
    }>;
    return json({ modules: rows.map((r) => ({ id: r.module_id, hidden: !!r.hidden, note: r.note || "" })) });
  }

  /* ---- write requests need CSRF ---- */
  const isWrite = request.method !== "GET" && request.method !== "HEAD";
  if (isWrite && !csrfOk(request)) return fail("csrf", 403);

  /* ---- register ---- */
  if (path === "/api/auth/register" && request.method === "POST") {
    if (!rateLimit(`register|${clientIp(request)}`, 8, 60 * 60 * 1000)) return fail("rate_limited", 429);
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    const name = cleanText(body.name, 80);
    const email = cleanEmail(body.email);
    const mobileRaw = cleanText(body.mobile, 20);
    const mobile = mobileRaw ? cleanMobile(mobileRaw) : "";
    if (name.length < 2) return fail("name_required");
    if (!email) return fail("email_invalid");
    if (mobileRaw && !mobile) return fail("mobile_invalid");
    const pwProblem = passwordProblem(body.password);
    if (pwProblem) return fail(pwProblem);
    if (body.password !== body.confirmPassword) return fail("password_mismatch");

    const existing = db.query("SELECT id FROM users WHERE email = ?").get(email) as { id: number } | null;
    if (existing) return fail("email_taken", 409);

    const now = Date.now();
    const hash = await Bun.password.hash(body.password as string, { algorithm: "argon2id" });
    let id = 0;
    try {
      const result = db
        .query(
          `INSERT INTO users (name, email, mobile, password_hash, role, lang, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'user', ?, ?, ?)`,
        )
        .run(name, email, mobile, hash, LANGS.has(body.lang as string) ? (body.lang as string) : "en", now, now);
      id = Number(result.lastInsertRowid);
    } catch {
      return fail("email_taken", 409);
    }
    const user = db.query("SELECT * FROM users WHERE id = ?").get(id) as UserRow;
    audit(id, "register", email, clientIp(request));
    return loginResponse(request, user, false);
  }

  /* ---- login ---- */
  if (path === "/api/auth/login" && request.method === "POST") {
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    const identifier = typeof body.identifier === "string" ? body.identifier.trim().toLowerCase().slice(0, 254) : "";
    if (!identifier) return fail("invalid_credentials", 401);
    const ip = clientIp(request);
    const idOk = rateLimit(`login|${ip}|${identifier}`, 6, 15 * 60 * 1000);
    const ipOk = rateLimit(`login-ip|${ip}`, 40, 15 * 60 * 1000);
    if (!idOk || !ipOk) {
      audit(null, "login_rate_limited", identifier, ip);
      return fail("rate_limited", 429);
    }
    const user = (
      identifier.includes("@")
        ? db.query("SELECT * FROM users WHERE email = ?").get(identifier)
        : db.query("SELECT * FROM users WHERE lower(name) = ?").get(identifier)
    ) as UserRow | null;
    // Always verify to keep timing similar for unknown accounts.
    const hash = user
      ? user.password_hash
      : "$argon2id$v=19$m=65536,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
    let ok = false;
    try {
      ok = await Bun.password.verify(typeof body.password === "string" ? body.password : "", hash);
    } catch {
      ok = false;
    }
    if (!user || !ok) {
      audit(user ? user.id : null, "login_failed", identifier, ip);
      return fail("invalid_credentials", 401);
    }
    if (user.disabled) return fail("account_disabled", 403);
    audit(user.id, "login", identifier, ip);
    return loginResponse(request, user, body.remember === true);
  }

  /* ---- logout ---- */
  if (path === "/api/auth/logout" && request.method === "POST") {
    const hit = currentSession(request);
    destroySession(request);
    if (hit) audit(hit.user.id, "logout", "", clientIp(request));
    const headers = new Headers({
      "cache-control": "no-store",
      "content-type": "application/json; charset=utf-8",
    });
    headers.append("set-cookie", clearCookie(request, COOKIE_SESSION));
    headers.append("set-cookie", clearCookie(request, COOKIE_CSRF));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  /* ---- forgot password ---- */
  if (path === "/api/auth/forgot" && request.method === "POST") {
    const ip = clientIp(request);
    if (!rateLimit(`forgot|${ip}`, 6, 60 * 60 * 1000)) return fail("rate_limited", 429);
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    const email = cleanEmail(body.email);
    // Same answer whether or not the address exists.
    const answer: Record<string, unknown> = {
      ok: true,
      message: "If that email is registered, a password reset link has been sent.",
    };
    if (email) {
      const user = db.query("SELECT * FROM users WHERE email = ?").get(email) as UserRow | null;
      if (user && !user.disabled) {
        const token = randomToken(32);
        const now = Date.now();
        db.query("DELETE FROM reset_tokens WHERE user_id = ? AND used = 0").run(user.id);
        db.query(
          "INSERT INTO reset_tokens (token_hash, user_id, created_at, expires_at, used) VALUES (?, ?, ?, ?, 0)",
        ).run(sha256(token), user.id, now, now + RESET_TTL_MS);
        const link = `${baseUrl(request)}/#/reset/${token}`;
        const sent = await sendResetMail(user.email, link);
        audit(user.id, "password_reset_requested", sent ? "email" : "manual", ip);
        if (!sent) {
          // No email provider: the administrator can copy the link from the
          // server log. It is not returned to the browser in production.
          console.log(`[auth] password reset link for ${user.email}: ${link}`);
        }
        const showLink =
          process.env.AUTH_SHOW_RESET_LINK === "1" ||
          (!mailConfigured() && process.env.NODE_ENV !== "production" && process.env.AUTH_SHOW_RESET_LINK !== "0");
        if (showLink) answer.devResetLink = link;
      }
    }
    return json(answer);
  }

  /* ---- reset password ---- */
  if (path === "/api/auth/reset" && request.method === "POST") {
    if (!rateLimit(`reset|${clientIp(request)}`, 12, 60 * 60 * 1000)) return fail("rate_limited", 429);
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    const token = typeof body.token === "string" ? body.token.slice(0, 200) : "";
    if (!token) return fail("reset_invalid");
    const pwProblem = passwordProblem(body.password);
    if (pwProblem) return fail(pwProblem);
    if (body.password !== body.confirmPassword) return fail("password_mismatch");
    const row = db.query("SELECT * FROM reset_tokens WHERE token_hash = ?").get(sha256(token)) as
      | { token_hash: string; user_id: number; expires_at: number; used: number }
      | null;
    if (!row || row.used || row.expires_at <= Date.now()) return fail("reset_invalid", 400);
    const user = db.query("SELECT * FROM users WHERE id = ?").get(row.user_id) as UserRow | null;
    if (!user || user.disabled) return fail("reset_invalid", 400);
    const hash = await Bun.password.hash(body.password as string, { algorithm: "argon2id" });
    db.query("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(hash, Date.now(), user.id);
    db.query("UPDATE reset_tokens SET used = 1 WHERE token_hash = ?").run(row.token_hash);
    db.query("DELETE FROM reset_tokens WHERE user_id = ? AND used = 0").run(user.id);
    destroyAllSessions(user.id);
    audit(user.id, "password_reset", "", clientIp(request));
    return json(
      { ok: true, message: "Your password has been updated. Please sign in." },
      200,
      { "set-cookie": clearCookie(request, COOKIE_SESSION) },
    );
  }

  /* ---- one-time administrator setup (needs no session) ---- */
  if (path === "/api/admin/setup" && request.method === "POST") {
    // Usable only while no administrator exists and ADMIN_SETUP_KEY is set.
    if (adminCount() > 0) return fail("setup_unavailable", 409);
    if (!ADMIN_SETUP_KEY) return fail("setup_unavailable", 503);
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    if (typeof body.setupKey !== "string" || !safeEqual(body.setupKey, ADMIN_SETUP_KEY)) {
      return fail("setup_key_wrong", 403);
    }
    const name = cleanText(body.name, 80);
    const email = cleanEmail(body.email);
    if (name.length < 2) return fail("name_required");
    if (!email) return fail("email_invalid");
    const pwProblem = passwordProblem(body.password);
    if (pwProblem) return fail(pwProblem);
    if (body.password !== body.confirmPassword) return fail("password_mismatch");
    if (db.query("SELECT id FROM users WHERE email = ?").get(email)) return fail("email_taken", 409);
    const hash = await Bun.password.hash(body.password as string, { algorithm: "argon2id" });
    const now = Date.now();
    const result = db
      .query(
        `INSERT INTO users (name, email, password_hash, role, lang, created_at, updated_at)
         VALUES (?, ?, ?, 'admin', 'en', ?, ?)`,
      )
      .run(name, email, hash, now, now);
    const admin = db.query("SELECT * FROM users WHERE id = ?").get(Number(result.lastInsertRowid)) as UserRow;
    audit(admin.id, "admin_created", email, clientIp(request));
    return loginResponse(request, admin, false);
  }

  /* ---- everything below needs a session ---- */
  const hit = currentSession(request);
  if (!hit) return fail("not_authenticated", 401);
  const user = hit.user;

  if (path === "/api/auth/profile" && request.method === "PATCH") {
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    const name = body.name === undefined ? user.name : cleanText(body.name, 80);
    if (name.length < 2) return fail("name_required");
    const mobileRaw = body.mobile === undefined ? user.mobile || "" : cleanText(body.mobile, 20);
    const mobile = mobileRaw ? cleanMobile(mobileRaw) : "";
    if (mobileRaw && !mobile) return fail("mobile_invalid");
    const lang = typeof body.lang === "string" && LANGS.has(body.lang) ? body.lang : user.lang;
    db.query("UPDATE users SET name = ?, mobile = ?, lang = ?, updated_at = ? WHERE id = ?").run(
      name,
      mobile,
      lang,
      Date.now(),
      user.id,
    );
    const fresh = db.query("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    audit(user.id, "profile_update", "", clientIp(request));
    return json({ user: publicUser(fresh) });
  }

  if (path === "/api/auth/change-password" && request.method === "POST") {
    if (!rateLimit(`changepw|${user.id}`, 8, 60 * 60 * 1000)) return fail("rate_limited", 429);
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    let ok = false;
    try {
      ok = await Bun.password.verify(
        typeof body.currentPassword === "string" ? body.currentPassword : "",
        user.password_hash,
      );
    } catch {
      ok = false;
    }
    if (!ok) return fail("current_wrong", 401);
    const pwProblem = passwordProblem(body.newPassword);
    if (pwProblem) return fail(pwProblem);
    if (body.newPassword !== body.confirmPassword) return fail("password_mismatch");
    const hash = await Bun.password.hash(body.newPassword as string, { algorithm: "argon2id" });
    db.query("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(hash, Date.now(), user.id);
    const token = cookies(request)[COOKIE_SESSION] || "";
    destroyAllSessions(user.id, token);
    audit(user.id, "password_change", "", clientIp(request));
    return json({ ok: true });
  }

  if (path === "/api/auth/progress" && request.method === "GET") {
    return json({ progress: readProgress(user.id) });
  }

  if (path === "/api/auth/progress" && request.method === "PUT") {
    const body = await readJson(request);
    if (!body) return fail("bad_request");
    const clean = sanitizeProgress(body.progress ?? body);
    writeProgress(user.id, clean);
    if (typeof clean.lang === "string" && clean.lang !== user.lang) {
      db.query("UPDATE users SET lang = ? WHERE id = ?").run(clean.lang, user.id);
    }
    return json({ ok: true, savedAt: new Date().toISOString() });
  }

  if (path === "/api/auth/history" && request.method === "GET") {
    const progress = readProgress(user.id);
    const history = progress && Array.isArray(progress.history) ? progress.history : [];
    return json({ history });
  }

  /* ---- administrator routes ---- */
  if (path.startsWith("/api/admin/")) {
    if (user.role !== "admin") return fail("forbidden", 403);

    if (path === "/api/admin/users" && request.method === "GET") {
      const rows = db.query("SELECT * FROM users ORDER BY created_at DESC").all() as UserRow[];
      const totals = db.query("SELECT COUNT(*) AS users FROM users WHERE role = 'user'").get() as { users: number };
      const active = db.query("SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?").get(Date.now()) as { n: number };
      const progressRows = db.query("SELECT user_id, data, updated_at FROM progress").all() as Array<{
        user_id: number;
        data: string;
        updated_at: number;
      }>;
      const byUser = new Map<number, { lessons: number; quizzes: number; videos: number; updatedAt: string | null }>();
      for (const row of progressRows) {
        try {
          const data = JSON.parse(row.data || "{}") as Record<string, any>;
          byUser.set(row.user_id, {
            lessons: Object.keys(data.lessons || {}).length,
            quizzes: Object.keys(data.quizzes || {}).length,
            videos: Object.keys((data.videos && data.videos.done) || {}).length,
            updatedAt: new Date(row.updated_at).toISOString(),
          });
        } catch {
          /* ignore a corrupt row */
        }
      }
      const lessonCounts = [...byUser.values()].map((p) => p.lessons);
      return json({
        users: rows.map((r) => ({
          ...publicUser(r),
          progress: byUser.get(r.id) || { lessons: 0, quizzes: 0, videos: 0, updatedAt: null },
        })),
        stats: {
          users: totals.users,
          admins: rows.filter((r) => r.role === "admin").length,
          activeSessions: active.n,
          averageLessons: lessonCounts.length
            ? Math.round((lessonCounts.reduce((sum, n) => sum + n, 0) / lessonCounts.length) * 10) / 10
            : 0,
        },
      });
    }

    const userMatch = path.match(/^\/api\/admin\/users\/(\d+)$/);
    if (userMatch) {
      const targetId = Number(userMatch[1]);
      const target = db.query("SELECT * FROM users WHERE id = ?").get(targetId) as UserRow | null;
      if (!target) return fail("bad_request", 404);

      if (request.method === "PATCH") {
        const body = await readJson(request);
        if (!body) return fail("bad_request");
        if (body.role !== undefined && body.role !== "user" && body.role !== "admin") return fail("bad_request");
        if (body.disabled !== undefined && typeof body.disabled !== "boolean") return fail("bad_request");
        if (body.role !== undefined && target.id === user.id) return fail("forbidden", 403);
        if (body.disabled === true && target.id === user.id) return fail("forbidden", 403);
        const role = body.role !== undefined ? (body.role as string) : target.role;
        const disabled = body.disabled !== undefined ? (body.disabled ? 1 : 0) : target.disabled;
        db.query("UPDATE users SET role = ?, disabled = ?, updated_at = ? WHERE id = ?").run(
          role,
          disabled,
          Date.now(),
          target.id,
        );
        if (disabled) destroyAllSessions(target.id);
        audit(user.id, "admin_user_update", `${target.email} role=${role} disabled=${disabled}`, clientIp(request));
        const fresh = db.query("SELECT * FROM users WHERE id = ?").get(target.id) as UserRow;
        return json({ user: publicUser(fresh) });
      }

      if (request.method === "DELETE") {
        if (target.id === user.id) return fail("forbidden", 403);
        db.query("DELETE FROM users WHERE id = ?").run(target.id);
        audit(user.id, "admin_user_delete", target.email, clientIp(request));
        return json({ ok: true });
      }
    }

    if (path === "/api/admin/modules" && request.method === "GET") {
      const rows = db.query("SELECT module_id, hidden, note, updated_at FROM module_flags").all() as Array<{
        module_id: string;
        hidden: number;
        note: string | null;
        updated_at: number;
      }>;
      return json({
        modules: rows.map((r) => ({
          id: r.module_id,
          hidden: !!r.hidden,
          note: r.note || "",
          updatedAt: new Date(r.updated_at).toISOString(),
        })),
      });
    }

    const moduleMatch = path.match(/^\/api\/admin\/modules\/([\w-]+)$/);
    if (moduleMatch && request.method === "PUT") {
      const body = await readJson(request);
      if (!body) return fail("bad_request");
      const moduleId = moduleMatch[1];
      const hidden = body.hidden === true ? 1 : 0;
      const note = cleanText(body.note, 300);
      db.query(
        `INSERT INTO module_flags (module_id, hidden, note, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(module_id) DO UPDATE SET hidden = excluded.hidden, note = excluded.note, updated_at = excluded.updated_at`,
      ).run(moduleId, hidden, note, Date.now());
      audit(user.id, "admin_module_update", moduleId, clientIp(request));
      return json({ ok: true, id: moduleId, hidden: !!hidden, note });
    }
  }

  return null;
}

/* ---------------- entry point ---------------- */

export async function handleAuth(request: Request, url: URL): Promise<Response | null> {
  const relevant =
    url.pathname.startsWith("/api/auth/") ||
    url.pathname.startsWith("/api/admin/") ||
    url.pathname === "/api/modules";
  if (!relevant) return null;
  const started = Date.now();
  try {
    // Browser preflight for a cross-origin page on the allow list.
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const response = await handleAuthRoute(request, url);
    const out = response ? withCsrf(request, response) : json({ error: "not_found" }, 404);
    // One short line per request, so a missing request is easy to see.
    console.log(`[auth] ${request.method} ${url.pathname} ${out.status} ${Date.now() - started}ms`);
    return out;
  } catch (error) {
    console.error("[auth] request failed:", error);
    return json({ error: "server_error", message: "Something went wrong. Please try again." }, 500);
  }
}
