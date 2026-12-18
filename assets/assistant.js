/* Digital Saathi — AI Teacher.
 *
 * Every answer comes from the site's own backend (/api/ask), which holds the
 * AI credential. The browser never sees a key. The selected website language
 * always controls the answer language and the spoken voice, even when the
 * question is typed or spoken in another language.
 *
 * Speech goes through the shared engine in assets/speech.js, so Play, Pause,
 * Resume, Stop and Repeat behave exactly like the page Read Aloud controls.
 */
(function () {
  "use strict";
  var DS = window.DS;
  if (!DS) return;

  var LANG = { en: "en-IN", hi: "hi-IN", kn: "kn-IN", te: "te-IN", ta: "ta-IN" };
  var LANG_NAME = { en: "English", hi: "हिंदी", kn: "ಕನ್ನಡ", te: "తెలుగు", ta: "தமிழ்" };

  /* Short interface strings for the teacher, written for each language. */
  var A = {
    en: {
      fab: "AI Teacher", title: "AI Teacher — ask anything", close: "Close",
      greet: "Namaste! I am your digital teacher. Ask me anything about phones, the internet, WhatsApp, payments or safety. I will explain one small step at a time.",
      ask: "Ask your question", placeholder: "For example: How do I connect to Wi-Fi?",
      send: "Ask", mic: "Speak", micStop: "Stop",
      listening: "Listening… please speak now.",
      processing: "Processing your speech…",
      recognized: "I heard your question. You can edit it, then press Ask.",
      noSTT: "Voice input is not available here. Please type your question.",
      denied: "Microphone permission was blocked. Please type your question, or allow the microphone in your browser settings.",
      noSpeech: "I did not hear anything. Please try again or type your question.",
      network: "The browser's speech service did not reply. This is not your internet connection. Tap Try again, or type your question.",
      unsupportedLang: "Speech recognition for {lang} is not available in this browser. Please type your question.",
      thinking: "Finding a simple answer…",
      aiDown: "I could not reach the AI teacher. Please check the internet and try again.",
      aiBusy: "The AI service is busy right now. I tried again but it did not answer. Please wait a moment and tap Try again.",
      badReply: "The AI service sent an empty or broken answer. Please tap Try again.",
      timeout: "The AI teacher took too long to answer. Please check the internet and tap Try again.",
      aiOff: "The AI teacher is not available right now. Please try again later, or read the lesson on this topic.",
      quota: "The free AI limit was reached. Please wait about a minute, then try again. The site owner can add an AI key for unlimited answers.",
      aiAuth: "The AI key was rejected. The site owner needs to check the AI key. You can still read the lessons meanwhile.",
      retry: "Try again",
      insecure: "Voice input needs a secure page. Please open the site at localhost or an https address, then try again.",
      noDevice: "No microphone was found. Please connect a microphone or type your question.",
      micBusy: "Another app is using the microphone. Please close it and try again.",
      micWait: "Waiting for microphone permission… Please choose Allow in your browser.",
      micNoAnswer: "The browser did not answer the microphone request. Please open the site in Chrome or Edge, allow the microphone, then try again.",
      setup: "Site owner: set AI_API_KEY (or GEMINI_API_KEY) in .env and restart the server to enable reliable answers.",
      sttKey: "Voice input needs a speech key on the server. Site owner: add a free GROQ_API_KEY in .env and restart the server. You can type your question now.",
      editHint: "You can edit the recognised words before sending.",
      autoSend: "Send automatically after speaking",
      examples: "You can ask:",
      startHint: "Type your question, or tap the microphone and speak.",
      play: "Listen to answer", pause: "Pause", resume: "Resume", stop: "Stop", repeat: "Repeat",
      stepsPrefix: "Follow these steps, one at a time:",
      controls: "Answer controls",
      voiceOn: "Voice ON", voiceOff: "Voice OFF", onlineVoice: "online voice",
      preparing: "Preparing the {lang} voice…",
      voiceFail: "The {lang} voice could not be loaded. Please check the internet connection. The answer stays on screen as text.",
      speechUnsupported: "This browser cannot play speech. Please use Microsoft Edge or Google Chrome. The answer stays on screen as text.",
      noVoiceFallback: "This browser has no {lang} voice, or it could not start. Playing the online {lang} voice instead.",
      noVoiceFail: "This browser has no {lang} voice, and the online voice could not be loaded. The answer stays on screen as text.",
      playBlocked: "The browser blocked automatic sound. Tap Listen to answer to hear the answer.",
      playHint: "Tap Listen to hear the answer.",
      playing: "Reading the answer aloud…",
      pausedNow: "Paused.",
      stoppedNow: "Stopped.",
      langChanged: "Language changed to {lang}."
    },
    hi: {
      fab: "एआई शिक्षक", title: "एआई शिक्षक — कुछ भी पूछें", close: "बंद करें",
      greet: "नमस्ते! मैं आपका डिजिटल शिक्षक हूँ। फ़ोन, इंटरनेट, व्हाट्सएप, भुगतान या सुरक्षा के बारे में कुछ भी पूछें। मैं एक बार में एक छोटा कदम समझाऊँगा।",
      ask: "अपना प्रश्न पूछें", placeholder: "जैसे: वाई-फ़ाई से कैसे जुड़ें?",
      send: "पूछें", mic: "बोलें", micStop: "रोकें",
      listening: "सुन रहा हूँ… अब बोलिए।",
      processing: "आपकी आवाज़ समझी जा रही है…",
      recognized: "आपका प्रश्न सुन लिया। आप उसे बदलकर पूछें दबा सकते हैं।",
      noSTT: "यहाँ आवाज़ से पूछने की सुविधा नहीं है। कृपया प्रश्न लिखें।",
      denied: "माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया प्रश्न लिखें या ब्राउज़र की सेटिंग में अनुमति दें।",
      noSpeech: "मुझे कुछ सुनाई नहीं दिया। कृपया फिर बोलें या प्रश्न लिखें।",
      network: "ब्राउज़र की आवाज़ सेवा ने जवाब नहीं दिया। यह आपके इंटरनेट की गलती नहीं है। फिर कोशिश करें दबाएँ, या प्रश्न लिखें।",
      unsupportedLang: "इस ब्राउज़र में {lang} में आवाज़ पहचान उपलब्ध नहीं है। कृपया प्रश्न लिखें।",
      thinking: "आसान उत्तर खोज रहा हूँ…",
      aiDown: "मैं एआई शिक्षक तक नहीं पहुँच सका। कृपया इंटरनेट जाँचें और फिर कोशिश करें।",
      aiBusy: "एआई सेवा अभी व्यस्त है। फिर कोशिश की गई, पर उत्तर नहीं आया। कृपया थोड़ी देर रुककर फिर कोशिश करें दबाएँ।",
      badReply: "एआई सेवा से खाली या अधूरा उत्तर आया। कृपया फिर कोशिश करें दबाएँ।",
      timeout: "एआई शिक्षक को उत्तर देने में बहुत समय लगा। कृपया इंटरनेट जाँचें और फिर कोशिश करें दबाएँ।",
      aiOff: "एआई शिक्षक अभी उपलब्ध नहीं है। कृपया बाद में फिर कोशिश करें या इस विषय का पाठ पढ़ें।",
      quota: "मुफ़्त एआई की सीमा पूरी हो गई है। कृपया एक मिनट बाद फिर कोशिश करें। साइट के मालिक एआई कुंजी जोड़कर असीमित उत्तर चालू कर सकते हैं।",
      aiAuth: "एआई कुंजी अस्वीकार हो गई। साइट के मालिक को एआई कुंजी जाँचनी होगी। तब तक आप पाठ पढ़ सकते हैं।",
      retry: "फिर कोशिश करें",
      insecure: "आवाज़ के लिए सुरक्षित पेज चाहिए। कृपया साइट को localhost या https पते पर खोलकर फिर कोशिश करें।",
      noDevice: "कोई माइक्रोफ़ोन नहीं मिला। कृपया माइक्रोफ़ोन लगाएँ या प्रश्न लिखें।",
      micBusy: "दूसरा ऐप माइक्रोफ़ोन इस्तेमाल कर रहा है। कृपया उसे बंद करके फिर कोशिश करें।",
      micWait: "माइक्रोफ़ोन की अनुमति का इंतज़ार है… कृपया ब्राउज़र में अनुमति दें।",
      micNoAnswer: "ब्राउज़र ने माइक्रोफ़ोन अनुरोध का उत्तर नहीं दिया। कृपया साइट को Chrome या Edge में खोलें, माइक्रोफ़ोन की अनुमति दें और फिर कोशिश करें।",
      setup: "साइट मालिक: भरोसेमंद उत्तरों के लिए .env में AI_API_KEY (या GEMINI_API_KEY) सेट करें और सर्वर फिर चालू करें।",
      sttKey: "आवाज़ इनपुट के लिए सर्वर पर स्पीच कुंजी चाहिए। साइट मालिक: .env में मुफ़्त GROQ_API_KEY जोड़ें और सर्वर फिर चालू करें। अब आप प्रश्न लिख सकते हैं।",
      editHint: "भेजने से पहले पहचाने गए शब्द बदल सकते हैं।",
      autoSend: "बोलने के बाद अपने आप भेजें",
      examples: "आप पूछ सकते हैं:",
      startHint: "अपना प्रश्न लिखें, या माइक्रोफ़ोन दबाकर बोलें।",
      play: "उत्तर सुनें", pause: "रोकें", resume: "जारी रखें", stop: "बंद करें", repeat: "दोहराएँ",
      stepsPrefix: "इन चरणों को एक-एक करके करें:",
      controls: "उत्तर नियंत्रण",
      voiceOn: "आवाज़ चालू", voiceOff: "आवाज़ बंद", onlineVoice: "ऑनलाइन आवाज़",
      preparing: "{lang} की आवाज़ तैयार हो रही है…",
      voiceFail: "{lang} की आवाज़ लोड नहीं हो सकी। कृपया इंटरनेट कनेक्शन जाँचें। उत्तर स्क्रीन पर पाठ के रूप में है।",
      speechUnsupported: "यह ब्राउज़र आवाज़ नहीं चला सकता। कृपया Microsoft Edge या Google Chrome इस्तेमाल करें। उत्तर स्क्रीन पर पाठ के रूप में रहेगा।",
      noVoiceFallback: "इस ब्राउज़र में {lang} की आवाज़ नहीं है या वह शुरू नहीं हुई। इसके बजाय ऑनलाइन {lang} आवाज़ चलाई जा रही है।",
      noVoiceFail: "इस ब्राउज़र में {lang} की आवाज़ नहीं है और ऑनलाइन आवाज़ लोड नहीं हो सकी। उत्तर स्क्रीन पर पाठ के रूप में है।",
      playBlocked: "ब्राउज़र ने अपने आप बजने वाली आवाज़ रोक दी। उत्तर सुनने के लिए सुनें बटन दबाएँ।",
      playHint: "उत्तर सुनने के लिए सुनें बटन दबाएँ।",
      playing: "उत्तर पढ़कर सुनाया जा रहा है…",
      pausedNow: "रुका हुआ है।",
      stoppedNow: "बंद कर दिया।",
      langChanged: "भाषा {lang} हो गई।"
    },
    kn: {
      fab: "ಎಐ ಶಿಕ್ಷಕ", title: "ಎಐ ಶಿಕ್ಷಕ — ಏನನ್ನಾದರೂ ಕೇಳಿ", close: "ಮುಚ್ಚಿ",
      greet: "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಡಿಜಿಟಲ್ ಶಿಕ್ಷಕ. ಫೋನ್, ಇಂಟರ್ನೆಟ್, ವಾಟ್ಸಾಪ್, ಪಾವತಿ ಅಥವಾ ಸುರಕ್ಷತೆ ಬಗ್ಗೆ ಏನನ್ನಾದರೂ ಕೇಳಿ. ಒಂದೊಂದು ಸಣ್ಣ ಹಂತವಾಗಿ ವಿವರಿಸುತ್ತೇನೆ.",
      ask: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿ", placeholder: "ಉದಾ: ವೈ-ಫೈಗೆ ಹೇಗೆ ಸಂಪರ್ಕಿಸಬೇಕು?",
      send: "ಕೇಳಿ", mic: "ಮಾತನಾಡಿ", micStop: "ನಿಲ್ಲಿಸಿ",
      listening: "ಕೇಳುತ್ತಿದ್ದೇನೆ… ಈಗ ಮಾತನಾಡಿ.",
      processing: "ನಿಮ್ಮ ಮಾತನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ…",
      recognized: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿಸಿತು. ಬದಲಾಯಿಸಿ ನಂತರ ಕೇಳಿ ಒತ್ತಬಹುದು.",
      noSTT: "ಇಲ್ಲಿ ಧ್ವನಿ ಮೂಲಕ ಕೇಳುವ ಸೌಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ.",
      denied: "ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ ಅಥವಾ ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ.",
      noSpeech: "ನನಗೆ ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಮಾತನಾಡಿ ಅಥವಾ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ.",
      network: "ಬ್ರೌಸರ್‌ನ ಧ್ವನಿ ಸೇವೆ ಉತ್ತರಿಸಲಿಲ್ಲ. ಇದು ನಿಮ್ಮ ಇಂಟರ್ನೆಟ್ ತಪ್ಪಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಒತ್ತಿ, ಅಥವಾ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ.",
      unsupportedLang: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ {lang} ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಇಲ್ಲ. ದಯವಿಟ್ಟು ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ.",
      thinking: "ಸುಲಭ ಉತ್ತರ ಹುಡುಕುತ್ತಿದ್ದೇನೆ…",
      aiDown: "ನಾನು ಎಐ ಶಿಕ್ಷಕರನ್ನು ತಲುಪಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      aiBusy: "ಎಐ ಸೇವೆ ಈಗ ಕಾರ್ಯನಿರತವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿದೆ, ಆದರೆ ಉತ್ತರ ಬರಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಕಾಯಿರಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಒತ್ತಿರಿ.",
      badReply: "ಎಐ ಸೇವೆಯಿಂದ ಖಾಲಿ ಅಥವಾ ತಪ್ಪಾದ ಉತ್ತರ ಬಂದಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಒತ್ತಿರಿ.",
      timeout: "ಎಐ ಶಿಕ್ಷಕರು ಉತ್ತರಿಸಲು ತುಂಬಾ ಸಮಯ ತೆಗೆದುಕೊಂಡರು. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಒತ್ತಿರಿ.",
      aiOff: "ಎಐ ಶಿಕ್ಷಕರು ಈಗ ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ನಂತರ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಈ ವಿಷಯದ ಪಾಠ ಓದಿ.",
      quota: "ಉಚಿತ ಎಐ ಮಿತಿ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ಒಂದು ನಿಮಿಷದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ. ಸೈಟ್ ಮಾಲೀಕರು ಎಐ ಕೀ ಸೇರಿಸಿ ಅಪರಿಮಿತ ಉತ್ತರಗಳನ್ನು ಆನ್ ಮಾಡಬಹುದು.",
      aiAuth: "ಎಐ ಕೀ ತಿರಸ್ಕರಿಸಲಾಗಿದೆ. ಸೈಟ್ ಮಾಲೀಕರು ಎಐ ಕೀ ಪರಿಶೀಲಿಸಬೇಕು. ಅಲ್ಲಿಯವರೆಗೆ ನೀವು ಪಾಠ ಓದಬಹುದು.",
      retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
      insecure: "ಧ್ವನಿಗೆ ಸುರಕ್ಷಿತ ಪುಟ ಬೇಕು. ಸೈಟ್ ಅನ್ನು localhost ಅಥವಾ https ವಿಳಾಸದಲ್ಲಿ ತೆರೆದು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      noDevice: "ಮೈಕ್ರೊಫೋನ್ ಸಿಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮೈಕ್ರೊಫೋನ್ ಜೋಡಿಸಿ ಅಥವಾ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ.",
      micBusy: "ಬೇರೆ ಆ್ಯಪ್ ಮೈಕ್ರೊಫೋನ್ ಬಳಸುತ್ತಿದೆ. ಅದನ್ನು ಮುಚ್ಚಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      micWait: "ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿಗೆ ಕಾಯುತ್ತಿದೆ… ದಯವಿಟ್ಟು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಅನುಮತಿ ನೀಡಿ.",
      micNoAnswer: "ಬ್ರೌಸರ್ ಮೈಕ್ರೊಫೋನ್ ವಿನಂತಿಗೆ ಉತ್ತರಿಸಲಿಲ್ಲ. ಸೈಟ್ ಅನ್ನು Chrome ಅಥವಾ Edge ನಲ್ಲಿ ತೆರೆದು ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      setup: "ಸೈಟ್ ಮಾಲೀಕ: ವಿಶ್ವಾಸಾರ್ಹ ಉತ್ತರಗಳಿಗೆ .env ನಲ್ಲಿ AI_API_KEY (ಅಥವಾ GEMINI_API_KEY) ಹಾಕಿ ಸರ್ವರ್ ಮರುಪ್ರಾರಂಭಿಸಿ.",
      sttKey: "ಧ್ವನಿ ಇನ್‌ಪುಟ್‌ಗೆ ಸರ್ವರ್‌ನಲ್ಲಿ ಸ್ಪೀಚ್ ಕೀ ಬೇಕು. ಸೈಟ್ ಮಾಲೀಕ: .env ನಲ್ಲಿ ಉಚಿತ GROQ_API_KEY ಸೇರಿಸಿ ಸರ್ವರ್ ಮರುಪ್ರಾರಂಭಿಸಿ. ಈಗ ಪ್ರಶ್ನೆ ಬರೆಯಬಹುದು.",
      editHint: "ಕಳುಹಿಸುವ ಮೊದಲು ಗುರುತಿಸಿದ ಪದಗಳನ್ನು ಬದಲಾಯಿಸಬಹುದು.",
      autoSend: "ಮಾತನಾಡಿದ ನಂತರ ತಾನಾಗಿಯೇ ಕಳುಹಿಸು",
      examples: "ನೀವು ಕೇಳಬಹುದು:",
      startHint: "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ, ಅಥವಾ ಮೈಕ್ರೊಫೋನ್ ಒತ್ತಿ ಮಾತನಾಡಿ.",
      play: "ಉತ್ತರ ಕೇಳಿ", pause: "ನಿಲ್ಲಿಸಿ", resume: "ಮುಂದುವರಿಸಿ", stop: "ನಿಲ್ಲಿಸಿ", repeat: "ಪುನಃ ಹೇಳಿ",
      stepsPrefix: "ಈ ಹಂತಗಳನ್ನು ಒಂದೊಂದಾಗಿ ಮಾಡಿ:",
      controls: "ಉತ್ತರ ನಿಯಂತ್ರಣಗಳು",
      voiceOn: "ಧ್ವನಿ ಆನ್", voiceOff: "ಧ್ವನಿ ಆಫ್", onlineVoice: "ಆನ್‌ಲೈನ್ ಧ್ವನಿ",
      preparing: "{lang} ಧ್ವನಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…",
      voiceFail: "{lang} ಧ್ವನಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ. ಉತ್ತರ ಪರದೆಯಲ್ಲಿ ಪಠ್ಯವಾಗಿ ಇದೆ.",
      speechUnsupported: "ಈ ಬ್ರೌಸರ್ ಧ್ವನಿ ಚಲಾಯಿಸಲು ಆಗುವುದಿಲ್ಲ. ದಯವಿಟ್ಟು Microsoft Edge ಅಥವಾ Google Chrome ಬಳಸಿ. ಉತ್ತರ ಪರದೆಯಲ್ಲಿ ಪಠ್ಯವಾಗಿ ಉಳಿಯುತ್ತದೆ.",
      noVoiceFallback: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ {lang} ಧ್ವನಿ ಇಲ್ಲ ಅಥವಾ ಅದು ಪ್ರಾರಂಭವಾಗಲಿಲ್ಲ. ಬದಲಾಗಿ ಆನ್‌ಲೈನ್ {lang} ಧ್ವನಿ ಚಲಾಯಿಸಲಾಗುತ್ತಿದೆ.",
      noVoiceFail: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ {lang} ಧ್ವನಿ ಇಲ್ಲ ಮತ್ತು ಆನ್‌ಲೈನ್ ಧ್ವನಿ ಲೋಡ್ ಆಗಲಿಲ್ಲ. ಉತ್ತರ ಪರದೆಯಲ್ಲಿ ಪಠ್ಯವಾಗಿ ಇದೆ.",
      playBlocked: "ಬ್ರೌಸರ್ ಸ್ವಯಂಚಾಲಿತ ಧ್ವನಿಯನ್ನು ತಡೆದಿದೆ. ಉತ್ತರ ಕೇಳಲು ಉತ್ತರ ಕೇಳಿ ಬಟನ್ ಒತ್ತಿ.",
      playHint: "ಉತ್ತರ ಕೇಳಲು ಕೇಳಿ ಬಟನ್ ಒತ್ತಿ.",
      playing: "ಉತ್ತರ ಓದಿ ಹೇಳಲಾಗುತ್ತಿದೆ…",
      pausedNow: "ತಾತ್ಕಾಲಿಕವಾಗಿ ನಿಲ್ಲಿಸಲಾಗಿದೆ.",
      stoppedNow: "ಸಂಪೂರ್ಣ ನಿಲ್ಲಿಸಲಾಗಿದೆ.",
      langChanged: "ಭಾಷೆ {lang} ಆಗಿದೆ."
    },
    te: {
      fab: "ఏఐ ఉపాధ్యాయుడు", title: "ఏఐ ఉపాధ్యాయుడు — ఏదైనా అడగండి", close: "మూసివేయి",
      greet: "నమస్తే! నేను మీ డిజిటల్ ఉపాధ్యాయుడిని. ఫోన్, ఇంటర్నెట్, వాట్సాప్, చెల్లింపులు లేదా భద్రత గురించి ఏదైనా అడగండి. ఒక్కో చిన్న అడుగు చొప్పున వివరిస్తాను.",
      ask: "మీ ప్రశ్న అడగండి", placeholder: "ఉదా: వై-ఫైకి ఎలా కనెక్ట్ అవ్వాలి?",
      send: "అడగండి", mic: "మాట్లాడండి", micStop: "ఆపండి",
      listening: "వినిపిస్తోంది… ఇప్పుడు మాట్లాడండి.",
      processing: "మీ మాటను అర్థం చేసుకుంటున్నాను…",
      recognized: "మీ ప్రశ్న వినిపించింది. మార్చి తర్వాత అడగండి నొక్కవచ్చు.",
      noSTT: "ఇక్కడ వాయిస్ ద్వారా అడగడం లేదు. దయచేసి మీ ప్రశ్న టైప్ చేయండి.",
      denied: "మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. ప్రశ్న టైప్ చేయండి లేదా బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతి ఇవ్వండి.",
      noSpeech: "నాకు ఏమీ వినిపించలేదు. మళ్లీ మాట్లాడండి లేదా ప్రశ్న టైప్ చేయండి.",
      network: "బ్రౌజర్ వాయిస్ సేవ సమాధానం ఇవ్వలేదు. ఇది మీ ఇంటర్నెట్ తప్పు కాదు. మళ్లీ ప్రయత్నించండి నొక్కండి, లేదా ప్రశ్న టైప్ చేయండి.",
      unsupportedLang: "ఈ బ్రౌజర్‌లో {lang} వాయిస్ గుర్తింపు లేదు. దయచేసి ప్రశ్న టైప్ చేయండి.",
      thinking: "సులభమైన సమాధానం వెతుకుతున్నాను…",
      aiDown: "నేను ఏఐ ఉపాధ్యాయుడిని చేరుకోలేకపోయాను. దయచేసి ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.",
      aiBusy: "ఏఐ సేవ ఇప్పుడు బిజీగా ఉంది. మళ్లీ ప్రయత్నించాను, కానీ సమాధానం రాలేదు. కాసేపు ఆగి మళ్లీ ప్రయత్నించండి నొక్కండి.",
      badReply: "ఏఐ సేవ నుండి ఖాళీ లేదా తప్పు సమాధానం వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి నొక్కండి.",
      timeout: "ఏఐ ఉపాధ్యాయుడు సమాధానం చెప్పడానికి చాలా సమయం తీసుకున్నాడు. దయచేసి ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి నొక్కండి.",
      aiOff: "ఏఐ ఉపాధ్యాయుడు ఇప్పుడు అందుబాటులో లేరు. దయచేసి తర్వాత ప్రయత్నించండి లేదా ఈ అంశంపై పాఠం చదవండి.",
      quota: "ఉచిత ఏఐ పరిమితి ముగిసింది. దయచేసి ఒక నిమిషం తర్వాత మళ్లీ ప్రయత్నించండి. సైట్ యజమాని ఏఐ కీ జోడించి అపరిమిత సమాధానాలు ఆన్ చేయవచ్చు.",
      aiAuth: "ఏఐ కీ తిరస్కరించబడింది. సైట్ యజమాని ఏఐ కీని తనిఖీ చేయాలి. అంతవరకు మీరు పాఠాలు చదవవచ్చు.",
      retry: "మళ్లీ ప్రయత్నించండి",
      insecure: "వాయిస్‌కు సురక్షిత పేజీ కావాలి. సైట్‌ను localhost లేదా https చిరునామాలో తెరిచి మళ్లీ ప్రయత్నించండి.",
      noDevice: "మైక్రోఫోన్ కనబడలేదు. దయచేసి మైక్రోఫోన్ కనెక్ట్ చేయండి లేదా ప్రశ్న టైప్ చేయండి.",
      micBusy: "మరో యాప్ మైక్రోఫోన్ వాడుతోంది. దాన్ని మూసి మళ్లీ ప్రయత్నించండి.",
      micWait: "మైక్రోఫోన్ అనుమతి కోసం వేచి ఉంది… దయచేసి బ్రౌజర్‌లో అనుమతి ఇవ్వండి.",
      micNoAnswer: "బ్రౌజర్ మైక్రోఫోన్ అభ్యర్థనకు సమాధానం ఇవ్వలేదు. సైట్‌ను Chrome లేదా Edgeలో తెరిచి, మైక్రోఫోన్‌కు అనుమతి ఇచ్చి మళ్లీ ప్రయత్నించండి.",
      setup: "సైట్ యజమాని: నమ్మకమైన సమాధానాల కోసం .env లో AI_API_KEY (లేదా GEMINI_API_KEY) పెట్టి సర్వర్ రీస్టార్ట్ చేయండి.",
      sttKey: "వాయిస్ ఇన్‌పుట్‌కు సర్వర్‌లో స్పీచ్ కీ కావాలి. సైట్ యజమాని: .env లో ఉచిత GROQ_API_KEY జోడించి సర్వర్ రీస్టార్ట్ చేయండి. ఇప్పుడు ప్రశ్న టైప్ చేయవచ్చు.",
      editHint: "పంపే ముందు గుర్తించిన పదాలను మార్చవచ్చు.",
      autoSend: "మాట్లాడిన తర్వాత స్వయంగా పంపండి",
      examples: "మీరు అడగవచ్చు:",
      startHint: "మీ ప్రశ్న టైప్ చేయండి, లేదా మైక్రోఫోన్ నొక్కి మాట్లాడండి.",
      play: "సమాధానం వినండి", pause: "ఆపండి", resume: "కొనసాగించండి", stop: "ఆపివేయి", repeat: "మళ్లీ చెప్పండి",
      stepsPrefix: "ఈ దశలను ఒక్కొక్కటిగా చేయండి:",
      controls: "సమాధాన నియంత్రణలు",
      voiceOn: "వాయిస్ ఆన్", voiceOff: "వాయిస్ ఆఫ్", onlineVoice: "ఆన్‌లైన్ వాయిస్",
      preparing: "{lang} వాయిస్ సిద్ధమవుతోంది…",
      voiceFail: "{lang} వాయిస్ లోడ్ కాలేదు. దయచేసి ఇంటర్నెట్ కనెక్షన్ తనిఖీ చేయండి. సమాధానం స్క్రీన్‌పై వచనంగా ఉంది.",
      speechUnsupported: "ఈ బ్రౌజర్ వాయిస్ ప్లే చేయలేదు. దయచేసి Microsoft Edge లేదా Google Chrome వాడండి. సమాధానం స్క్రీన్‌పై వచనంగా ఉంటుంది.",
      noVoiceFallback: "ఈ బ్రౌజర్‌లో {lang} వాయిస్ లేదు లేదా అది మొదలుపెట్టలేదు. దాని బదులు ఆన్‌లైన్ {lang} వాయిస్ ప్లే అవుతోంది.",
      noVoiceFail: "ఈ బ్రౌజర్‌లో {lang} వాయిస్ లేదు, ఆన్‌లైన్ వాయిస్ కూడా లోడ్ కాలేదు. సమాధానం స్క్రీన్‌పై వచనంగా ఉంది.",
      playBlocked: "బ్రౌజర్ ఆటోమేటిక్ శబ్దాన్ని ఆపింది. సమాధానం వినడానికి వినండి బటన్ నొక్కండి.",
      playHint: "సమాధానం వినడానికి వినండి బటన్ నొక్కండి.",
      playing: "సమాధానం చదివి వినిపిస్తోంది…",
      pausedNow: "తాత్కాలికంగా ఆగింది.",
      stoppedNow: "ఆపివేయబడింది.",
      langChanged: "భాష {lang}కి మారింది."
    },
    ta: {
      fab: "ஏஐ ஆசிரியர்", title: "ஏஐ ஆசிரியர் — எதையும் கேளுங்கள்", close: "மூடு",
      greet: "வணக்கம்! நான் உங்கள் டிஜிட்டல் ஆசிரியர். ஃபோன், இணையம், வாட்ஸ்அப், பணப்பட்டுவாடா அல்லது பாதுகாப்பு பற்றி எதுவும் கேளுங்கள். ஒரு சிறிய படியாக விளக்குகிறேன்.",
      ask: "உங்கள் கேள்வியைக் கேளுங்கள்", placeholder: "எ.கா: வைஃபையுடன் எப்படி இணைவது?",
      send: "கேள்", mic: "பேசுங்கள்", micStop: "நிறுத்து",
      listening: "கேட்கிறேன்… இப்போது பேசுங்கள்.",
      processing: "உங்கள் பேச்சைப் புரிந்துகொள்கிறேன்…",
      recognized: "உங்கள் கேள்வி கேட்டது. திருத்தி பிறகு கேள் அழுத்தலாம்.",
      noSTT: "இங்கு குரல் மூலம் கேட்க முடியாது. கேள்வியைத் தட்டச்சு செய்யுங்கள்.",
      denied: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. கேள்வியைத் தட்டச்சு செய்யுங்கள் அல்லது உலாவி அமைப்புகளில் அனுமதி வழங்குங்கள்.",
      noSpeech: "எனக்கு எதுவும் கேட்கவில்லை. மீண்டும் பேசுங்கள் அல்லது கேள்வியைத் தட்டச்சு செய்யுங்கள்.",
      network: "உலாவியின் குரல் சேவை பதிலளிக்கவில்லை. இது உங்கள் இணையத் தவறு அல்ல. மீண்டும் முயற்சி அழுத்துங்கள், அல்லது கேள்வியைத் தட்டச்சு செய்யுங்கள்.",
      unsupportedLang: "இந்த உலாவியில் {lang} குரல் அறிதல் இல்லை. கேள்வியைத் தட்டச்சு செய்யுங்கள்.",
      thinking: "எளிய பதிலைத் தேடுகிறேன்…",
      aiDown: "ஏஐ ஆசிரியரை அடைய முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
      aiBusy: "ஏஐ சேவை இப்போது பிஸியாக உள்ளது. மீண்டும் முயற்சித்தேன், ஆனால் பதில் வரவில்லை. சிறிது காத்திருந்து மீண்டும் முயற்சி அழுத்துங்கள்.",
      badReply: "ஏஐ சேவையிலிருந்து காலியான அல்லது தவறான பதில் வந்தது. மீண்டும் முயற்சி அழுத்துங்கள்.",
      timeout: "ஏஐ ஆசிரியர் பதிலளிக்க அதிக நேரம் எடுத்தார். இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சி அழுத்துங்கள்.",
      aiOff: "ஏஐ ஆசிரியர் இப்போது கிடைக்கவில்லை. பிறகு முயற்சிக்கவும் அல்லது இந்தத் தலைப்பின் பாடத்தைப் படிக்கவும்.",
      quota: "இலவச ஏஐ வரம்பு முடிந்தது. ஒரு நிமிடம் கழித்து மீண்டும் முயற்சிக்கவும். தளத்தின் உரிமையாளர் ஏஐ விசையைச் சேர்த்து வரம்பற்ற பதில்களை இயக்கலாம்.",
      aiAuth: "ஏஐ விசை நிராகரிக்கப்பட்டது. தளத்தின் உரிமையாளர் ஏஐ விசையைச் சரிபார்க்க வேண்டும். அதுவரை பாடங்களைப் படிக்கலாம்.",
      retry: "மீண்டும் முயற்சி",
      insecure: "குரலுக்கு பாதுகாப்பான பக்கம் தேவை. தளத்தை localhost அல்லது https முகவரியில் திறந்து மீண்டும் முயற்சிக்கவும்.",
      noDevice: "மைக்ரோஃபோன் கிடைக்கவில்லை. மைக்ரோஃபோனை இணைக்கவும் அல்லது கேள்வியைத் தட்டச்சு செய்யவும்.",
      micBusy: "வேறு செயலி மைக்ரோஃபோனைப் பயன்படுத்துகிறது. அதை மூடிவிட்டு மீண்டும் முயற்சிக்கவும்.",
      micWait: "மைக்ரோஃபோன் அனுமதிக்காக காத்திருக்கிறது… உலாவியில் அனுமதி வழங்குங்கள்.",
      micNoAnswer: "உலாவி மைக்ரோஃபோன் கோரிக்கைக்கு பதிலளிக்கவில்லை. தளத்தை Chrome அல்லது Edge இல் திறந்து, மைக்ரோஃபோனுக்கு அனுமதி வழங்கி மீண்டும் முயற்சிக்கவும்.",
      setup: "தள உரிமையாளர்: நம்பகமான பதில்களுக்கு .env இல் AI_API_KEY (அல்லது GEMINI_API_KEY) அமைத்து சேவையகத்தை மீண்டும் தொடங்கவும்.",
      sttKey: "குரல் உள்ளீட்டுக்கு சேவையகத்தில் பேச்சு விசை தேவை. தள உரிமையாளர்: .env இல் இலவச GROQ_API_KEY சேர்த்து சேவையகத்தை மீண்டும் தொடங்கவும். இப்போது கேள்வியைத் தட்டச்சு செய்யலாம்.",
      editHint: "அனுப்பும் முன் அடையாளம் கண்ட சொற்களைத் திருத்தலாம்.",
      autoSend: "பேசிய பிறகு தானாகவே அனுப்பு",
      examples: "நீங்கள் கேட்கலாம்:",
      startHint: "கேள்வியைத் தட்டச்சு செய்யுங்கள், அல்லது மைக்ரோஃபோனை அழுத்திப் பேசுங்கள்.",
      play: "பதிலைக் கேள்", pause: "நிறுத்து", resume: "தொடரு", stop: "நிறுத்து", repeat: "மீண்டும் சொல்",
      stepsPrefix: "இந்தப் படிகளை ஒவ்வொன்றாகச் செய்யுங்கள்:",
      controls: "பதில் கட்டுப்பாடுகள்",
      voiceOn: "குரல் இயக்கம்", voiceOff: "குரல் நிறுத்தம்", onlineVoice: "இணையக் குரல்",
      preparing: "{lang} குரல் தயாராகிறது…",
      voiceFail: "{lang} குரலை ஏற்ற முடியவில்லை. இணைய இணைப்பைச் சரிபார்க்கவும். பதில் திரையில் எழுத்தில் உள்ளது.",
      speechUnsupported: "இந்த உலாவியால் பேச்சை இயக்க முடியாது. Microsoft Edge அல்லது Google Chrome பயன்படுத்துங்கள். பதில் திரையில் எழுத்தில் இருக்கும்.",
      noVoiceFallback: "இந்த உலாவியில் {lang} குரல் இல்லை அல்லது அது தொடங்கவில்லை. அதற்குப் பதிலாக இணைய {lang} குரல் இயக்கப்படுகிறது.",
      noVoiceFail: "இந்த உலாவியில் {lang} குரல் இல்லை; இணையக் குரலும் ஏற்ற முடியவில்லை. பதில் திரையில் எழுத்தில் உள்ளது.",
      playBlocked: "தானாக ஒலிக்கும் ஒலியை உலாவி தடுத்தது. பதிலைக் கேட்க பதிலைக் கேள் பொத்தானை அழுத்துங்கள்.",
      playHint: "பதிலைக் கேட்க கேள் பட்டனை அழுத்துங்கள்.",
      playing: "பதில் படித்துக் காட்டப்படுகிறது…",
      pausedNow: "இடைநிறுத்தப்பட்டது.",
      stoppedNow: "நிறுத்தப்பட்டது.",
      langChanged: "மொழி {lang} ஆக மாறியது."
    }
  };

  var EXAMPLES = {
    en: ["How do I save a phone number?", "How do I make a video call?", "How do I spot a suspicious message?"],
    hi: ["फ़ोन नंबर कैसे सेव करें?", "वीडियो कॉल कैसे करें?", "संदिग्ध संदेश कैसे पहचानें?"],
    kn: ["ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಹೇಗೆ ಉಳಿಸಬೇಕು?", "ವೀಡಿಯೊ ಕರೆ ಹೇಗೆ ಮಾಡಬೇಕು?", "ಸಂಶಯಾಸ್ಪದ ಸಂದೇಶವನ್ನು ಹೇಗೆ ಗುರುತಿಸಬೇಕು?"],
    te: ["ఫోన్ నంబర్ ఎలా సేవ్ చేయాలి?", "వీడియో కాల్ ఎలా చేయాలి?", "అనుమానాస్పద సందేశాన్ని ఎలా గుర్తించాలి?"],
    ta: ["ஃபோன் எண்ணை எப்படி சேமிப்பது?", "வீடியோ அழைப்பை எப்படி செய்வது?", "சந்தேகத்திற்குரிய செய்தியை எப்படி அடையாளம் காண்பது?"]
  };

  function lang() { return DS.state.lang in A ? DS.state.lang : "en"; }
  function a(key) { return A[lang()][key] || A.en[key]; }

  function fmt(text, name) { return String(text).replace(/\{lang\}/g, name); }
  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ---------------- markup ---------------- */
  var fab = document.createElement("button");
  fab.type = "button";
  fab.className = "assist-fab";
  fab.id = "assistFab";
  fab.setAttribute("aria-controls", "assistPanel");
  fab.setAttribute("aria-expanded", "false");

  var panel = document.createElement("section");
  panel.className = "assist-panel";
  panel.id = "assistPanel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-labelledby", "assistTitle");
  panel.innerHTML =
    '<div class="assist-head">' +
    '<div><h2 id="assistTitle"></h2><p class="assist-lang" id="assistLang"></p></div>' +
    '<button type="button" class="assist-x" id="assistClose" aria-label="Close">✕</button>' +
    "</div>" +
    '<p class="assist-greet" id="assistGreet"></p>' +
    '<div class="assist-examples" id="assistExamples"></div>' +
    '<div class="assist-answer" id="assistAnswer" tabindex="-1" aria-live="polite"></div>' +
    '<div class="assist-controls" id="assistControls" role="group">' +
    '<button type="button" class="btn btn-quiet" id="assistVoice" aria-pressed="true"></button>' +
    '<button type="button" class="btn btn-primary" id="assistPlay" aria-label="Play answer"></button>' +
    '<button type="button" class="btn btn-quiet" id="assistPause"></button>' +
    '<button type="button" class="btn btn-quiet" id="assistResume"></button>' +
    '<button type="button" class="btn btn-quiet" id="assistStop"></button>' +
    '<button type="button" class="btn btn-outline" id="assistRepeat"></button>' +
    "</div>" +
    '<form class="assist-form" id="assistForm">' +
    '<label for="assistInput" id="assistAskLabel"></label>' +
    '<div class="assist-input-row">' +
    '<input class="input" id="assistInput" type="text" autocomplete="off" />' +
    '<button type="submit" class="btn btn-primary" id="assistSend"></button>' +
    '<button type="button" class="btn btn-mic" id="assistMic" aria-pressed="false"></button>' +
    "</div>" +
    '<label class="assist-auto"><input type="checkbox" id="assistAuto" /> <span id="assistAutoLabel"></span></label>' +
    "</form>" +
    '<p class="assist-status" id="assistStatus" role="status" aria-live="polite"></p>' +
    '<p class="assist-setup" id="assistSetup" hidden></p>' +
    '<p class="assist-hint" id="assistHint"></p>';

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  var el = {
    fab: fab, panel: panel,
    title: panel.querySelector("#assistTitle"),
    lang: panel.querySelector("#assistLang"),
    close: panel.querySelector("#assistClose"),
    greet: panel.querySelector("#assistGreet"),
    examples: panel.querySelector("#assistExamples"),
    answer: panel.querySelector("#assistAnswer"),
    voice: panel.querySelector("#assistVoice"),
    controls: panel.querySelector("#assistControls"),
    play: panel.querySelector("#assistPlay"),
    pause: panel.querySelector("#assistPause"),
    resume: panel.querySelector("#assistResume"),
    stop: panel.querySelector("#assistStop"),
    repeat: panel.querySelector("#assistRepeat"),
    form: panel.querySelector("#assistForm"),
    askLabel: panel.querySelector("#assistAskLabel"),
    input: panel.querySelector("#assistInput"),
    send: panel.querySelector("#assistSend"),
    mic: panel.querySelector("#assistMic"),
    auto: panel.querySelector("#assistAuto"),
    autoLabel: panel.querySelector("#assistAutoLabel"),
    status: panel.querySelector("#assistStatus"),
    setup: panel.querySelector("#assistSetup"),
    hint: panel.querySelector("#assistHint"),
  };

  var voiceEnabled = true;
  var lastSiteLang = lang();
  var assistantState = "idle"; // idle | loading | speaking | paused
  var history = [];
  var lastQuestion = "";
  var lastAnswer = "";
  var askToken = 0;
  var busy = false;
  var answerLang = ""; // selected language of the displayed answer
  var speakingLang = "";
  var speakingReason = "";
  var askAbort = null;

  function setStatus(text) {
    el.status.dataset.keep = "1";
    el.status.textContent = text;
  }

  /* A microphone problem with a working Retry button next to it. */
  function setMicProblem(text) {
    el.status.dataset.keep = "1";
    el.status.innerHTML = escapeHtml(text) +
      ' <button type="button" class="assist-retry-inline" data-mic-retry>↻ ' +
      escapeHtml(a("retry")) + "</button>";
    var again = el.status.querySelector("[data-mic-retry]");
    if (again) {
      again.addEventListener("click", function () {
        setStatus(a("startHint"));
        startListening();
      });
    }
  }

  function paintMic() {
    var active = listening || recording;
    el.mic.classList.toggle("is-listening", active);
    el.mic.setAttribute("aria-pressed", active ? "true" : "false");
    el.mic.innerHTML = '<span aria-hidden="true">' + (active ? "⏹" : "🎤") + '</span> <span class="mic-text"></span>';
    var label = active ? a("micStop") : a("mic");
    el.mic.querySelector(".mic-text").textContent = label;
    el.mic.setAttribute("aria-label", label);
    el.mic.disabled = busy;
  }

  function paintVoice() {
    el.voice.textContent = (voiceEnabled ? "🔊 " : "🔇 ") + a(voiceEnabled ? "voiceOn" : "voiceOff");
    el.voice.setAttribute("aria-pressed", voiceEnabled ? "true" : "false");
  }

  function paintControls() {
    var active = assistantState === "speaking" || assistantState === "loading";
    var paused = assistantState === "paused";
    el.play.disabled = !lastAnswer;
    el.pause.disabled = !active;
    el.resume.disabled = !paused;
    el.stop.disabled = !active && !paused;
    el.repeat.disabled = !lastAnswer;
  }

  function renderExamples() {
    if (el.answer.dataset.hasAnswer) {
      el.examples.hidden = true;
      return;
    }
    el.examples.hidden = false;
    var list = EXAMPLES[lang()] || EXAMPLES.en;
    var html = '<p class="assist-examples-label">' + escapeHtml(a("examples")) + "</p>";
    list.forEach(function (q) {
      html += '<button type="button" class="assist-example" data-example="' + escapeHtml(q) + '">' +
        escapeHtml(q) + "</button>";
    });
    el.examples.innerHTML = html;
    Array.prototype.forEach.call(el.examples.querySelectorAll("[data-example]"), function (btn) {
      btn.addEventListener("click", function () { ask(btn.getAttribute("data-example")); });
    });
  }

  function paint() {
    var name = LANG_NAME[lang()];
    el.fab.innerHTML = '<span aria-hidden="true">🎧</span><span class="assist-fab-text"></span>';
    el.fab.querySelector(".assist-fab-text").textContent = a("fab");
    el.title.textContent = a("title");
    el.lang.textContent = "🌐 " + name;
    el.close.setAttribute("aria-label", a("close"));
    if (!el.answer.dataset.hasAnswer) el.greet.textContent = a("greet");
    el.greet.hidden = !!el.answer.dataset.hasAnswer;
    renderExamples();
    paintVoice();
    paintMic();
    el.controls.setAttribute("aria-label", a("controls"));
    el.play.textContent = "🔊 " + a("play");
    el.pause.textContent = "⏸ " + a("pause");
    el.resume.textContent = "⏵ " + a("resume");
    el.stop.textContent = "⏹ " + a("stop");
    el.repeat.textContent = "↻ " + a("repeat");
    el.askLabel.textContent = a("ask");
    el.input.placeholder = a("placeholder");
    el.input.setAttribute("aria-label", a("ask"));
    el.send.textContent = a("send");
    el.autoLabel.textContent = a("autoSend");
    el.hint.textContent = a("startHint") + " " + a("editHint");
    if (el.setup) {
      el.setup.hidden = aiConfigured !== false;
      el.setup.textContent = aiConfigured === false ? a("setup") : "";
    }
    paintControls();
    if (!el.answer.dataset.hasAnswer) setStatus(a("startHint"));
  }

  /* ---------------- answers from the server ---------------- */
  var STATUS = {};

  function requestAnswer(question, selectedLang) {
    if (askAbort) { try { askAbort.abort(); } catch (err) { /* already done */ } }
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    askAbort = controller;
    var timer = controller ? setTimeout(function () {
      try { controller.abort(); } catch (err) { /* already done */ }
    }, 65000) : null;
    function done() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (askAbort === controller) askAbort = null;
    }
    return fetch("/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        question: question,
        lang: selectedLang,
        selectedLang: selectedLang,
        uiLang: lang(),
        history: history.slice(-8),
      }),
      signal: controller ? controller.signal : undefined,
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        done();
        return { ok: res.ok, status: res.status, data: data || {} };
      });
    }).catch(function (err) {
      done();
      throw err;
    });
  }

  function renderAnswer(question, answer) {
    // Models often use light Markdown; show the words, not the markers.
    answer = String(answer)
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^\s*#{1,6}\s+/gm, "");
    var lines = answer.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var steps = [];
    var paragraphs = [];
    lines.forEach(function (line) {
      var hit = line.match(/^\s*\d+\s*[.)]\s+(.+)$/);
      if (hit) steps.push(hit[1]);
      else paragraphs.push(line);
    });

    var html = '<p class="assist-q">🗣 ' + escapeHtml(question) + "</p>";
    paragraphs.forEach(function (p) { html += "<p>" + escapeHtml(p) + "</p>"; });
    var stepPrefix = (A[answerLang] && A[answerLang].stepsPrefix) || a("stepsPrefix");
    if (steps.length) {
      // This heading is part of the answer, so it uses the answer language.
      html += "<p><strong>" + escapeHtml(stepPrefix) + "</strong></p><ol class='assist-steps'>";
      steps.forEach(function (s) { html += "<li>" + escapeHtml(s) + "</li>"; });
      html += "</ol>";
    }
    el.answer.dataset.hasAnswer = "1";
    el.answer.innerHTML = html;
    el.greet.hidden = true;
    el.examples.hidden = true;
    // Speak the same answer text, in the same order, that is shown on screen.
    var shown = paragraphs.slice();
    if (steps.length) {
      shown.push(stepPrefix);
      steps.forEach(function (s, i) { shown.push((i + 1) + ". " + s); });
    }
    lastAnswer = shown.join("\n");
    paintControls();
  }

  function showProblem(question, message) {
    el.answer.dataset.hasAnswer = "1";
    el.answer.innerHTML =
      '<p class="assist-q">🗣 ' + escapeHtml(question) + "</p>" +
      '<p class="assist-error">' + escapeHtml(message) + "</p>" +
      '<button type="button" class="btn btn-outline assist-retry" data-assist-retry>' +
      "↻ " + escapeHtml(a("retry")) + "</button>";
    el.greet.hidden = true;
    el.examples.hidden = true;
    lastAnswer = message;
    var again = el.answer.querySelector("[data-assist-retry]");
    if (again) {
      again.addEventListener("click", function () {
        if (!busy && lastQuestion) ask(lastQuestion);
      });
    }
    paintControls();
  }

  function answerError(code) {
    if (code === "ai_not_configured") return a("aiOff");
    if (code === "ai_quota" || code === "free_limit") return a("quota");
    if (code === "ai_auth") return a("aiAuth");
    if (code === "ai_busy" || code === "ai_unavailable") return a("aiBusy");
    if (code === "ai_bad_response") return a("badReply");
    return a("aiDown");
  }

  function ask(question, options) {
    question = String(question || "").replace(/\s+/g, " ").trim();
    if (!question || busy) return;
    var opts = options || {};
    // The selected website language is always the required answer language.
    var selectedLang = lang();
    lastQuestion = question;
    el.input.value = question;
    stopSpeech(true);
    lastAnswer = "";
    answerLang = selectedLang;
    paintControls();

    // The status probe avoids a guaranteed failed request when no service is set.
    if (aiReady === false) {
      var off = a("aiOff");
      showProblem(question, off);
      setStatus(off);
      return;
    }

    busy = true;
    el.send.disabled = true;
    el.send.setAttribute("aria-busy", "true");
    paintMic();
    setStatus(a("thinking"));
    el.answer.dataset.hasAnswer = "1";
    el.greet.hidden = true;
    el.examples.hidden = true;
    el.answer.innerHTML =
      '<p class="assist-q">🗣 ' + escapeHtml(question) + "</p>" +
      '<p class="assist-thinking">' + escapeHtml(a("thinking")) + "</p>";
    el.answer.focus && el.answer.focus();

    var mine = ++askToken;
    requestAnswer(question, selectedLang)
      .then(function (res) {
        if (mine !== askToken) return;
        busy = false;
        el.send.disabled = false;
        el.send.removeAttribute("aria-busy");
        paintMic();
        if (!res.ok || !res.data || typeof res.data.answer !== "string" || !res.data.answer.trim()) {
          var code = res.data && res.data.error;
          var message = answerError(code);
          showProblem(question, message);
          setStatus(message);
          return;
        }
        var answer = res.data.answer.trim();
        var gotLang = res.data.lang && A[res.data.lang] ? res.data.lang : selectedLang;
        // If the website language changed while waiting, ask again so the
        // displayed and spoken answer always match the selected language.
        if (gotLang !== lang()) {
          ask(lastQuestion);
          return;
        }
        answerLang = gotLang;
        history.push({ role: "user", content: question }, { role: "assistant", content: answer });
        if (history.length > 8) history = history.slice(-8);
        renderAnswer(question, answer);
        // Speak the cleaned text that is shown on screen, not raw Markdown.
        if (voiceEnabled && opts.speak !== false) speak(lastAnswer, gotLang, false);
        else setStatus(a("playHint"));
      })
      .catch(function (err) {
        if (mine !== askToken) return;
        busy = false;
        el.send.disabled = false;
        el.send.removeAttribute("aria-busy");
        paintMic();
        var message = err && err.name === "AbortError" ? a("timeout") : a("aiDown");
        showProblem(question, message);
        setStatus(message);
      });
  }

  /* ---------------- speech output ---------------- */
  function speak(text, speechLang, manual) {
    if (!manual && !voiceEnabled) { setStatus(a("voiceOff")); return; }
    if (!text) return;
    if (!DS.speech || !DS.speech.supported()) { setStatus(a("speechUnsupported")); return; }
    var sayLang = speechLang && A[speechLang] ? speechLang : (answerLang && A[answerLang] ? answerLang : lang());
    speakingLang = sayLang;
    speakingReason = "";
    setStatus(fmt(a("preparing"), LANG_NAME[sayLang]));
    DS.speech.speak(text, { lang: sayLang, rate: DS.state.rate, owner: "assistant" });
    paintControls();
  }

  function stopSpeech(silent) {
    if (DS.speech) DS.speech.stop(silent);
    assistantState = "idle";
    paintControls();
  }

  if (DS.speech) {
    DS.speech.subscribe(function (event) {
      if (event.owner !== "assistant") {
        if (event.state === "speaking" && assistantState !== "idle") {
          assistantState = "idle";
          paintControls();
        }
        return;
      }
      if (event.state === "loading") {
        assistantState = "loading";
      } else if (event.state === "speaking") {
        assistantState = "speaking";
        if (event.reason) speakingReason = event.reason;
        if (event.mode === "online" && event.reason) {
          setStatus(fmt(a("noVoiceFallback"), LANG_NAME[event.lang || speakingLang || lang()]));
        } else {
          setStatus(a("playing") + (event.mode === "online" ? " · " + a("onlineVoice") : ""));
        }
      } else if (event.state === "paused") {
        assistantState = "paused";
        setStatus(a("pausedNow"));
      } else if (event.state === "ended") {
        assistantState = "idle";
        setStatus(a("playHint"));
      } else if (event.state === "stopped") {
        assistantState = "idle";
        if (!event.silent) setStatus(a("stoppedNow"));
      } else if (event.state === "error") {
        assistantState = "idle";
        var reason = event.reason || speakingReason;
        if (event.code === "play_blocked") setStatus(a("playBlocked"));
        else if (reason === "no_voice" || reason === "voice_error" || reason === "synthesis_unsupported") {
          setStatus(fmt(a("noVoiceFail"), LANG_NAME[speakingLang || lang()]));
        } else {
          setStatus(fmt(a("voiceFail"), LANG_NAME[speakingLang || lang()]));
        }
      }
      paintControls();
    });
  }

  /* ---------------- microphone ---------------- */
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null;
  var listening = false;
  var recorder = null;
  var recording = false;
  var recordStream = null;
  var recordChunks = [];
  var recordStartedAt = 0;
  var recordTimeout = null;
  var browserRetried = false;
  var startGuard = null;
  var serverSTT = false;
  var aiReady = null;
  var aiConfigured = null;

  fetch("/api/ai-status")
    .then(function (res) { return res.json(); })
    .then(function (data) {
      serverSTT = !!(data && data.speech);
      aiReady = !!(data && data.configured);
      aiConfigured = aiReady;
      if (el.setup) {
        el.setup.hidden = aiReady;
        el.setup.textContent = aiReady ? "" : a("setup");
      }
    })
    .catch(function () { /* the browser's own recognition may still work */ });

  function clearGuard() {
    if (startGuard) { clearTimeout(startGuard); startGuard = null; }
  }

  function beginBrowserSTT() {
    var name = LANG_NAME[lang()];
    try {
      rec = new Rec();
    } catch (err) {
      beginRecording();
      return;
    }
    rec.lang = LANG[lang()];
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    rec.onstart = function () {
      clearGuard();
      listening = true;
      paintMic();
      setStatus(a("listening"));
    };
    rec.onresult = function (event) {
      browserRetried = false;
      var text = "";
      for (var i = event.resultIndex; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
      }
      text = text.trim();
      if (!text) { setStatus(a("noSpeech")); return; }
      setStatus(a("processing"));
      el.input.value = text;
      if (el.auto.checked) {
        ask(text);
      } else {
        setStatus(a("recognized"));
        el.input.focus();
        el.input.setSelectionRange(text.length, text.length);
      }
    };
    rec.onerror = function (event) {
      clearGuard();
      listening = false;
      paintMic();
      var code = event && event.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        setStatus(a("denied"));
      } else if (code === "no-speech") {
        setStatus(a("noSpeech"));
      } else if (code === "network") {
        if (serverSTT) {
          // The server can transcribe the real recording, so use it now.
          setStatus(a("processing"));
          beginRecording();
        } else if (!browserRetried) {
          // The browser recogniser fails now and then even with a good link.
          browserRetried = true;
          setTimeout(function () { if (!listening && !recording && !busy) beginBrowserSTT(); }, 600);
        } else {
          // No second engine is configured, so say what is really missing.
          setMicProblem(a("network") + " " + a("sttKey"));
        }
      } else if (code === "language-not-supported") {
        // The browser has no real model for this language. Say so, and name the
        // server setting that adds genuine multilingual speech-to-text.
        setMicProblem(fmt(a("unsupportedLang"), name) + " " + a("sttKey"));
        if (serverSTT) beginRecording();
      } else if (code === "aborted") {
        // The user stopped the microphone; that is not a failure.
        setStatus(a("startHint"));
      } else {
        setMicProblem(a("noSpeech"));
      }
    };
    rec.onend = function () {
      clearGuard();
      listening = false;
      paintMic();
    };
    try {
      rec.start();
    } catch (err) {
      clearGuard();
      beginRecording();
      return;
    }
    // Some browsers accept start() and then do nothing at all. Do not leave
    // the button spinning: report it and offer a Retry.
    clearGuard();
    startGuard = setTimeout(function () {
      startGuard = null;
      if (listening) return;
      // Drop the abort callback first, so its "aborted" error cannot overwrite
      // the real message below.
      try { rec.onerror = null; rec.onend = null; } catch (err) { /* ignore */ }
      try { rec.abort ? rec.abort() : rec.stop(); } catch (err) { /* already stopped */ }
      listening = false;
      paintMic();
      if (serverSTT) beginRecording();
      else setMicProblem(a("network") + " " + a("sttKey"));
    }, 8000);
  }

  /* A permission prompt that is never answered must not freeze the button. */
  function requestMic() {
    var media = navigator.mediaDevices.getUserMedia({ audio: true });
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        reject({ name: "TimeoutError" });
      }, 9000);
      media.then(function (stream) {
        if (done) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        done = true;
        clearTimeout(timer);
        resolve(stream);
      }, function (err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function micError(err) {
    if (!window.isSecureContext) return a("insecure");
    var name = err && err.name;
    if (name === "TimeoutError") return a("micNoAnswer");
    if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") {
      return a("denied");
    }
    if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
      return a("noDevice");
    }
    if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
      return a("micBusy");
    }
    return a("noSTT");
  }

  function beginRecording() {
    if (!navigator.mediaDevices || typeof window.MediaRecorder !== "function") {
      setStatus(a("noSTT"));
      return;
    }
    requestMic().then(function (stream) {
      recordStream = stream;
      recordChunks = [];
      var mime = "";
      if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
        mime = "audio/webm;codecs=opus";
      }
      try {
        recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      } catch (err) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        setStatus(a("noSTT"));
        return;
      }
      recorder.ondataavailable = function (event) {
        if (event.data && event.data.size) recordChunks.push(event.data);
      };
      recorder.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        recordStream = null;
        recording = false;
        if (recordTimeout) { clearTimeout(recordTimeout); recordTimeout = null; }
        var spoken = Date.now() - recordStartedAt;
        paintMic();
        // A tap, not speech, gives almost no audio. Do not claim success.
        if (spoken < 700) { setStatus(a("noSpeech")); recordChunks = []; return; }
        sendRecording();
      };
      recorder.start();
      recordStartedAt = Date.now();
      // Stop on its own so a forgotten recording cannot grow without limit.
      if (recordTimeout) clearTimeout(recordTimeout);
      recordTimeout = setTimeout(function () { if (recording) stopRecording(); }, 30000);
      recording = true;
      listening = false;
      paintMic();
      setStatus(a("listening"));
    }).catch(function (err) {
      listening = false;
      recording = false;
      paintMic();
      setMicProblem(micError(err));
    });
  }

  function stopRecording() {
    if (recorder && recorder.state !== "inactive") {
      setStatus(a("processing"));
      try { recorder.stop(); } catch (err) { /* already stopped */ }
    }
  }

  function discardRecording() {
    if (recordTimeout) { clearTimeout(recordTimeout); recordTimeout = null; }
    if (recordStream) {
      recordStream.getTracks().forEach(function (t) { t.stop(); });
      recordStream = null;
    }
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      try { recorder.stop(); } catch (err) { /* already stopped */ }
    }
    recorder = null;
    recordChunks = [];
    recording = false;
    paintMic();
  }

  function sendRecording() {
    var blob = new Blob(recordChunks, { type: (recorder && recorder.mimeType) || "audio/webm" });
    recordChunks = [];
    if (blob.size < 1200) { setStatus(a("noSpeech")); return; }
    setStatus(a("processing"));
    // The server detects the spoken language for the editable question text.
    // The selected website language still controls the AI answer and voice.
    fetch("/api/stt?auto=1", {
      method: "POST",
      headers: { "content-type": blob.type },
      body: blob,
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { ok: res.ok, status: res.status, data: data || {} };
        });
      })
      .then(function (res) {
        if (!res.ok || !res.data.text) {
          var code = res.data && res.data.error;
          if (res.status === 503) {
            // No key on the server: that is the real reason, not bad internet.
            serverSTT = false;
            setMicProblem(code === "ai_auth" ? a("aiAuth") : a("sttKey"));
          } else if (code === "ai_quota") {
            setMicProblem(a("quota"));
          } else if (code === "ai_unreachable" || code === "stt_unreachable") {
            setMicProblem(a("network"));
          } else {
            setMicProblem(a("noSpeech"));
          }
          return;
        }
        var heard = String(res.data.text).trim();
        el.input.value = heard;
        if (el.auto.checked) ask(heard);
        else {
          setStatus(a("recognized"));
          el.input.focus();
          el.input.setSelectionRange(heard.length, heard.length);
        }
      })
      .catch(function () { setMicProblem(a("network")); });
  }

  function startListening() {
    if (busy) return;
    if (listening) { stopVoiceInput(true); return; }
    if (recording) { stopRecording(); return; }
    if (!window.isSecureContext) { setStatus(a("insecure")); return; }
    // The learner can interrupt a spoken answer and ask a new question.
    stopSpeech(true);
    // Show "Listening…" immediately, including while permission is being asked.
    setStatus(a("listening"));
    // A configured backend transcribes the real recorded audio, which covers
    // all five languages. Without it, the browser's own recogniser is used.
    if (serverSTT) { setStatus(a("micWait")); beginRecording(); return; }
    if (!Rec) {
      // This browser has no recogniser of its own. Record the real audio and
      // let the server try; say what is missing if the server has no key.
      setStatus(a("micWait"));
      beginRecording();
      return;
    }
    // Ask for the real microphone first: some browsers' speech recognisers
    // fail silently when permission is blocked, which would leave the UI
    // waiting forever. This surfaces denied, missing and busy devices.
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      beginBrowserSTT();
      return;
    }
    setStatus(a("micWait"));
    requestMic().then(function (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      beginBrowserSTT();
    }).catch(function (err) {
      listening = false;
      paintMic();
      setMicProblem(micError(err));
    });
  }

  function stopVoiceInput(discard) {
    clearGuard();
    if (rec) {
      try { rec.abort ? rec.abort() : rec.stop(); } catch (err) { /* already stopped */ }
    }
    listening = false;
    if (discard) discardRecording();
    else if (recording) stopRecording();
    paintMic();
  }

  /* ---------------- interaction ---------------- */
  function openPanel() {
    panel.hidden = false;
    fab.setAttribute("aria-expanded", "true");
    paint();
    el.input.focus();
  }

  function closePanel() {
    panel.hidden = true;
    fab.setAttribute("aria-expanded", "false");
    stopVoiceInput(true);
    stopSpeech(true);
    fab.focus();
  }

  el.fab.addEventListener("click", function () {
    if (panel.hidden) openPanel(); else closePanel();
  });
  el.close.addEventListener("click", closePanel);
  el.form.addEventListener("submit", function (event) {
    event.preventDefault();
    ask(el.input.value);
  });
  el.mic.addEventListener("click", startListening);
  el.voice.addEventListener("click", function () {
    voiceEnabled = !voiceEnabled;
    if (!voiceEnabled) stopSpeech(true);
    paintVoice();
    setStatus(a(voiceEnabled ? "playHint" : "voiceOff"));
  });
  el.play.addEventListener("click", function () {
    if (lastAnswer) speak(lastAnswer, answerLang, true);
    else setStatus(a("startHint"));
  });
  el.pause.addEventListener("click", function () { if (DS.speech) DS.speech.pause(); });
  el.resume.addEventListener("click", function () { if (DS.speech) DS.speech.resume(); });
  el.stop.addEventListener("click", function () { stopSpeech(false); stopVoiceInput(true); });
  el.repeat.addEventListener("click", function () {
    if (lastAnswer) speak(lastAnswer, answerLang, true);
    else setStatus(a("startHint"));
  });
  el.input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      ask(el.input.value);
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !panel.hidden) closePanel();
  });

  /* A new website language changes the teacher labels, stops speech in the
     old language, and makes every new answer use the new selected language. */
  document.addEventListener("ds:lang", function (event) {
    var next = event && event.detail && event.detail.lang;
    if (!next || !(next in A)) return;
    // applySettings also fires ds:lang for font and contrast changes.
    if (next === lastSiteLang) return;
    lastSiteLang = next;
    if (assistantState !== "idle") stopSpeech(true);
    paint();
    if (!el.answer.dataset.hasAnswer) setStatus(a("startHint"));
    else setStatus(fmt(a("langChanged"), LANG_NAME[next]));
  });

  paint();
})();
