/* Build-time translation generator for Digital Saathi.
 * Reads the English content from assets/data*.js and writes assets/i18n-data.js
 * with Hindi, Kannada, Telugu and Tamil translations baked in.
 * Uses a public translate endpoint only while building; the site itself has no
 * runtime translation API, no keys and works offline.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => readFileSync(ROOT + p, "utf8");

const source = [read("/assets/data.js"), read("/assets/data-extra.js"), read("/assets/data-kn.js"), read("/assets/videos.js")].join("\n");
const sandbox = {};
const data = new Function(
  "window",
  source + "\nreturn { I18N, MODULES, QUIZZES, PRACTICE, HELP_FAQ, HELP_STEPS, VIDEO_UI: window.VIDEO_UI };"
)(sandbox);

const LANGS = ["hi", "kn", "te", "ta"];
const CACHE_PATH = ROOT + "/scripts/.translation-cache.json";
const cache = existsSync(CACHE_PATH) ? JSON.parse(readFileSync(CACHE_PATH, "utf8")) : {};

function add(map, text) {
  if (typeof text !== "string") return;
  const clean = text.trim();
  if (!clean || !/[A-Za-z]{2}/.test(clean)) return;
  map.set(clean, true);
}

const uiLiterals = new Set();
for (const file of ["/assets/app.js", "/assets/app2.js", "/assets/pwa.js"]) {
  const src = read(file);
  const re = /\b(?:tr|L)\(\s*"((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = re.exec(src))) uiLiterals.add(m[1].replace(/\\"/g, '"'));
}
const SUPPLEMENT = [
  "Module", "Module ", "Practice activity", "Activity", "Hello", "Ready to begin?",
  "Voice assistant", "Digital teacher", "Ask a question", "Speak", "Listen", "Repeat",
  "Play", "Pause", "Resume", "Stop", "Close", "Text answer", "Your question",
  "This browser does not support reading aloud.", "Voice is not available for this language in this browser. The text answer is shown instead.",
  "Voice input is not supported in this browser. Please type your question.",
  "Listening… speak now.", "I did not catch that. Please try again or type your question.",
  "Microphone permission was blocked. Please type your question.", "Opening the microphone is not available here.",
  "Now reading in", "Narration", "Read the answer aloud", "Show the answer as text",
  "Lesson narration follows your chosen language.", "translated narration",
  "The recorded video audio is in English. The steps, captions and narration below follow your selected language.",
];
SUPPLEMENT.forEach((s) => uiLiterals.add(s));

/* ---------- translation transport ---------- */
const SENTINEL = "\n@@@\n";
let requestCount = 0;

async function translateOne(text, lang) {
  if (cache[lang + "|" + text]) return;
  const body = new URLSearchParams({ client: "gtx", sl: "en", tl: lang, dt: "t", q: text });
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch("https://translate.googleapis.com/translate_a/single", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body,
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const json = await res.json();
      const out = (json[0] || []).map((seg) => seg[0]).join("").replace(/@@@/g, "").trim();
      if (!out) throw new Error("empty translation");
      cache[lang + "|" + text] = out;
      requestCount++;
      return;
    } catch (err) {
      if (attempt === 4) throw new Error(lang + ": " + err.message);
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

async function translateChunk(texts, lang) {
  const missing = texts.filter((t) => !cache[lang + "|" + t]);
  if (!missing.length) return;
  if (missing.length === 1) return translateOne(missing[0], lang);
  const body = new URLSearchParams({ client: "gtx", sl: "en", tl: lang, dt: "t", q: missing.join(SENTINEL) });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch("https://translate.googleapis.com/translate_a/single", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body,
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const json = await res.json();
      const out = (json[0] || []).map((seg) => seg[0]).join("");
      const parts = out.split("@@@").map((p) => p.replace(/^\n+|\n+$/g, "").trim());
      if (parts.length !== missing.length) throw new Error("split mismatch");
      missing.forEach((t, i) => { cache[lang + "|" + t] = parts[i]; });
      requestCount++;
      return;
    } catch (err) {
      if (attempt === 2) {
        // Separator was lost: fall back to smaller batches, then single items.
        const mid = Math.ceil(missing.length / 2);
        await translateChunk(missing.slice(0, mid), lang);
        await translateChunk(missing.slice(mid), lang);
        return;
      }
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

async function translateAll(texts, lang) {
  const batches = [];
  let current = [];
  let size = 0;
  for (const t of texts) {
    if (size + t.length > 2400 && current.length) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(t);
    size += t.length + SENTINEL.length;
  }
  if (current.length) batches.push(current);
  const queue = batches.slice();
  async function worker() {
    while (queue.length) {
      const batch = queue.shift();
      await translateChunk(batch, lang);
      writeFileSync(CACHE_PATH, JSON.stringify(cache));
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
}

const tr = (lang, text) => cache[lang + "|" + text] || text;

/* ---------- gather ---------- */
const units = new Map();
const addObj = (obj, fields) => fields.forEach((f) => add(units, obj && obj[f]));

data.MODULES.forEach((m) => {
  addObj(m, ["title", "subtitle", "intro", "safety"]);
  m.topics.forEach((tp) => {
    addObj(tp, ["title", "summary", "tip"]);
    tp.steps.forEach((s) => add(units, s));
    if (tp.check) {
      add(units, tp.check.q);
      tp.check.options.forEach((o) => add(units, o));
      add(units, tp.check.explain);
    }
  });
});
Object.values(data.QUIZZES).forEach((qs) => qs.forEach((q) => {
  add(units, q.q);
  q.options.forEach((o) => add(units, o));
  add(units, q.explain);
}));
const EXCLUDE = new Set(["id", "type", "icon", "glyph", "expected", "answer", "key", "correct", "index", "seconds", "yt", "topic", "module"]);
function walk(node) {
  if (typeof node === "string") add(units, node);
  else if (Array.isArray(node)) node.forEach(walk);
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) if (!EXCLUDE.has(k)) walk(v);
  }
}
data.PRACTICE.forEach(walk);
data.HELP_FAQ.forEach(walk);
data.HELP_STEPS.forEach(walk);
Object.values(data.I18N.en).forEach((v) => add(units, v));
uiLiterals.forEach((s) => add(units, s));
Object.values(data.VIDEO_UI.en).forEach((v) => add(units, v));

const allTexts = [...units.keys()];
console.log("unique strings:", allTexts.length);

for (const lang of LANGS) await translateAll(allTexts, lang);
writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 0));
console.log("translated batches:", requestCount);

/* ---------- build localized structures ---------- */
function mapStrings(node, lang) {
  if (typeof node === "string") return /[A-Za-z]{2}/.test(node) ? tr(lang, node) : node;
  if (Array.isArray(node)) return node.map((n) => mapStrings(n, lang));
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = EXCLUDE.has(k) ? v : mapStrings(v, lang);
    }
    return out;
  }
  return node;
}

const modules = {};
for (const lang of LANGS) {
  modules[lang] = {};
  // Keep the existing hand-written Hindi/Kannada titles; translate the rest.
  const sfx = lang === "hi" ? "Hi" : lang === "kn" ? "Kn" : null;
  for (const m of data.MODULES) {
    const mm = {};
    mm.title = (sfx && m["title" + sfx]) || tr(lang, m.title);
    mm.subtitle = (sfx && m["subtitle" + sfx]) || tr(lang, m.subtitle);
    mm.intro = (sfx && m["intro" + sfx]) || tr(lang, m.intro);
    if (m.safety) mm.safety = (sfx && m["safety" + sfx]) || tr(lang, m.safety);
    mm.topics = {};
    for (const tp of m.topics) {
      const tt = {};
      tt.title = (sfx && tp["title" + sfx]) || tr(lang, tp.title);
      tt.summary = (sfx && tp["summary" + sfx]) || tr(lang, tp.summary);
      tt.steps = tp.steps.map((s) => tr(lang, s));
      tt.tip = tr(lang, tp.tip);
      tt.check = {
        q: tr(lang, tp.check.q),
        options: tp.check.options.map((o) => tr(lang, o)),
        answer: tp.check.answer,
        explain: tr(lang, tp.check.explain),
      };
      mm.topics[tp.id] = tt;
    }
    modules[lang][m.id] = mm;
  }
}

const quizzes = {};
const practice = {};
const help = {};
for (const lang of LANGS) {
  quizzes[lang] = {};
  for (const [id, list] of Object.entries(data.QUIZZES)) {
    quizzes[lang][id] = list.map((q) => ({
      q: tr(lang, q.q),
      options: q.options.map((o) => tr(lang, o)),
      answer: q.answer,
      explain: tr(lang, q.explain),
    }));
  }
  practice[lang] = mapStrings(data.PRACTICE, lang);
  help[lang] = {
    faq: mapStrings(data.HELP_FAQ, lang),
    steps: mapStrings(data.HELP_STEPS, lang),
  };
}

const ui = {};
for (const lang of LANGS) {
  ui[lang] = {};
  for (const s of uiLiterals) if (/[A-Za-z]{2}/.test(s)) ui[lang][s] = tr(lang, s);
}

const i18n = { te: {}, ta: {} };
for (const lang of ["te", "ta"]) {
  for (const [k, v] of Object.entries(data.I18N.en)) i18n[lang][k] = tr(lang, v);
}

const videoUi = {};
for (const lang of ["te", "ta"]) {
  videoUi[lang] = {};
  for (const [k, v] of Object.entries(data.VIDEO_UI.en)) videoUi[lang][k] = tr(lang, v);
}

const payload = { modules, quizzes, practice, help, ui, i18n, videoUi };
const out =
  "/* Digital Saathi — generated translations (Hindi, Kannada, Telugu, Tamil).\n" +
  " * Built from the English source by scripts/build-translations.mjs. Do not edit by hand.\n" +
  " * Baked in at build time: no runtime translation service, no API keys.\n" +
  " */\n" +
  "(function () {\n" +
  "  var L = " + JSON.stringify(payload) + ";\n" +
  "  window.L10N = L;\n" +
  "  if (typeof I18N !== 'undefined') { I18N.te = L.i18n.te; I18N.ta = L.i18n.ta; }\n" +
  "  if (window.VIDEO_UI) {\n" +
  "    Object.keys(L.videoUi).forEach(function (lang) { window.VIDEO_UI[lang] = Object.assign(window.VIDEO_UI[lang] || {}, L.videoUi[lang]); });\n" +
  "  }\n" +
  "  var SUFFIX = { hi: 'Hi', kn: 'Kn', te: 'Te', ta: 'Ta' };\n" +
  "  if (typeof MODULES !== 'undefined') {\n" +
  "    MODULES.forEach(function (m) {\n" +
  "      Object.keys(SUFFIX).forEach(function (lang) {\n" +
  "        var pack = L.modules[lang] && L.modules[lang][m.id];\n" +
  "        if (!pack) return;\n" +
  "        var sfx = SUFFIX[lang];\n" +
  "        m['title' + sfx] = pack.title; m['subtitle' + sfx] = pack.subtitle; m['intro' + sfx] = pack.intro;\n" +
  "        if (pack.safety) m['safety' + sfx] = pack.safety;\n" +
  "        m.topics.forEach(function (tp) {\n" +
  "          var tt = pack.topics[tp.id]; if (!tt) return;\n" +
  "          tp['title' + sfx] = tt.title; tp['summary' + sfx] = tt.summary;\n" +
  "          tp['steps' + sfx] = tt.steps; tp['tip' + sfx] = tt.tip; tp['check' + sfx] = tt.check;\n" +
  "        });\n" +
  "      });\n" +
  "    });\n" +
  "  }\n" +
  "})();\n";
writeFileSync(ROOT + "/assets/i18n-data.js", out);
console.log("wrote assets/i18n-data.js", (out.length / 1024).toFixed(1) + "KB");
