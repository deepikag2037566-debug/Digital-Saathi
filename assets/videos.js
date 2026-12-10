/* Digital Saathi — real video tutorials.
 *
 * Every entry below is a public YouTube video that plays inside this site.
 * Each video id was checked against YouTube's oEmbed endpoint (HTTP 200 = public
 * and embeddable) and its watch page (playableInEmbed: true) before being added.
 * Durations were read from YouTube, not guessed.
 *
 * `topic` links a video to an existing lesson so the written steps and summary
 * come from the course content. Entries without `topic` carry their own short
 * description and steps.
 */
(function () {
  "use strict";

  window.VIDEO_LESSONS = [
    /* ---- Module 1: Smartphone basics ---- */
    {
      id: "v1-1", module: "m1", topic: "m1t1",
      yt: "85TKtUCeMvI", videoTitle: "learn how to use your android phone for seniors",
      channel: "Boomers Tech Show", seconds: 520,
    },
    {
      id: "v1-2", module: "m1", topic: "m1t2",
      yt: "2PnJ1cDb2LI", videoTitle: "Learn Smartphone for Beginners 1 - What is Smartphone? Home Screen and Icons",
      channel: "TechAble Assistive Technology", seconds: 737,
    },
    {
      id: "v1-3", module: "m1", topic: "m1t3",
      yt: "GX-B3oed-3o", videoTitle: "How To Use Touchscreen Essentials - A Beginners Tutorial",
      channel: "Geeks On Tour", seconds: 269,
    },
    {
      id: "v1-4", module: "m1", topic: "m1t4",
      yt: "FDFgSYRts-I", videoTitle: "How to Make & Receive Calls on Android | Complete Calling Guide for Beginners",
      channel: "Full Course Online", seconds: 268,
      related: ["m1t5"],
    },
    {
      id: "v1-5", module: "m1", topic: "m1t6",
      yt: "KH2FVdpOt7o", videoTitle: "How to Save Contacts on an Android Phone | Google Contacts",
      channel: "A Tech Channel", seconds: 84,
    },
    {
      id: "v1-6", module: "m1", topic: "m1t7",
      yt: "ENyIfB_72vE", videoTitle: "How to Send a Text Message on Android (Complete Beginner's Guide)",
      channel: "Quick Tutorials", seconds: 230,
    },
    {
      id: "v1-7", module: "m1", topic: "m1t8",
      yt: "_4EQonjk2zI", videoTitle: "How To Connect Your Android Phone To WiFi",
      channel: "Tech Time With Timmy", seconds: 519,
    },
    {
      id: "v1-8", module: "m1", topic: "m1t9",
      yt: "k7iQnRQT04Q", videoTitle: "How to set up the Android Quick settings panel",
      channel: "SeeWay", seconds: 136,
    },
    {
      id: "v1-9", module: "m1", topic: "m1t10",
      yt: "h5qKJWwuS3o", videoTitle: "How to take a picture on your android smartphone",
      channel: "Above and Beyond tech", seconds: 200,
    },
    {
      id: "v1-10", module: "m1",
      yt: "nCkkvghdiCM", videoTitle: "How to get Android apps using the Play Store app",
      channel: "Google Help", seconds: 98,
      name: "Installing and opening apps",
      nameHi: "ऐप इंस्टॉल करना और खोलना",
      nameKn: "ಆ್ಯಪ್ ಸ್ಥಾಪಿಸಿ ತೆರೆಯುವುದು",
      desc: "Open the Play Store, search for an app such as WhatsApp, install it, then open it from your home screen.",
      steps: [
        "Open the Play Store app. It has a colourful triangle icon.",
        "Tap the search bar at the top and type the name of the app you want, for example WhatsApp.",
        "Tap the app, then tap Install and wait for it to finish.",
        "Tap Open, or find the new icon on your home screen and tap it.",
      ],
    },

    /* ---- Module 2: Internet learning ---- */
    {
      id: "v2-1", module: "m2", topic: "m2t1",
      yt: "y_ep6_WfCXI", videoTitle: "Internet Basics - Part 1",
      channel: "Loveland Public Library", seconds: 202,
    },
    {
      id: "v2-2", module: "m2", topic: "m2t2",
      yt: "COJ7HrYqDMM", videoTitle: "Chrome on Samsung and Android",
      channel: "Bobology", seconds: 1112,
      note: "This is a longer class recording. The first few minutes show Chrome opening and the address bar.",
    },
    {
      id: "v2-3", module: "m2", topic: "m2t4",
      yt: "Z9n3VPTQYqo", videoTitle: "How to Use Google Search Beginners Guide",
      channel: "Tech Life Unity", seconds: 262,
      related: ["m2t3"],
    },
    {
      id: "v2-4", module: "m2", topic: "m2t5",
      yt: "UIxJ3aCb25k", videoTitle: "Guy's Guides for Seniors: Beginner basics of Google Chrome",
      channel: "Web of the Week", seconds: 357,
      note: "Shows the address bar, opening a page and tabs, explained slowly for seniors.",
    },
    {
      id: "v2-5", module: "m2", topic: "m2t6",
      yt: "ZLI25wVlGO4", videoTitle: "How To Use YouTube! (Complete Beginners Guide)",
      channel: "Cozy Alpaca", seconds: 372,
    },
    {
      id: "v2-6", module: "m2", topic: "m2t7",
      yt: "9qPiNhAmFHw", videoTitle: "How To Find Downloads On Android",
      channel: "Howfinity", seconds: 60,
    },
    {
      id: "v2-7", module: "m2", topic: "m2t8",
      yt: "sYHxF98TU9k", videoTitle: "How to Send an Email With an Android Phone or Tablet",
      channel: "Teach Mom How", seconds: 225,
      related: ["m4t7"],
    },
    {
      id: "v2-8", module: "m2", topic: "m2t9",
      yt: "mTxdd7K0P3w", videoTitle: "How To Video Call On Android",
      channel: "Technomentary", seconds: 134,
    },

    /* ---- Module 3: Digital payments (learning only) ---- */
    {
      id: "v3-1", module: "m3", topic: "m3t2",
      yt: "1Z1eZurhP-0", videoTitle: "What Is UPI & How It Works?",
      channel: "IIC Lakshya", seconds: 237,
    },
    {
      id: "v3-2", module: "m3", topic: "m3t3",
      yt: "3Y9dGqa_leg", videoTitle: "How to Scan and Pay in PhonePe? | UPI QR Code Payment",
      channel: "House of Apps English", seconds: 199,
    },
    {
      id: "v3-3", module: "m3", topic: "m3t1",
      yt: "X7KdmnM39mg", videoTitle: "How to Send Money using BHIM UPI App",
      channel: "ProgrammingKnowledge2", seconds: 60,
    },
    {
      id: "v3-4", module: "m3",
      yt: "fCPKElRhDQc", videoTitle: "How to Check Payment History in PhonePe",
      channel: "House of Apps English", seconds: 173,
      name: "Recognising a payment confirmation",
      nameHi: "भुगतान की पुष्टि पहचानना",
      nameKn: "ಪಾವತಿ ದೃಢೀಕರಣವನ್ನು ಗುರುತಿಸುವುದು",
      desc: "See what a finished UPI payment looks like, and how to check the same payment later in the app's history.",
      steps: [
        "After paying, wait for the green tick and the word Success before you close the screen.",
        "Read the amount and the receiver's name on the confirmation screen.",
        "Open the app's history or transaction list to see the same payment again.",
        "If you are unsure, check your bank SMS or passbook. Never share an OTP or PIN to 'confirm' a payment.",
      ],
    },
    {
      id: "v3-5", module: "m3", topic: "m3t4",
      yt: "mdSZSDnnC9k", videoTitle: "How to Pay Electricity Bill in PhonePe",
      channel: "Tech Easy", seconds: 167,
      note: "The same Recharge and Bills section also pays water, gas, DTH and mobile bills.",
    },

    /* ---- Module 4: Communication ---- */
    {
      id: "v4-1", module: "m4", topic: "m4t1",
      yt: "iHUBPKbRwFA", videoTitle: "How to Use WhatsApp Beginners Guide",
      channel: "Tech Life Unity", seconds: 436,
    },
    {
      id: "v4-2", module: "m4", topic: "m4t2",
      yt: "Kg18K6giiKs", videoTitle: "How to Send Messages on WhatsApp Android",
      channel: "Dexter Tutorials", seconds: 114,
    },
    {
      id: "v4-3", module: "m4", topic: "m4t3",
      yt: "TJa1b_mTcm0", videoTitle: "How to Send Photo in WhatsApp - Full Guide",
      channel: "Apple Guy", seconds: 83,
    },
    {
      id: "v4-4", module: "m4",
      yt: "zN7LllEhbfw", videoTitle: "How to Send a Voice Message | WhatsApp",
      channel: "WhatsApp", seconds: 31,
      name: "Sending a voice message",
      nameHi: "वॉइस संदेश भेजना",
      nameKn: "ಧ್ವನಿ ಸಂದೇಶ ಕಳುಹಿಸುವುದು",
      desc: "Record a short spoken message and send it, so you do not have to type on the keyboard.",
      steps: [
        "Open the chat with the person you want to talk to.",
        "Press and hold the green microphone button at the bottom right.",
        "Speak clearly, then lift your finger to send the message.",
        "To cancel, slide your finger away from the button before lifting it.",
      ],
    },
    {
      id: "v4-5", module: "m4", topic: "m4t5",
      yt: "OObSl9KahCE", videoTitle: "How to Make a WhatsApp Video Call (Easy Beginner Guide)",
      channel: "Supreme Guru Tech", seconds: 141,
      note: "This shows a video call. An audio call uses the same phone button at the top of the chat.",
      related: ["m4t4"],
    },
    {
      id: "v4-6", module: "m4", topic: "m4t6",
      yt: "J4ZLiopPr4w", videoTitle: "How To Create WhatsApp Group - Full Guide",
      channel: "GuideRealm", seconds: 87,
    },

    /* ---- Module 5: Online safety ---- */
    {
      id: "v5-1", module: "m5", topic: "m5t2",
      yt: "kfl__qBvQs8", videoTitle: "How Scammers Are Sending Fraud Messages To HDFC Customers",
      channel: "India Today", seconds: 146,
      related: ["m5t4"],
    },
    {
      id: "v5-2", module: "m5", topic: "m5t3",
      yt: "gi71u-SWFeE", videoTitle: "OTP Fraud Awareness | #CyberJagrooktaDiwas",
      channel: "Bank of Baroda", seconds: 103,
      related: ["m3t7"],
    },
    {
      id: "v5-3", module: "m5", topic: "m5t7",
      yt: "yiLoilIcC_0", videoTitle: "Use trusted and secure websites",
      channel: "ISEA - Stay Safe Online", seconds: 42,
      related: ["m2t10", "m3t6"],
    },
    {
      id: "v5-4", module: "m5", topic: "m5t5",
      yt: "aEmF3Iylvr4", videoTitle: "How to Create a Strong Password",
      channel: "Safety in Canada", seconds: 210,
    },
    {
      id: "v5-5", module: "m5", topic: "m5t6",
      yt: "aO858HyFbKI", videoTitle: "11 Internet Safety Tips for Your Online Security",
      channel: "Kaspersky", seconds: 241,
      related: ["m5t1"],
    },
    {
      id: "v5-6", module: "m5", topic: "m5t8",
      yt: "AIyb5o8-lC0", videoTitle: "How to file a cybercrime report?",
      channel: "Young Leaders for Active Citizenship", seconds: 803,
      note: "Refers to the National Cyber Crime Reporting Portal (cybercrime.gov.in) and helpline 1930.",
    },
  ];

  window.VIDEO_UI = {
    en: {
      intro: "Watch a real video tutorial for each step, then follow the written steps below it.",
      noticeTitle: "About these videos",
      noticeBody: "Every tutorial here is a real YouTube video that plays inside this page. The videos are in simple English. If a video has subtitles, press CC in the player. The written steps under each video are in English too.",
      searchLabel: "Search video tutorials",
      searchPlaceholder: "Type a topic, for example WhatsApp or Wi-Fi",
      filterLabel: "Choose a module",
      allModules: "All modules",
      tutorials: "tutorials",
      continueWatching: "Continue watching",
      resumeAt: "Continue from",
      startAgain: "Start again",
      whatYouLearn: "What you will understand",
      videoBy: "Video",
      duration: "duration",
      playerHelp: "Use the big buttons below the video, or the controls inside the video.",
      captionsNote: "For full screen press ⛶. For captions press CC inside the player where the video offers them.",
      prevTutorial: "Previous tutorial",
      nextTutorial: "Next tutorial",
      noResults: "No tutorial matches your search.",
      clearSearch: "Clear search",
      watchVideo: "Watch tutorial",
      markComplete: "Mark as completed",
      englishNote: "All videos are in English. The written steps below each video help you follow along.",
      englishAudio: "English audio",
      lessonCta: "Prefer watching? Open the video tutorial for this lesson.",
      allVideos: "All video tutorials",
    },
    hi: {
      intro: "हर चरण के लिए असली वीडियो देखें और उसके नीचे लिखे चरणों का पालन करें।",
      noticeTitle: "इन वीडियो के बारे में",
      noticeBody: "यहाँ हर पाठ एक असली YouTube वीडियो है जो इसी पृष्ठ पर चलता है। वीडियो सरल अंग्रेज़ी में हैं। उपशीर्षक के लिए प्लेयर में CC दबाएँ। नीचे लिखे चरण भी अंग्रेज़ी में हैं।",
      searchLabel: "वीडियो पाठ खोजें",
      searchPlaceholder: "विषय लिखें, जैसे WhatsApp या Wi-Fi",
      filterLabel: "मॉड्यूल चुनें",
      allModules: "सभी मॉड्यूल",
      tutorials: "पाठ",
      continueWatching: "देखना जारी रखें",
      resumeAt: "यहाँ से जारी रखें",
      startAgain: "फिर से शुरू करें",
      whatYouLearn: "आप क्या सीखेंगे",
      videoBy: "वीडियो",
      duration: "अवधि",
      playerHelp: "वीडियो के नीचे दिए बड़े बटन या वीडियो के अंदर के नियंत्रण इस्तेमाल करें।",
      captionsNote: "पूरी स्क्रीन के लिए ⛶ दबाएँ। उपशीर्षक के लिए प्लेयर में CC दबाएँ (जहाँ उपलब्ध हो)।",
      prevTutorial: "पिछला पाठ",
      nextTutorial: "अगला पाठ",
      noResults: "आपकी खोज से कोई पाठ नहीं मिला।",
      clearSearch: "खोज साफ़ करें",
      watchVideo: "वीडियो देखें",
      markComplete: "पूरा हुआ चिह्नित करें",
      englishNote: "सभी वीडियो अंग्रेज़ी में हैं। समझने में मदद के लिए हर वीडियो के नीचे लिखे चरण देखें।",
      englishAudio: "अंग्रेज़ी आवाज़",
      lessonCta: "देखना पसंद है? इस पाठ का वीडियो खोलें।",
      allVideos: "सभी वीडियो पाठ",
    },
    kn: {
      intro: "ಪ್ರತಿ ಹಂತಕ್ಕೂ ನಿಜವಾದ ವೀಡಿಯೊ ನೋಡಿ, ನಂತರ ಅದರ ಕೆಳಗೆ ಬರೆದ ಹಂತಗಳನ್ನು ಅನುಸರಿಸಿ.",
      noticeTitle: "ಈ ವೀಡಿಯೊಗಳ ಬಗ್ಗೆ",
      noticeBody: "ಇಲ್ಲಿನ ಪ್ರತಿ ಪಾಠವೂ ಈ ಪುಟದಲ್ಲೇ ಚಲಿಸುವ ನಿಜವಾದ YouTube ವೀಡಿಯೊ. ವೀಡಿಯೊಗಳು ಸರಳ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿವೆ. ಉಪಶೀರ್ಷಿಕೆಗಾಗಿ ಪ್ಲೇಯರ್‌ನಲ್ಲಿ CC ಒತ್ತಿ. ಕೆಳಗಿನ ಹಂತಗಳೂ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿವೆ.",
      searchLabel: "ವೀಡಿಯೊ ಪಾಠಗಳನ್ನು ಹುಡುಕಿ",
      searchPlaceholder: "ವಿಷಯ ಬರೆಯಿರಿ, ಉದಾ. WhatsApp ಅಥವಾ Wi-Fi",
      filterLabel: "ಮಾಡ್ಯೂಲ್ ಆಯ್ಕೆಮಾಡಿ",
      allModules: "ಎಲ್ಲಾ ಮಾಡ್ಯೂಲ್‌ಗಳು",
      tutorials: "ಪಾಠಗಳು",
      continueWatching: "ವೀಕ್ಷಣೆ ಮುಂದುವರಿಸಿ",
      resumeAt: "ಇಲ್ಲಿಂದ ಮುಂದುವರಿಸಿ",
      startAgain: "ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ",
      whatYouLearn: "ನೀವು ಏನು ಕಲಿಯುತ್ತೀರಿ",
      videoBy: "ವೀಡಿಯೊ",
      duration: "ಅವಧಿ",
      playerHelp: "ವೀಡಿಯೊ ಕೆಳಗಿನ ದೊಡ್ಡ ಬಟನ್‌ಗಳನ್ನು ಅಥವಾ ವೀಡಿಯೊದೊಳಗಿನ ನಿಯಂತ್ರಣಗಳನ್ನು ಬಳಸಿ.",
      captionsNote: "ಪೂರ್ಣ ಪರದೆಗೆ ⛶ ಒತ್ತಿ. ಉಪಶೀರ್ಷಿಕೆಗೆ ಪ್ಲೇಯರ್‌ನಲ್ಲಿ CC ಒತ್ತಿ (ಲಭ್ಯವಿದ್ದರೆ).",
      prevTutorial: "ಹಿಂದಿನ ಪಾಠ",
      nextTutorial: "ಮುಂದಿನ ಪಾಠ",
      noResults: "ನಿಮ್ಮ ಹುಡುಕಾಟಕ್ಕೆ ಯಾವುದೇ ಪಾಠ ಸಿಗಲಿಲ್ಲ.",
      clearSearch: "ಹುಡುಕಾಟ ತೆರವು ಮಾಡಿ",
      watchVideo: "ವೀಡಿಯೊ ನೋಡಿ",
      markComplete: "ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಿ",
      englishNote: "ಎಲ್ಲಾ ವೀಡಿಯೊಗಳು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿವೆ. ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಪ್ರತಿ ವೀಡಿಯೊದ ಕೆಳಗಿನ ಹಂತಗಳನ್ನು ನೋಡಿ.",
      englishAudio: "ಇಂಗ್ಲಿಷ್ ಧ್ವನಿ",
      lessonCta: "ನೋಡಲು ಇಷ್ಟವೇ? ಈ ಪಾಠದ ವೀಡಿಯೊ ತೆರೆಯಿರಿ.",
      allVideos: "ಎಲ್ಲಾ ವೀಡಿಯೊ ಪಾಠಗಳು",
    },
  };
})();
