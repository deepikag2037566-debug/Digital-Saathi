/* Digital Saathi — core: settings, storage, router, lesson views, player. */
(function () {
  "use strict";

  var DS = (window.DS = window.DS || {});
  var KEY_PROGRESS = "ds.progress.v1";
  var KEY_SETTINGS = "ds.settings.v1";
  var KEY_ACCOUNT = "ds.account.v1";
  var KEY_NOTES = "ds.notes.v1";
  var KEY_VIDEOS = "ds.videos.v1";

  var state = (DS.state = {
    lang: "en",
    scale: 1,
    hc: false,
    lessons: {},
    quizzes: {},
    practice: {},
    videos: { done: {}, pos: {}, last: null },
    last: null,
    account: null,
    player: null,
    mini: null,
    readOn: false,
    rate: 0.85,
  });

  /* ---------------- small helpers ---------------- */
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function t(key) {
    var dict = I18N[state.lang] || I18N.en;
    return dict[key] || I18N.en[key] || key;
  }

  // Kannada interface strings supplied by data-kn.js.
  var KN_TEXT = window.KN_TEXT || {};
  function tr(english, hindiText) {
    if (state.lang === "en") return english;
    var packed = window.L10N && L10N.ui && L10N.ui[state.lang] && L10N.ui[state.lang][english];
    if (packed && packed !== english) return packed;
    var extra = window.UI_EXTRA && window.UI_EXTRA[state.lang] && window.UI_EXTRA[state.lang][english];
    if (extra) return extra;
    if (state.lang === "hi") return hindiText;
    if (state.lang === "kn") return KN_TEXT[english] || english;
    return english;
  }

  // Picks the chosen language's variant of a content field (title, summary…).
  var LANG_SUFFIX = { hi: "Hi", kn: "Kn", te: "Te", ta: "Ta" };
  var LANGS = ["en", "hi", "kn", "te", "ta"];
  var LANG_LABEL = { en: "English", hi: "हिंदी", kn: "ಕನ್ನಡ", te: "తెలుగు", ta: "தமிழ்" };
  function tx(obj, field) {
    var suffix = LANG_SUFFIX[state.lang];
    if (suffix && obj && obj[field + suffix]) return obj[field + suffix];
    return obj ? obj[field] : "";
  }

  function allTopics() {
    var out = [];
    MODULES.forEach(function (m) {
      m.topics.forEach(function (tp) { out.push({ topic: tp, module: m }); });
    });
    return out;
  }
  var TOTAL_TOPICS = allTopics().length;

  function findModule(id) { return MODULES.filter(function (m) { return m.id === id; })[0] || null; }
  function findTopic(id) {
    var hit = null;
    MODULES.forEach(function (m) {
      m.topics.forEach(function (tp) { if (tp.id === id) hit = { topic: tp, module: m }; });
    });
    return hit;
  }
  function moduleDone(m) {
    return m.topics.filter(function (tp) { return !!state.lessons[tp.id]; }).length;
  }
  function doneCount() {
    return allTopics().filter(function (x) { return !!state.lessons[x.topic.id]; }).length;
  }
  function percent(done, total) {
    return total ? Math.round((done / total) * 100) : 0;
  }
  function quizDone() { return Object.keys(state.quizzes).length; }

  /* ---------------- storage ---------------- */
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* storage may be full or blocked */ }
  }

  function loadAll() {
    var p = readJSON(KEY_PROGRESS, {}) || {};
    state.lessons = p.lessons || {};
    state.quizzes = p.quizzes || {};
    state.practice = p.practice || {};
    state.last = p.last || null;
    var s = readJSON(KEY_SETTINGS, {}) || {};
    state.lang = LANGS.indexOf(s.lang) >= 0 ? s.lang : "en";
    state.scale = typeof s.scale === "number" ? Math.min(1.5, Math.max(0.9, s.scale)) : 1;
    state.hc = !!s.hc;
    state.rate = typeof s.rate === "number" ? s.rate : 0.85;
    state.account = readJSON(KEY_ACCOUNT, null);
    state.history = Array.isArray(p.history) ? p.history : [];
    if (window.DS && DS.speech) state.rate = DS.speech.getRate();
    var vids = readJSON(KEY_VIDEOS, {}) || {};
    state.videos = {
      done: vids.done || {},
      pos: vids.pos || {},
      last: vids.last || null,
    };
  }

  // Accounts (assets/auth.js) store progress on the server too. It is loaded
  // after this file, so the hook is optional and safe to miss.
  function syncProgress() {
    if (window.DS && typeof DS.syncProgress === "function" && !window.DS.syncing) DS.syncProgress();
  }

  function saveProgress() {
    writeJSON(KEY_PROGRESS, {
      lessons: state.lessons,
      quizzes: state.quizzes,
      practice: state.practice,
      last: state.last,
      history: state.history || [],
      updated: new Date().toISOString(),
    });
    syncProgress();
  }
  function saveSettings() {
    writeJSON(KEY_SETTINGS, { lang: state.lang, scale: state.scale, hc: state.hc, rate: state.rate });
    syncProgress();
  }

  // A short, human-readable learning history for the account page.
  function logHistory(type, id, label) {
    if (!state.history) state.history = [];
    state.history.unshift({ at: new Date().toISOString(), type: type, id: String(id || ""), label: String(label || "").slice(0, 120) });
    state.history = state.history.slice(0, 200);
  }

  function getNotes() { return readJSON(KEY_NOTES, []) || []; }
  function addNote(note) {
    var notes = getNotes();
    notes.unshift(note);
    writeJSON(KEY_NOTES, notes.slice(0, 20));
  }

  /* ---------------- settings and chrome ---------------- */
  var NAV_KEYS = {
    home: "navHome", learn: "navLearn", videos: "navVideos", practice: "navPractice",
    quiz: "navQuiz", progress: "navProgress", help: "navHelp", about: "navAbout",
  };

  var FOOTER_LEARN = [
    ["#/learn/m1", "Smartphone basics"], ["#/learn/m2", "Internet basics"],
    ["#/learn/m3", "Digital payments"], ["#/learn/m4", "Communication"], ["#/learn/m5", "Online safety"],
  ];
  var FOOTER_LEARN_HI = [
    ["#/learn/m1", "स्मार्टफ़ोन की सीख"], ["#/learn/m2", "इंटरनेट की सीख"],
    ["#/learn/m3", "डिजिटल भुगतान"], ["#/learn/m4", "संवाद"], ["#/learn/m5", "ऑनलाइन सुरक्षा"],
  ];
  var FOOTER_MORE = [
    ["#/videos", "Video tutorials"], ["#/practice", "Practice activities"], ["#/quiz", "Practice quiz"],
    ["#/progress", "My progress"], ["#/help", "Help & support"], ["#/about", "About us"],
  ];
  var FOOTER_MORE_HI = [
    ["#/videos", "वीडियो पाठ"], ["#/practice", "अभ्यास गतिविधियाँ"], ["#/quiz", "प्रश्नोत्तरी"],
    ["#/progress", "मेरी प्रगति"], ["#/help", "सहायता"], ["#/about", "हमारे बारे में"],
  ];
  var FOOTER_LEARN_KN = [
    ["#/learn/m1", "ಸ್ಮಾರ್ಟ್‌ಫೋನ್ ಮೂಲಗಳು"], ["#/learn/m2", "ಇಂಟರ್ನೆಟ್ ಮೂಲಗಳು"],
    ["#/learn/m3", "ಡಿಜಿಟಲ್ ಪಾವತಿ"], ["#/learn/m4", "ಸಂವಹನ"], ["#/learn/m5", "ಆನ್‌ಲೈನ್ ಸುರಕ್ಷತೆ"],
  ];
  var FOOTER_MORE_KN = [
    ["#/videos", "ವೀಡಿಯೊ ಪಾಠಗಳು"], ["#/practice", "ಅಭ್ಯಾಸ ಚಟುವಟಿಕೆಗಳು"], ["#/quiz", "ರಸಪ್ರಶ್ನೆ"],
    ["#/progress", "ನನ್ನ ಪ್ರಗತಿ"], ["#/help", "ಸಹಾಯ ಮತ್ತು ಬೆಂಬಲ"], ["#/about", "ನಮ್ಮ ಬಗ್ಗೆ"],
  ];

  function applySettings() {
    document.documentElement.style.setProperty("--scale", String(state.scale));
    document.documentElement.lang = state.lang;
    document.body.classList.toggle("hc", state.hc);

    var fontLevel = qs("#fontLevel");
    if (fontLevel) fontLevel.textContent = Math.round(state.scale * 100) + "%";

    var langSelect = qs("#langSelect");
    if (langSelect) langSelect.value = state.lang;

    var contrast = qs("#contrastBtn");
    if (contrast) contrast.setAttribute("aria-pressed", state.hc ? "true" : "false");

    localizeChrome();
    updateReadButton();
    updateAccountButton();
    document.dispatchEvent(new CustomEvent("ds:lang", { detail: { lang: state.lang } }));
  }

  function localizeChrome() {
    var nav = qsa(".navscroll a");
    nav.forEach(function (a) {
      var span = a.querySelector("span");
      if (span && NAV_KEYS[a.dataset.nav]) span.textContent = t(NAV_KEYS[a.dataset.nav]);
    });

    var langLabel = qs('label[for="langSelect"]');
    if (langLabel) langLabel.textContent = t("language");
    var sizeLabel = qs('.tool[role="group"] .tool-label');
    if (sizeLabel) sizeLabel.textContent = t("textSize");
    var contrastSpan = qs("#contrastBtn span");
    if (contrastSpan) contrastSpan.textContent = t("highContrast");
    var readSpan = qs("#readBtn span");
    if (readSpan) readSpan.textContent = state.readOn ? t("stopReading") : t("readAloud");

    var brandSmall = qs(".brand-text small");
    if (brandSmall) brandSmall.textContent = t("brandTag");

    var footHeads = qsa(".footer-heading");
    if (footHeads[0]) footHeads[0].textContent = tr("Learn", "सीखें");
    if (footHeads[1]) footHeads[1].textContent = tr("More", "अधिक");

    var learnLinks = qsa(".footer-links");
    var listLearn = state.lang === "kn" ? FOOTER_LEARN_KN : state.lang === "hi" ? FOOTER_LEARN_HI : FOOTER_LEARN;
    var listMore = state.lang === "kn" ? FOOTER_MORE_KN : state.lang === "hi" ? FOOTER_MORE_HI : FOOTER_MORE;
    if (learnLinks[0]) {
      learnLinks[0].innerHTML = listLearn.map(function (x) {
        return '<li><a href="' + x[0] + '">' + esc(x[1]) + "</a></li>";
      }).join("");
    }
    if (learnLinks[1]) {
      learnLinks[1].innerHTML = listMore.map(function (x) {
        return '<li><a href="' + x[0] + '">' + esc(x[1]) + "</a></li>";
      }).join("");
    }

    var footerNote = qs(".footer-bottom p");
    if (footerNote) {
      footerNote.textContent = state.user
        ? tr("Your progress is saved to your account and appears on any device you sign in to.", "आपकी प्रगति आपके खाते में सहेजी जाती है और आप जिस भी डिवाइस पर साइन इन करें, वहाँ दिखती है।")
        : tr("Your progress is saved in this browser on this device. Sign in to keep it on every device.", "आपकी प्रगति इस डिवाइस के इसी ब्राउज़र में सहेजी जाती है। हर डिवाइस पर रखने के लिए साइन इन करें।");
    }
    var helpBtn = qs(".footer-bottom .btn-help");
    if (helpBtn) helpBtn.textContent = tr("🆘 Need Help?", "🆘 मदद चाहिए?");
    var skip = qs(".skip-link");
    if (skip) skip.textContent = tr("Skip to main content", "मुख्य सामग्री पर जाएँ");

    var dialogTitle = qs("#accountTitle");
    if (dialogTitle) {
      dialogTitle.textContent = tr("Sign in or continue as guest", "साइन इन करें या अतिथि बनें");
    }
    var dialogIntro = qs("#accountIntro");
    if (dialogIntro) {
      dialogIntro.textContent = tr("A profile keeps your name on your progress screen. You can always learn without an account.", "प्रोफ़ाइल से आपका नाम प्रगति पृष्ठ पर दिखता है। बिना खाते के भी सीख सकते हैं।");
    }
    var saveBtn = qs("#accountSave");
    if (saveBtn) saveBtn.textContent = tr("Save profile", "प्रोफ़ाइल सहेजें");
    var guestBtn = qs('[data-action="guest-mode"]');
    if (guestBtn) guestBtn.textContent = tr("Continue as guest", "अतिथि के रूप में जारी रखें");
    var closeBtn = qs('[data-action="close-dialog"]');
    if (closeBtn) closeBtn.textContent = tr("Close", "बंद करें");
    var fine = qs("#accountDialog .fineprint");
    if (fine) {
      fine.textContent = tr("This is a local practice profile. Nothing is sent to a server, and no password is stored or checked.", "यह स्थानीय अभ्यास प्रोफ़ाइल है। कुछ भी सर्वर पर नहीं भेजा जाता और कोई पासवर्ड सहेजा नहीं जाता।");
    }
  }

  function updateAccountButton() {
    var btn = qs("#accountBtn span");
    if (!btn) return;
    var name = state.user && state.user.name ? state.user.name : state.account && state.account.name ? state.account.name : "";
    btn.textContent = name ? name : t("signIn");
    var button = qs("#accountBtn");
    if (button) {
      button.setAttribute(
        "aria-label",
        name ? tr("Account: ", "खाता: ") + name : t("signIn")
      );
    }
  }

  /* ---------------- read aloud ---------------- */
  // All speech goes through DS.speech (assets/speech.js): a genuine device
  // voice when the device has one, otherwise real audio from /api/tts in the
  // same language. Regional text is never read with an English voice.
  var speech = (DS.speech = DS.speech || null);
  var readBarOpen = false;
  var lastReadText = "";

  function canSpeak() {
    return !!(speech && speech.supported());
  }

  function speechAvailable() {
    return canSpeak();
  }

  function readLabel() {
    return state.readOn ? t("stopReading") : t("readAloud");
  }

  function stopReading(silent) {
    if (speech) speech.stop(silent);
    state.readOn = false;
    updateReadButton();
  }

  // keepAssistant lets the language-change handler stop the teacher itself,
  // so the teacher still knows it was speaking and can repeat in the new language.
  function closeReader(keepAssistant) {
    if (keepAssistant && speech && speech.owner && speech.owner() === "assistant") {
      // The teacher's ds:lang handler owns this stop.
      readBarOpen = false;
      paintSpeechBar();
      return;
    }
    stopReading(true);
    readBarOpen = false;
    paintSpeechBar();
  }

  function updateReadButton() {
    var btn = qs("#readBtn");
    if (btn) {
      btn.setAttribute("aria-pressed", state.readOn ? "true" : "false");
      var span = btn.querySelector("span");
      if (span) span.textContent = readLabel();
    }
    var lessonBtn = qs("[data-read-lesson]");
    if (lessonBtn) {
      lessonBtn.setAttribute("aria-pressed", state.readOn ? "true" : "false");
      lessonBtn.textContent = state.readOn ? "⏹ " + t("stopRead") : "🔊 " + t("readLesson");
    }
    paintSpeechBar();
  }

  /* Shared Play / Pause / Resume / Stop / Repeat bar for page reading. */
  function speechBar() {
    var bar = qs("#readBar");
    if (!bar) {
      var host = qs("#readHost");
      if (!host) {
        host = document.createElement("div");
        host.id = "readHost";
        document.body.appendChild(host);
      }
      bar = document.createElement("div");
      bar.id = "readBar";
      bar.className = "read-bar";
      bar.setAttribute("role", "group");
      host.appendChild(bar);
      bar.innerHTML =
        '<span class="read-bar-title"></span>' +
        '<span class="read-bar-state" id="readState" role="status" aria-live="polite"></span>' +
        '<span class="read-bar-buttons">' +
        '<button type="button" class="btn btn-primary btn-sm" id="readPlay" data-action="read-play">▶</button>' +
        '<button type="button" class="btn btn-quiet btn-sm" id="readPause" data-action="read-pause">⏸</button>' +
        '<button type="button" class="btn btn-quiet btn-sm" id="readResume" data-action="read-resume">⏵</button>' +
        '<button type="button" class="btn btn-quiet btn-sm" id="readStop" data-action="read-stop">⏹</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="readRepeat" data-action="read-repeat">↻</button>' +
        '<label class="read-speed" for="readSpeed"><span id="readSpeedLabel"></span>' +
        '<input type="range" id="readSpeed" min="0.6" max="1.2" step="0.05" />' +
        '<output id="readSpeedOut" for="readSpeed">0.85×</output></label>' +
        '<button type="button" class="btn btn-quiet btn-sm" id="readClose" data-action="read-close" aria-label="Close">✕</button>' +
        "</span>";
      var speed = bar.querySelector("#readSpeed");
      if (speed) {
        speed.addEventListener("input", function () {
          state.rate = DS.speech.setRate(speed.value);
          var out = qs("#readSpeedOut");
          if (out) out.textContent = state.rate.toFixed(2) + "×";
          saveSettings();
        });
      }
    }
    return bar;
  }

  function setReadState(text) {
    var line = qs("#readState");
    if (line) line.textContent = text || "";
  }

  function paintSpeechBar() {
    var bar = qs("#readBar") || speechBar();
    if (!bar) return;
    bar.hidden = !readBarOpen;
    if (bar.hidden) return;
    var title = bar.querySelector(".read-bar-title");
    if (title) title.textContent = "🔊 " + LANG_LABEL[state.lang] + " · " + t("readAloud");
    var labels = {
      readPlay: "playRead",
      readPause: "pauseRead",
      readResume: "resumeRead",
      readStop: "stopRead",
      readRepeat: "repeatRead",
      readClose: "close",
    };
    var icons = { readPlay: "▶ ", readPause: "⏸ ", readResume: "⏵ ", readStop: "⏹ ", readRepeat: "↻ " };
    Object.keys(labels).forEach(function (id) {
      var btn = bar.querySelector("#" + id);
      if (btn) {
        var label = t(labels[id]);
        btn.setAttribute("aria-label", label);
        btn.title = label;
        btn.textContent = id === "readClose" ? "✕" : (icons[id] || "") + label;
      }
    });
    var speedLabel = bar.querySelector("#readSpeedLabel");
    if (speedLabel) speedLabel.textContent = t("readSpeed");
    var speed = bar.querySelector("#readSpeed");
    var out = bar.querySelector("#readSpeedOut");
    if (speed) speed.value = String(state.rate);
    if (out) out.textContent = state.rate.toFixed(2) + "×";
  }

  function speakText(text, options) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return false;
    if (!canSpeak()) {
      alert(tr("This browser cannot play speech. Please try another browser.", "इस ब्राउज़र में आवाज़ नहीं चल सकती। कृपया दूसरा ब्राउज़र आज़माएँ।"));
      return false;
    }
    // Start first, then show the bar: the engine stops any previous speech
    // synchronously, and that stop must not hide the new reader.
    readBarOpen = true;
    lastReadText = clean;
    speech.speak(clean, { lang: state.lang, rate: state.rate, owner: "app" });
    state.readOn = true;
    updateReadButton();
    return true;
  }

  // Page text without buttons, hidden panels or the voice teacher's own UI.
  function readableText(root) {
    if (!root) return "";
    var clone = root.cloneNode(true);
    Array.prototype.forEach.call(
      clone.querySelectorAll("button, script, style, noscript, [hidden], input, select, textarea, .assist-panel, .read-bar"),
      function (node) { if (node.parentNode) node.parentNode.removeChild(node); }
    );
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function toggleRead(text) {
    if (state.readOn) { stopReading(); return true; }
    return speakText(text);
  }

  function readPage() {
    if (state.readOn) { stopReading(); return; }
    speakText(readableText(qs("#main")));
  }

  /* The engine reports progress, so the buttons always match the real state. */
  function bindSpeech() {
    if (!speech) return;
    speech.subscribe(function (event) {
      if (event.owner && event.owner !== "app") return;
      if (event.state === "loading") setReadState(t("readingPreparing"));
      else if (event.state === "speaking") setReadState(t(event.mode === "online" ? "readingOnline" : "readingPlaying"));
      else if (event.state === "paused") setReadState(t("readingPaused"));
      else if (event.state === "ended") setReadState(t("readingFinished"));
      else if (event.state === "stopped") setReadState(t("readingStopped"));
      else if (event.state === "error") setReadState(t("readingFailed"));
      if (event.state === "ended" || event.state === "stopped" || event.state === "error") {
        state.readOn = false;
        updateReadButton();
      }
    });
  }

  /* ---------------- router ---------------- */
  var VIEWS = (DS.views = {});
  DS.pageTitle = "Digital Saathi";

  function parseRoute() {
    var raw = (location.hash || "#/").replace(/^#\/?/, "");
    var parts = raw.split("/").filter(Boolean);
    return { name: parts[0] || "home", params: parts.slice(1) };
  }

  function render() {
    stopPlayer();
    stopVideoPlayer();
    stopTutorial();
    var route = parseRoute();
    var view = VIEWS[route.name] || VIEWS.notFound;
    var result = view(route.params) || {};
    var main = qs("#main");
    DS.pageTitle = result.title || "Digital Saathi";

    main.innerHTML = result.full ? result.html : pagebar(route.name, result.crumb) + result.html;

    document.title = DS.pageTitle + " – Digital Saathi";
    setActiveNav(route.name);
    localizeChrome();
    updateAccountButton();
    window.scrollTo(0, 0);

    if (result.after) result.after();
    mountPlayer();
  }

  function setActiveNav(name) {
    var map = { home: "home", learn: "learn", lesson: "learn", module: "learn", videos: "videos", watch: "videos", tutorial: "videos", practice: "practice", quiz: "quiz", progress: "progress", help: "help", about: "about" };
    var active = map[name] || "";
    qsa(".navscroll a").forEach(function (a) {
      if (a.dataset.nav === active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function pagebar(name, crumb) {
    if (name === "home") { DS.pageTitle = DS.pageTitle; return ""; }
    return (
      '<div class="container"><div class="pagebar">' +
      '<a class="btn btn-quiet btn-sm" href="#/">🏠 ' + esc(t("home")) + "</a>" +
      '<button type="button" class="btn btn-quiet btn-sm" data-action="go-back">← ' + esc(t("back")) + "</button>" +
      (crumb ? '<span class="crumb">' + esc(crumb) + "</span>" : "") +
      "</div></div>"
    );
  }

  /* ---------------- shared components ---------------- */
  function progressBar(done, total, label) {
    var p = percent(done, total);
    return (
      '<div class="progress-block">' +
      '<div class="bar-label"><span>' + esc(label || done + " / " + total) + "</span><span>" + p + "%</span></div>" +
      '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p +
      '" aria-label="' + esc(label || "Progress") + '"><span style="width:' + p + '%"></span></div>' +
      "</div>"
    );
  }

  function moduleCard(m) {
    var done = moduleDone(m);
    return (
      '<article class="mod-card tint-' + m.tint + '">' +
      '<div class="mod-top">' +
      '<div class="mod-icon" aria-hidden="true">' + m.icon + "</div>" +
      "<div><div class=\"mod-num\">" + tr("Module ", "मॉड्यूल ") + m.num + "</div><h3>" + esc(tx(m, "title")) + "</h3></div>" +
      "</div>" +
      '<div class="mod-body">' +
      '<p class="mod-desc">' + esc(tx(m, "subtitle")) + "</p>" +
      progressBar(done, m.topics.length, done + " " + t("of") + " " + m.topics.length + " " + t("topics")) +
      "</div>" +
      '<div class="mod-foot">' +
      '<span class="mod-meta">' + m.topics.length + " " + esc(t("topics")) + "</span>" +
      '<a class="btn btn-outline btn-sm" href="#/learn/' + m.id + '">' + esc(t("openModule")) + " →</a>" +
      "</div></article>"
    );
  }

  /* ---------------- home ---------------- */
  VIEWS.home = function () {
    DS.pageTitle = "Digital Saathi";
    var firstIncomplete = allTopics().filter(function (x) { return !state.lessons[x.topic.id]; })[0];
    var continueId = state.last || (firstIncomplete ? firstIncomplete.topic.id : allTopics()[0].topic.id);
    var done = doneCount();

    var html =
      '<section class="hero"><div class="container hero-grid">' +
      "<div>" +
      '<span class="eyebrow">' + (tr("For senior citizens", "वरिष्ठ नागरिकों के लिए")) + "</span>" +
      "<h1>Digital Saathi</h1>" +
      '<p class="welcome">' + esc(t("welcome")) + "</p>" +
      '<p class="lead">' + esc(t("heroIntro")) + "</p>" +
      '<div class="hero-actions">' +
      '<a class="btn btn-primary btn-lg" href="#/lesson/' + continueId + '">▶ ' + esc(t("startLearning")) + "</a>" +
      '<a class="btn btn-outline btn-lg" href="#/videos">🎬 ' + esc(t("watchTutorials")) + "</a>" +
      "</div>" +
      '<div class="quick-actions">' +
      '<a class="btn btn-green" href="#/quiz">✅ ' + esc(t("practiceQuiz")) + "</a>" +
      '<a class="btn btn-help" href="#/help">💬 ' + esc(t("helpSupport")) + "</a>" +
      "</div>" +
      '<p class="small muted mt-2">' + esc(t("heroNote")) + "</p>" +
      "</div>" +
      '<figure class="hero-art">' +
      '<img src="assets/images/hero.jpg" alt="' + esc(tr("An elderly couple sitting together and learning to use a smartphone.", "एक वरिष्ठ दंपती साथ बैठकर स्मार्टफ़ोन चलाना सीख रहा है।")) + '" width="1248" height="832" />' +
      "<figcaption>" + (tr("Learning together makes it easier.", "साथ में सीखना आसान होता है।")) + "</figcaption>" +
      "</figure>" +
      "</div></section>" +

      '<section class="section"><div class="container">' +
      '<div class="section-head"><h2>' + esc(t("modulesHeading")) + "</h2><p>" + esc(t("modulesIntro")) + "</p></div>" +
      '<div class="grid auto">' + MODULES.map(moduleCard).join("") + "</div>" +
      (done > 0
        ? '<div class="card mt-3"><div class="row between"><div><h3 class="mb-0">' + esc(t("yourProgress")) + "</h3><p class=\"muted mb-0\">" + done + " / " + TOTAL_TOPICS + " " + esc(t("topics")) + "</p></div><a class=\"btn btn-outline\" href=\"#/progress\">📈 " + esc(t("navProgress")) + "</a></div></div>"
        : "") +
      "</div></section>" +

      '<section class="section" style="background:var(--surface);border-top:1px solid var(--line);border-bottom:1px solid var(--line)"><div class="container">' +
      '<div class="section-head"><h2>' + esc(t("howItWorks")) + "</h2><p>" + esc(t("howItWorksIntro")) + "</p></div>" +
      '<div class="grid auto">' +
      howStep("1", "📖", t("step1Title"), t("step1Text")) +
      howStep("2", "🎬", t("step2Title"), t("step2Text")) +
      howStep("3", "🧩", t("step3Title"), t("step3Text")) +
      howStep("4", "✅", t("step4Title"), t("step4Text")) +
      "</div></div></section>" +

      '<section class="section"><div class="container">' +
      '<div class="section-head"><h2>' + esc(t("benefits")) + "</h2><p>" + esc(t("benefitsIntro")) + "</p></div>" +
      '<div class="grid two">' +
      benefit("📞", t("benefit1"), t("benefit1Text")) +
      benefit("🧾", t("benefit2"), t("benefit2Text")) +
      benefit("🛡️", t("benefit3"), t("benefit3Text")) +
      benefit("🌟", t("benefit4"), t("benefit4Text")) +
      "</div></div></section>" +

      '<section class="section"><div class="container">' +
      '<div class="card" style="background:var(--blue-soft);border-color:#b7d5ee">' +
      '<div class="row between">' +
      "<div><h2 class=\"mb-0\">" + esc(t("ctaHeading")) + "</h2><p class=\"mt-2\">" + esc(t("ctaText")) + "</p></div>" +
      '<a class="btn btn-help btn-lg" href="#/help">🆘 ' + esc(t("helpSupport")) + "</a>" +
      "</div></div></div></section>";

    return { html: html, title: "Digital Saathi", full: true };
  };

  function howStep(num, glyph, title, text) {
    return (
      '<div class="card">' +
      '<div class="row" style="gap:10px"><span aria-hidden="true" style="font-size:1.7rem">' + glyph + "</span>" +
      '<span class="badge">' + num + "</span></div>" +
      '<h3 class="mt-2">' + esc(title) + '</h3><p class="muted mb-0">' + esc(text) + "</p></div>"
    );
  }

  function benefit(glyph, title, text) {
    return (
      '<div class="card"><div style="font-size:1.9rem" aria-hidden="true">' + glyph + "</div>" +
      "<h3>" + esc(title) + "</h3><p class=\"muted mb-0\">" + esc(text) + "</p></div>"
    );
  }

  /* ---------------- learn ---------------- */
  VIEWS.learn = function (params) {
    // Module cards link to #/learn/<module id>; show that module.
    if (params && params[0]) return VIEWS.module(params);
    DS.pageTitle = t("learnHeading");
    var done = doneCount();
    var html =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>' + esc(t("learnHeading")) + "</h1><p>" + esc(t("learnIntro")) + "</p></div>" +
      '<div class="card" style="margin-bottom:22px">' +
      progressBar(done, TOTAL_TOPICS, t("overall") + ": " + done + " / " + TOTAL_TOPICS + " " + t("topics")) +
      "</div>" +
      '<div class="grid auto">' + MODULES.map(moduleCard).join("") + "</div>" +
      "</section></div>";
    return { html: html, title: t("learnHeading") };
  };

  VIEWS.module = function (params) {
    var m = findModule(params[0]);
    if (!m) return VIEWS.notFound();
    DS.pageTitle = tx(m, "title");
    var done = moduleDone(m);
    var firstIncomplete = m.topics.filter(function (tp) { return !state.lessons[tp.id]; })[0];

    var rows = m.topics.map(function (tp, i) {
      var isDone = !!state.lessons[tp.id];
      return (
        '<li><a class="topic-row' + (isDone ? " done" : "") + '" href="#/lesson/' + tp.id + '">' +
        '<span class="topic-idx" aria-hidden="true">' + (isDone ? "✓" : i + 1) + "</span>" +
        '<span class="topic-title">' + esc(tx(tp, "title")) + "<br><span class=\"small muted\">" + esc(tx(tp, "summary").slice(0, 90)) + "…</span></span>" +
        '<span class="topic-meta">' + tp.minutes + " " + esc(t("minutes")) + "</span>" +
        '<span class="topic-check" aria-hidden="true">' + (isDone ? "✓" : "›") + "</span>" +
        '<span class="sr-only">' + (isDone ? t("completed") : t("notStarted")) + "</span>" +
        "</a></li>"
      );
    }).join("");

    var html =
      '<div class="container"><section class="section">' +
      '<a class="small" href="#/learn">← ' + esc(t("navLearn")) + "</a>" +
      '<div class="row mt-2" style="align-items:flex-start;gap:16px">' +
      '<div class="mod-icon" aria-hidden="true" style="font-size:2rem">' + m.icon + "</div>" +
      "<div><h1 class=\"mb-0\">" + esc(tx(m, "title")) + "</h1>" +
      '<p class="muted">' + esc(tx(m, "subtitle")) + "</p></div></div>" +
      '<p style="max-width:70ch">' + esc(tx(m, "intro")) + "</p>" +
      (m.safety ? '<div class="safety-note"><strong>⚠ ' + (tr("Important safety note", "सुरक्षा सूचना")) + "</strong><p class=\"mb-0 mt-2\">" + esc(tx(m, "safety")) + "</p></div>" : "") +
      '<div class="card" style="margin-bottom:22px">' +
      progressBar(done, m.topics.length, done + " / " + m.topics.length + " " + t("topics") + " " + t("completed")) +
      (firstIncomplete
        ? '<div class="mt-2"><a class="btn btn-primary" href="#/lesson/' + firstIncomplete.id + '">▶ ' + esc(done ? t("continueLearning") : t("startLearning")) + "</a></div>"
        : '<div class="mt-2"><span class="badge good">✓ ' + esc(t("completed")) + "</span> <a class=\"btn btn-outline btn-sm\" href=\"#/quiz/" + m.id + "\">" + esc(t("practiceQuiz")) + "</a></div>") +
      "</div>" +
      '<h2>' + esc(t("topics")) + " (" + m.topics.length + ")</h2>" +
      '<ul class="topic-list">' + rows + "</ul>" +
      (function () {
        var vs = visualsForModule(m.id);
        if (!vs.length) return "";
        return       '<h2 class="mt-3">🎬 ' + esc(vtr("visualTutorials", "Step-by-step video tutorials")) + ' (' + vs.length + ')</h2>' +
          '<div class="video-grid">' + vs.map(visualCard).join("") + '</div>';
      })() +
      '<div class="mt-3"><a class="btn btn-outline" href="#/videos">🎬 ' + esc(t("videos")) + "</a></div>" +
      "</section></div>";

    return { html: html, title: tx(m, "title"), crumb: tx(m, "title") };
  };

  /* ---------------- lesson ---------------- */
  VIEWS.lesson = function (params) {
    var hit = findTopic(params[0]);
    if (!hit) return VIEWS.notFound();
    var tp = hit.topic, m = hit.module;
    DS.pageTitle = tx(tp, "title");
    var list = m.topics;
    var index = list.indexOf(tp);
    var prev = list[index - 1];
    var next = list[index + 1];
    var isDone = !!state.lessons[tp.id];

    if (!state.mini || state.mini.topicId !== tp.id) {
      state.mini = { topicId: tp.id, selected: null, checked: false };
    }

    var html =
      '<div class="container"><section class="section">' +
      '<a class="small" href="#/learn/' + m.id + '">← ' + esc(tx(m, "title")) + "</a>" +
      '<div class="lesson-head mt-2">' +
      '<span class="eyebrow">' + esc(tx(m, "title")) + " · " + esc(tr("Module ", "मॉड्यूल ")) + m.num + "</span>" +
      "<h1>" + esc(tx(tp, "title")) + "</h1>" +
      '<p class="muted small">' + tp.minutes + " " + esc(t("minutes")) + " · " + (index + 1) + " " + esc(t("of")) + " " + list.length + " " + esc(t("topics")) + "</p>" +
      "</div>" +
      (m.safety ? '<div class="safety-note"><strong>⚠ ' + (tr("Learning only", "सुरक्षा सूचना")) + "</strong><p class=\"mb-0 mt-2\">" + esc(tx(m, "safety")) + "</p></div>" : "") +
      '<div class="lesson-grid">' +
      '<div class="lesson-body">' +
      '<div class="card">' +
      "<h2>" + esc(t("summaryHeading")) + "</h2>" +
      '<p style="font-size:1.06rem">' + esc(tx(tp, "summary")) + "</p>" +
      '<div class="btn-row mt-2">' +
      '<button type="button" class="btn btn-outline btn-sm" data-action="read-page" data-read-lesson id="lessonRead">🔊 ' + esc(t("readLesson")) + "</button>" +
      "</div>" +
      '<p class="fineprint">' + esc(t("lessonLangNote")) + "</p>" +
      "</div>" +

      "<h2>" + esc(t("stepsHeading")) + "</h2>" +
      '<ol class="steps">' + (tx(tp, "steps") || tp.steps).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" +

      '<div class="tip"><span class="tip-icon" aria-hidden="true">💡</span><div><strong>' + esc(t("tip")) + '</strong><span>' + esc(tx(tp, "tip") || tp.tip) + "</span></div></div>" +

      '<div class="card mt-2">' +
      "<h2>" + esc(t("miniPractice")) + "</h2>" +
      '<div data-mini="' + tp.id + '">' + miniCheckHtml(tp) + "</div>" +
      "</div>" +

      (videoForTopic(tp.id)
        ? '<div class="card mt-3 video-cta"><div class="row between"><div><h2 class="mb-0" style="font-size:1.25rem">🎬 ' + esc(vstr("watchVideo")) + '</h2><p class="muted small mb-0">' + esc(vstr("lessonCta")) + '</p></div>' +
          '<a class="btn btn-primary" href="#/watch/' + videoForTopic(tp.id).id + '">▶ ' + esc(vstr("watchVideo")) + "</a></div></div>"
        : "") +
      "<h2 class=\"mt-3\">🎬 " + esc(t("videos")) + "</h2>" +
      playerHtml(tp) +

      '<div class="card mt-3"><div class="row between">' +
      (isDone
        ? '<span class="badge good">✓ ' + esc(t("completedLabel")) + "</span>"
        : '<button type="button" class="btn btn-green" data-action="complete-lesson" data-topic="' + tp.id + '">✓ ' + esc(t("markComplete")) + "</button>") +
      '<a class="btn btn-quiet btn-sm" href="#/practice">🧩 ' + esc(t("navPractice")) + "</a>" +
      "</div></div>" +

      '<div class="row between mt-3">' +
      (prev ? '<a class="btn btn-quiet" href="#/lesson/' + prev.id + '">← ' + esc(t("previous")) + "</a>" : "<span></span>") +
      (next ? '<a class="btn btn-primary" href="#/lesson/' + next.id + '">' + esc(t("next")) + " →</a>" : '<a class="btn btn-primary" href="#/quiz/' + m.id + '">' + esc(t("practiceQuiz")) + " →</a>") +
      "</div>" +
      "</div>" +

      '<aside class="stack">' +
      '<div class="art-panel">' +
      '<span class="art-glyph" aria-hidden="true">' + tp.art + "</span>" +
      '<span class="art-caption">' + esc(tx(tp, "title")) + "</span>" +
      '<span class="art-note">' + (tr("Illustration: a symbol for this topic", "चित्र: विषय का प्रतीक")) + "</span>" +
      "</div>" +
      '<div class="card">' +
      "<h3>" + esc(tx(m, "title")) + "</h3>" +
      progressBar(moduleDone(m), m.topics.length, moduleDone(m) + " / " + m.topics.length + " " + t("topics")) +
      '<ul class="topic-list mt-2">' + m.topics.map(function (x) {
        return '<li><a class="topic-row' + (state.lessons[x.id] ? " done" : "") + '" style="padding:10px 12px;min-height:52px" href="#/lesson/' + x.id + '">' +
          '<span class="topic-idx" aria-hidden="true" style="width:30px;height:30px;font-size:.85rem">' + (state.lessons[x.id] ? "✓" : list.indexOf(x) + 1) + "</span>" +
          '<span class="topic-title small">' + esc(tx(x, "title")) + "</span></a></li>";
      }).join("") + "</ul>" +
      "</div>" +
      '<div class="card"><h3>💬 ' + esc(t("helpSupport")) + "</h3><p class=\"muted small\">" + (tr("Stuck on a step? The help page has simple fixes for common problems.", "कहीं अटक गए? सहायता पृष्ठ पर सरल समाधान देखें।")) + '</p><a class="btn btn-help btn-sm" href="#/help">' + esc(t("helpSupport")) + "</a></div>" +
      "</aside>" +
      "</div>" +
      "</section></div>";

    return {
      html: html,
      title: tx(tp, "title"),
      crumb: tx(tp, "title"),
      after: function () {
        var readBtn = qs("#lessonRead");
        if (readBtn) {
          readBtn.addEventListener("click", function () {
            var text = [tx(tp, "summary")].concat(tx(tp, "steps") || tp.steps).concat([tx(tp, "tip") || tp.tip]).join(". ");
            if (!toggleRead(text)) return;
            readBtn.textContent = state.readOn ? "⏹ " + t("stopRead") : "🔊 " + t("readLesson");
          });
        }
      },
    };
  };

  function miniCheckHtml(tp) {
    var st = state.mini;
    var c = tx(tp, "check") || tp.check;
    var feedback = "";
    if (st.checked) {
      var ok = st.selected === c.answer;
      feedback =
        '<div class="feedback ' + (ok ? "good" : "bad") + '" role="status">' +
        "<strong>" + (ok ? "✓ " + t("correct") : "✕ " + t("notQuite")) + "</strong>" +
        "<p>" + esc(c.explain) + "</p></div>";
    }
    var options = c.options.map(function (opt, i) {
      var cls = "opt";
      if (st.checked) {
        if (i === c.answer) cls += " correct";
        else if (i === st.selected) cls += " wrong";
      } else if (st.selected === i) {
        cls += " selected";
      }
      return (
        '<button type="button" class="' + cls + '" data-action="mini-select" data-index="' + i + '"' +
        ' aria-pressed="' + (st.selected === i ? "true" : "false") + '"' + (st.checked ? " disabled" : "") + ">" +
        '<span class="opt-letter">' + "ABCD"[i] + "</span><span>" + esc(opt) + "</span></button>"
      );
    }).join("");

    return (
      '<p style="font-weight:600">' + esc(c.q) + "</p>" +
      '<div class="opt-list">' + options + "</div>" +
      feedback +
      (st.checked
        ? (st.selected === c.answer ? "" : '<button type="button" class="btn btn-quiet btn-sm" data-action="mini-retry">↻ ' + esc(t("tryAgain")) + "</button>")
        : '<button type="button" class="btn btn-primary" data-action="mini-check"' + (st.selected == null ? " disabled" : "") + ">" + esc(t("checkAnswer")) + "</button>")
    );
  }

  function repaintMini() {
    var box = qs("[data-mini]");
    var hit = findTopic(state.mini && state.mini.topicId);
    if (!box || !hit) return;
    box.innerHTML = miniCheckHtml(hit.topic);
    if (state.mini.checked) {
      var fb = box.querySelector(".feedback");
      if (fb) fb.focus && fb.setAttribute("tabindex", "-1");
      if (fb) fb.focus();
    }
  }

  /* ---------------- player ---------------- */
  function playerFrames(tp) {
    var frames = [{ glyph: tp.art, text: (tr("Let us learn: ", "आइए सीखें: ")) + tx(tp, "title") }];
    (tx(tp, "steps") || tp.steps).forEach(function (s, i) {
      frames.push({ glyph: String(i + 1), text: s });
    });
    frames.push({ glyph: "💡", text: tx(tp, "tip") || tp.tip });
    frames.push({
      glyph: "⭐",
      text: tr("That is the end of this lesson. Try the practice below, then open the next lesson.", "पाठ पूरा हुआ। नीचे अभ्यास करें और फिर अगला पाठ खोलें।"),
    });
    return frames;
  }

  function playerHtml(tp) {
    return (
      '<div class="player-wrap" data-player="' + tp.id + '">' +
      '<div class="player-stage" role="group" aria-label="' + esc(t("videos")) + '">' +
      '<span class="stage-tag">' + (tr("Placeholder slideshow", "प्लेसहोल्डर स्लाइडशो")) + "</span>" +
      '<span class="stage-glyph" data-frame-glyph aria-hidden="true">' + tp.art + "</span>" +
      '<p class="stage-text" data-frame-text aria-live="polite"></p>' +
      '<p class="stage-caption" data-caption></p>' +
      "</div>" +
      '<div class="player-progress"><span data-progress></span></div>' +
      '<div class="player-controls">' +
      '<button type="button" class="btn btn-primary" data-action="player-play" data-play>▶ ' + (tr("Play", "चलाएँ")) + "</button>" +
      '<button type="button" class="btn btn-quiet" data-action="player-prev" aria-label="Previous step">⏮ ' + (tr("Previous", "पिछला")) + "</button>" +
      '<button type="button" class="btn btn-quiet" data-action="player-next" aria-label="Next step">⏭ ' + (tr("Next", "अगला")) + "</button>" +
      '<button type="button" class="btn btn-quiet" data-action="player-captions" aria-pressed="true">CC</button>' +
      '<label class="small muted" for="speed-' + tp.id + '">' + (tr("Speed", "गति")) + "</label>" +
      '<select id="speed-' + tp.id + '" class="select" data-player-speed aria-label="Playback speed" style="min-height:46px;padding:6px 10px">' +
      '<option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option>' +
      "</select>" +
      '<button type="button" class="btn btn-quiet" data-action="player-restart" aria-label="Restart">↺</button>' +
      "</div>" +
      '<div class="player-meta"><span data-counter>1 / 1</span><span>' + (tr("Captions are written below the picture", "उपशीर्षक नीचे लिखे हैं")) + "</span></div>" +
      "</div>"
    );
  }

  function stopPlayer() {
    if (state.player && state.player.timer) clearInterval(state.player.timer);
    state.player = null;
  }

  function mountPlayer() {
    var wrap = qs("[data-player]");
    if (!wrap) return;
    var hit = findTopic(wrap.dataset.player);
    if (!hit) return;
    state.player = {
      wrap: wrap,
      topic: hit.topic,
      frames: playerFrames(hit.topic),
      i: 0,
      playing: false,
      speed: 1,
      captions: true,
      timer: null,
    };
    paintPlayer();
  }

  function paintPlayer() {
    var p = state.player;
    if (!p) return;
    var frame = p.frames[Math.min(p.i, p.frames.length - 1)];
    var glyph = qs("[data-frame-glyph]", p.wrap);
    var text = qs("[data-frame-text]", p.wrap);
    var caption = qs("[data-caption]", p.wrap);
    var prog = qs("[data-progress]", p.wrap);
    var counter = qs("[data-counter]", p.wrap);
    var play = qs("[data-play]", p.wrap);
    var cc = qs('[data-action="player-captions"]', p.wrap);

    if (glyph) glyph.textContent = frame.glyph;
    if (text) text.textContent = frame.text;
    if (caption) {
      caption.textContent = p.captions ? (tr("Caption: ", "उपशीर्षक: ")) + frame.text : "";
      caption.hidden = !p.captions;
    }
    if (prog) prog.style.width = Math.round(((p.i + 1) / p.frames.length) * 100) + "%";
    if (counter) counter.textContent = (p.i + 1) + " / " + p.frames.length;
    if (play) {
      play.innerHTML = p.playing
        ? "⏸ " + (tr("Pause", "रोकें"))
        : (p.i === p.frames.length - 1 ? "↻ " + (tr("Replay", "दोबारा")) : "▶ " + (tr("Play", "चलाएँ")));
    }
    if (cc) cc.setAttribute("aria-pressed", p.captions ? "true" : "false");
  }

  function playPlayer() {
    var p = state.player;
    if (!p) return;
    if (p.i >= p.frames.length - 1) p.i = 0;
    p.playing = true;
    paintPlayer();
    if (p.timer) clearInterval(p.timer);
    p.timer = setInterval(function () {
      if (!state.player) return;
      if (p.i >= p.frames.length - 1) {
        clearInterval(p.timer);
        p.timer = null;
        p.playing = false;
        paintPlayer();
        return;
      }
      p.i += 1;
      paintPlayer();
    }, 4200 / p.speed);
  }

  function pausePlayer() {
    var p = state.player;
    if (!p) return;
    p.playing = false;
    if (p.timer) clearInterval(p.timer);
    p.timer = null;
    paintPlayer();
  }

  function stepPlayer(delta) {
    var p = state.player;
    if (!p) return;
    if (p.playing) pausePlayer();
    p.i = Math.min(p.frames.length - 1, Math.max(0, p.i + delta));
    paintPlayer();
  }

  /* ---------------- visual step-by-step tutorials (real MP4) ---------------- */
  var VISUAL_TUTORIALS = window.VISUAL_TUTORIALS || [];

  function visualText(v, lang) {
    var pack = v && v[lang || state.lang];
    if (pack && pack.title) return pack;
    return (v && v.en) || { title: v.id, desc: "", steps: [] };
  }
  function visualById(id) {
    return VISUAL_TUTORIALS.filter(function (v) { return v.id === id; })[0] || null;
  }
  function visualsForModule(mid) {
    return VISUAL_TUTORIALS.filter(function (v) { return v.module === mid; });
  }
  function vtr(key, fallback) {
    var val = vstr(key);
    if (!val || val === key) return fallback;
    return val;
  }
  function visualCard(v) {
    var info = visualText(v);
    return (
      '<article class="video-card">' +
      '<a class="video-thumb" href="#/tutorial/' + v.id + '" tabindex="-1" aria-hidden="true">' +
      '<img src="' + esc(v.poster) + '" alt="" loading="lazy" width="320" height="180" onerror="this.closest(\'.video-thumb\').classList.add(\'thumb-failed\')" />' +
      '<span class="video-dur">' + fmtTime(v.seconds) + "</span>" +
      "</a>" +
      '<div class="video-body">' +
      "<h3><a href=\"#/tutorial/" + v.id + '\">' + esc(info.title) + "</a></h3>" +
      '<p class="video-sub">' + esc(info.desc) + "</p>" +
      '<p class="video-meta-small">🎬 ' + esc(vtr("stepByStep", "Step by step")) + " · " + fmtTime(v.seconds) + "</p>" +
      '<div class="video-foot"><a class="btn btn-outline btn-sm" href="#/tutorial/' + v.id + '">' + esc(vtr("watchTutorial", "Watch tutorial")) + " →</a></div>" +
      "</div></article>"
    );
  }

  var tutorialState = null;

  function tutStepCount(v) { return v.en && v.en.steps ? v.en.steps.length : 4; }
  function tutStepLen(v, i) {
    var arr = v.stepSeconds;
    if (Array.isArray(arr)) return Number(arr[i]) || 6;
    return Number(arr) || 6;
  }
  function tutStepStart(v, i) {
    var t = 0;
    for (var k = 0; k < i; k++) t += tutStepLen(v, k);
    return t;
  }
  function tutStepAt(v, time) {
    var acc = 0;
    for (var k = 0; k < tutStepCount(v); k++) {
      acc += tutStepLen(v, k);
      if (time < acc - 0.05) return k;
    }
    return tutStepCount(v) - 1;
  }
  function tutAudioSrc(v, lang) {
    if (!v || !v.audio) return "";
    return v.audio[lang] || v.audio.en || "";
  }

  function mountTutorial(id) {
    var v = visualById(id);
    if (!v) return;
    var wrap = qs('[data-tutorial-player]');
    if (!wrap) return;
    var video = qs('[data-tutorial-video]', wrap);
    var audio = qs('[data-tutorial-audio]', wrap);
    var caption = qs('[data-tutorial-caption]', wrap);
    var counter = qs('[data-tutorial-counter]', wrap);
    var stepsOl = qs('[data-tutorial-steps]');
    var status = qs('[data-tutorial-status]', wrap);
    var langSel = qs('[data-tutorial-lang]', wrap);
    var volSel = qs('[data-tutorial-volume]', wrap);
    var progress = qs('[data-tutorial-progress]', wrap);

    if (langSel) langSel.value = state.lang;
    // The picture track is silent. Narration comes from the language audio file.
    if (video) video.muted = true;

    tutorialState = {
      v: v,
      video: video,
      audio: audio,
      caption: caption,
      counter: counter,
      progress: progress,
      stepsOl: stepsOl,
      status: status,
      captions: true,
      step: 0,
      playing: false,
      lang: state.lang,
    };

    if (audio) {
      audio.preload = "auto";
      audio.src = tutAudioSrc(v, state.lang);
      if (volSel) audio.volume = Number(volSel.value);
    }
    if (video) {
      video.addEventListener("timeupdate", function () {
        if (!tutorialState || tutorialState.v !== v) return;
        var s = tutStepAt(v, video.currentTime);
        if (s !== tutorialState.step) {
          tutorialState.step = s;
          renderTutorialSteps();
          paintTutorial();
        }
        if (tutorialState.progress && video.duration && isFinite(video.duration)) {
          tutorialState.progress.value = String((video.currentTime / video.duration) * 100);
        }
      });
      video.addEventListener("play", function () {
        if (!tutorialState) return;
        tutorialState.playing = true;
        paintTutorial();
      });
      video.addEventListener("pause", function () {
        if (!tutorialState) return;
        tutorialState.playing = false;
        paintTutorial();
      });
      video.addEventListener("ended", function () {
        if (!tutorialState) return;
        tutorialState.playing = false;
        if (tutorialState.audio) try { tutorialState.audio.pause(); } catch (e) {}
        paintTutorial();
      });
    }

    renderTutorialSteps();
    paintTutorial();
  }

  function currentVisualText() {
    if (!tutorialState) return { title: '', desc: '', steps: [] };
    return visualText(tutorialState.v, tutorialState.lang);
  }

  function renderTutorialSteps() {
    if (!tutorialState || !tutorialState.stepsOl) return;
    var info = currentVisualText();
    tutorialState.stepsOl.innerHTML = info.steps.map(function (s, i) {
      return '<li' + (i === tutorialState.step ? ' style="font-weight:700;color:#1c5f97"' : '') + '>' + esc(s) + '</li>';
    }).join('');
  }

  function paintTutorial() {
    if (!tutorialState) return;
    var info = currentVisualText();
    var step = Math.min(tutorialState.step, info.steps.length - 1);
    var text = info.steps[step] || info.desc;
    if (tutorialState.counter) tutorialState.counter.textContent = (step + 1) + ' / ' + info.steps.length;
    if (tutorialState.caption) {
      tutorialState.caption.textContent = tutorialState.captions ? text : '';
      tutorialState.caption.hidden = !tutorialState.captions;
    }
    if (tutorialState.status) tutorialState.status.textContent = tutorialState.playing ? (tr('Playing', 'चल रहा है')) : '';
  }

  function tutorialPlay() {
    if (!tutorialState) return;
    var ts = tutorialState;
    var info = currentVisualText();
    if (ts.step >= info.steps.length) ts.step = 0;
    ts.playing = true;
    var speed = Number(qs('[data-tutorial-speed]') && qs('[data-tutorial-speed]').value) || 1;
    if (ts.video) {
      try {
        ts.video.playbackRate = speed;
        if (ts.video.ended) ts.video.currentTime = 0;
        ts.video.play();
      } catch (e) {}
    }
    if (ts.audio) {
      try {
        ts.audio.playbackRate = speed;
        var at = ts.video ? ts.video.currentTime : 0;
        if (Math.abs(ts.audio.currentTime - at) > 0.35) ts.audio.currentTime = at;
        var pr = ts.audio.play();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }
    paintTutorial();
    renderTutorialSteps();
  }

  function tutorialPause() {
    if (!tutorialState) return;
    tutorialState.playing = false;
    if (tutorialState.video) try { tutorialState.video.pause(); } catch (e) {}
    if (tutorialState.audio) try { tutorialState.audio.pause(); } catch (e) {}
    paintTutorial();
  }

  function tutorialReplay() {
    if (!tutorialState) return;
    tutorialPause();
    tutorialState.step = 0;
    if (tutorialState.video) try { tutorialState.video.currentTime = 0; } catch (e) {}
    if (tutorialState.audio) try { tutorialState.audio.currentTime = 0; } catch (e) {}
    paintTutorial(); renderTutorialSteps();
    tutorialPlay();
  }

  function tutorialSeekProgress(pct) {
    if (!tutorialState) return;
    var ts = tutorialState;
    var dur = ts.video && ts.video.duration && isFinite(ts.video.duration) ? ts.video.duration : (Number(ts.v.seconds) || 0);
    if (!dur) return;
    var at = Math.max(0, Math.min(dur, (Number(pct) / 100) * dur));
    if (ts.video) try { ts.video.currentTime = at; } catch (e) {}
    if (ts.audio) try { ts.audio.currentTime = at; } catch (e) {}
    var s = tutStepAt(ts.v, at);
    if (s !== ts.step) {
      ts.step = s;
      renderTutorialSteps();
      paintTutorial();
    }
  }

  function tutorialSeekStep(i) {
    if (!tutorialState) return;
    var ts = tutorialState;
    var n = currentVisualText().steps.length;
    i = Math.max(0, Math.min(n - 1, i));
    ts.step = i;
    var at = tutStepStart(ts.v, i);
    if (ts.video) try { ts.video.currentTime = at; } catch (e) {}
    if (ts.audio) try { ts.audio.currentTime = at; } catch (e) {}
    renderTutorialSteps();
    paintTutorial();
    if (ts.playing) tutorialPlay();
  }

  // Swaps the narration and captions, and keeps the same place in the video.
  function setTutorialLang(lang) {
    if (!tutorialState) return;
    var ts = tutorialState;
    var wasPlaying = ts.playing;
    var at = ts.video ? ts.video.currentTime : 0;
    ts.lang = lang;
    var info = visualText(ts.v, lang);
    if (ts.audio) {
      try { ts.audio.pause(); } catch (e) {}
      ts.audio.src = tutAudioSrc(ts.v, lang);
      ts.audio.load();
      var seek = function () {
        try { ts.audio.currentTime = at; } catch (e) {}
        if (wasPlaying) { var pr = ts.audio.play(); if (pr && pr.catch) pr.catch(function () {}); }
      };
      ts.audio.addEventListener("loadedmetadata", seek, { once: true });
    }
    var titleEl = qs("[data-tutorial-title]");
    var descEl = qs("[data-tutorial-desc]");
    if (titleEl) titleEl.textContent = info.title;
    if (descEl) descEl.textContent = info.desc;
    document.title = info.title + " – Digital Saathi";
    renderTutorialSteps();
    paintTutorial();
  }

  function stopTutorial() {
    if (tutorialState && tutorialState.video) try { tutorialState.video.pause(); } catch (e) {}
    if (tutorialState && tutorialState.audio) try { tutorialState.audio.pause(); } catch (e) {}
    tutorialState = null;
  }

  /* ---------------- video tutorials (real YouTube lessons) ---------------- */
  var VIDEO_LESSONS = window.VIDEO_LESSONS || [];
  var VIDEO_UI = window.VIDEO_UI || { en: {} };
  var videoUI = { q: "", module: "all" };
  var ytPlayer = null;
  var ytTimer = null;
  var ytLastWrite = 0;

  function vstr(key) {
    var pack = VIDEO_UI[state.lang] || {};
    return pack[key] || (VIDEO_UI.en && VIDEO_UI.en[key]) || key;
  }

  function fmtTime(seconds) {
    var total = Math.max(0, Math.round(Number(seconds) || 0));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function videoStore() {
    if (!state.videos) state.videos = { done: {}, pos: {}, last: null };
    return state.videos;
  }
  function saveVideos() { writeJSON(KEY_VIDEOS, videoStore()); syncProgress(); }

  function videoById(id) {
    return VIDEO_LESSONS.filter(function (v) { return v.id === id; })[0] || null;
  }
  function videoForTopic(topicId) {
    var direct = VIDEO_LESSONS.filter(function (v) { return v.topic === topicId; })[0];
    if (direct) return direct;
    // Some lessons share a closely related tutorial instead of duplicating a card.
    return VIDEO_LESSONS.filter(function (v) { return v.related && v.related.indexOf(topicId) >= 0; })[0] || null;
  }

  // Combines a video entry with the lesson content it teaches, or its own text.
  function videoInfo(v) {
    var hit = v.topic ? findTopic(v.topic) : null;
    var tp = hit ? hit.topic : null;
    var m = v.module ? findModule(v.module) : hit ? hit.module : null;
    var suffix = LANG_SUFFIX[state.lang] || "";
    return {
      id: v.id,
      meta: v,
      module: m,
      topic: tp,
      title: tp ? tx(tp, "title") : (v["name" + suffix] || v.name || v.videoTitle),
      desc: tp ? tx(tp, "summary") : (v["desc" + suffix] || v.desc || ""),
      steps: tp ? (tx(tp, "steps") || tp.steps) : (v.steps || []),
      tip: tp ? (tx(tp, "tip") || tp.tip) : "",
    };
  }

  function videoMatches(info) {
    if (videoUI.module !== "all" && (!info.module || info.module.id !== videoUI.module)) return false;
    var query = videoUI.q.replace(/^\s+|\s+$/g, "").toLowerCase();
    if (!query) return true;
    var m = info.module;
    var hay = [
      info.title, info.desc, info.meta.videoTitle, info.meta.channel,
      m ? m.title : "", m ? m.titleHi || "" : "", m ? m.titleKn || "" : "",
    ].join(" ").toLowerCase();
    return query.split(/\s+/).every(function (word) { return hay.indexOf(word) >= 0; });
  }

  function videoResults() {
    return VIDEO_LESSONS.map(videoInfo).filter(videoMatches);
  }

  function videoCountText() {
    return videoResults().length + " " + vstr("tutorials");
  }

  function videoCard(info) {
    var v = info.meta;
    var store = videoStore();
    var done = !!store.done[info.id];
    var pos = Number(store.pos[info.id]) || 0;
    var pct = v.seconds ? Math.min(100, Math.round((pos / v.seconds) * 100)) : 0;
    if (done) pct = 100;
    return (
      '<article class="video-card' + (done ? " is-done" : "") + '">' +
      '<a class="video-thumb" href="#/watch/' + info.id + '" tabindex="-1" aria-hidden="true">' +
      '<img src="https://i.ytimg.com/vi/' + esc(v.yt) + '/hqdefault.jpg" alt="" loading="lazy" width="480" height="360" ' +
        'onerror="if(this.src.indexOf(\'/mqdefault\')<0){this.src=this.src.replace(\'/hqdefault\',\'/mqdefault\')}else{this.closest(\'.video-thumb\').classList.add(\'thumb-failed\')}" />' +
      '<span class="video-dur">' + fmtTime(v.seconds) + "</span>" +
      (done ? '<span class="video-flag" aria-hidden="true">✓</span>' : "") +
      "</a>" +
      '<div class="video-body">' +
      '<h3><a href="#/watch/' + info.id + '">' + esc(info.title) + "</a></h3>" +
      '<p class="video-sub">' + esc(info.desc) + "</p>" +
      '<p class="video-meta-small">▶ ' + esc(v.channel) + " · " + fmtTime(v.seconds) + "</p>" +
      (pct > 0 && !done ? '<div class="mini-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' : "") +
      '<div class="video-foot"><span class="small muted">' + esc(vstr("englishAudio")) + "</span>" +
      '<a class="btn btn-outline btn-sm" href="#/watch/' + info.id + '">' + esc(vstr("watchVideo")) + " →</a></div>" +
      "</div></article>"
    );
  }

  function videoResultsHtml() {
    var items = videoResults();
    if (!items.length) {
      return (
        '<div class="card"><p class="mb-0">' + esc(vstr("noResults")) + "</p>" +
        '<button type="button" class="btn btn-outline btn-sm mt-2" data-action="video-clear">' + esc(vstr("clearSearch")) + "</button></div>"
      );
    }
    return MODULES.map(function (m) {
      var group = items.filter(function (i) { return i.module && i.module.id === m.id; });
      if (!group.length) return "";
      return (
        '<section class="video-group">' +
        '<div class="video-group-head"><h2>' + m.icon + " " + esc(tx(m, "title")) + "</h2>" +
        '<span class="small muted">' + group.length + " " + esc(vstr("tutorials")) + "</span></div>" +
        '<div class="video-grid">' + group.map(videoCard).join("") + "</div></section>"
      );
    }).join("") + '<p class="small muted mt-2">' + esc(vstr("englishNote")) + "</p>";
  }

  function paintVideoResults() {
    var box = qs("[data-video-results]");
    if (box) box.innerHTML = videoResultsHtml();
    var count = qs("[data-video-count]");
    if (count) count.textContent = videoCountText();
    var cont = qs("[data-video-continue]");
    if (cont) cont.hidden = !!(videoUI.q.replace(/^\s+|\s+$/g, "") || videoUI.module !== "all");
  }

  function videoChipsHtml() {
    var chips = [{ id: "all", label: vstr("allModules") }].concat(
      MODULES.map(function (m) { return { id: m.id, label: m.icon + " " + tx(m, "title") }; })
    );
    return chips.map(function (c) {
      var on = videoUI.module === c.id;
      return (
        '<button type="button" class="chip' + (on ? " is-active" : "") + '" data-action="video-filter" ' +
        'data-module="' + c.id + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(c.label) + "</button>"
      );
    }).join("");
  }

  function continueCard() {
    var store = videoStore();
    if (!store.last) return "";
    var v = videoById(store.last.id);
    if (!v) return "";
    var info = videoInfo(v);
    var pos = Number(store.pos[info.id]) || 0;
    var pct = v.seconds ? Math.min(99, Math.round((pos / v.seconds) * 100)) : 0;
    var label = pos > 5 ? vstr("resumeAt") + " " + fmtTime(pos) : vstr("startAgain");
    return (
      '<div class="continue-card" data-video-continue>' +
      '<a class="continue-thumb" href="#/watch/' + info.id + '" tabindex="-1" aria-hidden="true">' +
      '<img src="https://i.ytimg.com/vi/' + esc(v.yt) + '/mqdefault.jpg" alt="" loading="lazy" ' +
        'onerror="this.closest(\'.continue-thumb\').classList.add(\'thumb-failed\')" /></a>' +
      '<div class="continue-body">' +
      '<span class="eyebrow">' + esc(vstr("continueWatching")) + "</span>" +
      "<h2>" + esc(info.title) + "</h2>" +
      '<p class="small muted mb-0">' + (info.module ? esc(tx(info.module, "title")) + " · " : "") + fmtTime(v.seconds) + "</p>" +
      '<div class="mini-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></div>' +
      '<a class="btn btn-primary btn-sm" style="align-self:flex-start" href="#/watch/' + info.id + '">▶ ' + esc(label) + "</a>" +
      "</div></div>"
    );
  }

  function videoSummaryBar() {
    var store = videoStore();
    var done = VIDEO_LESSONS.filter(function (v) { return !!store.done[v.id]; }).length;
    var total = VIDEO_LESSONS.length;
    return progressBar(done, total, done + " " + t("of") + " " + total + " " + vstr("tutorials"));
  }

  VIEWS.videos = function () {
    DS.pageTitle = t("videosHeading");
    var html =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>' + esc(t("videosHeading")) + "</h1><p>" + esc(vstr("intro")) + "</p></div>" +
      '<div class="video-notice"><strong>ℹ️ ' + esc(vstr("noticeTitle")) + "</strong><p class=\"mb-0\">" + esc(vstr("noticeBody")) + "</p></div>" +
      videoSummaryBar() +
      '<section class="section" style="padding-top:0"><h2>🎬 ' + esc(vtr("visualTutorials", "Step-by-step video tutorials")) + '</h2>' +
      '<p class="muted small">' + esc(vtr("visualIntro", "Watch the phone screen while listening in your language.")) + '</p>' +
      '<div class="video-grid">' + VISUAL_TUTORIALS.map(visualCard).join("") + '</div></section>' +
      '<h2 class="mt-3">📺 ' + esc(vtr("moreVideos", "More video lessons")) + '</h2>' +
      '<div class="video-search">' +
      '<label for="videoSearch">' + esc(vstr("searchLabel")) + "</label>" +
      '<input class="input" id="videoSearch" type="search" autocomplete="off" value="' + esc(videoUI.q) + '" placeholder="' + esc(vstr("searchPlaceholder")) + '" />' +
      "</div>" +
      '<div class="video-chips" role="group" aria-label="' + esc(vstr("filterLabel")) + '">' + videoChipsHtml() + "</div>" +
      '<p class="small muted" data-video-count aria-live="polite">' + videoCountText() + "</p>" +
      continueCard() +
      '<div data-video-results>' + videoResultsHtml() + "</div>" +
      "</section></div>";
    return { html: html, title: t("videosHeading") };
  };

  var ytTime = 0;
  var ytPageId = null;
  var ytSavedAt = 0;
  var ytTimer = null;

  function ytFrameEl() { return qs(".video-frame iframe"); }

  // Commands go straight to the embedded player. This works before and without
  // the YouTube IFrame API, so the big buttons always respond.
  function ytCommand(func, args) {
    var frame = ytFrameEl();
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage(
      JSON.stringify({ event: "command", func: func, args: args || [] }),
      "*"
    );
  }

  // Ask the player to send back its playhead so "Continue watching" can resume.
  function ytListen() {
    var frame = ytFrameEl();
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage(JSON.stringify({ event: "listening", id: "digital-saathi" }), "*");
    }
  }

  function saveVideoPosition() {
    if (!ytPageId || !ytTime) return;
    var store = videoStore();
    store.pos[ytPageId] = Math.round(ytTime);
    store.last = { id: ytPageId, at: new Date().toISOString() };
    saveVideos();
    ytSavedAt = Date.now();
  }

  function stopVideoPlayer() {
    saveVideoPosition();
    if (ytTimer) { clearTimeout(ytTimer); ytTimer = null; }
    ytPageId = null;
    ytTime = 0;
  }

  function mountVideoPlayer(id) {
    ytPageId = id;
    var wrap = qs("[data-video-frame]");
    if (!wrap) return;
    var src = wrap.getAttribute("data-embed");
    if (!src) return;
    // Build the player in a later task. Replacing a live embed and creating the
    // new one inside the same task freezes the page in some browsers, so the
    // old frame is removed by render() and the new one is added after it.
    ytTimer = setTimeout(function () {
      ytTimer = null;
      if (ytPageId !== id) return;
      var frame = document.createElement("iframe");
      frame.setAttribute("src", src);
      frame.setAttribute("title", wrap.getAttribute("data-title") || "Video tutorial");
      frame.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share");
      frame.setAttribute("allowfullscreen", "");
      frame.addEventListener("load", ytListen);
      wrap.appendChild(frame);
    }, 0);
  }

  // The embedded player reports its state while it plays.
  window.addEventListener("message", function (event) {
    var host = "";
    try { host = new URL(event.origin).hostname; } catch (err) { return; }
    if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return;
    var data = event.data;
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch (err) { return; }
    }
    if (!data || data.event !== "infoDelivery" || !data.info) return;
    var seconds = Number(data.info.currentTime);
    if (isFinite(seconds) && seconds >= 0) {
      ytTime = seconds;
      if (ytPageId && Date.now() - ytSavedAt > 8000) saveVideoPosition();
    }
  });

  VIEWS.watch = function (params) {
    var v = videoById(params[0]) || videoForTopic(params[0]);
    if (!v) return VIEWS.notFound();
    var info = videoInfo(v);
    DS.pageTitle = info.title;

    var store = videoStore();
    store.last = { id: v.id, at: new Date().toISOString() };
    saveVideos();

    var done = !!store.done[v.id];
    var startAt = Number(store.pos[v.id]) || 0;
    if (startAt > v.seconds - 12) startAt = 0;
    var index = VIDEO_LESSONS.indexOf(v);
    var prev = index > 0 ? VIDEO_LESSONS[index - 1] : null;
    var next = index < VIDEO_LESSONS.length - 1 ? VIDEO_LESSONS[index + 1] : null;
    var embed =
      "https://www.youtube-nocookie.com/embed/" + v.yt +
      "?rel=0&modestbranding=1&playsinline=1&cc_load_policy=1&enablejsapi=1" +
      (startAt > 5 ? "&start=" + Math.floor(startAt) : "");

    var html =
      '<div class="container"><section class="section" data-video-page="' + v.id + '">' +
      '<a class="small" href="#/videos">← ' + esc(vstr("allVideos")) + "</a>" +
      '<span class="eyebrow mt-2" style="display:inline-block">' +
      (info.module ? esc(tx(info.module, "title")) + " · " + tr("Module ", "मॉड्यूल ") + info.module.num : "") + "</span>" +
      "<h1>" + esc(info.title) + "</h1>" +
      '<p class="muted small">▶ <a href="https://www.youtube.com/watch?v=' + esc(v.yt) + '" target="_blank" rel="noopener">' +
      esc(v.videoTitle) + "</a> · " + esc(v.channel) + " · " + fmtTime(v.seconds) + " · " + esc(vstr("englishAudio")) + "</p>" +
      '<div class="video-frame" data-video-frame data-embed="' + esc(embed) + '" data-title="' + esc(v.videoTitle) + '">' +
      "</div>" +
      '<div class="video-controls">' +
      '<button type="button" class="btn btn-primary btn-lg" data-action="yt-play">▶ ' + tr("Play", "चलाएँ") + "</button>" +
      '<button type="button" class="btn btn-quiet" data-action="yt-pause">⏸ ' + tr("Pause", "रोकें") + "</button>" +
      '<button type="button" class="btn btn-quiet" data-action="yt-restart">↺ ' + esc(vstr("startAgain")) + "</button>" +
      '<button type="button" class="btn btn-outline" data-action="yt-fullscreen" aria-pressed="false">⛶ ' + tr("Full screen", "पूरी स्क्रीन") + "</button>" +
      '<a class="btn btn-quiet" href="https://www.youtube.com/watch?v=' + esc(v.yt) + '" target="_blank" rel="noopener">YouTube ↗</a>' +
      "</div>" +
      '<p class="fineprint mt-2">' + esc(vstr("playerHelp")) + " " + esc(vstr("captionsNote")) + "</p>" +
      '<div class="narration-bar">' +
      '<div><h2 class="narration-title">🔊 ' + esc(t("narrationHeading")) + "</h2>" +
      '<p class="small muted mb-0">' + esc(t("narrationNote")) + "</p></div>" +
      '<div class="btn-row">' +
      '<button type="button" class="btn btn-primary" data-action="video-narrate" data-video="' + v.id + '">▶ ' + esc(t("playNarration")) + "</button>" +
      '<button type="button" class="btn btn-quiet" data-action="video-narrate-stop">⏹ ' + esc(t("stopNarration")) + "</button>" +
      "</div></div>" +
      (v.note ? '<p class="video-note">' + esc(v.note) + "</p>" : "") +
      '<div class="grid two mt-3">' +
      '<div class="card"><h2>' + esc(vstr("whatYouLearn")) + "</h2><p>" + esc(info.desc) + "</p>" +
      '<p class="small muted mb-0">' + esc(vstr("videoBy")) + ": " + esc(v.channel) + " · " +
      esc(vstr("duration")) + " " + fmtTime(v.seconds) + "</p></div>" +
      '<div class="card"><h2>' + esc(t("stepsHeading")) + "</h2>" +
      '<ol class="steps">' + info.steps.map(function (step) { return "<li>" + esc(step) + "</li>"; }).join("") + "</ol></div>" +
      "</div>" +
      (info.module && info.module.safety
        ? '<div class="safety-note"><strong>⚠ ' + tr("Learning only", "सुरक्षा सूचना") + '</strong><p class="mb-0 mt-2">' + esc(tx(info.module, "safety")) + "</p></div>"
        : "") +
      (info.tip ? '<div class="tip"><span class="tip-icon" aria-hidden="true">💡</span><div><strong>' + esc(t("tip")) + "</strong><span>" + esc(info.tip) + "</span></div></div>" : "") +
      '<div class="card mt-3"><div class="row between">' +
      (done
        ? '<span class="badge good">✓ ' + esc(t("completedLabel")) + "</span>"
        : '<button type="button" class="btn btn-green" data-action="complete-video" data-video="' + v.id + '">✓ ' + esc(vstr("markComplete")) + "</button>") +
      '<a class="btn btn-quiet" href="#/videos">🎬 ' + esc(vstr("allVideos")) + "</a>" +
      "</div></div>" +
      '<div class="row between mt-3">' +
      (prev ? '<a class="btn btn-quiet" href="#/watch/' + prev.id + '">← ' + esc(vstr("prevTutorial")) + "</a>" : "<span></span>") +
      (next ? '<a class="btn btn-primary" href="#/watch/' + next.id + '">' + esc(vstr("nextTutorial")) + " →</a>" : '<a class="btn btn-primary" href="#/quiz">✅ ' + esc(t("practiceQuiz")) + " →</a>") +
      "</div>" +
      "</section></div>";

    return {
      html: html,
      title: info.title,
      crumb: info.title,
      after: function () { mountVideoPlayer(v.id); },
    };
  };

  VIEWS.tutorial = function (params) {
    var v = visualById(params && params[0]);
    if (!v) return VIEWS.notFound();
    var info = visualText(v);
    DS.pageTitle = info.title;
    var store = videoStore();
    store.last = { id: v.id, at: new Date().toISOString() };
    saveVideos();
    var prevIdx = VISUAL_TUTORIALS.indexOf(v) - 1;
    var nextIdx = VISUAL_TUTORIALS.indexOf(v) + 1;
    var prev = prevIdx >= 0 ? VISUAL_TUTORIALS[prevIdx] : null;
    var next = nextIdx < VISUAL_TUTORIALS.length ? VISUAL_TUTORIALS[nextIdx] : null;
    var html =
      '<div class="container"><section class="section" data-tutorial-page="' + v.id + '">' +
      '<a class="small" href="#/videos">← ' + esc(vtr("allVideos", "All video tutorials")) + '</a>' +
      '<h1 class="mt-2" data-tutorial-title>' + esc(info.title) + '</h1>' +
      '<p class="muted" data-tutorial-desc>' + esc(info.desc) + '</p>' +
      '<div class="tutorial-player" data-tutorial-player="' + v.id + '" data-prev="' + (prev ? prev.id : "") + '" data-next="' + (next ? next.id : "") + '">' +
      '<div class="tutorial-stage">' +
      '<video class="tutorial-video" data-tutorial-video src="' + esc(v.file) + '" poster="' + esc(v.poster) + '" playsinline preload="metadata" muted></video>' +
      '<div class="tutorial-caption" data-tutorial-caption aria-live="polite"></div>' +
      '</div>' +
      '<audio data-tutorial-audio preload="auto"></audio>' +
      '<div class="tutorial-progress-row">' +
      '<input type="range" class="tutorial-progress" data-tutorial-progress min="0" max="100" step="0.1" value="0" aria-label="' + esc(tr("Progress", "प्रगति")) + '" />' +
      '</div>' +
      '<div class="tutorial-controls">' +
      '<button type="button" class="btn btn-primary" data-action="tut-play">▶ ' + esc(tr("Play", "चलाएँ")) + '</button>' +
      '<button type="button" class="btn btn-quiet" data-action="tut-pause">⏸ ' + esc(tr("Pause", "रोकें")) + '</button>' +
      '<button type="button" class="btn btn-quiet" data-action="tut-replay">↺ ' + esc(tr("Replay", "दोबारा")) + '</button>' +
      '<button type="button" class="btn btn-quiet" data-action="tut-prev"' + (prev ? '' : ' disabled') + '>⏮ ' + esc(tr("Previous", "पिछला")) + '</button>' +
      '<button type="button" class="btn btn-quiet" data-action="tut-next"' + (next ? '' : ' disabled') + '>⏭ ' + esc(tr("Next", "अगला")) + '</button>' +
      '<button type="button" class="btn btn-quiet" data-action="tut-fullscreen" aria-pressed="false">⛶ ' + esc(tr("Full screen", "पूरी स्क्रीन")) + '</button>' +
      '<label class="small muted" for="tut-speed">' + esc(tr("Speed", "गति")) + '</label>' +
      '<select id="tut-speed" class="select" data-tutorial-speed style="min-height:46px;padding:6px 10px">' +
      '<option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option></select>' +
      '<label class="small muted" for="tut-lang">' + esc(t("language")) + '</label>' +
      '<select id="tut-lang" class="select" data-tutorial-lang style="min-height:46px;padding:6px 10px">' +
      '<option value="en">English</option><option value="hi">हिंदी</option><option value="kn">ಕನ್ನಡ</option><option value="te">తెలుగు</option><option value="ta">தமிழ்</option></select>' +
      '<label class="small muted" for="tut-volume">🔊 ' + esc(tr("Volume", "आवाज़")) + '</label>' +
      '<input id="tut-volume" type="range" min="0" max="1" step="0.1" value="1" data-tutorial-volume style="width:110px;min-height:46px" aria-label="' + esc(tr("Volume", "आवाज़")) + '" />' +
      '<button type="button" class="btn btn-quiet" data-action="tut-cc" aria-pressed="true">CC</button>' +
      '</div>' +
      '<div class="tutorial-meta"><span data-tutorial-counter>1 / ' + info.steps.length + '</span><span data-tutorial-status></span></div>' +
      '</div>' +
      '<div class="grid two mt-3">' +
      '<div class="card"><h2>' + esc(t("stepsHeading")) + '</h2><ol class="steps" data-tutorial-steps></ol></div>' +
      '<div class="card"><h2>' + esc(t("summary")) + '</h2><p>' + esc(info.desc) + '</p>' +
      '<p class="small muted mb-0">' + esc(t("minutes")) + ': ' + Math.round(v.seconds / 60) + '</p></div>' +
      '</div>' +
      '<div class="row between mt-3">' +
      (prev ? '<a class="btn btn-quiet" href="#/tutorial/' + prev.id + '">← ' + esc(visualText(prev).title) + '</a>' : '<span></span>') +
      (next ? '<a class="btn btn-primary" href="#/tutorial/' + next.id + '">' + esc(visualText(next).title) + ' →</a>' : '<a class="btn btn-primary" href="#/videos">🎬 ' + esc(vtr("allVideos", "All video tutorials")) + '</a>') +
      '</div>' +
      '</section></div>';
    return { html: html, title: info.title, crumb: info.title, after: function () { mountTutorial(v.id); } };
  };

  VIEWS.notFound = function () {
    return {
      title: "Page not found",
      html:
        '<div class="container"><section class="section"><div class="card">' +
        "<h1>" + (tr("This page was not found", "यह पृष्ठ नहीं मिला")) + "</h1>" +
        '<p class="muted">' + (tr("Please return to the home page and choose a section.", "कृपया मुख्य पृष्ठ पर लौटें।")) + "</p>" +
        '<a class="btn btn-primary" href="#/">' + esc(t("home")) + "</a>" +
        "</div></section></div>",
    };
  };

  /* ---------------- actions ---------------- */
  var handlers = (DS.handlers = {});
  DS.t = t;
  DS.tx = tx;
  DS.esc = esc;
  DS.qs = qs;
  DS.qsa = qsa;
  DS.saveProgress = saveProgress;
  DS.logHistory = logHistory;
  DS.state = state;
  DS.tr = tr;
  DS.langs = LANGS;
  DS.quizBank = function (id) {
    var pack = window.L10N && L10N.quizzes && L10N.quizzes[state.lang];
    return (pack && pack[id]) || QUIZZES[id] || [];
  };
  DS.practiceBank = function () {
    var pack = window.L10N && L10N.practice && L10N.practice[state.lang];
    return pack || PRACTICE;
  };
  DS.helpFaq = function () {
    var pack = window.L10N && L10N.help && L10N.help[state.lang];
    return (pack && pack.faq) || HELP_FAQ;
  };
  DS.helpSteps = function () {
    var pack = window.L10N && L10N.help && L10N.help[state.lang];
    return (pack && pack.steps) || HELP_STEPS;
  };
  DS.getNotes = getNotes;
  DS.addNote = addNote;
  DS.speakText = speakText;
  DS.stopReading = stopReading;
  DS.render = render;
  DS.progressBar = progressBar;
  DS.findModule = findModule;
  DS.findTopic = findTopic;
  DS.moduleDone = moduleDone;
  DS.allTopics = allTopics;
  DS.percent = percent;
  DS.quizDone = quizDone;
  DS.TOTAL_TOPICS = TOTAL_TOPICS;
  DS.refreshChrome = function () { localizeChrome(); updateAccountButton(); };

  handlers["go-back"] = function () {
    if (window.history.length > 1) window.history.back();
    else location.hash = "#/";
  };
  handlers["read-aloud"] = function () { readPage(); };
  handlers["read-play"] = function () {
    if (!speech) return;
    if (speech.isPaused()) { speech.resume(); return; }
    if (speech.isActive()) return;
    speakText(lastReadText || readableText(qs("#main")));
  };
  handlers["read-close"] = function () { closeReader(); };
  handlers["read-pause"] = function () { if (speech) speech.pause(); };
  handlers["read-resume"] = function () { if (speech) speech.resume(); };
  handlers["read-stop"] = function () { stopReading(); };
  handlers["read-repeat"] = function () { if (speech) speech.repeat(); };
  handlers["video-narrate"] = function (el) {
    var v = videoById(el.dataset.video);
    var info = v ? videoInfo(v) : null;
    if (!info) return;
    stopReading(true);
    speakText([info.title, info.desc].concat(info.steps).join(". "));
  };
  handlers["video-narrate-stop"] = function () { stopReading(); };
  handlers["read-page"] = function () {
    var main = qs("#main");
    var box = main && main.querySelector(".lesson-body");
    toggleRead(readableText(box || main));
  };
  handlers["font-inc"] = function () {
    state.scale = Math.min(1.5, Math.round((state.scale + 0.1) * 10) / 10);
    saveSettings(); applySettings();
  };
  handlers["font-dec"] = function () {
    state.scale = Math.max(0.9, Math.round((state.scale - 0.1) * 10) / 10);
    saveSettings(); applySettings();
  };
  handlers["font-reset"] = function () { state.scale = 1; saveSettings(); applySettings(); };
  handlers["toggle-contrast"] = function () {
    state.hc = !state.hc; saveSettings(); applySettings();
  };
  handlers["go-help"] = function () { location.hash = "#/help"; };

  handlers["complete-lesson"] = function (el) {
    var id = el.dataset.topic;
    var hit = findTopic(id);
    if (!hit) return;
    state.lessons[id] = new Date().toISOString();
    state.last = id;
    logHistory("lesson", id, tx(hit.topic, "title"));
    saveProgress();
    render();
    var msg = qs(".lesson-body .badge.good") || qs("#main h1");
    if (msg && msg.focus) { msg.setAttribute("tabindex", "-1"); msg.focus(); }
  };

  handlers["mini-select"] = function (el) {
    if (!state.mini || state.mini.checked) return;
    state.mini.selected = Number(el.dataset.index);
    repaintMini();
  };
  handlers["mini-check"] = function () {
    if (!state.mini || state.mini.selected == null) return;
    state.mini.checked = true;
    repaintMini();
  };
  handlers["mini-retry"] = function () {
    state.mini.selected = null;
    state.mini.checked = false;
    repaintMini();
  };

  handlers["player-play"] = function () {
    var p = state.player;
    if (!p) return;
    if (p.playing) pausePlayer(); else playPlayer();
  };
  handlers["player-prev"] = function () { stepPlayer(-1); };
  handlers["player-next"] = function () { stepPlayer(1); };
  handlers["player-restart"] = function () {
    var p = state.player;
    if (!p) return;
    p.i = 0;
    paintPlayer();
    playPlayer();
  };
  handlers["player-captions"] = function () {
    var p = state.player;
    if (!p) return;
    p.captions = !p.captions;
    paintPlayer();
  };

  /* ---------------- real video tutorials ---------------- */
  handlers["complete-video"] = function (el) {
    var id = el.dataset.video;
    if (!videoById(id)) return;
    videoStore().done[id] = new Date().toISOString();
    var vid = videoById(id);
    logHistory("video", id, (vid && (vid.title || vid.name)) || id);
    saveVideos();
    render();
    var msg = qs("#main .badge.good");
    if (msg && msg.focus) { msg.setAttribute("tabindex", "-1"); msg.focus(); }
  };
  handlers["yt-play"] = function () { ytCommand("playVideo"); };
  handlers["yt-pause"] = function () { ytCommand("pauseVideo"); };
  handlers["yt-restart"] = function () {
    ytCommand("seekTo", [0, true]);
    ytCommand("playVideo");
  };
  handlers["tut-play"] = function () { tutorialPlay(); };
  handlers["tut-pause"] = function () { tutorialPause(); };
  handlers["tut-replay"] = function () { tutorialReplay(); };
  handlers["tut-prev"] = function () {
    var wrap = qs('[data-tutorial-player]');
    if (wrap && wrap.dataset.prev) location.hash = "#/tutorial/" + wrap.dataset.prev;
  };
  handlers["tut-next"] = function () {
    var wrap = qs('[data-tutorial-player]');
    if (wrap && wrap.dataset.next) location.hash = "#/tutorial/" + wrap.dataset.next;
  };
  /* ---------------- fullscreen (shared by both video players) ---------------- */
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement ||
      document.mozFullScreenElement || document.msFullscreenElement || null;
  }
  function fsExit() {
    var close = document.exitFullscreen || document.webkitExitFullscreen ||
      document.mozCancelFullScreen || document.msExitFullscreen;
    if (!close) return;
    try {
      var result = close.call(document);
      if (result && result.catch) result.catch(function () {});
    } catch (err) {}
  }
  function fsDeniedText() {
    return tr("Full screen is not available in this browser.", "इस ब्राउज़र में पूरी स्क्रीन उपलब्ध नहीं है।");
  }
  function fsMessage(text) {
    var status = qs('[data-tutorial-status]');
    if (status) { status.textContent = text; return; }
    if (!text) return;
    // YouTube page: show the reason under the player controls, using the
    // existing small print style. The message is removed by fsSync().
    var controls = qs('.video-controls');
    if (!controls) return;
    var note = qs('[data-fs-message]');
    if (!note) {
      note = document.createElement('p');
      note.className = 'fineprint';
      note.setAttribute('data-fs-message', '');
      note.setAttribute('role', 'status');
      controls.parentNode.insertBefore(note, controls.nextSibling);
    }
    note.textContent = text;
  }
  function fsOpenVideo(video) {
    if (!video) return false;
    // iPhone Safari: only the video element itself can go fullscreen.
    var enter = video.webkitEnterFullscreen || video.webkitEnterFullScreen;
    if (enter) {
      try { enter.call(video); return true; } catch (err) {}
    }
    // Other browsers that refuse fullscreen on a div can still use the video.
    var open = video.requestFullscreen || video.webkitRequestFullscreen ||
      video.mozRequestFullScreen || video.msRequestFullscreen;
    if (!open) return false;
    try {
      var result = open.call(video);
      if (result && result.catch) result.catch(function () { fsMessage(fsDeniedText()); });
      return true;
    } catch (err) { return false; }
  }
  // Makes a player container fill the screen. Uses the Fullscreen API first
  // and falls back to the video element for browsers that lack element
  // fullscreen (iPhone Safari). Errors are caught and reported in words.
  var fsWatch = null;
  function fsWatchCancel() {
    if (fsWatch) { clearTimeout(fsWatch); fsWatch = null; }
  }
  // Some embedded browsers leave the request pending forever instead of
  // rejecting it. After a short wait, tell the learner what happened.
  function fsWatchStart() {
    fsWatchCancel();
    fsWatch = setTimeout(function () {
      fsWatch = null;
      if (!fsElement()) fsMessage(fsDeniedText());
    }, 1800);
  }
  function fsOpen(container, video) {
    if (!container) return false;
    if (document.fullscreenEnabled === false) {
      if (fsOpenVideo(video)) return true;
      fsMessage(fsDeniedText());
      return false;
    }
    var open = container.requestFullscreen || container.webkitRequestFullscreen ||
      container.mozRequestFullScreen || container.msRequestFullscreen;
    if (open) {
      try {
        var result = open.call(container);
        fsWatchStart();
        if (result && result.catch) {
          result.catch(function () {
            fsWatchCancel();
            if (!fsElement() && !fsOpenVideo(video)) fsMessage(fsDeniedText());
          });
        }
        return true;
      } catch (err) {}
    }
    if (fsOpenVideo(video)) return true;
    fsMessage(fsDeniedText());
    return false;
  }
  function fsSync() {
    var on = !!fsElement();
    if (on) fsWatchCancel();
    var tutBtn = qs('[data-action="tut-fullscreen"]');
    if (tutBtn) {
      tutBtn.setAttribute("aria-pressed", on ? "true" : "false");
      tutBtn.textContent = on
        ? "✕ " + tr("Exit full screen", "पूरी स्क्रीन से बाहर")
        : "⛶ " + tr("Full screen", "पूरी स्क्रीन");
    }
    var ytBtn = qs('[data-action="yt-fullscreen"]');
    if (ytBtn) ytBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (!on) fsMessage("");
  }
  document.addEventListener("fullscreenchange", fsSync);
  document.addEventListener("webkitfullscreenchange", fsSync);

  handlers["tut-fullscreen"] = function () {
    var wrap = qs('[data-tutorial-player]');
    if (!wrap) return;
    if (fsElement()) { fsExit(); return; }
    var video = qs('[data-tutorial-video]', wrap);
    fsOpen(wrap, video);
  };
  handlers["tut-cc"] = function (el) {
    if (!tutorialState) return;
    tutorialState.captions = !tutorialState.captions;
    if (el) el.setAttribute("aria-pressed", tutorialState.captions ? "true" : "false");
    paintTutorial();
  };

  handlers["yt-fullscreen"] = function () {
    var wrap = qs("[data-video-frame]");
    if (!wrap) return;
    if (fsElement()) { fsExit(); return; }
    fsOpen(wrap, null);
  };
  handlers["video-filter"] = function (el) {
    videoUI.module = el.dataset.module || "all";
    qsa('[data-action="video-filter"]').forEach(function (btn) {
      var on = btn.dataset.module === videoUI.module;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    paintVideoResults();
  };
  handlers["video-clear"] = function () {
    videoUI.q = "";
    videoUI.module = "all";
    var input = qs("#videoSearch");
    if (input) input.value = "";
    qsa('[data-action="video-filter"]').forEach(function (btn) {
      var on = btn.dataset.module === "all";
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    paintVideoResults();
    if (input) input.focus();
  };

  /* ---------------- account dialog ---------------- */
  function openAccount() {
    var dialog = qs("#accountDialog");
    var body = qs("#accountBody");
    if (!dialog || !body) return;
    var acc = state.account || {};
    body.innerHTML =
      '<div class="field"><label for="accName">' + esc(t("nameLabel")) + '</label>' +
      '<input class="input" id="accName" name="name" autocomplete="name" value="' + esc(acc.name || "") + '" /></div>' +
      '<div class="field"><label for="accPlace">' + (tr("City (optional)", "शहर (वैकल्पिक)")) + "</label>" +
      '<input class="input" id="accPlace" name="place" value="' + esc(acc.place || "") + '" /></div>' +
      (acc.name ? '<p class="notice info">' + esc(
        window.dsFormat ? window.dsFormat(t("signedInAs"), { name: acc.name }) : "You are signed in as " + acc.name + "."
      ) + "</p>" : "");
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  handlers["open-account"] = openAccount;
  handlers["close-dialog"] = function () {
    var dialog = qs("#accountDialog");
    if (dialog && dialog.close) dialog.close(); else if (dialog) dialog.removeAttribute("open");
  };
  handlers["guest-mode"] = function () {
    state.account = null;
    writeJSON(KEY_ACCOUNT, null);
    handlers["close-dialog"]();
    updateAccountButton();
    if (parseRoute().name === "progress") render();
  };

  function bindAccountForm() {
    var form = qs("#accountForm");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = (qs("#accName") && qs("#accName").value || "").trim().slice(0, 40);
      var place = (qs("#accPlace") && qs("#accPlace").value || "").trim().slice(0, 40);
      if (!name) {
        var field = qs("#accName");
        if (field) field.focus();
        return;
      }
      state.account = { name: name, place: place };
      writeJSON(KEY_ACCOUNT, state.account);
      handlers["close-dialog"]();
      updateAccountButton();
      if (parseRoute().name === "progress") render();
    });
  }

  /* ---------------- boot ---------------- */
  function bindGlobal() {
    bindSpeech();
    document.addEventListener("click", function (event) {
      var el = event.target.closest ? event.target.closest("[data-action]") : null;
      if (!el) return;
      var fn = handlers[el.dataset.action];
      if (!fn) return;
      fn(el, event);
    });

    document.addEventListener("change", function (event) {
      if (event.target.id === "langSelect") {
        state.lang = LANGS.indexOf(event.target.value) >= 0 ? event.target.value : "en";
        closeReader(true);
        saveSettings();
        applySettings();
        // On a tutorial page, change the narration in place so the video keeps playing.
        if (tutorialState) {
          setTutorialLang(state.lang);
          var tsel = qs("[data-tutorial-lang]");
          if (tsel) tsel.value = state.lang;
          localizeChrome();
        } else {
          render();
        }
      }
      if (event.target.matches("[data-player-speed]") && state.player) {
        state.player.speed = Number(event.target.value) || 1;
        if (state.player.playing) playPlayer();
      }
      if (event.target.matches("[data-tutorial-speed]") && tutorialState) {
        var rate = Number(event.target.value) || 1;
        if (tutorialState.video) try { tutorialState.video.playbackRate = rate; } catch (e) {}
        if (tutorialState.audio) try { tutorialState.audio.playbackRate = rate; } catch (e) {}
      }
      if (event.target.matches("[data-tutorial-lang]") && tutorialState) {
        setTutorialLang(event.target.value);
        state.lang = event.target.value;
        saveSettings(); applySettings();
        var sel = qs("#langSelect"); if (sel) sel.value = state.lang;
      }
    });

    document.addEventListener("input", function (event) {
      if (event.target && event.target.id === "videoSearch") {
        videoUI.q = event.target.value;
        paintVideoResults();
      }
      if (event.target.matches("[data-tutorial-volume]") && tutorialState && tutorialState.audio) {
        tutorialState.audio.volume = Number(event.target.value);
      }
      if (event.target.matches("[data-tutorial-progress]") && tutorialState) {
        tutorialSeekProgress(event.target.value);
      }
    });

    window.addEventListener("hashchange", function () {
      closeReader();
      render();
    });

    if (canSpeak()) {
      window.speechSynthesis.onvoiceschanged = function () { /* voices load lazily */ };
    }
  }

  function boot() {
    loadAll();
    // A ?lang=hi link opens the site in that language (used by lesson QR codes
    // and by the language test links). The selector stays the only control.
    var asked = (location.search.match(/[?&]lang=(en|hi|kn|te|ta)\b/) || [])[1];
    if (asked) { state.lang = asked; saveSettings(); }
    applySettings();
    bindGlobal();
    bindAccountForm();
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
