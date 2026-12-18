# CONNECT – Local Skill Development and Employment Information Portal

A free, installable, offline-friendly learning portal that helps people build the everyday digital skills they need for work, services and staying in touch.

**A note on the names used in this repository:** this project is the **CONNECT – Local Skill Development and Employment Information Portal**. The running interface, its content packs and the screenshots below still carry the working product name **Digital Saathi – Digital Literacy Portal**. Both refer to this single codebase, and no existing page, lesson, navigation item or branding was renamed or rebuilt. The installable app shell introduced here uses the CONNECT name and icons.

---

## 1. Project Title and Description

**CONNECT** is a static, browser-based learning portal with five short learning modules, 42 lessons, 35 curated video tutorials, seven practice activities, five quizzes, and a progress dashboard. It runs entirely in the browser, installs as a Progressive Web App (PWA), and keeps each learner's progress on their own device.

The current build focuses on digital literacy for everyday life and work: using a smartphone, getting online, paying bills safely, communicating with family, and recognising online fraud. It is written in plain language, with large type, high contrast, multilingual read-aloud support, an AI Teacher with voice input, and complete English, Hindi, Kannada, Telugu and Tamil translations.

---

## 2. About the Project

CONNECT is an educational portal built for learners who were never taught to use smartphones and the internet, especially senior citizens. Most technology guides assume prior knowledge and move too quickly. This portal starts at the beginning:

- which button switches a phone on,
- how to swipe and tap,
- how to save a contact and make a call,
- how to connect to Wi-Fi and search for information,
- how to pay a bill without sharing an OTP,
- how to spot a fake link, a "digital arrest" call, or a fraudulent job offer.

Every lesson follows the same calm rhythm: a short explanation, numbered steps, a tip, a picture/illustration, a small practice check, a walkthrough video, and a quiz. Learning is self-paced, and progress is saved in the browser so a learner can stop and return later.

This is a **learning-only** portal. It never performs real payments and never asks for bank details, OTPs or PINs.

---

## 3. Problem Statement

Smartphones have become the main way to receive money, pay bills, book tickets, read news, and talk to family. Yet millions of adults were never taught the basics, and many are afraid of "breaking something" or being cheated.

Existing help is hard to use for this audience:

- guides assume the reader already knows the terms,
- text is small and interfaces are crowded,
- instructions are often only in English,
- there is no safe place to practise without risking real money,
- scams target exactly the people who are least confident online.

CONNECT addresses this with patient, step-by-step lessons in simple language, practice that carries no real-world risk, and straightforward safety guidance. It also installs on a phone home screen so the learner can find it again without typing a web address.

---

## 4. Objectives

1. Teach smartphone and internet basics in very simple language, with numbered steps and pictures.
2. Help learners use digital payments and online services safely, without exposing real bank credentials.
3. Build confidence in messaging, video calls and sharing photos with family.
4. Explain how to recognise common scams and where to report fraud.
5. Make every screen usable with large text, high contrast, keyboard navigation and read-aloud support.
6. Offer the entire interface, lessons, quizzes, practice activities and help content in English, Hindi, Kannada, Telugu and Tamil.
7. Save learning progress locally and let learners resume where they stopped.
8. Provide a real, installable PWA that works like an app on Android, iOS and desktop.
9. Keep the app usable offline for lessons, practice, quizzes and progress.

---

## 5. Key Features

### Learning content
- **Five modules:** Basic Smartphone Learning (10 lessons), Internet Learning (10), Digital Payments and Online Services (7), Communication and Social Connection (7), Online Safety and Awareness (8) — **42 lessons in total**.
- Each lesson includes a short summary, numbered written steps, a practical tip, a symbol illustration, and a mini practice question.
- A **practice activity** library with seven tasks: icon matching, button/job matching, simulated search, safe-or-suspicious message sorting, step ordering and more, all with instant feedback.
- **Five module quizzes** with six questions each, answer explanations, review of every answer, best score, and attempt count.

### Video tutorials
- **35 curated YouTube tutorials** embedded through `youtube-nocookie.com`.
- A searchable, module-filterable library with durations, channels and a **Continue watching** card.
- Each tutorial page has its own player, Play, Pause, Start again, Full screen, "Open on YouTube", a written "What you will understand" panel, numbered steps translated into the chosen language, and a **narration bar** that reads those steps aloud in that language.
- Written steps, on-page captions and narration follow the selected language. The recorded YouTube audio itself remains in its original language, and the page says so.
- The player is created after the page renders and resumes near the saved position; watch position is stored locally.

### Progress and navigation
- A **My Progress** dashboard with lessons completed, lessons remaining, activities completed, quizzes taken, per-module progress, quiz scores and a "Continue where you left off" card.
- Progress reset with confirmation.
- A local profile name (no password, no server account).
- Hash-based single-page navigation across Home, Learn, Video Tutorials, Practice, Quiz, My Progress, Help & Support and About Us, plus in-page previous/next lesson links.

### Languages
- **Five complete languages:** English, हिंदी, ಕನ್ನಡ, తెలుగు and தமிழ், selected from the header on every page.
- Navigation, headings, buttons, labels, dialogs, error messages, lessons, step-by-step instructions, tips, quiz questions and explanations, practice activities, help FAQs and the About page all change language together.
- The choice is saved in `localStorage` and stays the same while moving between pages and after a reload.
- Translations are stored as static data (`assets/i18n-data.js`), so the site needs no translation API, key or internet connection to display them.

### Multilingual Read Aloud
- The existing **Read aloud** button reads the whole page, a lesson (`Read this page aloud`) or a video's steps. A shared player bar provides **Play, Pause, Resume, Stop, Repeat**, a close button and an adjustable speaking speed.
- Speech first uses a genuine device voice whose own locale matches the selected language. When the device has no `hi-IN`, `kn-IN`, `te-IN` or `ta-IN` voice, the page automatically plays real audio from the same-origin `/api/tts` endpoint. Regional text is never spoken with an English voice.
- The player speaks sentence by sentence with a natural pause, so long pages are not cut off mid-sentence. The current language and reading state are shown in the bar and announced to screen readers.
- English uses the device's English voice (no network needed). The other four languages use the online voice when the device lacks one, so they need an internet connection. If audio cannot load, a translated message appears and the text stays on screen.

### AI Teacher (real, server-backed)
- A large **AI Teacher** button opens a patient helper on every page. Questions are sent to the site's own `POST /api/ask`, which calls a real language model: an OpenAI-compatible key (OpenAI, Groq, OpenRouter, Together, Z.ai), a Google Gemini key, or — when no key is set — the free keyless Kilo AI Gateway (about 200 requests/hour per IP; free models may log prompts). Credentials live only on the server; they are never sent to the browser.
- Every question gets a fresh answer from the model, including topics that are not in the lessons. The last eight conversation turns are sent with each question, so follow-up questions keep their context. The model handles everyday language and spelling mistakes, and asks a short clarifying question when the request is unclear.
- The selected website language always controls the answer and its spoken voice, even when the question is typed or spoken in another language. The browser sends the selected language with every question. The server tells the model that this language is mandatory, asks it to explain the full answer in simple words and at most five numbered steps, checks the reply script, and retries or translates if the script is wrong. When the header language changes, the teacher stops any speech in the old language and uses the new selected language for the next answer and voice.
- Every answer appears as text and is read aloud automatically when Voice is ON. **Listen to answer / Pause / Resume / Stop / Repeat** use the answer's own language. The voice is a matching device voice when one exists, otherwise the same-origin `/api/tts?engine=neural` endpoint with one neural voice per language (`en-IN-NeerjaNeural`, `hi-IN-SwaraNeural`, `kn-IN-SapnaNeural`, `te-IN-ShrutiNeural`, `ta-IN-PallaviNeural`). An English voice is never used for an Indian-language answer.
- A large microphone button lets the learner speak a question in any of the five languages. With a server key, the microphone records the real audio with `getUserMedia` + `MediaRecorder` and posts it to `POST /api/stt?auto=1`, which auto-detects the spoken language (Whisper `verbose_json` or Gemini) and returns the text plus its language code. The recognised words go into the editable input box; the learner can correct them and press Ask, or tick **Send automatically after speaking**. Pressing the microphone stops any answer that is being spoken, so a new question can interrupt it. Without a server key the browser's own `SpeechRecognition` is used as a fallback, and it uses the header language.
- Clear translated states cover: listening, processing, recognised, permission denied, no microphone, microphone busy, insecure page, no speech, network failure, rejected key, exhausted quota and an unreachable AI service. The teacher never shows invented answers when the model cannot answer, and the text and lesson pages still work.
- The browser must be open on `localhost`, `127.0.0.1` or HTTPS for microphone access. A denied browser permission cannot be changed by the page itself.

### Accessibility
- Text size from 90% to 150%, remembered on the device.
- High-contrast mode.
- Read aloud through one shared engine (device voice or `/api/tts`) with large Play, Pause, Resume, Stop and Repeat controls and a speed slider.
- Skip link, visible focus outlines, large touch targets, labelled controls, live feedback messages and reduced-motion support.

### Installable PWA
- Web App Manifest with standalone display, theme colour, icons, shortcuts and a scoped start URL.
- 192×192, 512×512 and maskable 512×512 PNG icons, plus a 180×180 Apple touch icon.
- A service worker that caches the app shell for offline use.
- An **Install app** button in the header, using the browser install prompt where available and platform-specific instructions on iOS or unsupported browsers.
- A branded launch splash screen that fades away after the app is ready.

### Responsive layout
- Works on desktop, tablet and phone widths (tested down to a 390px viewport with no horizontal page overflow).
- Mobile header controls reflow into a two-column grid, with the install button full width.
- Horizontally scrollable navigation and module filters on narrow screens.

---

## 6. Technology Stack

Only the technologies actually used in this repository are listed.

**Frontend**
- HTML5 (semantic landmarks, `<dialog>`, `<details>`, `<noscript>` fallback).
- CSS3: custom properties, Grid, Flexbox, media queries, `prefers-reduced-motion`, print styles.
- Vanilla JavaScript (ES5-style IIFE modules; no framework, no bundler, no build step).
- Hash-based client-side routing.

**Browser APIs**
- `localStorage` for progress, settings (including speaking speed), profile, help notes and video positions.
- Web App Manifest and Service Worker with the Cache API for installation and offline use.
- `beforeinstallprompt` / `appinstalled` events and `matchMedia("(display-mode: standalone)")`.
- Web Speech API: `speechSynthesis` and `SpeechRecognition` / `webkitSpeechRecognition` where the browser really supports them.
- `assets/speech.js` is the one speech engine for page reading and teacher answers. It uses a device voice only when that voice's locale matches; otherwise it plays audio from same-origin `/api/tts`. That endpoint generates speech in `en`, `hi`, `kn`, `te` or `ta` and needs no key. Page Read Aloud uses Google Translate TTS; the AI Teacher adds `engine=neural`, which uses edge-tts neural voices when available and falls back to Google. No third-party URL reaches the browser, and `/api/*` responses are never cached by the service worker.
- The AI Teacher's answers and microphone transcription use same-origin `/api/ask` and `/api/stt`. They call an OpenAI-compatible service (`AI_API_KEY` / `GROQ_API_KEY`), Gemini (`GEMINI_API_KEY`), or the keyless Kilo fallback for typed chat; credentials are never included in client code or responses. Microphone transcription needs a server key.
- YouTube `youtube-nocookie.com` iframe embeds, driven with `postMessage` commands and `infoDelivery` playback reporting.

**PWA layer**
- `manifest.webmanifest`
- `sw.js` (network-first for page loads, stale-while-revalidate for same-origin assets)
- `assets/pwa.js` (splash, install button, install help dialog, service-worker registration)

**Local tooling and backend**
- Bun with `server.ts`: a static file server plus four small same-origin API routes — `/api/tts` (speech audio), `/api/ask` (AI answer), `/api/stt` (speech-to-text) and `/api/ai-status` (whether a key is configured). It serves correct MIME types and falls back to `index.html` for unknown paths.
- `scripts/build-translations.mjs`, a build-time helper that generates `assets/i18n-data.js` from the English source. It is not part of the running site, and the generated file is already included, so no translation service is needed to display the portal.
- `package.json` scripts: `dev` and `start`.
- `.env.example` shows the optional AI configuration. Bun reads `.env` automatically; the file must never be committed with a real key.

**What this project does *not* use**
- No frontend framework (React, Vue, Angular, etc.).
- No CSS framework or preprocessor.
- No database, cloud sync or server-side user authentication.
- No user accounts, passwords or session tokens.
- No npm runtime dependencies and no frontend build pipeline.
- No automated test suite.

Learner data — lessons, quizzes, practice results, profile name, help notes and video positions — stays in the browser on the learner's device under `localStorage` keys beginning with `ds.` (for example `ds.progress.v1`, `ds.settings.v1`, `ds.videos.v1`). Questions sent to the AI teacher are used only for the answer and conversation context in that browser session; they are not stored by the portal.

---

## 7. Project Architecture

```mermaid
flowchart LR
  U[Browser or installed PWA] --> SW[Service worker]
  SW -->|cached app shell| A[index.html + assets]
  U --> R[Hash router in app.js]
  R --> V[Views: home, learn, lesson, videos, watch, practice, quiz, progress, help, about]
  D[data.js / data-extra.js / data-kn.js / i18n-data.js / videos.js] --> V
  V --> L[(localStorage: progress, settings, profile, videos, notes)]
  V --> Y[YouTube nocookie player]
  V --> SP[speech.js: shared multilingual player]
  V --> AS[assistant.js: AI teacher]
  SP --> TTS[GET /api/tts]
  AS --> ASK[POST /api/ask]
  AS --> STT[POST /api/stt]
  ASK --> LLM[OpenAI-compatible model]
  STT --> LLM
  P[assets/pwa.js] --> I[Install button + splash + install help]
  P --> SW
  M[manifest.webmanifest] --> I
  S[server.ts on Bun] --> A
  S --> TTS
  S --> ASK
  S --> STT
```

How the pieces fit together:

- `index.html` is the single page shell. It loads content packs first, then the shared speech engine and behaviour scripts: `data.js` → `data-extra.js` → `data-kn.js` → `videos.js` → `i18n-data.js` → `i18n-extra.js` → `speech.js` → `app.js` → `app2.js` → `assistant.js` → `pwa.js`.
- `data.js`, `data-extra.js` and `data-kn.js` hold the English, Hindi and Kannada source content. `assets/i18n-data.js` is generated at build time and adds complete Telugu and Tamil packs plus translated steps, tips, quiz, practice and help content for all four translated languages. `assets/i18n-extra.js` holds the short hand-written strings added by this upgrade.
- `assets/speech.js` is the only speech player. It uses the language passed by the caller, a matching device voice when one exists, otherwise streams `/api/tts` audio, speaks sentence by sentence, and exposes Play/Pause/Resume/Stop/Repeat plus a saved speed. Both page Read Aloud and the AI Teacher use it.
- `assets/assistant.js` is the AI Teacher: it sends the question, the selected website language and the last eight turns to `/api/ask`, renders the returned answer, speaks the exact displayed answer in the selected language, stops speech when the microphone starts, and provides server recording transcription plus browser recognition fallback. It contains no answer database or keyword matcher.
- `server.ts` serves the site and the four same-origin API routes. `/api/tts` needs no key; `/api/ask` and `/api/stt` read `AI_API_KEY` on the server, and `/api/ai-status` reports whether that key is present so the client can show an honest message.
- `app.js` bootstraps settings and storage, exposes the shared `window.DS` namespace, renders the header/footer chrome, and defines the router, home/learn/lesson/video library/player views, accessibility features and shared handlers.
- `app2.js` adds practice activities, module quizzes, My Progress, Help & Support and About Us, using the same `DS` namespace and handler table.
- Clicks are delegated once through `[data-action]` elements and looked up in `DS.handlers`, so new PWA actions can be added without a second event system.
- `pwa.js` extends `DS.handlers` with the install actions, manages the splash, listens for the browser install prompt, updates its labels with the current language, and registers `sw.js`.
- `sw.js` precaches the shell, serves page navigations network-first with an offline fallback, and serves same-origin assets stale-while-revalidate.
- `server.ts` only serves static files locally; it is not part of the deployed runtime logic. Any static host or CDN can serve the built files over HTTPS.

---

## 8. Installation and Setup Instructions

### Requirements
- [Bun](https://bun.sh/) 1.x or newer for the local server.
- A modern browser with service-worker support (Chrome, Edge, Safari, Firefox).
- No database is needed. Read Aloud and all lessons work without credentials. The AI Teacher answers typed questions through the keyless Kilo fallback out of the box; more reliable answers and backend microphone transcription use one server-side `AI_API_KEY`, `GROQ_API_KEY` or `GEMINI_API_KEY` (see the setup section below).

### Steps

```bash
# 1. Clone the repository
git clone <your-repository-url>
cd <your-project-folder>

# 2. There are no runtime dependencies to install.
#    package.json is only used for the dev/start scripts.

# 3. Start the local server
bun run dev
```

The server prints:

```text
Digital Saathi running at http://127.0.0.1:4173
```

> The log line above uses the existing working product name. The installable app shell uses the CONNECT name.

### Ports

`server.ts` reads the `PORT` environment variable. You can give more than one
port, separated by commas:

```bash
PORT=5000 bun run dev
PORT=4173,4180 bun run dev
```

On Windows you can double-click `start.cmd`. It starts the server on 4173 and
4180 and keeps the account service running. Open the site at an address that
this server prints.

Accounts need this server. If the page is opened on a port where the server is
not running, the browser shows `Failed to fetch` when you create an account.

### Enabling the AI Teacher and microphone transcription

Typed questions work with no configuration: the free Kilo AI Gateway answers in the selected website language (about 200 requests/hour per IP; the upstream free model may log prompts). **Microphone transcription in all five languages needs a server key.** Add **one** of these keys to `.env` in the project root:

| Option | Variables | Notes |
| --- | --- | --- |
| Groq (free tier, recommended) | `GROQ_API_KEY`, optional `AI_MODEL`, `AI_STT_MODEL` | Free account at console.groq.com. The server selects the Groq base URL, `llama-3.3-70b-versatile` and `whisper-large-v3-turbo` automatically; Whisper auto-detects the spoken language. |
| OpenAI (paid) | `AI_API_KEY`, optional `AI_MODEL`, `AI_STT_MODEL` | `gpt-4o-mini` + `whisper-1` by default. |
| Google Gemini (free tier) | `GEMINI_API_KEY`, optional `GEMINI_MODEL` | Key from aistudio.google.com; Gemini answers and transcribes recorded audio. |
| Other OpenAI-compatible | `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_STT_MODEL` | For OpenRouter, Together, Z.ai and similar. |

Minimal `.env` for Groq (free):

```dotenv
GROQ_API_KEY=your-groq-key
```

Minimal `.env` for Gemini (free):

```dotenv
GEMINI_API_KEY=your-key-here
```

Minimal `.env` for an OpenAI-compatible provider:

```dotenv
AI_API_KEY=your-private-key-here
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
AI_STT_MODEL=whisper-1
```

1. Create `.env` in the project root (next to `server.ts`); copy `.env.example`.
2. Add the key for the provider you chose. Never put a key in HTML, CSS or JavaScript.
3. Restart `bun run dev`.
4. Check the active provider:

```bash
curl http://127.0.0.1:4173/api/ai-status
# {"configured":true,"provider":"gemini","model":"gemini-2.5-flash","speech":true,"free":false}
```

5. Ask a question in the AI Teacher. If the key is rejected (`ai_auth`) or out of quota (`ai_quota`), the teacher shows a translated message instead of a made-up answer.

To disable the keyless fallback entirely, set `AI_FREE_FALLBACK=0`.

### Microphone permission

- Open the site at `http://127.0.0.1:4173/`, `http://localhost:4173/` or an HTTPS address. `file://` and plain HTTP on a non-localhost address block the microphone.
- When the browser asks for microphone access, choose **Allow**. If it was dismissed earlier, open the site controls (lock/tune icon) in the address bar → Microphone → Allow, then reload.
- The assistant reports permission denied, no device, microphone busy and insecure page separately. A denied permission is owned by the browser/OS and cannot be overridden by page code.

`/api/tts` needs **no key and no setup**. It uses Google Translate's public speech endpoint from the server, which supports `en`, `hi`, `kn`, `te` and `ta`.

> Never commit `.env`. Only `.env.example` with empty values belongs in the repository. In production, set the same variables through the host's secret/environment settings.

### Deployment note

The site now needs the Bun server (or an equivalent host that runs the four `/api` routes) for Read Aloud in Hindi/Kannada/Telugu/Tamil and for the AI Teacher. Opening `index.html` from a plain static host still shows every lesson and translation, but the online voice and AI answers will report that the service is unavailable. The AI Teacher's neural voices use `edge-tts` from `.tools/venv` when present (or `EDGE_TTS_PYTHON`); if it is not installed, the server falls back to the standard `/api/tts` voice.

### Accounts, sign-in and saved progress

Accounts are real and server-side. `auth.ts` keeps them in a SQLite
database (`data/saathi.db` by default). Passwords are stored only as Argon2id
hashes. A session cookie (`ds_session`) is HttpOnly and SameSite=Lax, and is
marked Secure when the site runs on HTTPS. Every write request also sends a
CSRF token (`ds_csrf` cookie and `x-csrf-token` header).

Pages:

- `#/login`, `#/register`, `#/forgot`, `#/reset/<token>` — sign-in and recovery
- `#/account` — name, email, mobile, language, progress, history, password
- `#/admin` — administrators only: learners, their progress, module visibility

Settings (all optional, in `.env`):

| Variable | Purpose |
| --- | --- |
| `AUTH_DB_PATH` | SQLite file for accounts. Default `data/saathi.db` |
| `PUBLIC_BASE_URL` | Base URL used inside password-reset emails |
| `RESEND_API_KEY`, `MAIL_FROM` | Send reset emails through Resend |
| `AUTH_SHOW_RESET_LINK` | `1` returns the reset link to the page when no mail service is set (local testing only) |
| `AUTH_COOKIE_SECURE` | `1` forces the Secure cookie flag behind a proxy |
| `AUTH_ALLOWED_ORIGINS` | Web addresses that may call the account API from another origin. Empty = same origin only |
| `HOST` | Listen address. Default `127.0.0.1`; `0.0.0.0` allows a phone on the same Wi-Fi |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Create the first administrator at startup |
| `ADMIN_SETUP_KEY` | One-time key for the administrator setup form on `#/admin` |

Without a mail service, the reset link is printed in the server log. Without
an HTTPS address, cookies are not marked Secure: **use HTTPS in production**,
because the session cookie must never travel in clear text.

---

## 9. How to Run the Project Locally

1. Run `bun run dev` (or `bun run start`).
2. Open **http://127.0.0.1:4173/** in a browser.
3. Use the navigation bar to explore:
   - `#/` — Home
   - `#/learn` — the five learning modules
   - `#/learn/m1` … `#/learn/m5` — a module and its lessons
   - `#/lesson/<lesson-id>` — a lesson, its practice check and video link
   - `#/videos` — all 35 tutorials with search and module filters
   - `#/watch/<video-id>` — a tutorial with the embedded player
   - `#/practice` and `#/practice/<activity-id>` — practice activities
   - `#/quiz` and `#/quiz/<module-id>` — quizzes
   - `#/progress` — the progress dashboard
   - `#/login`, `#/register` — sign in or create an account
   - `#/account` — your details, progress and password
   - `#/admin` — administrator panel (administrators only)
   - `#/help` — help, FAQs and a locally saved help note
   - `#/about` — about the portal
4. Use the header to switch language (English, हिंदी, ಕನ್ನಡ, తెలుగు, தமிழ்), change text size, turn on high contrast, or start read-aloud.
5. Progress is saved automatically in the browser. Clearing site data will erase it.

To stop the local server, stop the running Bun process (for example with `Ctrl+C` in the terminal that started it).

---

## 10. Folder Structure

```text
.
├── index.html                  # App shell: header, navigation, splash, install dialog, footer
├── manifest.webmanifest        # PWA identity, standalone display, icons and shortcuts
├── sw.js                       # Service worker: app-shell cache and offline fallback
├── server.ts                   # Bun static server + /api/tts, /api/ask, /api/stt, /api/ai-status
├── .env.example                # AI key template (no real key)
├── package.json                # Name, description and dev/start scripts
├── README.md                   # This file
├── scripts/
│   └── build-translations.mjs  # Build-time generator for assets/i18n-data.js
└── assets/
    ├── app.js                  # Settings, storage, router, home/learn/lesson/video views, player
    ├── app2.js                 # Practice, quiz, progress, help and about views
    ├── speech.js               # Shared read-aloud engine (device voice or /api/tts)
    ├── assistant.js            # AI Teacher (server answers, speech controls, microphone)
    ├── pwa.js                  # Splash timing, install prompt, install help, SW registration
    ├── data.js                 # English/Hindi interface strings, modules, lessons, quizzes
    ├── data-extra.js           # Additional interface strings, practice activities, FAQs
    ├── data-kn.js              # Hand-written Kannada translations
    ├── i18n-data.js            # Generated Hindi/Kannada/Telugu/Tamil lesson and UI translations
    ├── i18n-extra.js           # Hand-written strings added in the multilingual upgrade
    ├── videos.js               # 35 curated tutorial entries and video UI strings
    ├── styles.css              # Accessible design system, responsive rules, splash and install styles
    ├── images/
    │   └── hero.jpg            # Home page illustration
    ├── icons/
    │   ├── icon-192.png
    │   ├── icon-512.png
    │   ├── icon-maskable-512.png
    │   └── apple-touch-icon.png
    └── screenshots/
        ├── home.png
        ├── video-tutorials.png
        ├── video-player.png
        └── mobile-home.png
```

---

## 11. PWA Installation Instructions

### Before installing
PWA installation requires a **secure context**:

- **HTTPS** in production, or
- **`localhost` / `127.0.0.1`** during local development.

`assets/pwa.js` only registers the service worker on HTTPS or loopback addresses. When deploying, serve the repository root as static files, keep the filenames and paths unchanged, and make sure the host sends:

| File | Correct content type |
| --- | --- |
| `manifest.webmanifest` | `application/manifest+json` |
| `sw.js` | `text/javascript` |
| `assets/*.js` | `text/javascript` |
| `assets/*.css` | `text/css` |
| `assets/icons/*.png` | `image/png` |

Do not cache `sw.js` for long periods, and keep the manifest and service worker at the site root so their scope covers the whole app. `server.ts` already sets these types for local preview.

### Android (Chrome)
1. Open the portal over HTTPS.
2. Tap **Install app** in the header, or open the browser menu (⋮) and choose **Install app** / **Add to Home screen**.
3. Confirm. CONNECT opens in its own window with the splash screen and no browser bars.

### iPhone and iPad (Safari)
1. Open the portal in Safari over HTTPS.
2. Tap the **Share** button.
3. Choose **Add to Home Screen**, then **Add**.
4. Launch it from the home screen. The in-app splash screen shows while it starts.

The header's **Install app** button is also shown on iOS, where it opens a short, translated help dialog with these steps.

### Desktop (Chrome, Edge, Brave)
1. Open the portal over HTTPS.
2. Use the **Install app** button in the header, or the install icon in the address bar.
3. The app opens in its own window.

### What works offline, and what does not
- **Works offline after the first visit:** the app shell, all five modules and 42 lessons, practice activities, quizzes, progress, settings, help text and the about page. English Read Aloud also works offline when the device has an English voice.
- **Needs a connection:** YouTube video playback and thumbnails, Hindi/Kannada/Telugu/Tamil Read Aloud when the device has no matching voice, AI Teacher answers and microphone transcription. The written lessons, steps and completion tracking still work without internet.

### Updating
The service worker cache is versioned (`connect-shell-v12` in `sw.js`). When you change shell files, increment that cache name so returning visitors receive the new files. Returning visitors may need one extra reload while the new service worker takes control.

---

## 12. Screenshots

### Home — five modules and a clear starting point
![Home page with the module cards and hero section](assets/screenshots/home.png)

### Video tutorials — searchable, module-filtered library
![Video tutorials page with search, module filters and 35 tutorial cards](assets/screenshots/video-tutorials.png)

### Tutorial player — embedded video, written steps and completion
![Tutorial page with the embedded player, step list and Mark as Completed button](assets/screenshots/video-player.png)

### Mobile layout — install button, controls and horizontal navigation
![Mobile home page with the Install app button, text controls and navigation](assets/screenshots/mobile-home.png)

> These screenshots include the small preview-tool badge visible in the top-left corner on the capture machine.

---

## 13. Future Enhancements

These are ideas only; none of them are implemented today.

- Optional user accounts with cloud progress sync across devices (the current portal has no database or user accounts).
- Professional human review of the generated translations, and more Indian languages.
- Downloadable transcripts for every tutorial, and professionally recorded narration in each language.
- A content editor/CMS so teachers can add lessons without editing JavaScript files directly.
- A printable certificate after completing all five modules.
- Automated accessibility and regression tests, plus a CI workflow.
- A native wrapper (for example a Trusted Web Activity) for app-store distribution.
- Anonymous, privacy-respecting usage analytics to find lessons that need clearer explanations.
- Offline-downloadable video lessons, subject to the videos' licensing.

---

## 14. Contributors

This repository does not currently contain a named contributor list, so no names are invented here. If you have worked on the portal, add yourself with your role and link:

| Name | Role | Link |
| --- | --- | --- |
| _Add your name_ | _Content, design, development, translation, testing_ | _Add a profile or website_ |

Contributions are welcome through issues and pull requests. When contributing content, keep the language simple, keep digital-payments lessons learning-only (never request real PINs, OTPs, passwords or bank details), and check that new pages work with large text, high contrast, keyboard navigation and all five languages.

---

## 15. License

**No license file is currently included in this repository.** Until a license is added, the source code and content are the project author's copyright and all rights are reserved.

If you intend to publish this project as open source, add a `LICENSE` file at the repository root and update this section with the chosen license. The MIT License is a common, permissive choice for educational projects; it is a decision for the author, not a license already granted by this README.

---

## 16. AI Video Tutorials (how to add more)

The portal ships 38 step-by-step video tutorials. Each one has a silent MP4 that shows the phone screen, plus five narration tracks (English, Hindi, Kannada, Telugu, Tamil) and five subtitle files. The player keeps the pictures and swaps the narration when the learner changes the language.

| File | Purpose |
| --- | --- |
| `tools/video/catalog.mjs` | The tutorial list: id, module, title, description, four steps, four screen scenes. |
| `tools/video/i18n.json` | Translations of every title, description and step. |
| `tools/video/spec.json` | Flat copy of the catalog used by the Python scripts. |
| `tools/video/timings.json` | Length of each step, measured from the narration. |
| `assets/tutorials/*.mp4` | The video for each tutorial. |
| `assets/tutorials/audio/<id>.<lang>.mp3` | Narration for each language. |
| `assets/tutorials/subs/<id>.<lang>.vtt` | Subtitles for each language. |
| `assets/tutorials-data.js` | Generated catalog that the website reads. Do not edit by hand. |

To add a tutorial:

1. Add an entry to `tools/video/catalog.mjs` with a new id, its module (`m1` to `m5`), title, description, four steps and four scenes.
2. Run `bun tools/video/export_spec.mjs` to update `spec.json`.
3. Run `bun tools/video/translate.mjs` to fill `i18n.json` for Hindi, Kannada, Telugu and Tamil.
4. Run `.tools/venv/Scripts/python.exe tools/video/render_slides.py` to draw the phone screens.
5. Run `.tools/venv/Scripts/python.exe tools/video/make_audio.py` to make the five narrations, the subtitles and `timings.json`.
6. Run `bun tools/video/build_videos.mjs --force` to build the MP4 with the right step lengths.
7. Run `bun tools/video/build_data.mjs` to regenerate `assets/tutorials-data.js`.
8. Run `.tools/venv/Scripts/python.exe tools/video/verify.py` to check every file exists and has the right length.

The narration uses the free Microsoft Edge neural voices through the `edge-tts` package. No API key is needed. If you prefer another voice service, replace the `synth()` function in `make_audio.py` and keep the same file names.

---

<p align="center"><strong>CONNECT</strong> · Learn · Connect · Grow</p>
