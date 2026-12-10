/* Digital Saathi — real accounts, sign-in and per-user progress.
 *
 * The server (auth.ts) keeps accounts, sessions and progress in SQLite.
 * This file adds:
 *   #/login  #/register  #/forgot  #/reset/<token>  #/account  #/admin
 * It also copies progress to the server when a learner is signed in, and
 * restores it after sign-in on any device.
 *
 * Nothing secret is kept here: the browser only holds an HttpOnly session
 * cookie, which JavaScript cannot read.
 */
(function () {
  "use strict";

  var DS = window.DS;
  if (!DS || !DS.state) return;

  var GUEST_KEY = "ds.guest.v1";
  var syncTimer = null;
  var lastSyncJson = "";
  var booted = false;

  /* ---------------- small helpers ---------------- */

  function esc(value) {
    return DS.esc ? DS.esc(String(value == null ? "" : value)) : String(value == null ? "" : value);
  }
  function readCookie(name) {
    var parts = document.cookie ? document.cookie.split(";") : [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (part.indexOf(name + "=") === 0) {
        try { return decodeURIComponent(part.slice(name.length + 1)); } catch (e) { return part.slice(name.length + 1); }
      }
    }
    return "";
  }
  function guestMode() {
    try { return sessionStorage.getItem(GUEST_KEY) === "1"; } catch (e) { return false; }
  }
  function setGuestMode(on) {
    try {
      if (on) sessionStorage.setItem(GUEST_KEY, "1");
      else sessionStorage.removeItem(GUEST_KEY);
    } catch (e) { /* storage may be blocked */ }
  }
  function signedIn() {
    return !!(DS.state.user && DS.state.user);
  }
  function go(hash) {
    if (location.hash === hash) DS.render();
    else location.hash = hash;
  }

  /* ---------------- API ---------------- */

  // The account server normally lives on the same address as the page.
  // A separate address can be set with window.DS_API_BASE before this file.
  function storedBase() {
    try { return localStorage.getItem("ds.api.base") || ""; } catch (e) { return ""; }
  }
  function rememberBase(base) {
    try {
      if (base) localStorage.setItem("ds.api.base", base);
      else localStorage.removeItem("ds.api.base");
    } catch (e) { /* storage may be blocked */ }
  }

  var API_BASE = (function () {
    var configured = window.DS_API_BASE;
    if (!configured) {
      var meta = document.querySelector('meta[name="ds-api-base"]');
      configured = meta ? meta.getAttribute("content") : "";
    }
    return String(configured || storedBase() || "").replace(/\/+$/, "");
  })();
  var lastCsrf = "";

  // The page and the account server can be on different local ports, for
  // example a preview on 4180 and the account server on 4173. If the page
  // address has no account service, these local addresses are tried once.
  var FALLBACK_BASES = ["http://127.0.0.1:4173", "http://localhost:4173"];

  function probeBackends() {
    var list = FALLBACK_BASES.filter(function (base) { return base !== API_BASE; });
    return list.reduce(function (chain, base) {
      return chain.then(function (found) {
        if (found) return found;
        return fetch(base + "/api/auth/me", {
          headers: { accept: "application/json" },
          credentials: "include",
          signal: AbortSignal.timeout(4000),
        })
          .then(function (res) { return res.text(); })
          .then(function (text) {
            var data = null;
            try { data = JSON.parse(text); } catch (e) { data = null; }
            return data && typeof data.csrf === "string" ? base : null;
          })
          .catch(function () { return null; });
      });
    }, Promise.resolve(null));
  }

  function apiUrl(path) {
    return API_BASE ? API_BASE + path : path;
  }
  function csrfValue() {
    return readCookie("ds_csrf") || lastCsrf;
  }
  function whereServer() {
    return API_BASE || location.origin;
  }
  function offlineMessage() {
    return (
      "Cannot reach the account server at " + whereServer() + ". " +
      "Please check that the Digital Saathi server is running (bun run dev) and open the site at its server address."
    );
  }

  function request(path, options, retried) {
    options = options || {};
    var method = options.method || "GET";
    var headers = { accept: "application/json" };
    if (options.body) headers["content-type"] = "application/json";
    // Every write needs the double-submit token, with or without a body.
    if (method !== "GET" && method !== "HEAD") headers["x-csrf-token"] = csrfValue();
    var url = apiUrl(path);
    return fetch(url, {
      method: method,
      headers: headers,
      credentials: "include",
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    })
      .then(function (res) {
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          if (data && typeof data.csrf === "string") lastCsrf = data.csrf;
          if (!data) {
            // A web server answered, but not the account service (for example
            // a static host): the request never reached the backend.
            console.error("[auth] not an API reply from", url, res.status, (text || "").slice(0, 120));
            var wrong = new Error(offlineMessage() + " (The reply did not come from the account service.)");
            wrong.network = true;
            throw wrong;
          }
          if (!res.ok) {
            // A missing or stale CSRF cookie is fixed once by asking the server
            // for a new one, then sending the same request again.
            if (data.error === "csrf" && !retried) {
              return request("/api/auth/me").then(function () {
                return request(path, options, true);
              });
            }
            var err = new Error(data.message || "The server could not finish this request.");
            err.status = res.status;
            err.code = data.error;
            throw err;
          }
          return data;
        });
      })
      .catch(function (err) {
        // No HTTP status means the request never reached the account service:
        // the server is down, or another local web server answered instead.
        var unreachable = err && !err.status;
        if (!unreachable) throw err;
        console.error("[auth] cannot reach", url, err);
        // If this page sits on a local port without the account service, use
        // the account server on this computer instead.
        if (options.probed) {
          var down = new Error(offlineMessage());
          down.network = true;
          down.cause = err;
          throw down;
        }
        return probeBackends().then(function (base) {
          if (!base) {
            var failed = new Error(offlineMessage() + " (The reply did not come from the account service.)");
            failed.network = true;
            failed.cause = err;
            throw failed;
          }
          API_BASE = base;
          rememberBase(base);
          console.info("[auth] using the account server at", base);
          return request(path, { method: method, body: options.body, probed: true }, retried);
        });
      });
  }

  function message(el, text, kind) {
    if (!el) return;
    el.className = "notice " + (kind || "info");
    el.textContent = text || "";
    el.hidden = !text;
  }
  function busy(form, on) {
    if (!form) return;
    var buttons = form.querySelectorAll("button[type=submit]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].disabled = !!on;
      buttons[i].classList.toggle("is-loading", !!on);
    }
  }

  /* ---------------- progress merge and sync ---------------- */

  function currentProgress() {
    var s = DS.state;
    var videos = s.videos || { done: {}, pos: {}, last: null };
    return {
      lessons: s.lessons || {},
      quizzes: s.quizzes || {},
      practice: s.practice || {},
      videos: { done: videos.done || {}, pos: videos.pos || {}, last: videos.last || null },
      last: s.last || null,
      lang: s.lang || "en",
      history: s.history || [],
      updated: new Date().toISOString(),
    };
  }

  function betterQuiz(a, b) {
    if (!a) return b;
    if (!b) return a;
    if ((b.best || 0) !== (a.best || 0)) return (b.best || 0) > (a.best || 0) ? b : a;
    return (b.attempts || 0) > (a.attempts || 0) ? b : a;
  }
  function mergeMap(local, remote) {
    var out = {};
    var key;
    for (key in local) if (Object.prototype.hasOwnProperty.call(local, key)) out[key] = local[key];
    for (key in remote) {
      if (!Object.prototype.hasOwnProperty.call(remote, key)) continue;
      out[key] = remote[key];
    }
    return out;
  }

  // Merges progress from the account into what this browser already has, so
  // nothing is lost when a learner signs in on a second device.
  function mergeProgress(remote) {
    if (!remote || typeof remote !== "object") return;
    var s = DS.state;
    s.lessons = mergeMap(s.lessons || {}, remote.lessons || {});
    s.practice = mergeMap(s.practice || {}, remote.practice || {});
    var quizzes = mergeMap(s.quizzes || {}, {});
    var rq = remote.quizzes || {};
    for (var id in rq) {
      if (!Object.prototype.hasOwnProperty.call(rq, id)) continue;
      quizzes[id] = betterQuiz(quizzes[id], rq[id]);
    }
    s.quizzes = quizzes;
    var videos = s.videos || { done: {}, pos: {}, last: null };
    videos.done = mergeMap(videos.done || {}, (remote.videos && remote.videos.done) || {});
    videos.pos = mergeMap((remote.videos && remote.videos.pos) || {}, videos.pos || {});
    if (remote.videos && remote.videos.last) videos.last = remote.videos.last;
    s.videos = videos;
    s.last = remote.last || s.last;
    // History: newest first, no duplicates.
    var seen = {};
    var history = [];
    var list = (s.history || []).concat(remote.history || []);
    list.sort(function (a, b) { return String(b.at || "").localeCompare(String(a.at || "")); });
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || !item.at) continue;
      var key = item.at + "|" + item.type + "|" + item.id;
      if (seen[key]) continue;
      seen[key] = 1;
      history.push(item);
      if (history.length >= 200) break;
    }
    s.history = history;
    if (remote.lang && remote.lang !== s.lang) {
      s.lang = remote.lang;
      var sel = document.getElementById("langSelect");
      if (sel) sel.value = s.lang;
      document.documentElement.lang = s.lang;
    }
  }

  function syncNow(keepLocal) {
    if (!signedIn() || DS.syncing) return Promise.resolve();
    var body = currentProgress();
    var text = JSON.stringify(body);
    if (text === lastSyncJson) return Promise.resolve();
    DS.syncing = true;
    return request("/api/auth/progress", { method: "PUT", body: { progress: body } })
      .then(function () { lastSyncJson = text; })
      .catch(function () { /* offline: local copy stays and sync retries later */ })
      .then(function () { DS.syncing = false; });
  }

  // Called by app.js after every progress or settings change.
  DS.syncProgress = function () {
    if (!signedIn()) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { syncTimer = null; syncNow(); }, 700);
  };

  /* ---------------- session ---------------- */

  function refreshMe() {
    return request("/api/auth/me").then(function (data) {
      DS.state.user = data.user || null;
      DS.state.adminSetupAvailable = !!data.adminSetupAvailable;
      DS.state.mailConfigured = !!data.mailConfigured;
      if (DS.state.user) {
        mergeProgress(data.progress);
        lastSyncJson = "";
      }
      return data;
    }).catch(function () {
      DS.state.user = null;
      return { user: null };
    });
  }

  function afterSignIn(data) {
    setGuestMode(false);
    DS.state.user = data.user || null;
    // Each step is separate: a small failure must never block the sign-in.
    try { mergeProgress(data.progress); } catch (e) { console.error("[auth] merge", e); }
    lastSyncJson = "";
    try { DS.saveProgress(); } catch (e) { console.error("[auth] save", e); }
    try { syncNow(); } catch (e) { console.error("[auth] sync", e); }
    DS.refreshChrome();
    go("#/progress");
  }

  function logout() {
    return request("/api/auth/logout", { method: "POST" }).catch(function () {}).then(function () {
      // Logout clears both cookies; get a fresh CSRF token for the login form.
      return refreshMe();
    }).then(function () {
      DS.state.user = null;
      DS.state.account = null;
      setGuestMode(false);
      lastSyncJson = "";
      // Clear this browser's copy so the next person does not see it.
      DS.state.lessons = {};
      DS.state.quizzes = {};
      DS.state.practice = {};
      DS.state.videos = { done: {}, pos: {}, last: null };
      DS.state.history = [];
      DS.state.last = null;
      DS.saveProgress();
      DS.refreshChrome();
      go("#/login");
    });
  }

  /* ---------------- shared page pieces ---------------- */

  function wrap(inner) {
    return (
      '<div class="container"><section class="section auth-section">' +
      '<div class="auth-card card">' + inner + "</div>" +
      "</section></div>"
    );
  }

  function brandHead(title, subtitle) {
    return (
      '<div class="auth-head">' +
      '<span class="auth-mark" aria-hidden="true">🤝</span>' +
      "<h1>" + esc(title) + "</h1>" +
      (subtitle ? '<p class="muted">' + esc(subtitle) + "</p>" : "") +
      "</div>"
    );
  }

  function passwordField(id, label, autocomplete) {
    return (
      '<div class="field"><label for="' + id + '">' + esc(label) + "</label>" +
      '<div class="pw-wrap">' +
      '<input class="input" id="' + id + '" type="password" autocomplete="' + (autocomplete || "current-password") + '" required />' +
      '<button type="button" class="pw-toggle" data-action="toggle-pw" data-target="' + id + '" aria-label="Show password" aria-pressed="false">👁</button>' +
      "</div>" +
      '<p class="fineprint">At least 8 characters, with letters and numbers.</p>' +
      "</div>"
    );
  }

  /* ---------------- login ---------------- */

  DS.views.login = function () {
    DS.pageTitle = "Sign in";
    var name = (DS.state.user && DS.state.user.name) || "";
    var body =
      brandHead("Digital Saathi", "Welcome back" + (name ? ", " + name : "") + ". Sign in to see your lessons and progress.") +
      '<form id="loginForm" novalidate>' +
      '<div class="field"><label for="loginId">Email or username</label>' +
      '<input class="input" id="loginId" name="identifier" autocomplete="username" required /></div>' +
      passwordField("loginPassword", "Password", "current-password") +
      '<div class="row between auth-row">' +
      '<label class="check"><input type="checkbox" id="loginRemember" /> <span>Remember me on this device</span></label>' +
      '<a class="small" href="#/forgot">Forgot password?</a>' +
      "</div>" +
      '<div id="loginMsg" class="notice info" role="status" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block btn-lg">Sign in</button>' +
      "</form>" +
      '<p class="auth-alt">New to Digital Saathi? <a href="#/register">Create a new account</a></p>' +
      '<p class="auth-alt"><button type="button" class="btn btn-quiet btn-sm" data-action="guest-start">Continue as guest</button></p>' +
      '<p class="fineprint">Your password is checked on the server. It is never kept in this browser.</p>';

    return {
      title: "Sign in",
      full: true,
      html: wrap(body),
      after: function () {
        var form = document.getElementById("loginForm");
        if (!form) return;
        var msg = document.getElementById("loginMsg");
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var identifier = (document.getElementById("loginId").value || "").trim();
          var password = document.getElementById("loginPassword").value || "";
          var remember = document.getElementById("loginRemember").checked;
          if (!identifier || !password) {
            message(msg, "Please fill in both fields.", "warn");
            return;
          }
          if (form.dataset.done) return;
          busy(form, true);
          message(msg, "Signing in…", "info");
          request("/api/auth/login", { method: "POST", body: { identifier: identifier, password: password, remember: remember } })
            .then(function (data) { form.dataset.done = "1"; afterSignIn(data); })
            .catch(function (err) {
              busy(form, false);
              message(msg, err.message, "warn");
            });
        });
      },
    };
  };

  /* ---------------- register ---------------- */

  DS.views.register = function () {
    DS.pageTitle = "Create an account";
    var body =
      brandHead("Create your account", "A free account keeps your lessons, quiz scores and videos safe on every device.") +
      '<form id="registerForm" novalidate>' +
      '<div class="field"><label for="regName">Full name</label>' +
      '<input class="input" id="regName" autocomplete="name" required /></div>' +
      '<div class="field"><label for="regEmail">Email address</label>' +
      '<input class="input" id="regEmail" type="email" autocomplete="email" required /></div>' +
      '<div class="field"><label for="regMobile">Mobile number (optional)</label>' +
      '<input class="input" id="regMobile" type="tel" autocomplete="tel" inputmode="tel" /></div>' +
      passwordField("regPassword", "Password", "new-password") +
      passwordField("regConfirm", "Confirm password", "new-password") +
      '<div id="registerMsg" class="notice info" role="status" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block btn-lg">Create account</button>' +
      "</form>" +
      '<p class="auth-alt">Already have an account? <a href="#/login">Sign in</a></p>';

    return {
      title: "Create an account",
      full: true,
      html: wrap(body),
      after: function () {
        var form = document.getElementById("registerForm");
        if (!form) return;
        var msg = document.getElementById("registerMsg");
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var payload = {
            name: (document.getElementById("regName").value || "").trim(),
            email: (document.getElementById("regEmail").value || "").trim(),
            mobile: (document.getElementById("regMobile").value || "").trim(),
            password: document.getElementById("regPassword").value || "",
            confirmPassword: document.getElementById("regConfirm").value || "",
            lang: DS.state.lang,
          };
          if (payload.name.length < 2) { message(msg, "Please enter your full name.", "warn"); return; }
          if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(payload.email)) { message(msg, "Please enter a valid email address.", "warn"); return; }
          if (payload.password.length < 8) { message(msg, "Password must be at least 8 characters long.", "warn"); return; }
          if (!/[A-Za-z]/.test(payload.password) || !/\d/.test(payload.password)) { message(msg, "Password must contain letters and numbers.", "warn"); return; }
          if (payload.password !== payload.confirmPassword) { message(msg, "The two passwords do not match.", "warn"); return; }
          if (form.dataset.done) return;
          busy(form, true);
          message(msg, "Creating your account…", "info");
          request("/api/auth/register", { method: "POST", body: payload })
            .then(function (data) { form.dataset.done = "1"; afterSignIn(data); })
            .catch(function (err) { busy(form, false); message(msg, err.message, "warn"); });
        });
      },
    };
  };

  /* ---------------- forgot password ---------------- */

  DS.views.forgot = function () {
    DS.pageTitle = "Forgot password";
    var body =
      brandHead("Forgot password", "Enter your email address. We will send a link to set a new password.") +
      '<form id="forgotForm" novalidate>' +
      '<div class="field"><label for="forgotEmail">Email address</label>' +
      '<input class="input" id="forgotEmail" type="email" autocomplete="email" required /></div>' +
      '<div id="forgotMsg" class="notice info" role="status" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block btn-lg">Send reset link</button>' +
      "</form>" +
      '<p class="auth-alt"><a href="#/login">Back to sign in</a></p>';

    return {
      title: "Forgot password",
      full: true,
      html: wrap(body),
      after: function () {
        var form = document.getElementById("forgotForm");
        if (!form) return;
        var msg = document.getElementById("forgotMsg");
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var email = (document.getElementById("forgotEmail").value || "").trim();
          if (!email) { message(msg, "Please enter your email address.", "warn"); return; }
          busy(form, true);
          request("/api/auth/forgot", { method: "POST", body: { email: email } })
            .then(function (data) {
              busy(form, false);
              message(msg, data.message || "If that email is registered, a reset link has been sent.", "good");
              if (data.devResetLink) {
                msg.innerHTML = esc(data.message) + '<br><a class="small" href="' + esc(data.devResetLink.replace(location.origin, "")) + '">Open the reset link (no email service configured)</a>';
              }
            })
            .catch(function (err) { busy(form, false); message(msg, err.message, "warn"); });
        });
      },
    };
  };

  /* ---------------- reset password ---------------- */

  DS.views.reset = function (params) {
    DS.pageTitle = "Set a new password";
    var token = (params && params[0]) || "";
    if (!token) {
      return { title: "Set a new password", html: wrap('<div class="notice warn">This reset link is not valid. Please request a new one.</div><p><a class="btn btn-primary" href="#/forgot">Request a new link</a></p>') };
    }
    var body =
      brandHead("Set a new password", "Choose a new password for your account. The link works once and expires after 30 minutes.") +
      '<form id="resetForm" novalidate>' +
      passwordField("resetPassword", "New password", "new-password") +
      passwordField("resetConfirm", "Confirm new password", "new-password") +
      '<div id="resetMsg" class="notice info" role="status" hidden></div>' +
      '<button type="submit" class="btn btn-primary btn-block btn-lg">Save new password</button>' +
      "</form>";

    return {
      title: "Set a new password",
      full: true,
      html: wrap(body),
      after: function () {
        var form = document.getElementById("resetForm");
        if (!form) return;
        var msg = document.getElementById("resetMsg");
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var password = document.getElementById("resetPassword").value || "";
          var confirm = document.getElementById("resetConfirm").value || "";
          if (password.length < 8) { message(msg, "Password must be at least 8 characters long.", "warn"); return; }
          if (password !== confirm) { message(msg, "The two passwords do not match.", "warn"); return; }
          busy(form, true);
          request("/api/auth/reset", { method: "POST", body: { token: token, password: password, confirmPassword: confirm } })
            .then(function () {
              DS.state.user = null;
              message(msg, "Your password has been updated. You can sign in now.", "good");
              busy(form, false);
              setTimeout(function () { go("#/login"); }, 1400);
            })
            .catch(function (err) { busy(form, false); message(msg, err.message, "warn"); });
        });
      },
    };
  };

  /* ---------------- my account ---------------- */

  function statCards() {
    var s = DS.state;
    var lessons = Object.keys(s.lessons || {}).length;
    var quizzes = Object.keys(s.quizzes || {}).length;
    var videos = Object.keys((s.videos && s.videos.done) || {}).length;
    var practice = Object.keys(s.practice || {}).length;
    var total = DS.TOTAL_TOPICS || 0;
    var moduleCount = 0;
    try { moduleCount = typeof MODULES !== "undefined" ? MODULES.length : 0; } catch (e) { moduleCount = 0; }
    return (
      '<div class="stat-grid">' +
      '<div class="stat"><div class="stat-num">' + lessons + " / " + total + '</div><div class="stat-label">Lessons done</div></div>' +
      '<div class="stat"><div class="stat-num">' + quizzes + " / " + moduleCount + '</div><div class="stat-label">Quiz scores</div></div>' +
      '<div class="stat"><div class="stat-num">' + videos + '</div><div class="stat-label">Videos watched</div></div>' +
      '<div class="stat"><div class="stat-num">' + practice + '</div><div class="stat-label">Practice done</div></div>' +
      "</div>"
    );
  }

  function historyList() {
    var list = (DS.state.history || []).slice(0, 25);
    if (!list.length) return '<p class="muted">No activity yet. Open a lesson, video or quiz to start.</p>';
    var rows = list.map(function (item) {
      var when = "";
      try { when = new Date(item.at).toLocaleString(); } catch (e) { when = item.at; }
      var icon = item.type === "quiz" ? "✅" : item.type === "video" ? "🎬" : "📖";
      return "<li>" + icon + " " + esc(item.label || item.id) + ' <span class="muted small">' + esc(when) + "</span></li>";
    }).join("");
    return '<ul class="history-list">' + rows + "</ul>";
  }

  var LANG_OPTIONS = [
    ["en", "English"], ["hi", "हिंदी"], ["kn", "ಕನ್ನಡ"], ["te", "తెలుగు"], ["ta", "தமிழ்"],
  ];

  DS.views.account = function () {
    if (!signedIn()) { go("#/login"); return { html: "" }; }
    var u = DS.state.user;
    DS.pageTitle = "My account";
    var langOptions = LANG_OPTIONS.map(function (pair) {
      return '<option value="' + pair[0] + '"' + (u.lang === pair[0] ? " selected" : "") + ">" + esc(pair[1]) + "</option>";
    }).join("");

    var body =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>My account</h1><p>Your details, password and learning record.</p></div>' +

      '<div class="card"><h2>Profile</h2>' +
      '<form id="profileForm" novalidate>' +
      '<div class="field"><label for="accName">Full name</label><input class="input" id="accName" value="' + esc(u.name) + '" required /></div>' +
      '<div class="field"><label for="accEmail">Email address</label><input class="input" id="accEmail" type="email" value="' + esc(u.email) + '" disabled /></div>' +
      '<div class="field"><label for="accMobile">Mobile number (optional)</label><input class="input" id="accMobile" type="tel" value="' + esc(u.mobile || "") + '" /></div>' +
      '<div class="field"><label for="accLang">Preferred language</label><select class="select" id="accLang">' + langOptions + "</select></div>" +
      '<div id="profileMsg" class="notice info" role="status" hidden></div>' +
      '<div class="dialog-actions"><button type="submit" class="btn btn-primary">Save changes</button>' +
      '<button type="button" class="btn btn-outline" data-action="logout">Sign out</button></div>' +
      "</form>" +
      '<p class="fineprint">Role: ' + esc(u.role) + " · Joined " + esc((u.createdAt || "").slice(0, 10)) + "</p></div>" +

      '<div class="card mt-3"><h2>Progress</h2>' + statCards() +
      '<p class="muted small">This is saved to your account. Sign in on another device to see it there.</p></div>' +

      '<div class="card mt-3"><h2>Learning history</h2>' + historyList() + "</div>" +

      '<div class="card mt-3"><h2>Change password</h2>' +
      '<form id="passwordForm" novalidate>' +
      '<div class="field"><label for="curPassword">Current password</label><input class="input" id="curPassword" type="password" autocomplete="current-password" required /></div>' +
      passwordField("newPassword", "New password", "new-password") +
      passwordField("newConfirm", "Confirm new password", "new-password") +
      '<div id="passwordMsg" class="notice info" role="status" hidden></div>' +
      '<button type="submit" class="btn btn-primary">Update password</button>' +
      "</form>" +
      '<p class="fineprint">Changing your password signs you out on your other devices.</p></div>' +

      (u.role === "admin" ? '<p class="mt-3"><a class="btn btn-outline" href="#/admin">🛡 Administrator panel</a></p>' : "") +
      "</section></div>";

    return {
      title: "My account",
      html: body,
      after: function () {
        var profileForm = document.getElementById("profileForm");
        var profileMsg = document.getElementById("profileMsg");
        if (profileForm) {
          profileForm.addEventListener("submit", function (event) {
            event.preventDefault();
            var payload = {
              name: (document.getElementById("accName").value || "").trim(),
              mobile: (document.getElementById("accMobile").value || "").trim(),
              lang: document.getElementById("accLang").value,
            };
            busy(profileForm, true);
            request("/api/auth/profile", { method: "PATCH", body: payload })
              .then(function (data) {
                busy(profileForm, false);
                DS.state.user = data.user;
                if (payload.lang !== DS.state.lang) {
                  DS.state.lang = payload.lang;
                  var sel = document.getElementById("langSelect");
                  if (sel) sel.value = payload.lang;
                }
                syncNow();
                DS.refreshChrome();
                message(profileMsg, "Your profile has been saved.", "good");
              })
              .catch(function (err) { busy(profileForm, false); message(profileMsg, err.message, "warn"); });
          });
        }

        var passwordForm = document.getElementById("passwordForm");
        var passwordMsg = document.getElementById("passwordMsg");
        if (passwordForm) {
          passwordForm.addEventListener("submit", function (event) {
            event.preventDefault();
            var current = document.getElementById("curPassword").value || "";
            var next = document.getElementById("newPassword").value || "";
            var confirm = document.getElementById("newConfirm").value || "";
            if (next.length < 8) { message(passwordMsg, "Password must be at least 8 characters long.", "warn"); return; }
            if (next !== confirm) { message(passwordMsg, "The two passwords do not match.", "warn"); return; }
            busy(passwordForm, true);
            request("/api/auth/change-password", { method: "POST", body: { currentPassword: current, newPassword: next, confirmPassword: confirm } })
              .then(function () {
                busy(passwordForm, false);
                passwordForm.reset();
                message(passwordMsg, "Your password has been updated.", "good");
              })
              .catch(function (err) { busy(passwordForm, false); message(passwordMsg, err.message, "warn"); });
          });
        }
      },
    };
  };

  /* ---------------- admin ---------------- */

  function adminUsersTable(users) {
    var rows = users.map(function (u) {
      var p = u.progress || {};
      return (
        "<tr>" +
        "<td><strong>" + esc(u.name) + "</strong><br><span class=\"muted small\">" + esc(u.email) + "</span></td>" +
        '<td><span class="badge ' + (u.role === "admin" ? "good" : "") + '">' + esc(u.role) + "</span></td>" +
        "<td>" + (p.lessons || 0) + "</td><td>" + (p.quizzes || 0) + "</td><td>" + (p.videos || 0) + "</td>" +
        '<td class="small muted">' + esc(p.updatedAt ? String(p.updatedAt).slice(0, 10) : "—") + "</td>" +
        '<td class="admin-actions">' +
        '<button type="button" class="btn btn-quiet btn-sm" data-action="admin-role" data-id="' + u.id + '" data-role="' + (u.role === "admin" ? "user" : "admin") + '">' +
        (u.role === "admin" ? "Make learner" : "Make admin") + "</button>" +
        '<button type="button" class="btn btn-quiet btn-sm" data-action="admin-toggle" data-id="' + u.id + '" data-disabled="' + (u.disabled ? "0" : "1") + '">' +
        (u.disabled ? "Enable" : "Disable") + "</button>" +
        '<button type="button" class="btn btn-quiet btn-sm" data-action="admin-delete" data-id="' + u.id + '" data-name="' + esc(u.name) + '">Delete</button>' +
        "</td></tr>"
      );
    }).join("");
    return (
      '<div class="table-wrap card"><table class="data"><thead><tr>' +
      "<th>Learner</th><th>Role</th><th>Lessons</th><th>Quizzes</th><th>Videos</th><th>Last active</th><th>Actions</th>" +
      "</tr></thead><tbody>" + rows + "</tbody></table></div>"
    );
  }

  function adminModulesTable() {
    var modules = [];
    try { modules = typeof MODULES !== "undefined" ? MODULES : []; } catch (e) { modules = []; }
    var rows = modules.map(function (m) {
      var title = DS.tx ? DS.tx(m, "title") : m.id;
      var hidden = !!(window.DS.moduleHidden && DS.moduleHidden[m.id]);
      return (
        "<tr><td><strong>" + esc(title) + "</strong><br><span class=\"muted small\">" + esc(m.id) + " · " + m.topics.length + " lessons</span></td>" +
        '<td><span class="badge ' + (hidden ? "warn" : "good") + '">' + (hidden ? "Hidden" : "Visible") + "</span></td>" +
        '<td><button type="button" class="btn btn-quiet btn-sm" data-action="admin-module" data-id="' + esc(m.id) + '" data-hidden="' + (hidden ? "0" : "1") + '">' +
        (hidden ? "Show" : "Hide") + "</button></td></tr>"
      );
    }).join("");
    return (
      '<div class="table-wrap card"><table class="data"><thead><tr><th>Module</th><th>State</th><th>Change</th></tr></thead><tbody>' +
      rows + "</tbody></table></div>"
    );
  }

  function loadAdminModules() {
    return request("/api/modules").then(function (data) {
      var map = {};
      (data.modules || []).forEach(function (m) { if (m.hidden) map[m.id] = true; });
      DS.moduleHidden = map;
    }).catch(function () { DS.moduleHidden = DS.moduleHidden || {}; });
  }

  DS.views.admin = function () {
    if (!signedIn()) { go("#/login"); return { html: "" }; }
    var u = DS.state.user;
    if (u.role !== "admin") {
      return {
        title: "Administrator",
        html: wrap('<div class="notice warn">Only an administrator can open this page.</div><p><a class="btn btn-primary" href="#/account">Go to my account</a></p>'),
      };
    }
    DS.pageTitle = "Administrator panel";
    var body =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>🛡 Administrator panel</h1><p>Manage learners, watch progress and control which modules are visible.</p></div>' +
      '<div id="adminStats" class="stat-grid"></div>' +
      '<h2 class="mt-3">Learners</h2><div id="adminUsers"><p class="muted">Loading…</p></div>' +
      '<h2 class="mt-3">Modules</h2><div id="adminModules"><p class="muted">Loading…</p></div>' +
      "</section></div>";

    return {
      title: "Administrator panel",
      html: body,
      after: function () {
        loadAdmin().then(function () {
          var mods = document.getElementById("adminModules");
          if (mods) mods.innerHTML = adminModulesTable();
          var users = document.getElementById("adminUsers");
          if (users) users.innerHTML = adminUsersTable(DS.adminUsers || []);
        });
      },
    };
  };

  function loadAdmin() {
    return Promise.all([request("/api/admin/users"), loadAdminModules()]).then(function (results) {
      var data = results[0] || {};
      DS.adminUsers = data.users || [];
      var stats = data.stats || {};
      var box = document.getElementById("adminStats");
      if (box) {
        box.innerHTML =
          '<div class="stat"><div class="stat-num">' + (stats.users || 0) + '</div><div class="stat-label">Learners</div></div>' +
          '<div class="stat"><div class="stat-num">' + (stats.admins || 0) + '</div><div class="stat-label">Administrators</div></div>' +
          '<div class="stat"><div class="stat-num">' + (stats.activeSessions || 0) + '</div><div class="stat-label">Signed in now</div></div>' +
          '<div class="stat"><div class="stat-num">' + (stats.averageLessons || 0) + '</div><div class="stat-label">Average lessons per learner</div></div>';
      }
    }).catch(function () {
      var users = document.getElementById("adminUsers");
      if (users) users.innerHTML = '<div class="notice warn">Could not load the learner list.</div>';
    });
  }

  DS.handlers["admin-role"] = function (el) {
    request("/api/admin/users/" + el.dataset.id, { method: "PATCH", body: { role: el.dataset.role } })
      .then(function () { return loadAdmin(); })
      .then(function () {
        var users = document.getElementById("adminUsers");
        if (users) users.innerHTML = adminUsersTable(DS.adminUsers || []);
        var mods = document.getElementById("adminModules");
        if (mods) mods.innerHTML = adminModulesTable();
      });
  };
  DS.handlers["admin-toggle"] = function (el) {
    request("/api/admin/users/" + el.dataset.id, { method: "PATCH", body: { disabled: el.dataset.disabled === "1" } })
      .then(function () { return loadAdmin(); })
      .then(function () {
        var users = document.getElementById("adminUsers");
        if (users) users.innerHTML = adminUsersTable(DS.adminUsers || []);
      });
  };
  DS.handlers["admin-delete"] = function (el) {
    if (!window.confirm("Delete the account " + (el.dataset.name || "") + "? This cannot be undone.")) return;
    request("/api/admin/users/" + el.dataset.id, { method: "DELETE" })
      .then(function () { return loadAdmin(); })
      .then(function () {
        var users = document.getElementById("adminUsers");
        if (users) users.innerHTML = adminUsersTable(DS.adminUsers || []);
      });
  };
  DS.handlers["admin-module"] = function (el) {
    var id = el.dataset.id;
    var hidden = el.dataset.hidden === "1";
    request("/api/admin/modules/" + encodeURIComponent(id), { method: "PUT", body: { hidden: hidden } })
      .then(function () { return loadAdminModules(); })
      .then(function () {
        var mods = document.getElementById("adminModules");
        if (mods) mods.innerHTML = adminModulesTable();
      });
  };

  /* ---------------- shared handlers ---------------- */

  DS.handlers["toggle-pw"] = function (el) {
    var input = document.getElementById(el.dataset.target);
    if (!input) return;
    var show = input.type === "password";
    input.type = show ? "text" : "password";
    el.setAttribute("aria-pressed", show ? "true" : "false");
    el.setAttribute("aria-label", show ? "Hide password" : "Show password");
    el.textContent = show ? "🙈" : "👁";
    try { input.focus(); } catch (e) {}
  };
  DS.handlers["guest-start"] = function () {
    setGuestMode(true);
    go("#/");
  };
  DS.handlers["logout"] = function () { logout(); };

  // The header account button opens My account when signed in.
  DS.handlers["open-account"] = function () {
    if (signedIn()) go("#/account");
    else go("#/login");
  };

  /* ---------------- boot ---------------- */

  function firstOpenRedirect() {
    var raw = (location.hash || "").replace(/^#\/?/, "");
    if (raw && raw !== "") return;
    if (DS.state.user || guestMode()) return;
    location.hash = "#/login";
  }

  function start() {
    if (booted) return;
    booted = true;
    var params = new URLSearchParams(location.search);
    refreshMe().then(function () {
      if (params.get("guest") === "1") setGuestMode(true);
      DS.refreshChrome();
      firstOpenRedirect();
      if (DS.state.user) loadAdminModules();
      // Keep the session alive while the tabs is open.
      setInterval(function () { if (DS.state.user) refreshMe(); }, 5 * 60 * 1000);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
