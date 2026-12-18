/* Digital Saathi — one speech engine for every feature.
 *
 * The site language decides the voice. A genuine device voice is used when
 * the device really has one for that locale; otherwise the same-origin
 * /api/tts endpoint returns real audio in the requested language. Text in an
 * Indian language is never handed to an English voice.
 *
 * "speaking" is emitted only after the browser voice or the online audio has
 * really started. Read Aloud and the AI Teacher both use this engine, so Play,
 * Pause, Resume, Stop and Repeat behave the same everywhere.
 */
(function () {
  "use strict";

  var DS = (window.DS = window.DS || {});
  var LOCALE = { en: "en-IN", hi: "hi-IN", kn: "kn-IN", te: "te-IN", ta: "ta-IN" };
  var DEFAULT_RATE = 0.85;
  var RATE_MIN = 0.6;
  var RATE_MAX = 1.2;
  var SENTENCE_GAP = 320;
  var MAX_SENTENCE = 280;
  var VOICE_START_TIMEOUT = 5000;

  var synth = window.speechSynthesis || null;
  var canDevice = !!(synth && window.SpeechSynthesisUtterance);
  var canAudio = typeof window.Audio === "function";

  var current = null; // active session
  var token = 0; // invalidates stale callbacks
  var listeners = [];
  var voicesWait = null;
  var last = { text: "", lang: "en", rate: DEFAULT_RATE };

  function emit(state, extra) {
    var event = { state: state };
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) event[k] = extra[k];
      }
    }
    listeners.slice().forEach(function (fn) {
      try { fn(event); } catch (err) { /* one listener must not stop the others */ }
    });
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return function () {};
    listeners.push(fn);
    return function () {
      var at = listeners.indexOf(fn);
      if (at >= 0) listeners.splice(at, 1);
    };
  }

  function clampRate(value) {
    var n = Number(value);
    if (!isFinite(n)) return DEFAULT_RATE;
    return Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round(n * 100) / 100));
  }

  function getRate() {
    var stored = DS.state && DS.state.rate;
    return clampRate(stored == null ? DEFAULT_RATE : stored);
  }

  function setRate(value) {
    var rate = clampRate(value);
    if (DS.state) DS.state.rate = rate;
    if (current) current.rate = rate;
    return rate;
  }

  function getVoices() {
    if (!canDevice) return [];
    try { return synth.getVoices() || []; } catch (err) { return []; }
  }

  function pickVoice(code) {
    if (!canDevice) return null;
    var voices = getVoices();
    var want = String(code || "").replace("_", "-").toLowerCase();
    var base = want.split("-")[0];
    var family = null;
    for (var i = 0; i < voices.length; i++) {
      var v = voices[i];
      var vlang = (v.lang || "").replace("_", "-").toLowerCase();
      if (!vlang) continue;
      if (vlang === want) return v;
      if (!family && vlang.split("-")[0] === base) family = v;
    }
    return family;
  }

  /* Voices load asynchronously in most browsers; wait briefly, then decide. */
  function voicesReady() {
    if (!canDevice) return Promise.resolve();
    if (getVoices().length > 0) return Promise.resolve();
    if (voicesWait) return voicesWait;
    voicesWait = new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(finish, 1500);
      function finish() {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { synth.removeEventListener("voiceschanged", finish); } catch (err) { /* the timer still fires */ }
        resolve();
      }
      try { synth.addEventListener("voiceschanged", finish); } catch (err) { /* the timer still fires */ }
    });
    return voicesWait;
  }

  /* A long sentence is split at a space so no request or utterance cuts it. */
  function splitLong(sentence) {
    var out = [];
    var rest = sentence.trim();
    while (rest.length > MAX_SENTENCE) {
      var cut = rest.lastIndexOf(" ", MAX_SENTENCE);
      if (cut < 80) cut = MAX_SENTENCE;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
    return out;
  }

  function splitText(text) {
    var clean = String(text || "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim();
    if (!clean) return [];
    var lines = clean.split(/\n+/);
    var sentences = [];
    lines.forEach(function (line) {
      line = line.trim();
      if (!line) return;
      // A full stop after a step number ("1. Open…") must not split the step.
      line.split(/(?<!\d\.)(?<=[.!?।॥])\s+/).forEach(function (part) {
        part = part.trim();
        if (!part) return;
        splitLong(part).forEach(function (piece) { sentences.push(piece); });
      });
    });
    return sentences;
  }

  function clearStartTimer(s) {
    if (s && s.startTimer) {
      clearTimeout(s.startTimer);
      s.startTimer = null;
    }
  }

  function clearTimers(s) {
    clearStartTimer(s);
    if (s && s.timer) {
      clearTimeout(s.timer);
      s.timer = null;
    }
  }

  function speak(text, options) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return false;
    var opts = options || {};
    var lang = opts.lang || (DS.state && DS.state.lang) || "en";
    if (!LOCALE[lang]) lang = "en";
    var rate = clampRate(opts.rate == null ? getRate() : opts.rate);
    var owner = opts.owner || "app";

    stop(true);
    last = { text: clean, lang: lang, rate: rate };
    var mine = token;
    emit("loading", { lang: lang, owner: owner });

    voicesReady().then(function () {
      if (mine !== token) return;
      var sentences = splitText(clean);
      if (!sentences.length) {
        emit("error", { lang: lang, owner: owner, code: "empty_text" });
        return;
      }
      var voice = canDevice ? pickVoice(LOCALE[lang]) : null;
      var reason = voice ? "" : (canDevice ? "no_voice" : "synthesis_unsupported");
      current = {
        owner: owner,
        lang: lang,
        code: LOCALE[lang],
        rate: rate,
        sentences: sentences,
        index: 0,
        voice: voice,
        reason: reason,
        audio: null,
        announce: null,
        timer: null,
        startTimer: null,
        active: false,
        started: false,
        paused: false,
      };
      playNext();
    });
    return true;
  }

  function playNext() {
    var s = current;
    if (!s || s.paused) return;
    if (s.index >= s.sentences.length) {
      clearTimers(s);
      current = null;
      emit("ended", { lang: s.lang, owner: s.owner });
      return;
    }
    var sentence = s.sentences[s.index];
    if (s.voice) speakDevice(s, sentence);
    else playOnline(s, sentence);
  }

  function advance(s) {
    if (s !== current) return;
    clearTimers(s);
    s.active = false;
    s.started = false;
    s.index++;
    s.timer = setTimeout(function () {
      s.timer = null;
      if (s === current) playNext();
    }, SENTENCE_GAP);
  }

  function fallbackToOnline(s, sentence, reason) {
    if (s !== current) return;
    clearStartTimer(s);
    s.voice = null;
    s.reason = reason || s.reason || "voice_error";
    s.active = false;
    s.started = false;
    if (synth) {
      try { synth.cancel(); } catch (err) { /* already cancelled */ }
    }
    playOnline(s, sentence);
  }

  function speakDevice(s, sentence) {
    if (s !== current) return;
    var utterance = new SpeechSynthesisUtterance(sentence);
    utterance.voice = s.voice;
    utterance.lang = s.code;
    utterance.rate = s.rate;
    utterance.pitch = 1;
    utterance.volume = 1;
    utterance.onstart = function () {
      if (s !== current) return;
      clearStartTimer(s);
      s.started = true;
      if (s.paused) {
        try { synth.pause(); } catch (err) { /* nothing to pause */ }
        return;
      }
      emit("speaking", { lang: s.lang, owner: s.owner, mode: "device", reason: s.reason });
    };
    utterance.onend = function () {
      if (s !== current) return;
      clearStartTimer(s);
      if (s.paused) return;
      s.active = false;
      s.started = false;
      advance(s);
    };
    utterance.onerror = function (event) {
      if (s !== current) return;
      clearStartTimer(s);
      if (event && (event.error === "interrupted" || event.error === "canceled")) return;
      if (s.paused) return;
      // This device voice cannot speak the text: continue with the site voice.
      fallbackToOnline(s, sentence, "voice_error");
    };
    s.active = true;
    s.started = false;
    clearStartTimer(s);
    s.startTimer = setTimeout(function () {
      s.startTimer = null;
      if (s !== current || s.started || s.paused) return;
      // The browser accepted the voice but never began speaking.
      fallbackToOnline(s, sentence, "voice_error");
    }, VOICE_START_TIMEOUT);
    try {
      synth.speak(utterance);
    } catch (err) {
      fallbackToOnline(s, sentence, "voice_error");
    }
  }

  function playOnline(s, sentence) {
    if (s !== current) return;
    clearStartTimer(s);
    var audio = s.audio;
    if (!audio) {
      audio = s.audio = new Audio();
      audio.preload = "auto";
    }
    function announce() {
      if (s !== current || s.paused) return;
      s.started = true;
      s.active = true;
      emit("speaking", { lang: s.lang, owner: s.owner, mode: "online", reason: s.reason || "" });
    }
    s.announce = announce;
    audio.onplaying = function () { if (s === current) announce(); };
    audio.onended = function () {
      if (s !== current) return;
      s.active = false;
      s.started = false;
      advance(s);
    };
    audio.onerror = function () {
      if (s !== current) return;
      s.active = false;
      s.started = false;
      current = null;
      emit("error", { lang: s.lang, owner: s.owner, code: "tts_unavailable", reason: s.reason || "" });
    };
    s.active = true;
    s.started = false;
    // The AI Teacher asks for a natural neural voice in the answer's own
    // language. Page Read Aloud keeps the existing standard voice.
    audio.src =
      "/api/tts?lang=" + encodeURIComponent(s.lang) +
      "&speed=" + encodeURIComponent(String(s.rate)) +
      (s.owner === "assistant" ? "&engine=neural" : "") +
      "&text=" + encodeURIComponent(sentence);
    var started = null;
    try { started = audio.play(); } catch (err) { started = null; }
    if (started && started.then) {
      started.then(function () {
        if (s === current) announce();
      }, function (err) {
        if (s !== current || s.paused) return;
        s.active = false;
        s.started = false;
        current = null;
        var code = err && err.name === "NotAllowedError" ? "play_blocked" : "tts_unavailable";
        emit("error", { lang: s.lang, owner: s.owner, code: code, reason: s.reason || "" });
      });
    } else if (!started) {
      s.active = false;
      current = null;
      emit("error", { lang: s.lang, owner: s.owner, code: "tts_unavailable", reason: s.reason || "" });
    }
  }

  function stop(silent) {
    token = token + 1;
    var s = current;
    current = null;
    if (s) {
      clearTimers(s);
      if (s.audio) {
        s.audio.onplaying = null;
        s.audio.onended = null;
        s.audio.onerror = null;
        try { s.audio.pause(); } catch (err) { /* already stopped */ }
      }
    }
    if (synth) {
      try { synth.cancel(); } catch (err) { /* already cancelled */ }
      // cancel() does not clear a paused synthesizer, so the next answer would be silent.
      try { synth.resume(); } catch (err) { /* nothing to resume */ }
    }
    // "silent" still tells the previous owner that it lost the engine, but it
    // does not announce a stop for a plain Stop-button press.
    if (s) emit("stopped", { lang: s.lang, owner: s.owner, silent: !!silent });
  }

  function pause() {
    var s = current;
    if (!s || s.paused) return false;
    s.paused = true;
    if (s.timer) { clearTimeout(s.timer); s.timer = null; }
    if (s.audio) {
      if (s.active) { try { s.audio.pause(); } catch (err) { /* already paused */ } }
    } else if (s.voice && canDevice) {
      if (s.started) {
        try { synth.pause(); } catch (err) { /* nothing to pause */ }
      } else {
        // The utterance has not started, so replay this sentence from its start on Resume.
        clearStartTimer(s);
        try { synth.cancel(); } catch (err) { /* already cancelled */ }
        s.active = false;
      }
    }
    emit("paused", { lang: s.lang, owner: s.owner });
    return true;
  }

  function resume() {
    var s = current;
    if (!s || !s.paused) return false;
    s.paused = false;
    if (s.audio && s.active) {
      var started = null;
      try { started = s.audio.play(); } catch (err) { started = null; }
      if (started && started.then) {
        started.then(function () {
          if (s === current && s.announce) s.announce();
        }, function (err) {
          if (s !== current || s.paused) return;
          s.active = false;
          s.started = false;
          current = null;
          var code = err && err.name === "NotAllowedError" ? "play_blocked" : "tts_unavailable";
          emit("error", { lang: s.lang, owner: s.owner, code: code, reason: s.reason || "" });
        });
      } else if (!started) {
        s.active = false;
        current = null;
        emit("error", { lang: s.lang, owner: s.owner, code: "tts_unavailable", reason: s.reason || "" });
      }
    } else if (s.voice && canDevice && s.started && s.active) {
      try { synth.resume(); } catch (err) { /* nothing to resume */ }
      emit("speaking", { lang: s.lang, owner: s.owner, mode: "device", reason: s.reason });
    } else {
      playNext();
    }
    return true;
  }

  function repeat() {
    if (!last.text) return false;
    return speak(last.text, { lang: last.lang, rate: last.rate });
  }

  function isActive() { return !!current; }
  function isPaused() { return !!(current && current.paused); }
  function supported() { return canDevice || canAudio; }

  DS.speech = {
    speak: speak,
    pause: pause,
    resume: resume,
    stop: stop,
    repeat: repeat,
    isActive: isActive,
    isPaused: isPaused,
    owner: function () { return current ? current.owner : null; },
    supported: supported,
    subscribe: subscribe,
    getRate: getRate,
    setRate: setRate,
    split: splitText,
    locale: function (lang) { return LOCALE[lang] || LOCALE.en; },
  };
})();
