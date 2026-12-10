/* Digital Saathi — practice activities, quiz, progress, help and about. */
(function () {
  "use strict";

  var DS = window.DS;
  if (!DS) return;
  var H = DS.handlers;
  var t = DS.t;
  var tx = DS.tx;
  var esc = DS.esc;
  var qs = DS.qs;

  // Picks the chosen language's short interface string (all five languages).
  function L(en, hindiText) { return DS.tr(en, hindiText); }
  function practiceList() { return DS.practiceBank(); }

  /* ================= PRACTICE ================= */
  var PS = null; // current practice state
  var QS = null; // current quiz state
  var helpSaved = false;

  function findActivity(id) {
    return practiceList().filter(function (a) { return a.id === id; })[0] || null;
  }

  function startPractice(a) {
    PS = {
      id: a.id,
      round: 0,
      selected: null,
      checked: false,
      score: 0,
      answered: {},
      matched: [],
      order: [],
      verdicts: {},
      query: "",
      searched: false,
      wrong: null,
      finished: false,
      message: "",
    };
  }

  function markPracticeDone(id) {
    DS.state.practice[id] = { done: true, date: new Date().toISOString() };
    DS.saveProgress();
  }

  DS.views.practice = function (params) {
    var a = params[0] ? findActivity(params[0]) : null;
    if (params[0] && !a) return DS.views.notFound();

    if (!a) {
      DS.pageTitle = t("practiceHeading");
      var done = Object.keys(DS.state.practice).length;
      var cards = practiceList().map(function (item) {
        var isDone = !!DS.state.practice[item.id];
        return (
          '<article class="act-card">' +
          '<div class="row between"><span class="act-icon" aria-hidden="true">' + item.icon + "</span>" +
          (isDone ? '<span class="badge good">✓ ' + esc(t("completed")) + "</span>" : '<span class="badge">' + esc(L("Activity", "गतिविधि")) + "</span>") +
          "</div>" +
          "<h3>" + esc(item.title) + "</h3>" +
          '<p class="muted">' + esc(item.desc) + "</p>" +
          '<a class="btn btn-outline btn-sm" style="margin-top:auto" href="#/practice/' + item.id + '">' + (isDone ? "↻ " + esc(t("again")) : "▶ " + esc(t("startActivity"))) + "</a>" +
          "</article>"
        );
      }).join("");

      var html =
        '<div class="container"><section class="section">' +
        '<div class="section-head"><h1>' + esc(t("practiceHeading")) + "</h1><p>" + esc(t("practiceIntro")) + "</p></div>" +
        '<div class="card" style="margin-bottom:20px">' + DS.progressBar(done, practiceList().length, done + " / " + practiceList().length + " " + t("practiceDone")) + "</div>" +
        '<div class="grid auto">' + cards + "</div>" +
        "</section></div>";
      return { html: html, title: t("practiceHeading") };
    }

    if (!PS || PS.id !== a.id) startPractice(a);
    DS.pageTitle = a.title;
    var view = withPracticeState(a);

    var html =
      '<div class="container"><section class="section">' +
      '<a class="small" href="#/practice">← ' + esc(t("navPractice")) + "</a>" +
      '<span class="eyebrow mt-2" style="display:inline-block">' + esc(L("Practice activity", "अभ्यास गतिविधि")) + "</span>" +
      "<h1>" + esc(a.title) + "</h1>" +
      '<p class="muted" style="max-width:70ch">' + esc(a.desc) + "</p>" +
      '<div data-activity>' + activityBody(view) + "</div>" +
      "</section></div>";
    return { html: html, title: a.title, crumb: a.title };
  };

  // The activity body reads its live round/selection state from the same
  // object as its content, so copy the current state onto the content object.
  var PRACTICE_STATE = ["round", "selected", "checked", "score", "answered", "matched", "order", "verdicts", "query", "searched", "wrong", "finished", "message"];
  function withPracticeState(a) {
    if (!a || !PS) return a;
    PRACTICE_STATE.forEach(function (key) { a[key] = PS[key]; });
    return a;
  }

  function repaintActivity() {
    var box = qs("[data-activity]");
    var found = PS && findActivity(PS.id);
    if (!box || !found) return;
    var a = withPracticeState(found);
    box.innerHTML = activityBody(a);
    var fb = box.querySelector('[role="status"]');
    if (fb) { fb.setAttribute("tabindex", "-1"); fb.focus(); }
  }

  function feedback(kind, title, text) {
    return (
      '<div class="feedback ' + (kind === "good" ? "good" : "bad") + '" role="status">' +
      "<strong>" + esc(title) + "</strong>" +
      (text ? "<p>" + esc(text) + "</p>" : "") +
      "</div>"
    );
  }

  function completionPanel(a) {
    var next = practiceList()[practiceList().indexOf(a) + 1];
    return (
      '<div class="notice good" role="status" tabindex="-1" style="border-width:0">' +
      "<h2>✓ " + esc(t("wellDone")) + "</h2>" +
      "<p>" + esc(t("activityDone")) + "</p></div>" +
      '<div class="row mt-2">' +
      '<button type="button" class="btn btn-quiet" data-action="act-restart">↻ ' + esc(t("again")) + "</button>" +
      (next
        ? '<a class="btn btn-primary" href="#/practice/' + next.id + '">' + esc(t("next")) + " →</a>"
        : '<a class="btn btn-primary" href="#/practice">' + esc(t("navPractice")) + "</a>") +
      '<a class="btn btn-outline" href="#/quiz">' + esc(t("practiceQuiz")) + "</a>" +
      "</div>"
    );
  }

  function activityBody(a) {
    if (PS && PS.finished) return '<div class="act-card">' + completionPanel(a) + "</div>";
    var inner = "";
    if (a.type === "match") inner = matchBody(a);
    else if (a.type === "search") inner = searchBody(a);
    else if (a.type === "safety-sort") inner = safetyBody(a);
    else if (a.type === "step-order") inner = orderBody(a);
    else inner = choiceBody(a);

    var restart =
      '<div class="row mt-2">' +
      '<button type="button" class="btn btn-quiet btn-sm" data-action="act-restart">↻ ' + esc(t("again")) + "</button>" +
      '<a class="btn btn-quiet btn-sm" href="#/practice">' + esc(t("navPractice")) + "</a></div>";
    return '<div class="act-card">' + inner + restart + "</div>";
  }

  /* --- choice rounds (icon-id, comm-icons, qr-id) --- */
  function choiceBody(a) {
    var round = a.rounds[a.round];
    if (!round) return "";
    var checked = a.checked;
    var isLast = a.round >= a.rounds.length - 1;

    var choices = round.choices.map(function (c, i) {
      var cls = "choice-btn";
      if (checked) {
        if (i === round.answer) cls += " correct";
        else if (i === a.selected) cls += " wrong";
      } else if (a.selected === i) {
        cls += " selected";
      }
      return (
        '<button type="button" class="' + cls + '" data-action="act-choose" data-index="' + i + '"' +
        ' aria-pressed="' + (a.selected === i ? "true" : "false") + '"' + (checked ? " disabled" : "") + ">" +
        '<span class="glyph" aria-hidden="true">' + choiceArt(c) + "</span>" +
        "<span>" + esc(c.label) + "</span></button>"
      );
    }).join("");

    var fb = "";
    if (checked) {
      fb = a.selected === round.answer
        ? feedback("good", "✓ " + t("correct"), round.explain)
        : feedback("bad", "✕ " + t("notQuite"), round.explain);
    }

    var action = "";
    if (checked && a.selected === round.answer) {
      action = isLast
        ? '<button type="button" class="btn btn-green" data-action="act-finish">✓ ' + esc(L("Finish activity", "गतिविधि पूरी करें")) + "</button>"
        : '<button type="button" class="btn btn-primary" data-action="act-next-round">' + esc(t("nextRound")) + " →</button>";
    }

    return (
      '<div class="row between"><span class="quiz-count">' + esc(t("question")) + " " + (a.round + 1) + " " + esc(t("of")) + " " + a.rounds.length + "</span>" +
      (a.finished ? '<span class="badge good">✓ ' + esc(t("activityDone")) + "</span>" : "") + "</div>" +
      '<h3 style="margin-top:10px">' + esc(round.prompt) + "</h3>" +
      '<div class="choice-grid">' + choices + "</div>" +
      fb + action
    );
  }

  function choiceArt(c) {
    if (c.kind === "qr") return '<span aria-hidden="true">' + qrSvg() + "</span>";
    if (c.kind === "lines") return '<span aria-hidden="true">' + barcodeSvg() + "</span>";
    if (c.kind === "photo") return '<span aria-hidden="true">🌸</span>';
    return c.glyph || "•";
  }

  function qrSvg() {
    var cells = [];
    var seed = 11;
    for (var row = 0; row < 9; row++) {
      for (var col = 0; col < 9; col++) {
        var finder = (row < 3 && col < 3) || (row < 3 && col > 5) || (row > 5 && col < 3);
        if (finder) continue;
        seed = (seed * 31 + row * 7 + col * 13 + 5) % 97;
        if (seed % 3 === 0) cells.push('<rect x="' + (col * 10 + 1) + '" y="' + (row * 10 + 1) + '" width="8" height="8" />');
      }
    }
    var corners = [[1, 1], [61, 1], [1, 61]].map(function (p) {
      return '<rect x="' + p[0] + '" y="' + p[1] + '" width="28" height="28" /><rect x="' + (p[0] + 6) + '" y="' + (p[1] + 6) + '" width="16" height="16" fill="#fff" /><rect x="' + (p[0] + 11) + '" y="' + (p[1] + 11) + '" width="6" height="6" />';
    }).join("");
    return '<svg width="76" height="76" viewBox="0 0 90 90" fill="#000" role="img" aria-label="QR code pattern"><rect width="90" height="90" rx="4" fill="#fff" stroke="#000" stroke-width="2" />' + corners + cells.join("") + "</svg>";
  }

  function barcodeSvg() {
    var bars = [4, 2, 6, 2, 3, 7, 2, 4, 2, 6, 3, 2, 5, 2, 4].map(function (w, i) {
      return '<rect x="' + (6 + i * 5.4) + '" y="14" width="' + (w * 0.6) + '" height="48" />';
    }).join("");
    return '<svg width="76" height="76" viewBox="0 0 90 76" fill="#000" role="img" aria-label="Barcode"><rect width="90" height="76" fill="#fff" stroke="#c8d5e0" />' + bars + "</svg>";
  }

  /* --- matching --- */
  function matchBody(a) {
    var pairs = a.pairs;
    var rights = pairs.map(function (p, i) { return { text: p.right, key: i }; });
    // Fixed, stable shuffle so the two columns do not line up.
    var order = [2, 0, 4, 1, 5, 3].filter(function (i) { return i < rights.length; });
    for (var i = 0; i < rights.length; i++) if (order.indexOf(i) === -1) order.push(i);
    var shuffled = order.map(function (i) { return rights[i]; });

    var left = pairs.map(function (p, i) {
      var matched = a.matched.indexOf(i) !== -1;
      var sel = a.selected === i;
      return '<button type="button" class="match-item' + (matched ? " matched" : sel ? " selected" : "") + '" data-action="act-left" data-index="' + i + '"' + (matched ? " disabled" : "") + ">" + esc(p.left) + "</button>";
    }).join("");

    var right = shuffled.map(function (r) {
      var matched = a.matched.indexOf(r.key) !== -1;
      return '<button type="button" class="match-item' + (matched ? " matched" : "") + '" data-action="act-right" data-index="' + r.key + '"' + (matched ? " disabled" : "") + ">" + esc(r.text) + "</button>";
    }).join("");

    var fb = "";
    if (a.message) {
      fb = feedback(a.wrong != null ? "bad" : "good", a.wrong != null ? "✕ " + t("notQuite") : "✓ " + t("correct"), a.message);
    }
    var complete = a.matched.length === pairs.length;

    return (
      '<div class="row between"><span class="quiz-count">' + a.matched.length + " / " + pairs.length + " " + esc(L("matched", "मिलाए")) + "</span>" +
      (complete ? '<span class="badge good">✓ ' + esc(t("matchedAll")) + "</span>" : "") + "</div>" +
      '<p class="muted">' + esc(L("Tap a button on the left, then the job it does on the right.", "बाईं ओर का बटन दबाएँ, फिर दाईं ओर उसका काम चुनें।")) + "</p>" +
      '<div class="match-cols">' +
      '<div class="match-col"><h4>' + esc(L("Buttons", "बटन")) + "</h4>" + left + "</div>" +
      '<div class="match-col"><h4>' + esc(L("What they do", "उनका काम")) + "</h4>" + right + "</div>" +
      "</div>" + fb +
      (complete ? '<button type="button" class="btn btn-green" data-action="act-finish">✓ ' + esc(L("Finish activity", "गतिविधि पूरी करें")) + "</button>" : "")
    );
  }

  /* --- simulated search --- */
  function searchBody(a) {
    var q = (PS.query || "").toLowerCase().trim();
    var results = [];
    if (PS.searched && q) {
      results = a.results.filter(function (r) {
        var hay = (r.title + " " + r.url + " " + r.snippet + " " + r.id).toLowerCase();
        return q.split(/\s+/).some(function (word) { return word.length > 2 && hay.indexOf(word) !== -1; }) || hay.indexOf(q) !== -1;
      });
    }

    var list = "";
    if (PS.searched && q && !results.length) {
      list = '<p class="notice warn">' + esc(t("noResults")) + "</p>";
    } else if (results.length) {
      list = '<div class="search-results">' + results.map(function (r) {
        return (
          '<div class="result"><h4>' + esc(r.title) + "</h4>" +
          '<span class="url">' + esc(r.url) + "</span>" +
          "<p>" + esc(r.snippet) + "</p>" +
          '<div class="mt-2"><button type="button" class="btn btn-outline btn-sm" data-action="act-search-pick" data-id="' + r.id + '">' + esc(t("thisOne")) + "</button></div></div>"
        );
      }).join("") + "</div>";
    } else {
      list = '<p class="muted">' + esc(t("typeToSearch")) + "</p>";
    }

    var fb = "";
    if (PS.message) fb = feedback(PS.wrong ? "bad" : "good", PS.wrong ? "✕ " + t("notQuite") : "✓ " + t("correct"), PS.message);

    return (
      '<p><strong>' + esc(L("Your task:", "आपका काम:")) + "</strong> " + esc(a.task) + "</p>" +
      '<form data-search-form class="searchbox" role="search">' +
      '<label class="sr-only" for="simsearch">' + esc(t("searchPlaceholder")) + "</label>" +
      '<input class="input" id="simsearch" data-search-input value="' + esc(PS.query) + '" placeholder="' + esc(t("searchPlaceholder")) + '" autocomplete="off" />' +
      '<button type="submit" class="btn btn-primary">🔍 ' + esc(t("searchButton")) + "</button>" +
      "</form>" +
      '<p class="fineprint">' + esc(L("This is a pretend search with five sample websites. It does not use the real internet.", "यह पाँच नमूना वेबसाइटों वाली काल्पनिक खोज है। यह असली इंटरनेट का उपयोग नहीं करती।")) + "</p>" +
      list + fb +
      (PS.finished ? '<div class="notice good">✓ ' + esc(t("activityDone")) + "</div>" : "")
    );
  }

  /* --- safe or suspicious --- */
  function safetyBody(a) {
    var doneCount = Object.keys(PS.verdicts).length;
    var cards = a.messages.map(function (m, i) {
      var chosen = PS.verdicts[i];
      var answered = !!chosen;
      var ok = chosen === m.verdict;
      var cls = "message-card" + (answered ? (ok ? " safe" : " scam") : "");
      return (
        '<div class="' + cls + '">' +
        '<div class="sender">' + esc(m.sender) + "</div>" +
        '<p class="body">“' + esc(m.body) + "”</p>" +
        (answered
          ? '<div class="feedback ' + (ok ? "good" : "bad") + '" role="status"><strong>' + (ok ? "✓ " + t("correct") : "✕ " + t("notQuite")) +
            " — " + esc(m.verdict === "scam" ? t("suspicious") : t("safe")) + "</strong><p>" + esc(m.reason) + "</p></div>"
          : '<div class="row"><button type="button" class="btn btn-outline btn-sm" data-action="act-verdict" data-index="' + i + '" data-verdict="safe">✅ ' + esc(t("safe")) + '</button><button type="button" class="btn btn-quiet btn-sm" data-action="act-verdict" data-index="' + i + '" data-verdict="scam">⚠️ ' + esc(t("suspicious")) + "</button></div>") +
        "</div>"
      );
    }).join("");

    var complete = doneCount === a.messages.length;
    return (
      '<div class="row between"><span class="quiz-count">' + doneCount + " / " + a.messages.length + "</span>" +
      (complete ? '<span class="badge good">✓ ' + esc(t("activityDone")) + "</span>" : "") + "</div>" +
      '<p class="muted">' + esc(L("Read each message and choose whether it is safe or suspicious.", "हर संदेश पढ़ें और चुनें कि वह सुरक्षित है या संदिग्ध।")) + "</p>" +
      cards +
      (complete ? '<button type="button" class="btn btn-green" data-action="act-finish">✓ ' + esc(L("Finish activity", "गतिविधि पूरी करें")) + "</button>" : "")
    );
  }

  /* --- step ordering --- */
  function orderBody(a) {
    var round = a.rounds[PS.round];
    if (!round) return "";
    var steps = round.steps;
    var display = [2, 0, 3, 1, 4].filter(function (i) { return i < steps.length; });
    for (var i = 0; i < steps.length; i++) if (display.indexOf(i) === -1) display.push(i);

    var buttons = display.map(function (idx) {
      var used = PS.order.indexOf(idx) !== -1;
      var wrong = PS.wrong === idx;
      return '<button type="button" class="match-item' + (used ? " matched" : "") + (wrong ? " selected" : "") + '" data-action="act-step" data-index="' + idx + '"' + (used ? " disabled" : "") + ">" + esc(steps[idx]) + "</button>";
    }).join("");

    var chosen = PS.order.map(function (idx, n) {
      return '<li style="margin-bottom:6px"><strong>' + (n + 1) + ".</strong> " + esc(steps[idx]) + "</li>";
    }).join("");

    var complete = PS.order.length === steps.length;
    var fb = PS.message ? feedback(PS.wrong != null ? "bad" : "good", PS.wrong != null ? "✕ " + t("notQuite") : "✓ " + t("correct"), PS.message) : "";

    return (
      '<div class="row between"><span class="quiz-count">' + esc(L("Order", "क्रम")) + " " + (PS.round + 1) + " " + esc(t("of")) + " " + a.rounds.length + "</span></div>" +
      '<h3 style="margin-top:10px">' + esc(round.prompt) + "</h3>" +
      '<p class="muted">' + esc(t("chooseOrder")) + "</p>" +
      (chosen ? '<ol style="padding-left:1.2em;margin-bottom:14px">' + chosen + "</ol>" : "") +
      '<div class="stack-sm">' + buttons + "</div>" + fb +
      (complete
        ? (PS.round >= a.rounds.length - 1
          ? '<button type="button" class="btn btn-green" data-action="act-finish">✓ ' + esc(L("Finish activity", "गतिविधि पूरी करें")) + "</button>"
          : '<button type="button" class="btn btn-primary" data-action="act-next-round">' + esc(t("nextRound")) + " →</button>")
        : "")
    );
  }

  /* --- practice handlers --- */
  H["act-choose"] = function (el) {
    var a = findActivity(PS.id);
    var round = a.rounds[PS.round];
    if (PS.checked) return;
    PS.selected = Number(el.dataset.index);
    PS.checked = true;
    if (PS.selected === round.answer) PS.score += 1;
    PS.wrong = PS.selected === round.answer ? null : PS.selected;
    repaintActivity();
  };

  H["act-next-round"] = function () {
    PS.round += 1;
    PS.selected = null;
    PS.checked = false;
    PS.wrong = null;
    PS.order = [];
    PS.message = "";
    repaintActivity();
  };

  H["act-finish"] = function () {
    PS.finished = true;
    markPracticeDone(PS.id);
    repaintActivity();
  };

  H["act-restart"] = function () {
    var a = findActivity(PS.id);
    startPractice(a);
    repaintActivity();
  };

  H["act-left"] = function (el) {
    PS.selected = Number(el.dataset.index);
    PS.message = "";
    PS.wrong = null;
    repaintActivity();
  };

  H["act-right"] = function (el) {
    var a = findActivity(PS.id);
    if (PS.selected == null) {
      PS.message = L("First choose a button on the left.", "पहले बाईं ओर से एक बटन चुनें।");
      PS.wrong = -1;
      repaintActivity();
      return;
    }
    var rightKey = Number(el.dataset.index);
    if (rightKey === PS.selected) {
      if (PS.matched.indexOf(rightKey) === -1) PS.matched.push(rightKey);
      PS.message = a.pairs[rightKey].left + " — " + a.pairs[rightKey].right;
      PS.wrong = null;
      PS.selected = null;
    } else {
      PS.message = L("Not the right job for that button. Try again.", "यह बटन उस काम के लिए नहीं है। फिर कोशिश करें।");
      PS.wrong = rightKey;
    }
    repaintActivity();
  };

  H["act-search-pick"] = function (el) {
    var a = findActivity(PS.id);
    if (el.dataset.id === a.expected) {
      PS.message = L("Correct. cybercrime.gov.in is the official portal for reporting online fraud.", "सही। cybercrime.gov.in ऑनलाइन धोखाधड़ी की शिकायत का सरकारी पोर्टल है।");
      PS.wrong = null;
      if (!PS.finished) { PS.finished = true; markPracticeDone(PS.id); }
    } else {
      PS.message = L("That is a useful website, but not the one for reporting fraud. Read the descriptions again.", "यह उपयोगी वेबसाइट है, पर धोखाधड़ी की शिकायत के लिए नहीं। विवरण फिर पढ़ें।");
      PS.wrong = el.dataset.id;
    }
    repaintActivity();
  };

  H["act-verdict"] = function (el) {
    var a = findActivity(PS.id);
    var index = Number(el.dataset.index);
    PS.verdicts[index] = el.dataset.verdict;
    if (Object.keys(PS.verdicts).length === a.messages.length) {
      markPracticeDone(PS.id);
    }
    repaintActivity();
  };

  H["act-step"] = function (el) {
    var a = findActivity(PS.id);
    var round = a.rounds[PS.round];
    var index = Number(el.dataset.index);
    if (index === PS.order.length) {
      PS.order.push(index);
      PS.message = "";
      PS.wrong = null;
    } else {
      PS.message = L("That step comes later. Look for the step that comes next.", "यह चरण बाद में आता है। अगला चरण खोजें।");
      PS.wrong = index;
    }
    if (PS.order.length === round.steps.length) {
      PS.message = L("Correct order! Well done.", "सही क्रम! बहुत बढ़िया।");
      PS.wrong = null;
      if (PS.round >= a.rounds.length - 1) markPracticeDone(PS.id);
    }
    repaintActivity();
  };

  document.addEventListener("submit", function (event) {
    var form = event.target.closest && event.target.closest("[data-search-form]");
    if (!form) return;
    event.preventDefault();
    var input = form.querySelector("[data-search-input]");
    PS.query = input ? input.value : "";
    PS.searched = true;
    PS.message = "";
    PS.wrong = null;
    repaintActivity();
    var again = qs("[data-search-input]");
    if (again) again.focus();
  });

  /* ================= QUIZ ================= */
  function questionsFor(id) { return DS.quizBank(id); }

  function startQuiz(moduleId) {
    QS = {
      moduleId: moduleId,
      index: 0,
      selected: null,
      checked: false,
      answers: [],
      finished: false,
    };
  }

  DS.views.quiz = function (params) {
    if (!params[0]) {
      DS.pageTitle = t("quizHeading");
      var cards = MODULES.map(function (m) {
        var rec = DS.state.quizzes[m.id];
        var total = questionsFor(m.id).length;
        return (
          '<article class="act-card">' +
          '<div class="row between"><span class="act-icon" aria-hidden="true">' + m.icon + "</span>" +
          (rec ? '<span class="badge good">' + esc(t("bestScore")) + ": " + rec.best + " / " + rec.total + "</span>" : '<span class="badge">' + total + " " + esc(L("questions", "प्रश्न")) + "</span>") +
          "</div>" +
          "<h3>" + esc(tx(m, "title")) + "</h3>" +
          '<p class="muted">' + esc(tx(m, "subtitle")) + "</p>" +
          '<a class="btn btn-primary btn-sm" style="margin-top:auto" href="#/quiz/' + m.id + '">' + (rec ? "↻ " + esc(t("retake")) : "▶ " + esc(t("startQuiz"))) + "</a>" +
          "</article>"
        );
      }).join("");

      var html =
        '<div class="container"><section class="section">' +
        '<div class="section-head"><h1>' + esc(t("quizHeading")) + "</h1><p>" + esc(t("quizIntro")) + "</p></div>" +
        '<div class="grid auto">' + cards + "</div>" +
        '<div class="notice info mt-3">' + esc(t("saveNotice")) + "</div>" +
        "</section></div>";
      return { html: html, title: t("quizHeading") };
    }

    var m = DS.findModule(params[0]);
    if (!m) return DS.views.notFound();
    var questions = questionsFor(m.id);
    if (!questions.length) return DS.views.notFound();

    if (!QS || QS.moduleId !== m.id) startQuiz(m.id);
    DS.pageTitle = tx(m, "title") + " – " + t("quizHeading");
    if (QS.finished && !QS.saved) { QS.saved = true; saveQuizResult(m.id); }

    var html =
      '<div class="container"><section class="section">' +
      '<a class="small" href="#/quiz">← ' + esc(t("quizHeading")) + "</a>" +
      '<h1 class="mt-2">' + esc(tx(m, "title")) + "</h1>" +
      '<div data-quiz>' + quizBody(m, questions) + "</div>" +
      "</section></div>";
    return { html: html, title: tx(m, "title") };
  };

  function saveQuizResult(moduleId) {
    var total = questionsFor(moduleId).length;
    var score = QS.answers.filter(function (v, i) { return v === questionsFor(moduleId)[i].answer; }).length;
    var prev = DS.state.quizzes[moduleId] || { best: 0, attempts: 0, total: total };
    DS.state.quizzes[moduleId] = {
      best: Math.max(prev.best || 0, score),
      total: total,
      attempts: (prev.attempts || 0) + 1,
      last: score,
      date: new Date().toISOString(),
    };
    var quizModule = DS.findModule(moduleId);
    if (DS.logHistory) {
      DS.logHistory("quiz", moduleId, (quizModule ? DS.tx(quizModule, "title") : moduleId) + " — " + score + "/" + total);
    }
    DS.saveProgress();
  }

  function repaintQuiz() {
    var box = qs("[data-quiz]");
    var m = QS && DS.findModule(QS.moduleId);
    if (!box || !m) return;
    box.innerHTML = quizBody(m, questionsFor(m.id));
    var heading = box.querySelector("[data-quiz-focus]");
    if (heading) { heading.setAttribute("tabindex", "-1"); heading.focus(); }
  }

  function quizBody(m, questions) {
    if (QS.finished) return quizResult(m, questions);

    var q = questions[QS.index];
    var letters = "ABCD";
    var options = q.options.map(function (opt, i) {
      var cls = "opt";
      if (QS.checked) {
        if (i === q.answer) cls += " correct";
        else if (i === QS.selected) cls += " wrong";
      } else if (QS.selected === i) {
        cls += " selected";
      }
      return (
        '<button type="button" class="' + cls + '" data-action="quiz-select" data-index="' + i + '"' +
        ' aria-pressed="' + (QS.selected === i ? "true" : "false") + '"' + (QS.checked ? " disabled" : "") + ">" +
        '<span class="opt-letter">' + letters[i] + "</span><span>" + esc(opt) + "</span></button>"
      );
    }).join("");

    var fb = "";
    if (QS.checked) {
      var ok = QS.selected === q.answer;
      fb =
        '<div class="feedback ' + (ok ? "good" : "bad") + '" role="status" data-quiz-focus tabindex="-1">' +
        "<strong>" + (ok ? "✓ " + t("correct") : "✕ " + t("notQuite")) + "</strong>" +
        "<p>" + esc(q.explain) + "</p>" +
        (ok ? "" : "<p><strong>" + esc(t("correctAnswerIs")) + ":</strong> " + esc(letters[q.answer] + ") " + q.options[q.answer]) + "</p>") +
        "</div>";
    }

    var isLast = QS.index === questions.length - 1;
    var action = QS.checked
      ? '<button type="button" class="btn btn-primary btn-lg" data-action="quiz-next">' + (isLast ? esc(t("seeResult")) : esc(t("nextQuestion"))) + " →</button>"
      : '<button type="button" class="btn btn-primary btn-lg" data-action="quiz-submit"' + (QS.selected == null ? " disabled" : "") + ">" + esc(t("submitAnswer")) + "</button>";

    return (
      '<div class="quiz-top">' +
      '<span class="quiz-count">' + esc(t("question")) + " " + (QS.index + 1) + " " + esc(t("of")) + " " + questions.length + "</span>" +
      '<span class="badge">' + esc(L("Score so far", "अब तक अंक")) + ": " + QS.answers.filter(function (v, i) { return v === questions[i].answer; }).length + "</span>" +
      "</div>" +
      '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round((QS.index / questions.length) * 100) + '"><span style="width:' + Math.round((QS.index / questions.length) * 100) + '%"></span></div>' +
      '<div class="card" style="margin-top:18px">' +
      '<h2 style="font-size:1.3rem">' + esc(q.q) + "</h2>" +
      '<div class="opt-list">' + options + "</div>" +
      fb + action +
      "</div>"
    );
  }

  function quizResult(m, questions) {
    var score = QS.answers.filter(function (v, i) { return v === questions[i].answer; }).length;
    var pct = Math.round((score / questions.length) * 100);
    var message = pct === 100
      ? L("Perfect score! You know this module very well.", "पूरे अंक! आप यह मॉड्यूल अच्छी तरह जानते हैं।")
      : pct >= 70
        ? L("Very good. Review the answers you missed and try again when ready.", "बहुत अच्छा। छूटे उत्तर देखें और जब मन करे फिर प्रयास करें।")
        : L("Good effort. Read the lessons again slowly, then retake the quiz. Learning takes time.", "अच्छा प्रयास। पाठ फिर धीरे पढ़ें, फिर प्रश्नोत्तरी दोबारा दें। समय लगना स्वाभाविक है।");

    var review = questions.map(function (q, i) {
      var chosen = QS.answers[i];
      var ok = chosen === q.answer;
      return (
        '<li class="result"><h4>' + (ok ? "✓ " : "✕ ") + esc(q.q) + "</h4>" +
        "<p>" + esc(L("Your answer", "आपका उत्तर")) + ": " + esc(chosen != null ? q.options[chosen] : L("not answered", "नहीं दिया")) + "</p>" +
        (ok ? "" : "<p><strong>" + esc(L("Correct answer", "सही उत्तर")) + ":</strong> " + esc(q.options[q.answer]) + "</p>") +
        '<p class="small muted">' + esc(q.explain) + "</p></li>"
      );
    }).join("");

    return (
      '<div class="card center">' +
      '<div class="score-ring" style="--pct:' + pct + '" role="img" aria-label="' + score + " out of " + questions.length + '"><span>' + score + " / " + questions.length + "</span></div>" +
      "<h2>" + esc(t("yourScore")) + ": " + pct + "%</h2>" +
      "<p>" + esc(message) + "</p>" +
      '<p class="badge good">' + esc(t("quizSaved")) + "</p>" +
      '<div class="btn-row mt-2" style="justify-content:center">' +
      '<button type="button" class="btn btn-primary" data-action="quiz-retake">↻ ' + esc(t("retake")) + "</button>" +
      '<a class="btn btn-quiet" href="#/quiz">' + esc(t("navQuiz")) + "</a>" +
      '<a class="btn btn-outline" href="#/progress">📈 ' + esc(t("navProgress")) + "</a>" +
      "</div></div>" +
      "<h2 class=\"mt-3\">" + esc(L("Review your answers", "अपने उत्तर देखें")) + "</h2>" +
      '<ol class="search-results" style="padding:0;list-style:none">' + review + "</ol>"
    );
  }

  H["quiz-select"] = function (el) {
    if (QS.checked) return;
    QS.selected = Number(el.dataset.index);
    repaintQuiz();
  };

  H["quiz-submit"] = function () {
    if (QS.selected == null) return;
    QS.checked = true;
    QS.answers[QS.index] = QS.selected;
    repaintQuiz();
  };

  H["quiz-next"] = function () {
    var questions = questionsFor(QS.moduleId);
    if (QS.index >= questions.length - 1) {
      QS.finished = true;
      if (!QS.saved) { QS.saved = true; saveQuizResult(QS.moduleId); }
      repaintQuiz();
      var box = qs("[data-quiz]");
      var ring = box && box.querySelector(".score-ring");
      if (ring) { ring.setAttribute("tabindex", "-1"); ring.focus(); }
      return;
    }
    QS.index += 1;
    QS.selected = null;
    QS.checked = false;
    repaintQuiz();
    window.scrollTo(0, 0);
  };

  H["quiz-retake"] = function () {
    startQuiz(QS.moduleId);
    repaintQuiz();
    window.scrollTo(0, 0);
  };

  /* ================= PROGRESS ================= */
  DS.views.progress = function () {
    DS.pageTitle = t("progressHeading");
    var done = DS.allTopics().filter(function (x) { return !!DS.state.lessons[x.topic.id]; }).length;
    var total = DS.TOTAL_TOPICS;
    var activities = Object.keys(DS.state.practice).length;
    var quizzesTaken = Object.keys(DS.state.quizzes).length;
          var name = DS.state.user && DS.state.user.name ? DS.state.user.name : DS.state.account && DS.state.account.name ? DS.state.account.name : t("guest");

    var lastHit = DS.state.last ? DS.findTopic(DS.state.last) : null;
    if (!lastHit) {
      var firstOpen = DS.allTopics().filter(function (x) { return !DS.state.lessons[x.topic.id]; })[0];
      lastHit = firstOpen || DS.allTopics()[0];
    }

    var moduleRows = MODULES.map(function (m) {
      var md = DS.moduleDone(m);
      return (
        "<tr><td><strong>" + esc(tx(m, "title")) + "</strong></td>" +
        "<td>" + md + " / " + m.topics.length + "</td>" +
        '<td style="min-width:160px">' + DS.progressBar(md, m.topics.length, "") + "</td>" +
        '<td><a class="btn btn-quiet btn-sm" href="#/learn/' + m.id + '">' + esc(L("Open", "खोलें")) + "</a></td></tr>"
      );
    }).join("");

    var quizRows = MODULES.map(function (m) {
      var rec = DS.state.quizzes[m.id];
      return (
        "<tr><td><strong>" + esc(tx(m, "title")) + "</strong></td>" +
        "<td>" + (rec ? rec.best + " / " + rec.total : '<span class="muted">' + esc(t("noQuizYet")) + "</span>") + "</td>" +
        "<td>" + (rec ? rec.attempts : "0") + "</td>" +
        '<td><a class="btn btn-quiet btn-sm" href="#/quiz/' + m.id + '">' + (rec ? esc(t("retake")) : esc(t("startQuiz"))) + "</a></td></tr>"
      );
    }).join("");

    var html =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>' + esc(t("progressHeading")) + "</h1><p>" + esc(t("progressIntro")) + "</p></div>" +
      '<div class="card" style="margin-bottom:18px"><div class="row between">' +
      "<div><h2 class=\"mb-0\">" + esc(L("Hello", "नमस्ते")) + ", " + esc(name) + "</h2>" +
      '<p class="muted mb-0">' + (DS.state.user ? esc(L("Your learning is saved to your account and follows you to any device.", "आपकी सीख आपके खाते में सहेजी जाती है और हर डिवाइस पर दिखती है।")) : DS.state.account ? esc(L("Your learning is saved on this device. Sign in to keep it safe.", "आपकी सीख इसी डिवाइस पर सहेजी गई है। सुरक्षित रखने के लिए साइन इन करें।")) : esc(L("You are learning as a guest. You can add your name any time.", "आप अतिथि के रूप में सीख रहे हैं। कभी भी नाम जोड़ सकते हैं।"))) + "</p></div>" +
      '<button type="button" class="btn btn-outline btn-sm" data-action="open-account">👤 ' + esc(t("account")) + "</button>" +
      "</div></div>" +

      '<div class="stat-grid">' +
      '<div class="stat"><div class="stat-num">' + done + " / " + total + '</div><div class="stat-label">' + esc(t("lessonsDone")) + "</div></div>" +
      '<div class="stat"><div class="stat-num">' + (total - done) + '</div><div class="stat-label">' + esc(t("lessonsLeft")) + "</div></div>" +
      '<div class="stat"><div class="stat-num">' + activities + " / " + practiceList().length + '</div><div class="stat-label">' + esc(t("practiceDone")) + "</div></div>" +
      '<div class="stat"><div class="stat-num">' + quizzesTaken + " / " + MODULES.length + '</div><div class="stat-label">' + esc(t("quizScores")) + "</div></div>" +
      "</div>" +

      '<div class="card mt-3"><h2>' + esc(t("overall")) + "</h2>" +
      DS.progressBar(done, total, done + " " + t("of") + " " + total + " " + t("topics")) +
      (done === 0 ? '<p class="muted mt-2">' + esc(t("nothingYet")) + "</p>" : "") +
      "</div>" +

      '<div class="card mt-3"><h2>' + esc(t("continueWhere")) + "</h2>" +
      "<p><strong>" + esc(tx(lastHit.module, "title")) + "</strong><br>" + esc(tx(lastHit.topic, "title")) + "</p>" +
      '<a class="btn btn-primary" href="#/lesson/' + lastHit.topic.id + '">▶ ' + esc(t("continueLearning")) + "</a>" +
      "</div>" +

      '<h2 class="mt-3">' + esc(t("moduleProgress")) + "</h2>" +
      '<div class="table-wrap card"><table class="data"><thead><tr><th>' + esc(L("Module", "मॉड्यूल")) + "</th><th>" + esc(t("lessonsDone")) + "</th><th>" + esc(t("overall")) + "</th><th></th></tr></thead><tbody>" + moduleRows + "</tbody></table></div>" +

      '<h2 class="mt-3">' + esc(t("quizScores")) + "</h2>" +
      '<div class="table-wrap card"><table class="data"><thead><tr><th>' + esc(L("Module", "मॉड्यूल")) + "</th><th>" + esc(t("bestScore")) + "</th><th>" + esc(t("attempts")) + "</th><th></th></tr></thead><tbody>" + quizRows + "</tbody></table></div>" +

      '<div class="row between mt-3">' +
      '<span class="small muted">' + esc(t("saveNotice")) + "</span>" +
      '<button type="button" class="btn btn-quiet btn-sm" data-action="reset-progress">🗑 ' + esc(t("resetProgress")) + "</button>" +
      "</div>" +
      "</section></div>";

    return { html: html, title: t("progressHeading") };
  };

  H["reset-progress"] = function () {
    if (!window.confirm(t("resetConfirm"))) return;
    DS.state.lessons = {};
    DS.state.quizzes = {};
    DS.state.practice = {};
    DS.state.last = null;
    DS.saveProgress();
    DS.render();
    var main = qs("#main");
    if (main) {
      var note = document.createElement("div");
      note.className = "container";
      note.innerHTML = '<div class="notice good" role="status" style="margin-top:16px">' + esc(t("resetDone")) + "</div>";
      main.insertBefore(note, main.firstChild);
    }
  };

  /* ================= HELP ================= */
  DS.views.help = function () {
    DS.pageTitle = t("helpHeading");
    var account = DS.state.account || {};

    var faqGroups = DS.helpFaq();
    var faq = faqGroups.map(function (group) {
      return (
        '<h3 class="mt-3">' + esc(group.group) + "</h3>" +
        group.items.map(function (item, i) {
          var open = group === faqGroups[0] && i === 0 ? " open" : "";
          return '<details class="faq"' + open + "><summary>" + esc(item.q) + "</summary>" +
            '<div class="faq-body"><p>' + esc(item.a) + "</p></div></details>";
        }).join("")
      );
    }).join("");

    var steps = DS.helpSteps().map(function (s) {
      return '<div class="card"><h3>' + esc(s.title) + '</h3><p class="muted mb-0">' + esc(s.body) + "</p></div>";
    }).join("");

    var notes = DS.getNotes();
    var notesList = notes.length
      ? '<div class="stack-sm">' + notes.map(function (n) {
        return '<div class="result"><h4>' + esc(n.topic || L("Help request", "सहायता अनुरोध")) + "</h4>" +
          "<p>" + esc(n.description) + "</p>" +
          '<p class="small muted">' + esc(n.name || "") + " · " + esc(new Date(n.date).toLocaleString()) + "</p></div>";
      }).join("") + "</div>"
      : '<p class="muted">' + esc(L("No requests saved yet.", "अभी कोई अनुरोध सहेजा नहीं गया।")) + "</p>";

    var html =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>' + esc(t("helpHeading")) + "</h1><p>" + esc(t("helpIntro")) + "</p></div>" +

      '<div class="notice info" style="margin-bottom:20px"><strong>💬 ' + esc(L("How to get help", "मदद कैसे लें")) + "</strong>" +
      '<p class="mb-0 mt-2">' + esc(L("This portal has no connected support server, so the form below saves a note on this device only. Nobody receives it automatically. For fraud, call 1930 or visit cybercrime.gov.in.", "इस पोर्टल से कोई सहायता सर्वर जुड़ा नहीं है, इसलिए नीचे दिया फ़ॉर्म केवल इस डिवाइस पर नोट सहेजता है। कोई इसे अपने आप प्राप्त नहीं करता। धोखाधड़ी के लिए 1930 पर कॉल करें या cybercrime.gov.in देखें।")) + "</p></div>" +

      '<div class="grid auto" style="margin-bottom:20px">' + steps + "</div>" +

      "<h2>" + esc(t("faqHeading")) + "</h2>" + faq +

      '<h2 class="mt-3">' + esc(t("supportHeading")) + "</h2>" +
      '<div class="grid two">' +
      '<div class="card">' +
      "<p>" + esc(t("supportText")) + "</p>" +
      '<form data-help-form>' +
      '<div class="field"><label for="helpName">' + esc(t("nameLabel")) + '</label><input class="input" id="helpName" name="name" value="' + esc(account.name || "") + '" autocomplete="name" /></div>' +
      '<div class="field"><label for="helpTopic">' + esc(t("topicLabel")) + '</label><select class="input" id="helpTopic" name="topic">' +
      MODULES.map(function (m) { return '<option value="' + esc(tx(m, "title")) + '">' + esc(tx(m, "title")) + "</option>"; }).join("") +
      '<option value="' + esc(L("Something else", "कुछ और")) + '">' + esc(L("Something else", "कुछ और")) + "</option>" +
      "</select></div>" +
      '<div class="field"><label for="helpDesc">' + esc(t("descLabel")) + '</label><textarea class="input" id="helpDesc" name="description" rows="4"></textarea>' +
      '<span class="hint">' + esc(L("Write what you were doing and what the phone showed.", "लिखें कि आप क्या कर रहे थे और फ़ोन पर क्या दिखा।")) + "</span></div>" +
      '<button type="submit" class="btn btn-primary">💾 ' + esc(t("submitRequest")) + "</button>" +
      "</form>" +
      (helpSaved ? '<div class="notice good mt-2" role="status"><strong>✓ ' + esc(L("Saved", "सहेजा गया")) + "</strong><p class=\"mb-0 mt-2\">" + esc(t("formSaved")) + "</p></div>" : "") +
      '<p class="fineprint">' + esc(L("Never write your OTP, PIN, password or full bank details in this note.", "इस नोट में कभी अपना ओटीपी, पिन, पासवर्ड या पूरा बैंक विवरण न लिखें।")) + "</p>" +
      "</div>" +

      '<div class="stack">' +
      '<div class="card"><h3>📞 ' + esc(t("supportInfo")) + "</h3>" +
      "<ul style=\"padding-left:1.2em\">" +
      "<li><strong>1930</strong> — " + esc(L("National cyber crime financial fraud helpline", "राष्ट्रीय साइबर अपराध वित्तीय धोखाधड़ी हेल्पलाइन")) + "</li>" +
      "<li><strong>112</strong> — " + esc(L("National emergency number", "राष्ट्रीय आपातकालीन नंबर")) + "</li>" +
      "<li><strong>cybercrime.gov.in</strong> — " + esc(L("Official portal to report online fraud", "ऑनलाइन धोखाधड़ी की शिकायत का सरकारी पोर्टल")) + "</li>" +
      "</ul>" +
      '<p class="small muted mb-0">' + esc(t("helplineNote")) + "</p></div>" +
      '<div class="card"><h3>✉️ ' + esc(L("Portal contact", "पोर्टल संपर्क")) + "</h3><p class=\"muted\">" + esc(t("noContact")) + "</p></div>" +
      "</div></div>" +

      '<h2 class="mt-3">' + esc(t("myNotes")) + "</h2>" + notesList +
      "</section></div>";

    return { html: html, title: t("helpHeading") };
  };

  document.addEventListener("submit", function (event) {
    var form = event.target.closest && event.target.closest("[data-help-form]");
    if (!form) return;
    event.preventDefault();
    var name = (qs("#helpName") && qs("#helpName").value || "").trim();
    var topic = qs("#helpTopic") ? qs("#helpTopic").value : "";
    var text = (qs("#helpDesc") && qs("#helpDesc").value || "").trim();
    if (!name || !text) {
      var missing = !name ? qs("#helpName") : qs("#helpDesc");
      if (missing) {
        missing.setAttribute("aria-invalid", "true");
        missing.focus();
        missing.style.borderColor = "#a32b2b";
      }
      return;
    }
    DS.addNote({ name: name, topic: topic, description: text, date: new Date().toISOString() });
    helpSaved = true;
    DS.render();
    var notice = qs(".notice.good");
    if (notice) { notice.setAttribute("tabindex", "-1"); notice.focus(); }
  });

  /* ================= ABOUT ================= */
  DS.views.about = function () {
    DS.pageTitle = t("aboutHeading");
    var objects = [
      L("Teach smartphone and internet basics in very simple language, with pictures and practice.", "स्मार्टफ़ोन और इंटरनेट की बुनियादी बातें आसान भाषा, चित्रों और अभ्यास के साथ सिखाना।"),
      L("Help senior citizens do everyday tasks independently: calls, bills, tickets and messages.", "वरिष्ठ नागरिकों को रोज़ के काम खुद करने में मदद करना: कॉल, बिल, टिकट और संदेश।"),
      L("Build confidence and awareness about online fraud, OTP safety and fake links.", "ऑनलाइन धोखाधड़ी, ओटीपी सुरक्षा और नकली लिंक के बारे में जागरूकता बढ़ाना।"),
      L("Provide accessible tools: large text, high contrast, read aloud and keyboard navigation.", "सुगम साधन देना: बड़े अक्षर, अधिक स्पष्टता, सुनकर पढ़ना और कीबोर्ड से चलाना।"),
      L("Offer a safe place to practise without any risk of real money or real data.", "बिना असली पैसे या डेटा के जोखिम के अभ्यास का सुरक्षित स्थान देना।"),
    ];
    var outcomes = [
      L("A learner can switch on a phone, make a call and save a contact.", "विद्यार्थी फ़ोन चालू कर सकता है, कॉल कर सकता है और संपर्क सहेज सकता है।"),
      L("A learner can search for information and recognise an official website.", "विद्यार्थी जानकारी खोज सकता है और सरकारी वेबसाइट पहचान सकता है।"),
      L("A learner can explain why an OTP must never be shared, and where to report fraud.", "विद्यार्थी बता सकता है कि ओटीपी क्यों नहीं बाँटना चाहिए और शिकायत कहाँ करें।"),
      L("A learner can make a video call to family and send a photo.", "विद्यार्थी परिवार से वीडियो कॉल कर सकता है और फ़ोटो भेज सकता है।"),
      L("A learner knows how to find help when something goes wrong.", "विद्यार्थी जानता है कि कुछ गड़बड़ होने पर मदद कैसे लें।"),
    ];
    var team = [
      { role: L("Project guide", "परियोजना मार्गदर्शक"), work: L("Reviewed the learning plan and safety content.", "सीखने की योजना और सुरक्षा सामग्री की समीक्षा।") },
      { role: L("Content and lesson design", "सामग्री और पाठ डिज़ाइन"), work: L("Wrote the five modules, quizzes and practice activities in simple language.", "पाँच मॉड्यूल, प्रश्नोत्तरी और अभ्यास सरल भाषा में लिखे।") },
      { role: L("Front-end development", "फ्रंट-एंड विकास"), work: L("Built the responsive pages, video player and progress tracker.", "पृष्ठ, वीडियो प्लेयर और प्रगति ट्रैकर बनाए।") },
      { role: L("Accessibility and testing", "सुगमता और परीक्षण"), work: L("Checked large text, contrast, keyboard use and read aloud.", "बड़े अक्षर, कंट्रास्ट, कीबोर्ड और सुनकर पढ़ने की जाँच की।") },
    ];

    var html =
      '<div class="container"><section class="section">' +
      '<div class="section-head"><h1>' + esc(t("aboutHeading")) + "</h1>" +
      '<p class="welcome">' + esc(t("welcome")) + "</p></div>" +
      '<div class="card"><h2 style="margin-top:0">' + esc(L("Digital Saathi – Digital Literacy Portal for Elderly Citizens", "डिजिटल साथी – वरिष्ठ नागरिकों के लिए डिजिटल साक्षरता पोर्टल")) + "</h2>" +
      "<p>" + esc(L("Digital Saathi is an educational website built to help senior citizens use smartphones, the internet and digital services with confidence. Many people were never taught these skills, and most guides assume too much. This portal starts from the very beginning: which button switches the phone on, how to swipe, how to make a call, and how to spot a scam.", "डिजिटल साथी एक शैक्षिक वेबसाइट है जो वरिष्ठ नागरिकों को स्मार्टफ़ोन, इंटरनेट और डिजिटल सेवाएँ आत्मविश्वास से उपयोग करना सिखाती है।")) + "</p>" +
      "<p>" + esc(L("Every topic has a short explanation, numbered steps, a picture, a tutorial walkthrough, a small practice check and a quiz. Progress is saved in the browser, so a learner can stop and return later without creating an account.", "हर विषय में छोटी जानकारी, क्रमांकित चरण, चित्र, ट्यूटोरियल, छोटा अभ्यास और प्रश्नोत्तरी है। प्रगति ब्राउज़र में सहेजी जाती है।")) + "</p></div>" +

      '<div class="grid two mt-3"><div class="card"><h2>' + esc(t("objectivesHeading")) + "</h2><ul>" +
      objects.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul></div>" +
      '<div class="card"><h2>' + esc(t("outcomesHeading")) + "</h2><ul>" +
      outcomes.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul></div></div>" +

      '<div class="card mt-3"><h2>' + esc(t("importanceHeading")) + "</h2>" +
      "<p>" + esc(L("Banking, railway tickets, government schemes, pension verification and even a grandchild's photograph now live on a phone. When a senior citizen cannot use these services, they must depend on others for small daily tasks, and that dependence can also make them easier to cheat.", "बैंकिंग, रेल टिकट, सरकारी योजनाएँ, पेंशन सत्यापन और पोते-पोतियों की तस्वीरें अब फ़ोन में हैं। जब वरिष्ठ नागरिक इन सेवाओं का उपयोग नहीं कर पाते, तो उन्हें छोटे कामों के लिए दूसरों पर निर्भर रहना पड़ता है।")) + "</p>" +
      "<p>" + esc(L("Digital literacy is therefore not only about technology. It is about independence, dignity, safety and staying connected with family. Learning slowly, with practice and without fear of breaking anything, is the aim of this portal.", "इसलिए डिजिटल साक्षरता केवल तकनीक की बात नहीं है। यह आत्मनिर्भरता, सम्मान, सुरक्षा और परिवार से जुड़े रहने की बात है।")) + "</p></div>" +

      '<h2 class="mt-3">' + esc(t("teamHeading")) + "</h2>" +
      '<div class="grid auto">' + team.map(function (m) {
        return '<div class="card"><h3>' + esc(m.role) + '</h3><p class="muted mb-0">' + esc(m.work) + "</p></div>";
      }).join("") + "</div>" +
      '<p class="fineprint">' + esc(t("teamNote")) + "</p>" +

      '<div class="card mt-3"><h2>' + esc(L("How this portal is built", "यह पोर्टल कैसे बना है")) + "</h2>" +
      "<ul>" +
      "<li>" + esc(L("Plain HTML, CSS and JavaScript — no paid services and no trackers.", "सादा HTML, CSS और JavaScript — कोई सशुल्क सेवा या ट्रैकर नहीं।")) + "</li>" +
      "<li>" + esc(L("Progress, quiz scores and help notes are stored with localStorage in your browser.", "प्रगति, अंक और सहायता नोट आपके ब्राउज़र के localStorage में सहेजे जाते हैं।")) + "</li>" +
      "<li>" + esc(L("Read aloud uses the browser's built-in speech synthesis where available.", "सुनकर पढ़ना ब्राउज़र की स्पीच सुविधा से चलता है।")) + "</li>" +
      "<li>" + esc(L("No real payments, bank details or OTPs are ever collected.", "कभी असली भुगतान, बैंक विवरण या ओटीपी नहीं लिए जाते।")) + "</li>" +
      "</ul></div>" +

      '<div class="card mt-3" style="background:var(--green-soft);border-color:#b6dfcb"><div class="row between">' +
      "<div><h2 class=\"mb-0\">" + esc(L("Ready to begin?", "शुरू करें?")) + '</h2><p class="mb-0 mt-2">' + esc(L("Module 1, lesson 1 takes about four minutes.", "मॉड्यूल 1 का पहला पाठ लगभग चार मिनट का है।")) + "</p></div>" +
      '<a class="btn btn-primary" href="#/lesson/m1t1">▶ ' + esc(t("startLearning")) + "</a>" +
      "</div></div>" +
      "</section></div>";

    return { html: html, title: t("aboutHeading") };
  };
})();
