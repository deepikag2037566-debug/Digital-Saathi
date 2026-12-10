/* CONNECT — progressive web app layer: launch splash, install prompt and
   offline app-shell registration. This file only adds new behaviour; the
   lessons, videos, quizzes and saved progress are untouched. */
(function () {
  "use strict";

  var PWA = (window.CONNECT_PWA = window.CONNECT_PWA || {});
  var standaloneQuery = window.matchMedia ? window.matchMedia("(display-mode: standalone)") : null;
  var isStandalone = (standaloneQuery && standaloneQuery.matches) || window.navigator.standalone === true;
  var deferredPrompt = null;

  var TEXT = {
    en: {
      install: "Install app",
      title: "Install CONNECT",
      intro: "Keep CONNECT on your home screen. It opens full screen, like a normal app, and your lessons still work without a connection.",
      androidTitle: "On Android",
      android: "Open the browser menu (⋮) and choose “Install app” or “Add to Home screen”.",
      iosTitle: "On iPhone and iPad",
      ios: "In Safari, tap the Share button, then choose “Add to Home Screen”.",
      close: "Close",
    },
    hi: {
      install: "ऐप इंस्टॉल करें",
      title: "CONNECT इंस्टॉल करें",
      intro: "CONNECT को अपनी होम स्क्रीन पर रखें। यह ब्राउज़र के बिना, सामान्य ऐप की तरह पूरी स्क्रीन में खुलता है।",
      androidTitle: "एंड्रॉइड पर",
      android: "ब्राउज़र मेन्यू (⋮) खोलें और “ऐप इंस्टॉल करें” या “होम स्क्रीन पर जोड़ें” चुनें।",
      iosTitle: "आईफ़ोन और आईपैड पर",
      ios: "Safari में शेयर बटन दबाएँ, फिर “होम स्क्रीन पर जोड़ें” चुनें।",
      close: "बंद करें",
    },
    kn: {
      install: "ಆ್ಯಪ್ ಸ್ಥಾಪಿಸಿ",
      title: "CONNECT ಸ್ಥಾಪಿಸಿ",
      intro: "CONNECT ಅನ್ನು ನಿಮ್ಮ ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ನಲ್ಲಿ ಇರಿಸಿ. ಇದು ಬ್ರೌಸರ್ ಇಲ್ಲದೆ ಸಾಮಾನ್ಯ ಆ್ಯಪ್‌ನಂತೆ ಪೂರ್ಣ ಪರದೆಯಲ್ಲಿ ತೆರೆಯುತ್ತದೆ.",
      androidTitle: "ಆ್ಯಂಡ್ರಾಯ್ಡ್‌ನಲ್ಲಿ",
      android: "ಬ್ರೌಸರ್ ಮೆನು (⋮) ತೆರೆದು “ಆ್ಯಪ್ ಸ್ಥಾಪಿಸಿ” ಅಥವಾ “ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ಗೆ ಸೇರಿಸಿ” ಆಯ್ಕೆಮಾಡಿ.",
      iosTitle: "ಐಫೋನ್ ಮತ್ತು ಐಪ್ಯಾಡ್‌ನಲ್ಲಿ",
      ios: "Safari ನಲ್ಲಿ ಶೇರ್ ಬಟನ್ ಒತ್ತಿ, ನಂತರ “ಹೋಮ್ ಸ್ಕ್ರೀನ್‌ಗೆ ಸೇರಿಸಿ” ಆಯ್ಕೆಮಾಡಿ.",
      close: "ಮುಚ್ಚಿ",
    },
    te: {
      install: "యాప్ ఇన్‌స్టాల్ చేయండి",
      title: "CONNECT ఇన్‌స్టాల్ చేయండి",
      intro: "CONNECTను మీ హోమ్ స్క్రీన్‌పై ఉంచండి. ఇది బ్రౌజర్ లేకుండా సాధారణ యాప్‌లాగా పూర్తి స్క్రీన్‌లో తెరుచుకుంటుంది, మీ పాఠాలు ఇంటర్నెట్ లేకుండానూ పనిచేస్తాయి.",
      androidTitle: "ఆండ్రాయిడ్‌లో",
      android: "బ్రౌజర్ మెనూ (⋮) తెరిచి “యాప్ ఇన్‌స్టాల్ చేయండి” లేదా “హోమ్ స్క్రీన్‌కు జోడించండి” ఎంచుకోండి.",
      iosTitle: "ఐఫోన్ మరియు ఐప్యాడ్‌లో",
      ios: "Safariలో షేర్ బటన్ నొక్కి, ఆపై “హోమ్ స్క్రీన్‌కు జోడించండి” ఎంచుకోండి.",
      close: "మూసివేయి",
    },
    ta: {
      install: "செயலியை நிறுவு",
      title: "CONNECT ஐ நிறுவு",
      intro: "CONNECT ஐ உங்கள் முகப்புத் திரையில் வைத்திருங்கள். இது உலாவி இல்லாமல் சாதாரண செயலி போல முழுத்திரையில் திறக்கும்; பாடங்கள் இணையம் இல்லாமலும் வேலை செய்யும்.",
      androidTitle: "ஆண்ட்ராய்டில்",
      android: "உலாவி மெனுவை (⋮) திறந்து “செயலியை நிறுவு” அல்லது “முகப்புத் திரையில் சேர்” என்பதைத் தேர்ந்தெடுங்கள்.",
      iosTitle: "ஐஃபோன் மற்றும் ஐபேடில்",
      ios: "Safari இல் பங்கிடு பொத்தானை அழுத்தி, பின்னர் “முகப்புத் திரையில் சேர்” என்பதைத் தேர்ந்தெடுங்கள்.",
      close: "மூடு",
    },
  };

  var currentLanguage = readSavedLanguage();

  function readSavedLanguage() {
    try {
      var saved = JSON.parse(window.localStorage.getItem("ds.settings.v1") || "{}");
      return TEXT[saved.lang] ? saved.lang : "en";
    } catch (err) {
      return "en";
    }
  }

  function setLanguage(value) {
    if (!TEXT[value]) return false;
    currentLanguage = value;
    return true;
  }

  // Matches the install labels to the portal's saved language once it starts.
  function syncLanguage() {
    var value = null;
    try {
      var state = window.DS && window.DS.state;
      if (state && TEXT[state.lang]) value = state.lang;
    } catch (err) {
      /* the portal may still be starting */
    }
    var select = document.getElementById("langSelect");
    if (select && TEXT[select.value]) value = select.value;
    if (setLanguage(value)) paintButton();
  }

  function lang() {
    return currentLanguage;
  }

  function text(key) {
    var pack = TEXT[lang()] || TEXT.en;
    return pack[key] || TEXT.en[key] || key;
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function paintButton() {
    var button = document.getElementById("installBtn");
    if (!button) return;
    var label = button.querySelector("span");
    if (label) label.textContent = text("install");
    button.setAttribute("aria-label", text("install"));
    button.hidden = isStandalone;
    document.body.classList.toggle("is-standalone", isStandalone);
  }

  function fillDialog() {
    var title = document.getElementById("installTitle");
    if (title) title.textContent = text("title");
    var intro = document.getElementById("installIntro");
    if (intro) intro.textContent = text("intro");
    var close = document.getElementById("installClose");
    if (close) close.textContent = text("close");
    var steps = document.getElementById("installSteps");
    if (steps) {
      steps.innerHTML =
        "<p><strong>" + esc(text("androidTitle")) + "</strong>" + esc(text("android")) + "</p>" +
        "<p><strong>" + esc(text("iosTitle")) + "</strong>" + esc(text("ios")) + "</p>";
    }
  }

  function openDialog() {
    var dialog = document.getElementById("installDialog");
    if (!dialog) return;
    fillDialog();
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function closeDialog() {
    var dialog = document.getElementById("installDialog");
    if (!dialog) return;
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  function install() {
    if (deferredPrompt) {
      var prompt = deferredPrompt;
      deferredPrompt = null;
      prompt.prompt();
      if (prompt.userChoice && typeof prompt.userChoice.then === "function") {
        prompt.userChoice.then(paintButton, paintButton);
      } else {
        paintButton();
      }
      return;
    }
    openDialog();
  }

  function wire() {
    var ds = window.DS;
    if (ds && ds.handlers) {
      // Reuse the portal's existing [data-action] click handling.
      ds.handlers["install-app"] = install;
      ds.handlers["close-install-dialog"] = closeDialog;
    } else {
      var button = document.getElementById("installBtn");
      if (button) button.addEventListener("click", install);
      var close = document.getElementById("installClose");
      if (close) close.addEventListener("click", closeDialog);
    }

    var dialog = document.getElementById("installDialog");
    if (dialog) {
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) closeDialog();
      });
    }

    document.addEventListener("change", function (event) {
      if (!event.target || event.target.id !== "langSelect") return;
      if (!setLanguage(event.target.value)) return;
      paintButton();
      if (dialog && dialog.open) fillDialog();
    });

    if (standaloneQuery && standaloneQuery.addEventListener) {
      standaloneQuery.addEventListener("change", function () {
        isStandalone = standaloneQuery.matches;
        paintButton();
      });
    }
  }

  function hideSplash() {
    var splash = document.getElementById("appSplash");
    if (!splash) return;
    splash.classList.add("is-gone");
    window.setTimeout(function () {
      if (splash.parentNode) splash.parentNode.removeChild(splash);
    }, 520);
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    var local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (location.protocol !== "https:" && !local) return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {
        /* the app still works without the offline cache */
      });
    });
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    // Keep the browser's mini-infobar away; the portal shows its own button.
    event.preventDefault();
    deferredPrompt = event;
    paintButton();
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    isStandalone = true;
    paintButton();
    closeDialog();
  });

  // Reveal the launch splash for a moment, then remove it. The CSS also fades
  // the splash out by itself, so a slow script can never block the portal.
  var splashStart = Date.now();
  function scheduleSplash() {
    var wait = Math.max(0, 650 - (Date.now() - splashStart));
    window.setTimeout(hideSplash, wait);
    window.setTimeout(hideSplash, 3200);
  }
  if (document.readyState === "complete") scheduleSplash();
  else window.addEventListener("load", scheduleSplash);

  PWA.install = install;
  PWA.isStandalone = function () { return isStandalone; };

  paintButton();
  wire();
  registerServiceWorker();
  // The portal applies its saved settings during boot; match them once loaded.
  window.addEventListener("load", syncLanguage);
})();
