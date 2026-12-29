import { SupportedLanguage } from '../types/account';

export interface SuggestionChipItem {
  label: string;
  prompt: string;
}

export interface UIStrings {
  nav: {
    chat: string;
    explore: string;
    planner: string;
    groups: string;
    safety: string;
    about: string;
    contact: string;
    account: string;
    admin: string;
    overview: string;
  };
  common: {
    signIn: string;
    guest: string;
    guestSession: string;
    newChat: string;
    lightMode: string;
    darkMode: string;
    close: string;
    loading: string;
    language: string;
    chooseLanguage: string;
    languageSyncNote: string;
    recentChats: string;
    noSavedChats: string;
  };
  hero: {
    badge: string;
    headline: string;
    subtitle: string;
    askPlaceholder: string;
    askCta: string;
    openWorkspace: string;
    footerNote: string;
    featuredRegion: string;
    featuredTitle: string;
    draftItinerary: string;
  };
  chat: {
    welcomeTitle: string;
    welcomeSubtitle: string;
    composerPlaceholder: string;
    quotaReached: string;
    guestNotice: string;
    thinking: string;
    send: string;
    speak: string;
    stop: string;
    cancel: string;
    listeningLabel: string;
    processingLabel: string;
    tapStopReview: string;
    copy: string;
    copied: string;
    listen: string;
    stopReading: string;
    openInPlanner: string;
    helpful: string;
    notHelpful: string;
    approvedSources: string;
    disclaimer: string;
    suggestionChips: SuggestionChipItem[];
    starterPrompts: Array<{ title: string; prompt: string }>;
  };
  explore: {
    eyebrow: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allInterests: string;
    allDistricts: string;
    allTags: string;
    anyBudget: string;
    anyMonth: string;
    savedOnly: string;
    clearFilters: string;
    viewGuide: string;
    planTrip: string;
    save: string;
    saved: string;
    compare: string;
    whyPrefix: string;
    yourMatches: string;
    recommendedForYou: string;
    photoComingSoon: string;
    noApprovedTitle: string;
    noMatchingTitle: string;
    noMatchingDesc: string;
    backToExplore: string;
  };
  planner: {
    eyebrow: string;
    title: string;
  };
  groups: {
    eyebrow: string;
    title: string;
  };
  safety: {
    eyebrow: string;
    title: string;
  };
  account: {
    eyebrow: string;
    title: string;
    preferredLanguage: string;
    savedDestinations: string;
    noSavedDestinations: string;
  };
}

const EN: UIStrings = {
  nav: {
    chat: 'Travel chat',
    explore: 'Explore destinations',
    planner: 'Trip planner',
    groups: 'Groups & expenses',
    safety: 'Safety hub',
    about: 'About Taverse AI',
    contact: 'Contact & support',
    account: 'Account',
    admin: 'Admin studio',
    overview: 'Overview',
  },
  common: {
    signIn: 'Sign in',
    guest: 'Guest',
    guestSession: 'Guest session',
    newChat: 'New chat',
    lightMode: 'Light mode',
    darkMode: 'Dark mode',
    close: 'Close',
    loading: 'Loading...',
    language: 'Language',
    chooseLanguage: 'Choose language',
    languageSyncNote: 'Updates interface text, assistant replies, and voice input together.',
    recentChats: 'Recent chats',
    noSavedChats: 'No saved chats yet.',
  },
  hero: {
    badge: 'India first and worldwide travel companion',
    headline: 'Plan every journey from one calm conversation',
    subtitle:
      'Chat in seven Indian or global languages to shape day-wise itineraries, compare seasons, and review INR budgets marked estimated or verified.',
    askPlaceholder: 'Plan 2 days in Mysuru',
    askCta: 'Ask Taverse',
    openWorkspace: 'Open workspace',
    footerNote: 'Free to use · Grounded in approved travel guides',
    featuredRegion: 'Himachal Pradesh · Featured region',
    featuredTitle: 'Himalayan valleys and heritage stays',
    draftItinerary: 'Draft itinerary in Planner',
  },
  chat: {
    welcomeTitle: 'Where would you like to travel',
    welcomeSubtitle:
      'Ask grounded questions, shape routes, and check seasons across seven languages using only verified guide facts.',
    composerPlaceholder: 'Ask about Mysuru, Coorg, Hampi, routes, or seasons...',
    quotaReached: 'Daily message limit reached',
    guestNotice: 'Guest mode allows 10 AI messages per day without saving history.',
    thinking: 'Checking approved guides',
    send: 'Send',
    speak: 'Speak',
    stop: 'Stop',
    cancel: 'Cancel',
    listeningLabel: 'Listening',
    processingLabel: 'Processing speech...',
    tapStopReview: 'Speak clearly, then tap Stop to edit before sending.',
    copy: 'Copy',
    copied: 'Copied',
    listen: 'Listen',
    stopReading: 'Stop',
    openInPlanner: 'Open in Planner',
    helpful: 'Helpful',
    notHelpful: 'Not helpful',
    approvedSources: 'Approved guide sources',
    disclaimer: 'Replies strictly follow approved guide entries. Verify live schedules and bookings from official sources.',
    suggestionChips: [
      { label: 'Plan 2 days in Mysuru', prompt: 'Plan 2 days in Mysuru using approved guide details.' },
      { label: 'Best time for Coorg', prompt: 'What is the best time to visit Coorg and key highlights?' },
      { label: 'Hampi heritage notes', prompt: 'Share approved highlights and tips for visiting Hampi.' },
      { label: 'Emergency helpline', prompt: 'What number should I call in an emergency in India?' },
    ],
    starterPrompts: [
      { title: 'Mysuru in 2 days', prompt: 'Plan 2 days in Mysuru using approved guide details.' },
      { title: 'Coorg hills & estates', prompt: 'What does your approved guide say about Coorg and best months to visit?' },
      { title: 'Hampi heritage walk', prompt: 'Share key attractions, transport notes, and tips for Hampi.' },
      { title: 'Coastal Gokarna', prompt: 'Tell me about beaches, stays, and ideal duration for Gokarna.' },
    ],
  },
  explore: {
    eyebrow: 'Destination Discovery',
    title: 'Explore Destinations',
    subtitle:
      'Curated guides with best visiting seasons, honest estimated daily spend, and clear photo & source credits.',
    searchPlaceholder: 'Search city, district, theme, or highlight...',
    allInterests: 'All Interests',
    allDistricts: 'All Districts',
    allTags: 'All Interest Tags',
    anyBudget: 'Any Budget',
    anyMonth: 'Any Month',
    savedOnly: 'Saved Only',
    clearFilters: 'Clear filters',
    viewGuide: 'View Guide',
    planTrip: 'Plan Trip',
    save: 'Save',
    saved: 'Saved',
    compare: 'Compare',
    whyPrefix: 'Why',
    yourMatches: 'Your Matched Places',
    recommendedForYou: 'Recommended For You',
    photoComingSoon: 'Photo coming soon',
    noApprovedTitle: 'No approved destinations are live yet',
    noMatchingTitle: 'No matching destinations',
    noMatchingDesc: 'Try clearing a filter or broadening your search term.',
    backToExplore: 'Back to Explore',
  },
  planner: {
    eyebrow: 'Itinerary Studio',
    title: 'Trip Planner',
  },
  groups: {
    eyebrow: 'Shared Trips',
    title: 'Groups & Expenses',
  },
  safety: {
    eyebrow: 'Travel Preparedness',
    title: 'Safety Hub',
  },
  account: {
    eyebrow: 'Personal Workspace',
    title: 'Account',
    preferredLanguage: 'Preferred language',
    savedDestinations: 'Saved Destinations',
    noSavedDestinations: 'No saved destinations yet. Tap the heart on any place in Explore.',
  },
};

const HI: UIStrings = {
  nav: {
    chat: 'यात्रा चैट',
    explore: 'स्थान खोजें',
    planner: 'यात्रा योजनाकार',
    groups: 'समूह और खर्च',
    safety: 'सुरक्षा केंद्र',
    about: 'Taverse AI के बारे में',
    contact: 'संपर्क और सहायता',
    account: 'खाता',
    admin: 'एडमिन स्टूडियो',
    overview: 'होम',
  },
  common: {
    signIn: 'साइन इन',
    guest: 'अतिथि',
    guestSession: 'अतिथि सत्र',
    newChat: 'नई चैट',
    lightMode: 'लाइट मोड',
    darkMode: 'डार्क मोड',
    close: 'बंद करें',
    loading: 'लोड हो रहा है...',
    language: 'भाषा',
    chooseLanguage: 'भाषा चुनें',
    languageSyncNote: 'इंटरफ़ेस, सहायक उत्तर और वॉइस इनपुट भाषा एक साथ बदलती है।',
    recentChats: 'हाल की चैट',
    noSavedChats: 'अभी कोई सहेजी गई चैट नहीं है।',
  },
  hero: {
    badge: 'भारत-प्रथम और वैश्विक यात्रा साथी',
    headline: 'एक शांत बातचीत से अपनी हर यात्रा की योजना बनाएं',
    subtitle:
      'सात भाषाओं में चैट करें, दिन-वार यात्रा कार्यक्रम बनाएं और केवल अनुमोदित गाइड तथ्यों के आधार पर सुझाव पाएं।',
    askPlaceholder: 'मैसूर में 2 दिन की योजना बनाएं',
    askCta: 'Taverse से पूछें',
    openWorkspace: 'वर्कस्पेस खोलें',
    footerNote: 'निःशुल्क · केवल अनुमोदित यात्रा गाइड पर आधारित',
    featuredRegion: 'हिमाचल प्रदेश · विशेष क्षेत्र',
    featuredTitle: 'हिमालयी घाटियाँ और विरासत प्रवास',
    draftItinerary: 'प्लानर में ड्राफ्ट बनाएं',
  },
  chat: {
    welcomeTitle: 'आप कहाँ यात्रा करना चाहेंगे',
    welcomeSubtitle:
      'केवल अनुमोदित गाइड जानकारी से मार्ग, मौसम और यात्रा सुझाव सात भाषाओं में पाएं।',
    composerPlaceholder: 'मैसूर, कूर्ग, हम्पी, मार्ग या मौसम के बारे में पूछें...',
    quotaReached: 'दैनिक संदेश सीमा पूरी हो गई',
    guestNotice: 'अतिथि मोड में इतिहास सहेजे बिना प्रति दिन 10 संदेश मिलते हैं।',
    thinking: 'अनुमोदित गाइड देख रहे हैं',
    send: 'भेजें',
    speak: 'बोलें',
    stop: 'रोकें',
    cancel: 'रद्द करें',
    listeningLabel: 'सुन रहे हैं',
    processingLabel: 'आवाज़ प्रोसेस हो रही है...',
    tapStopReview: 'स्पष्ट बोलें, फिर भेजने से पहले संपादन के लिए रोकें दबाएं।',
    copy: 'कॉपी',
    copied: 'कॉपी हुआ',
    listen: 'सुनें',
    stopReading: 'रोकें',
    openInPlanner: 'प्लानर में खोलें',
    helpful: 'उपयोगी',
    notHelpful: 'अनुपयोगी',
    approvedSources: 'अनुमोदित गाइड स्रोत',
    disclaimer: 'उत्तर केवल अनुमोदित गाइड प्रविष्टियों का अनुवाद और उपयोग करते हैं। बुकिंग से पहले आधिकारिक स्रोत जांचें।',
    suggestionChips: [
      { label: 'मैसूर में 2 दिन की योजना बनाएं', prompt: 'अनुमोदित गाइड जानकारी के आधार पर मैसूर में 2 दिन की यात्रा योजना बताएं।' },
      { label: 'कूर्ग घूमने का सही समय', prompt: 'कूर्ग घूमने का सबसे अच्छा समय और मुख्य आकर्षण क्या हैं?' },
      { label: 'हम्पी विरासत टिप्स', prompt: 'हम्पी यात्रा के मुख्य आकर्षण और उपयोगी सुझाव बताएं।' },
      { label: 'भारत आपातकालीन नंबर', prompt: 'भारत में आपात स्थिति में किस नंबर पर कॉल करना चाहिए?' },
    ],
    starterPrompts: [
      { title: 'मैसूर 2 दिन', prompt: 'अनुमोदित गाइड जानकारी के आधार पर मैसूर में 2 दिन की यात्रा योजना बताएं।' },
      { title: 'कूर्ग पहाड़ियाँ', prompt: 'कूर्ग और वहाँ जाने के सर्वोत्तम महीनों के बारे में अनुमोदित गाइड क्या कहता है?' },
      { title: 'हम्पी विरासत', prompt: 'हम्पी के मुख्य दर्शनीय स्थल, परिवहन और सुझाव बताएं।' },
      { title: 'गोकर्ण तट', prompt: 'गोकर्ण के समुद्र तट, ठहरने और आदर्श दिनों के बारे में बताएं।' },
    ],
  },
  explore: {
    eyebrow: 'गंतव्य खोज',
    title: 'स्थान खोजें',
    subtitle: 'सर्वोत्तम मौसम, अनुमानित दैनिक खर्च और स्पष्ट फ़ोटो श्रेय के साथ क्यूरेटेड गाइड।',
    searchPlaceholder: 'शहर, जिला, थीम या आकर्षण खोजें...',
    allInterests: 'सभी रुचियाँ',
    allDistricts: 'सभी जिले',
    allTags: 'सभी टैग',
    anyBudget: 'कोई भी बजट',
    anyMonth: 'कोई भी महीना',
    savedOnly: 'केवल सहेजे गए',
    clearFilters: 'फ़िल्टर हटाएं',
    viewGuide: 'गाइड देखें',
    planTrip: 'यात्रा बनाएं',
    save: 'सहेजें',
    saved: 'सहेजा गया',
    compare: 'तुलना करें',
    whyPrefix: 'क्यों',
    yourMatches: 'आपके लिए चुने गए स्थान',
    recommendedForYou: 'आपके लिए अनुशंसित',
    photoComingSoon: 'फ़ोटो जल्द आएगा',
    noApprovedTitle: 'अभी कोई अनुमोदित स्थान लाइव नहीं है',
    noMatchingTitle: 'कोई मेल खाता स्थान नहीं मिला',
    noMatchingDesc: 'कृपया फ़िल्टर हटाएं या खोज शब्द बदलें।',
    backToExplore: 'खोज पर वापस जाएं',
  },
  planner: { eyebrow: 'यात्रा स्टूडियो', title: 'यात्रा योजनाकार' },
  groups: { eyebrow: 'साझा यात्राएं', title: 'समूह और खर्च' },
  safety: { eyebrow: 'यात्रा तैयारी', title: 'सुरक्षा केंद्र' },
  account: {
    eyebrow: 'व्यक्तिगत कार्यक्षेत्र',
    title: 'खाता',
    preferredLanguage: 'पसंदीदा भाषा',
    savedDestinations: 'सहेजे गए स्थान',
    noSavedDestinations: 'अभी कोई सहेजा गया स्थान नहीं है। खोज में किसी स्थान पर दिल आइकन दबाएं।',
  },
};

const KN: UIStrings = {
  nav: {
    chat: 'ಪ್ರಯಾಣ ಚಾಟ್',
    explore: 'ಸ್ಥಳಗಳನ್ನು ಅನ್ವೇಷಿಸಿ',
    planner: 'ಪ್ರವಾಸ ಯೋಜಕ',
    groups: 'ಗುಂಪು ಮತ್ತು ವೆಚ್ಚ',
    safety: 'ಸುರಕ್ಷತಾ ಕೇಂದ್ರ',
    about: 'Taverse AI ಬಗ್ಗೆ',
    contact: 'ಸಂಪರ್ಕ ಮತ್ತು ನೆರವು',
    account: 'ಖಾತೆ',
    admin: 'ಅಡ್ಮಿನ್ ಸ್ಟುಡಿಯೋ',
    overview: 'ಮುಖಪುಟ',
  },
  common: {
    signIn: 'ಸೈನ್ ಇನ್',
    guest: 'ಅತಿಥಿ',
    guestSession: 'ಅತಿಥಿ ಅವಧಿ',
    newChat: 'ಹೊಸ ಚಾಟ್',
    lightMode: 'ಲೈಟ್ ಮೋಡ್',
    darkMode: 'ಡಾರ್ಕ್ ಮೋಡ್',
    close: 'ಮುಚ್ಚಿ',
    loading: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...',
    language: 'ಭಾಷೆ',
    chooseLanguage: 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',
    languageSyncNote: 'ಆ್ಯಪ್ ಪಠ್ಯ, ಸಹಾಯಕ ಉತ್ತರಗಳು ಮತ್ತು ಧ್ವನಿ ಭಾಷೆ ಒಟ್ಟಿಗೆ ಬದಲಾಗುತ್ತದೆ.',
    recentChats: 'ಇತ್ತೀಚಿನ ಚಾಟ್‌ಗಳು',
    noSavedChats: 'ಇನ್ನೂ ಉಳಿಸಿದ ಚಾಟ್‌ಗಳಿಲ್ಲ.',
  },
  hero: {
    badge: 'ಭಾರತ-ಮೊದಲ ಮತ್ತು ಜಾಗತಿಕ ಪ್ರಯಾಣ ಸಂಗಾತಿ',
    headline: 'ಒಂದು ಶಾಂತ ಸಂಭಾಷಣೆಯಿಂದ ಪ್ರತಿ ಪ್ರಯಾಣವನ್ನು ಯೋಜಿಸಿ',
    subtitle:
      'ಏಳು ಭಾಷೆಗಳಲ್ಲಿ ಸಂವಾದ ನಡೆಸಿ, ದಿನವಾರು ಪ್ರವಾಸ ಪಟ್ಟಿಗಳನ್ನು ರಚಿಸಿ ಮತ್ತು ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ಮಾಹಿತಿಯ ಆಧಾರದಲ್ಲಿ ಸಲಹೆ ಪಡೆಯಿರಿ.',
    askPlaceholder: 'ಮೈಸೂರಿನಲ್ಲಿ 2 ದಿನಗಳ ಪ್ರವಾಸ ಯೋಜಿಸಿ',
    askCta: 'Taverse ಕೇಳಿ',
    openWorkspace: 'ವರ್ಕ್‌ಸ್ಪೇಸ್ ತೆರೆಯಿರಿ',
    footerNote: 'ಉಚಿತ ಬಳಕೆ · ಅನುಮೋದಿತ ಪ್ರವಾಸ ಮಾರ್ಗದರ್ಶಿ ಆಧಾರಿತ',
    featuredRegion: 'ಹಿಮಾಚಲ ಪ್ರದೇಶ · ವಿಶೇಷ ಪ್ರದೇಶ',
    featuredTitle: 'ಹಿಮಾಲಯದ ಕಣಿವೆಗಳು ಮತ್ತು ಪಾರಂಪರಿಕ ತಾಣಗಳು',
    draftItinerary: 'ಪ್ಲಾನರ್‌ನಲ್ಲಿ ರೂಪಿಸಿ',
  },
  chat: {
    welcomeTitle: 'ನೀವು ಎಲ್ಲಿಗೆ ಪ್ರಯಾಣಿಸಲು ಬಯಸುತ್ತೀರಿ',
    welcomeSubtitle:
      'ಕೇವಲ ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ಮಾಹಿತಿಯೊಂದಿಗೆ ಮಾರ್ಗಗಳು, ಋತುಗಳು ಮತ್ತು ಸಲಹೆಗಳನ್ನು ಏಳು ಭಾಷೆಗಳಲ್ಲಿ ಪಡೆಯಿರಿ.',
    composerPlaceholder: 'ಮೈಸೂರು, ಕೊಡಗು, ಹಂಪಿ, ಮಾರ್ಗ ಅಥವಾ ಋತುವಿನ ಬಗ್ಗೆ ಕೇಳಿ...',
    quotaReached: 'ದೈನಂದಿನ ಸಂದೇಶ ಮಿತಿ ತಲುಪಿದೆ',
    guestNotice: 'ಅತಿಥಿ ಮೋಡ್‌ನಲ್ಲಿ ಇತಿಹಾಸ ಉಳಿಸದೆ ದಿನಕ್ಕೆ 10 ಸಂದೇಶಗಳು ಸಿಗುತ್ತವೆ.',
    thinking: 'ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ',
    send: 'ಕಳುಹಿಸಿ',
    speak: 'ಮಾತನಾಡಿ',
    stop: 'ನಿಲ್ಲಿಸಿ',
    cancel: 'ರದ್ದುಮಾಡಿ',
    listeningLabel: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ',
    processingLabel: 'ಧ್ವನಿ ಪ್ರಕ್ರಿಯೆಯಲ್ಲಿದೆ...',
    tapStopReview: 'ಸ್ಪಷ್ಟವಾಗಿ ಮಾತನಾಡಿ, ಕಳುಹಿಸುವ ಮೊದಲು ತಿದ್ದಲು ನಿಲ್ಲಿಸಿ ಒತ್ತಿರಿ.',
    copy: 'ನಕಲಿಸಿ',
    copied: 'ನಕಲಾಗಿದೆ',
    listen: 'ಆಲಿಸಿ',
    stopReading: 'ನಿಲ್ಲಿಸಿ',
    openInPlanner: 'ಪ್ಲಾನರ್‌ನಲ್ಲಿ ತೆರೆಯಿರಿ',
    helpful: 'ಉಪಯುಕ್ತ',
    notHelpful: 'ಉಪಯುಕ್ತವಲ್ಲ',
    approvedSources: 'ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ಮೂಲಗಳು',
    disclaimer: 'ಉತ್ತರಗಳು ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ಅಂಶಗಳನ್ನು ಮಾತ್ರ ಬಳಸುತ್ತವೆ. ಬುಕಿಂಗ್ ಮೊದಲು ಅಧಿಕೃತ ಮಾಹಿತಿ ಪರಿಶೀಲಿಸಿ.',
    suggestionChips: [
      { label: 'ಮೈಸೂರಿನಲ್ಲಿ 2 ದಿನಗಳ ಪ್ರವಾಸ ಯೋಜಿಸಿ', prompt: 'ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ವಿವರಗಳೊಂದಿಗೆ ಮೈಸೂರಿನಲ್ಲಿ 2 ದಿನಗಳ ಪ್ರವಾಸ ಯೋಜಿಸಿ.' },
      { label: 'ಕೊಡಗು ಭೇಟಿಗೆ ಉತ್ತಮ ಸಮಯ', prompt: 'ಕೊಡಗು ಭೇಟಿ ನೀಡಲು ಉತ್ತಮ ಸಮಯ ಮತ್ತು ಪ್ರಮುಖ ಆಕರ್ಷಣೆಗಳು ಯಾವುವು?' },
      { label: 'ಹಂಪಿ ಪ್ರವಾಸ ಸಲಹೆಗಳು', prompt: 'ಹಂಪಿ ಭೇಟಿಗೆ ಪ್ರಮುಖ ತಾಣಗಳು ಮತ್ತು ಉಪಯುಕ್ತ ಸಲಹೆಗಳನ್ನು ತಿಳಿಸಿ.' },
      { label: 'ತುರ್ತು ಸಹಾಯವಾಣಿ', prompt: 'ಭಾರತದಲ್ಲಿ ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ಯಾವ ಸಂಖ್ಯೆಗೆ ಕರೆ ಮಾಡಬೇಕು?' },
    ],
    starterPrompts: [
      { title: 'ಮೈಸೂರು 2 ದಿನ', prompt: 'ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ವಿವರಗಳೊಂದಿಗೆ ಮೈಸೂರಿನಲ್ಲಿ 2 ದಿನಗಳ ಪ್ರವಾಸ ಯೋಜಿಸಿ.' },
      { title: 'ಕೊಡಗು ಬೆಟ್ಟಗಳು', prompt: 'ಕೊಡಗು ಮತ್ತು ಭೇಟಿ ನೀಡಲು ಉತ್ತಮ ತಿಂಗಳುಗಳ ಬಗ್ಗೆ ಅನುಮೋದಿತ ಮಾರ್ಗದರ್ಶಿ ಏನು ಹೇಳುತ್ತದೆ?' },
      { title: 'ಹಂಪಿ ಪರಂಪರೆ', prompt: 'ಹಂಪಿಯ ಪ್ರಮುಖ ಆಕರ್ಷಣೆಗಳು, ಸಾರಿಗೆ ಮತ್ತು ಸಲಹೆಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಿ.' },
      { title: 'ಗೋಕರ್ಣ ಕಡಲತೀರ', prompt: 'ಗೋಕರ್ಣ ಕಡಲತೀರಗಳು, ವಸತಿ ಮತ್ತು ಸೂಕ್ತ ದಿನಗಳ ಬಗ್ಗೆ ತಿಳಿಸಿ.' },
    ],
  },
  explore: {
    eyebrow: 'ತಾಣಗಳ ಅನ್ವೇಷಣೆ',
    title: 'ಸ್ಥಳಗಳನ್ನು ಅನ್ವೇಷಿಸಿ',
    subtitle: 'ಉತ್ತಮ ಭೇಟಿ ಸಮಯ, ಅಂದಾಜು ದಿನದ ವೆಚ್ಚ ಮತ್ತು ಸ್ಪಷ್ಟ ಛಾಯಾಚಿತ್ರ ಕ್ರೆಡಿಟ್‌ಗಳೊಂದಿಗೆ ಮಾರ್ಗದರ್ಶಿಗಳು.',
    searchPlaceholder: 'ನಗರ, ಜಿಲ್ಲೆ, ಥೀಮ್ ಅಥವಾ ತಾಣ ಹುಡುಕಿ...',
    allInterests: 'ಎಲ್ಲಾ ಆಸಕ್ತಿಗಳು',
    allDistricts: 'ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು',
    allTags: 'ಎಲ್ಲಾ ಟ್ಯಾಗ್‌ಗಳು',
    anyBudget: 'ಯಾವುದೇ ಬಜೆಟ್',
    anyMonth: 'ಯಾವುದೇ ತಿಂಗಳು',
    savedOnly: 'ಉಳಿಸಿದವು ಮಾತ್ರ',
    clearFilters: 'ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ',
    viewGuide: 'ಮಾರ್ಗದರ್ಶಿ ನೋಡಿ',
    planTrip: 'ಪ್ರವಾಸ ಯೋಜಿಸಿ',
    save: 'ಉಳಿಸಿ',
    saved: 'ಉಳಿಸಲಾಗಿದೆ',
    compare: 'ಹೋಲಿಸಿ',
    whyPrefix: 'ಏಕೆ',
    yourMatches: 'ನಿಮಗಾಗಿ ಆಯ್ದ ತಾಣಗಳು',
    recommendedForYou: 'ನಿಮಗಾಗಿ ಶಿಫಾರಸು',
    photoComingSoon: 'ಫೋಟೋ ಶೀಘ್ರದಲ್ಲೇ',
    noApprovedTitle: 'ಇನ್ನೂ ಯಾವುದೇ ಅನುಮೋದಿತ ತಾಣಗಳು ಲೈವ್ ಆಗಿಲ್ಲ',
    noMatchingTitle: 'ಹೊಂದಾಣಿಕೆಯ ತಾಣಗಳು ಕಂಡುಬಂದಿಲ್ಲ',
    noMatchingDesc: 'ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ ಅಥವಾ ಬೇರೆ ಹುಡುಕಾಟ ಪದ ಪ್ರಯತ್ನಿಸಿ.',
    backToExplore: 'ಅನ್ವೇಷಣೆಗೆ ಹಿಂತಿರುಗಿ',
  },
  planner: { eyebrow: 'ಪ್ರವಾಸ ಸ್ಟುಡಿಯೋ', title: 'ಪ್ರವಾಸ ಯೋಜಕ' },
  groups: { eyebrow: 'ಹಂಚಿದ ಪ್ರವಾಸಗಳು', title: 'ಗುಂಪು ಮತ್ತು ವೆಚ್ಚ' },
  safety: { eyebrow: 'ಪ್ರಯಾಣ ಸಿದ್ಧತೆ', title: 'ಸುರಕ್ಷತಾ ಕೇಂದ್ರ' },
  account: {
    eyebrow: 'ವೈಯಕ್ತಿಕ ಸ್ಥಳ',
    title: 'ಖಾತೆ',
    preferredLanguage: 'ಆದ್ಯತೆಯ ಭಾಷೆ',
    savedDestinations: 'ಉಳಿಸಿದ ತಾಣಗಳು',
    noSavedDestinations: 'ಇನ್ನೂ ಉಳಿಸಿದ ತಾಣಗಳಿಲ್ಲ. ಅನ್ವೇಷಣೆಯಲ್ಲಿ ಹೃದಯದ ಐಕಾನ್ ಒತ್ತಿ ಉಳಿಸಿ.',
  },
};

const TA: UIStrings = {
  nav: {
    chat: 'பயண உரையாடல்',
    explore: 'இடங்களை ஆராயுங்கள்',
    planner: 'பயணத் திட்டமிடுபவர்',
    groups: 'குழுக்கள் & செலவுகள்',
    safety: 'பாதுகாப்பு மையம்',
    about: 'Taverse AI பற்றி',
    contact: 'தொடர்பு & உதவி',
    account: 'கணக்கு',
    admin: 'நிர்வாக ஸ்டுடியோ',
    overview: 'முகப்பு',
  },
  common: {
    signIn: 'உள்நுழைய',
    guest: 'விருந்தினர்',
    guestSession: 'விருந்தினர் அமர்வு',
    newChat: 'புதிய உரையாடல்',
    lightMode: 'ஒளி பயன்முறை',
    darkMode: 'இருள் பயன்முறை',
    close: 'மூடு',
    loading: 'ஏற்றுகிறது...',
    language: 'மொழி',
    chooseLanguage: 'மொழியைத் தேர்ந்தெடுக்கவும்',
    languageSyncNote: 'இடைமுகம், உதவியாளர் பதில்கள் மற்றும் குரல் மொழி ஒன்றாக மாறும்.',
    recentChats: 'சமீபத்திய உரையாடல்கள்',
    noSavedChats: 'சேமிக்கப்பட்ட உரையாடல்கள் இல்லை.',
  },
  hero: {
    badge: 'இந்தியா-முதல் மற்றும் உலகளாவிய பயணத் துணை',
    headline: 'ஒரு அமைதியான உரையாடலில் ஒவ்வொரு பயணத்தையும் திட்டமிடுங்கள்',
    subtitle:
      'ஏழு மொழிகளில் உரையாடி, நாள் வாரியான பயணத் திட்டங்களை உருவாக்கி, அங்கீகரிக்கப்பட்ட வழிகாட்டி தகவல்களைப் பெறுங்கள்.',
    askPlaceholder: 'மைசூரில் 2 நாட்கள் திட்டமிடுங்கள்',
    askCta: 'Taverse-ஐக் கேளுங்கள்',
    openWorkspace: 'பணியிடத்தைத் திறக்கவும்',
    footerNote: 'இலவசம் · அங்கீகரிக்கப்பட்ட பயண வழிகாட்டிகளை அடிப்படையாகக் கொண்டது',
    featuredRegion: 'இமாச்சலப் பிரதேசம் · சிறப்புப் பகுதி',
    featuredTitle: 'இமயமலைப் பள்ளத்தாக்குகள் மற்றும் பாரம்பரிய தங்குமிடங்கள்',
    draftItinerary: 'திட்டமிடுபவரில் உருவாக்குக',
  },
  chat: {
    welcomeTitle: 'நீங்கள் எங்கு பயணிக்க விரும்புகிறீர்கள்',
    welcomeSubtitle:
      'அங்கீகரிக்கப்பட்ட வழிகாட்டி தகவல்களிலிருந்து மட்டுமே வழிகள், பருவங்கள் மற்றும் குறிப்புகளை ஏழு மொழிகளில் பெறுங்கள்.',
    composerPlaceholder: 'மைசூர், கூர்க், ஹம்பி, வழிகள் அல்லது பருவம் பற்றி கேளுங்கள்...',
    quotaReached: 'தினசரி செய்தி வரம்பு முடிந்தது',
    guestNotice: 'விருந்தினர் பயன்முறையில் வரலாற்றைச் சேமிக்காமல் நாளொன்றுக்கு 10 செய்திகள் கிடைக்கும்.',
    thinking: 'அங்கீகரிக்கப்பட்ட வழிகாட்டிகளைச் சரிபார்க்கிறது',
    send: 'அனுப்பு',
    speak: 'பேசு',
    stop: 'நிறுத்து',
    cancel: 'ரத்து செய்',
    listeningLabel: 'கேட்கிறது',
    processingLabel: 'பேச்சு செயலாக்கப்படுகிறது...',
    tapStopReview: 'தெளிவாகப் பேசி, அனுப்பும் முன் திருத்த நிறுத்து என்பதைத் தட்டவும்.',
    copy: 'நகலெடு',
    copied: 'நகலெடுக்கப்பட்டது',
    listen: 'கேள்',
    stopReading: 'நிறுத்து',
    openInPlanner: 'திட்டமிடுபவரில் திற',
    helpful: 'பயனுள்ளது',
    notHelpful: 'பயனற்றது',
    approvedSources: 'அங்கீகரிக்கப்பட்ட வழிகாட்டி ஆதாரங்கள்',
    disclaimer: 'பதில்கள் அங்கீகரிக்கப்பட்ட வழிகாட்டி தகவல்களை மட்டுமே மொழிபெயர்க்கும். முன்பதிவுக்கு முன் அதிகாரப்பூர்வ ஆதாரங்களைச் சரிபார்க்கவும்.',
    suggestionChips: [
      { label: 'மைசூரில் 2 நாட்கள் திட்டமிடு', prompt: 'அங்கீகரிக்கப்பட்ட வழிகாட்டி விவரங்களுடன் மைசூரில் 2 நாட்கள் பயணத் திட்டத்தை உருவாக்கவும்.' },
      { label: 'கூர்க் செல்ல சிறந்த நேரம்', prompt: 'கூர்க் செல்ல சிறந்த பருவம் மற்றும் முக்கிய இடங்கள் யாவை?' },
      { label: 'ஹம்பி பயணக் குறிப்புகள்', prompt: 'ஹம்பி பயணத்திற்கான முக்கிய இடங்கள் மற்றும் குறிப்புகளைப் பகிரவும்.' },
      { label: 'அவசர உதவி எண்', prompt: 'இந்தியாவில் அவசர நிலையில் எந்த எண்ணை அழைக்க வேண்டும்?' },
    ],
    starterPrompts: [
      { title: 'மைசூர் 2 நாட்கள்', prompt: 'அங்கீகரிக்கப்பட்ட வழிகாட்டி விவரங்களுடன் மைசூரில் 2 நாட்கள் பயணத் திட்டத்தை உருவாக்கவும்.' },
      { title: 'கூர்க் மலைகள்', prompt: 'கூர்க் மற்றும் செல்ல சிறந்த மாதங்கள் பற்றி அங்கீகரிக்கப்பட்ட வழிகாட்டி என்ன சொல்கிறது?' },
      { title: 'ஹம்பி பாரம்பரியம்', prompt: 'ஹம்பியின் முக்கிய இடங்கள், போக்குவரத்து மற்றும் குறிப்புகளைப் பகிரவும்.' },
      { title: 'கோகர்ணா கடற்கரை', prompt: 'கோகர்ணா கடற்கரைகள், தங்குமிடம் மற்றும் சிறந்த நாட்கள் பற்றி கூறுங்கள்.' },
    ],
  },
  explore: {
    eyebrow: 'இடங்கள் கண்டுபிடிப்பு',
    title: 'இடங்களை ஆராயுங்கள்',
    subtitle: 'சிறந்த பருவம், மதிப்பிடப்பட்ட தினசரி செலவு மற்றும் புகைப்பட ஆதாரங்களுடன் வழிகாட்டிகள்.',
    searchPlaceholder: 'நகரம், மாவட்டம், கருப்பொருள் தேடுங்கள்...',
    allInterests: 'அனைத்து ஆர்வங்கள்',
    allDistricts: 'அனைத்து மாவட்டங்கள்',
    allTags: 'அனைத்து குறிச்சொற்கள்',
    anyBudget: 'எந்த பட்ஜெட்டும்',
    anyMonth: 'எந்த மாதமும்',
    savedOnly: 'சேமித்தவை மட்டும்',
    clearFilters: 'வடிகட்டிகளை அழி',
    viewGuide: 'வழிகாட்டி பார்',
    planTrip: 'திட்டமிடு',
    save: 'சேமி',
    saved: 'சேமிக்கப்பட்டது',
    compare: 'ஒப்பிடு',
    whyPrefix: 'ஏன்',
    yourMatches: 'உங்களுக்கான பொருத்தமான இடங்கள்',
    recommendedForYou: 'உங்களுக்கான பரிந்துரைகள்',
    photoComingSoon: 'புகைப்படம் விரைவில்',
    noApprovedTitle: 'அங்கீகரிக்கப்பட்ட இடங்கள் இன்னும் வெளியிடப்படவில்லை',
    noMatchingTitle: 'பொருத்தமான இடங்கள் இல்லை',
    noMatchingDesc: 'வடிகட்டியை அழிக்கவும் அல்லது வேறு தேடலை முயற்சிக்கவும்.',
    backToExplore: 'ஆராய்வதற்குத் திரும்பு',
  },
  planner: { eyebrow: 'பயண ஸ்டுடியோ', title: 'பயணத் திட்டமிடுபவர்' },
  groups: { eyebrow: 'பகிர்ந்த பயணங்கள்', title: 'குழுக்கள் & செலவுகள்' },
  safety: { eyebrow: 'பயணத் தயார்நிலை', title: 'பாதுகாப்பு மையம்' },
  account: {
    eyebrow: 'தனிப்பட்ட பணியிடம்',
    title: 'கணக்கு',
    preferredLanguage: 'விருப்ப மொழி',
    savedDestinations: 'சேமித்த இடங்கள்',
    noSavedDestinations: 'இன்னும் சேமித்த இடங்கள் இல்லை. ஆராய்வதில் இதய ஐகானைத் தட்டவும்.',
  },
};

const TE: UIStrings = {
  nav: {
    chat: 'ప్రయాణ చాట్',
    explore: 'ప్రదేశాలు అన్వేషించండి',
    planner: 'ట్రిప్ ప్లానర్',
    groups: 'గ్రూపులు & ఖర్చులు',
    safety: 'భద్రతా కేంద్రం',
    about: 'Taverse AI గురించి',
    contact: 'సంప్రదింపు & సహాయం',
    account: 'ఖాతా',
    admin: 'అడ్మిన్ స్టూడియో',
    overview: 'హోమ్',
  },
  common: {
    signIn: 'సైన్ ఇన్',
    guest: 'అతిథి',
    guestSession: 'అతిథి సెషన్',
    newChat: 'కొత్త చాట్',
    lightMode: 'లైట్ మోడ్',
    darkMode: 'డార్క్ మోడ్',
    close: 'మూసివేయండి',
    loading: 'లోడ్ అవుతోంది...',
    language: 'భాష',
    chooseLanguage: 'భాషను ఎంచుకోండి',
    languageSyncNote: 'ఇంటర్‌ఫేస్, అసిస్టెంట్ సమాధానాలు మరియు వాయిస్ భాష ఒకేసారి మారుతాయి.',
    recentChats: 'ఇటీవలి చాట్‌లు',
    noSavedChats: 'ఇంకా సేవ్ చేసిన చాట్‌లు లేవు.',
  },
  hero: {
    badge: 'భారతదేశం-మొదటి మరియు ప్రపంచ ప్రయాణ సహచరుడు',
    headline: 'ఒక ప్రశాంతమైన సంభాషణతో ప్రతి ప్రయాణాన్ని ప్లాన్ చేయండి',
    subtitle:
      'ఏడు భాషల్లో చాట్ చేసి, రోజువారీ ప్రయాణ ప్రణాళికలను రూపొందించండి మరియు ఆమోదించబడిన గైడ్ సమాచారాన్ని పొందండి.',
    askPlaceholder: 'మైసూరులో 2 రోజులు ప్లాన్ చేయండి',
    askCta: 'Taverse ను అడగండి',
    openWorkspace: 'వర్క్‌స్పేస్ తెరవండి',
    footerNote: 'ఉచితం · ఆమోదించబడిన ప్రయాణ గైడ్‌లపై ఆధారపడి ఉంటుంది',
    featuredRegion: 'హిమాచల్ ప్రదేశ్ · ప్రత్యేక ప్రాంతం',
    featuredTitle: 'హిమాలయ లోయలు మరియు వారసత్వ బసలు',
    draftItinerary: 'ప్లానర్‌లో డ్రాఫ్ట్ చేయండి',
  },
  chat: {
    welcomeTitle: 'మీరు ఎక్కడికి ప్రయాణించాలనుకుంటున్నారు',
    welcomeSubtitle:
      'ఆమోదించబడిన గైడ్ వాస్తవాల ఆధారంగా మాత్రమే మార్గాలు, సీజన్లు మరియు సూచనలను ఏడు భాషల్లో పొందండి.',
    composerPlaceholder: 'మైసూరు, కూర్గ్, హంపి, మార్గాలు లేదా సీజన్ గురించి అడగండి...',
    quotaReached: 'రోజువారీ సందేశ పరిమితి ముగిసింది',
    guestNotice: 'అతిథి మోడ్‌లో చరిత్ర సేవ్ చేయకుండా రోజుకు 10 AI సందేశాలు లభిస్తాయి.',
    thinking: 'ఆమోదించబడిన గైడ్‌లను తనిఖీ చేస్తోంది',
    send: 'పంపండి',
    speak: 'మాట్లాడండి',
    stop: 'ఆపండి',
    cancel: 'రద్దు చేయండి',
    listeningLabel: 'వింటోంది',
    processingLabel: 'మాట ప్రాసెస్ అవుతోంది...',
    tapStopReview: 'స్పష్టంగా మాట్లాడి, పంపే ముందు సవరించడానికి ఆపండి నొక్కండి.',
    copy: 'కాపీ',
    copied: 'కాపీ అయింది',
    listen: 'వినండి',
    stopReading: 'ఆపండి',
    openInPlanner: 'ప్లానర్‌లో తెరవండి',
    helpful: 'సహాయకరం',
    notHelpful: 'ఉపయోగపడలేదు',
    approvedSources: 'ఆమోదించబడిన గైడ్ వనరులు',
    disclaimer: 'సమాధానాలు ఆమోదించబడిన గైడ్ సమాచారాన్ని మాత్రమే అనువదిస్తాయి. బుకింగ్ ముందు అధికారిక వనరులను తనిఖీ చేయండి.',
    suggestionChips: [
      { label: 'మైసూరులో 2 రోజులు ప్లాన్ చేయండి', prompt: 'ఆమోదించబడిన గైడ్ వివరాలతో మైసూరులో 2 రోజుల ప్రయాణ ప్రణాళిక ఇవ్వండి.' },
      { label: 'కూర్గ్ వెళ్ళడానికి మంచి సమయం', prompt: 'కూర్గ్ సందర్శించడానికి ఉత్తమ సమయం మరియు ప్రధాన ఆకర్షణలు ఏమిటి?' },
      { label: 'హంపి ప్రయాణ సూచనలు', prompt: 'హంపి పర్యటనకు ప్రధాన ఆకర్షణలు మరియు చిట్కాలు చెప్పండి.' },
      { label: 'అత్యవసర హెల్ప్‌లైన్', prompt: 'భారతదేశంలో అత్యవసర పరిస్థితిలో ఏ నంబర్‌కు కాల్ చేయాలి?' },
    ],
    starterPrompts: [
      { title: 'మైసూరు 2 రోజులు', prompt: 'ఆమోదించబడిన గైడ్ వివరాలతో మైసూరులో 2 రోజుల ప్రయాణ ప్రణాళిక ఇవ్వండి.' },
      { title: 'కూర్గ్ కొండలు', prompt: 'కూర్గ్ మరియు సందర్శించడానికి ఉత్తమ నెలల గురించి ఆమోదించబడిన గైడ్ ఏం చెబుతుంది?' },
      { title: 'హంపి వారసత్వం', prompt: 'హంపి ప్రధాన ఆకర్షణలు, రవాణా మరియు చిట్కాలను పంచుకోండి.' },
      { title: 'గోకర్ణ తీరం', prompt: 'గోకర్ణ బీచ్‌లు, బస మరియు సరైన రోజుల గురించి చెప్పండి.' },
    ],
  },
  explore: {
    eyebrow: 'గమ్యస్థాన అన్వేషణ',
    title: 'ప్రదేశాలు అన్వేషించండి',
    subtitle: 'ఉత్తమ సీజన్లు, అంచనా రోజువారీ ఖర్చు మరియు ఫోటో క్రెడిట్‌లతో గైడ్‌లు.',
    searchPlaceholder: 'నగరం, జిల్లా, థీమ్ లేదా విశేషం వెతకండి...',
    allInterests: 'అన్ని ఆసక్తులు',
    allDistricts: 'అన్ని జిల్లాలు',
    allTags: 'అన్ని ట్యాగ్‌లు',
    anyBudget: 'ఏదైనా బడ్జెట్',
    anyMonth: 'ఏదైనా నెల',
    savedOnly: 'సేవ్ చేసినవి మాత్రమే',
    clearFilters: 'ఫిల్టర్లు క్లియర్ చేయండి',
    viewGuide: 'గైడ్ చూడండి',
    planTrip: 'ట్రిప్ ప్లాన్',
    save: 'సేవ్',
    saved: 'సేవ్ అయింది',
    compare: 'పోల్చండి',
    whyPrefix: 'ఎందుకు',
    yourMatches: 'మీకు సరిపోయే ప్రదేశాలు',
    recommendedForYou: 'మీ కోసం సిఫార్సులు',
    photoComingSoon: 'ఫోటో త్వరలో',
    noApprovedTitle: 'ఇంకా ఆమోదించబడిన ప్రదేశాలు లైవ్ కాలేదు',
    noMatchingTitle: 'సరిపోయే ప్రదేశాలు లేవు',
    noMatchingDesc: 'ఫిల్టర్‌ను తీసివేయండి లేదా వేరే శోధన పదాన్ని ప్రయత్నించండి.',
    backToExplore: 'అన్వేషణకు తిరిగి వెళ్ళండి',
  },
  planner: { eyebrow: 'ట్రిప్ స్టూడియో', title: 'ట్రిప్ ప్లానర్' },
  groups: { eyebrow: 'భాగస్వామ్య ప్రయాణాలు', title: 'గ్రూపులు & ఖర్చులు' },
  safety: { eyebrow: 'ప్రయాణ సన్నద్ధత', title: 'భద్రతా కేంద్రం' },
  account: {
    eyebrow: 'వ్యక్తిగత వర్క్‌స్పేస్',
    title: 'ఖాతా',
    preferredLanguage: 'ఇష్టమైన భాష',
    savedDestinations: 'సేవ్ చేసిన ప్రదేశాలు',
    noSavedDestinations: 'ఇంకా సేవ్ చేసిన ప్రదేశాలు లేవు. అన్వేషణలో హార్ట్ ఐకాన్ నొక్కండి.',
  },
};

const BN: UIStrings = {
  nav: {
    chat: 'ভ্রমণ চ্যাট',
    explore: 'গন্তব্য খুঁজুন',
    planner: 'ট্রিপ প্ল্যানার',
    groups: 'গ্রুপ ও খরচ',
    safety: 'সুরক্ষা কেন্দ্র',
    about: 'Taverse AI সম্পর্কে',
    contact: 'যোগাযোগ ও সহায়তা',
    account: 'অ্যাকাউন্ট',
    admin: 'অ্যাডমিন স্টুডিও',
    overview: 'হোম',
  },
  common: {
    signIn: 'সাইন ইন',
    guest: 'অতিথি',
    guestSession: 'অতিথি সেশন',
    newChat: 'নতুন চ্যাট',
    lightMode: 'লাইট মোড',
    darkMode: 'ডার্ক মোড',
    close: 'বন্ধ করুন',
    loading: 'লোড হচ্ছে...',
    language: 'ভাষা',
    chooseLanguage: 'ভাষা নির্বাচন করুন',
    languageSyncNote: 'ইন্টারফেস, সহকারীর উত্তর এবং ভয়েস ভাষা একসাথে পরিবর্তিত হবে।',
    recentChats: 'সাম্প্রতিক চ্যাট',
    noSavedChats: 'এখনো কোনো সংরক্ষিত চ্যাট নেই।',
  },
  hero: {
    badge: 'ভারত-প্রথম ও বিশ্বব্যাপী ভ্রমণ সঙ্গী',
    headline: 'একটি শান্ত কথোপকথন থেকে প্রতিটি ভ্রমণের পরিকল্পনা করুন',
    subtitle:
      'সাতটি ভাষায় কথা বলুন, দিনভিত্তিক ভ্রমণসূচি তৈরি করুন এবং কেবল অনুমোদিত গাইড তথ্যের ভিত্তিতে পরামর্শ পান।',
    askPlaceholder: 'মহীশূরে ২ দিনের ভ্রমণ পরিকল্পনা করুন',
    askCta: 'Taverse-কে জিজ্ঞাসা করুন',
    openWorkspace: 'ওয়ার্কস্পেস খুলুন',
    footerNote: 'বিনামূল্যে ব্যবহার · অনুমোদিত ভ্রমণ গাইডের উপর ভিত্তি করে',
    featuredRegion: 'হিমাচল প্রদেশ · বিশেষ অঞ্চল',
    featuredTitle: 'হিমালয় উপত্যকা ও ঐতিহ্যবাহী আবাস',
    draftItinerary: 'প্ল্যানারে খসড়া তৈরি করুন',
  },
  chat: {
    welcomeTitle: 'আপনি কোথায় ভ্রমণ করতে চান',
    welcomeSubtitle:
      'সাতটি ভাষায় কেবল অনুমোদিত গাইড তথ্য থেকে রুট, মৌসুম এবং টিপস পান।',
    composerPlaceholder: 'মহীশূর, কুর্গ, হাম্পি, রুট বা মৌসুম সম্পর্কে জিজ্ঞাসা করুন...',
    quotaReached: 'দৈনিক বার্তার সীমা শেষ হয়েছে',
    guestNotice: 'অতিথি মোডে ইতিহাস সংরক্ষণ ছাড়া দিনে ১০টি AI বার্তা পাওয়া যায়।',
    thinking: 'অনুমোদিত গাইড দেখা হচ্ছে',
    send: 'পাঠান',
    speak: 'বলুন',
    stop: 'থামুন',
    cancel: 'বাতিল করুন',
    listeningLabel: 'শুনছে',
    processingLabel: 'কথা প্রক্রিয়া করা হচ্ছে...',
    tapStopReview: 'পরিষ্কারভাবে বলুন, তারপর পাঠানোর আগে সম্পাদনা করতে থামুন চাপুন।',
    copy: 'কপি',
    copied: 'কপি হয়েছে',
    listen: 'শুনুন',
    stopReading: 'থামুন',
    openInPlanner: 'প্ল্যানারে খুলুন',
    helpful: 'সহায়ক',
    notHelpful: 'সহায়ক নয়',
    approvedSources: 'অনুমোদিত গাইড সূত্র',
    disclaimer: 'উত্তরগুলো কেবল অনুমোদিত গাইড তথ্য অনুবাদ করে। বুকিংয়ের আগে সরকারি সূত্র যাচাই করুন।',
    suggestionChips: [
      { label: 'মহীশূরে ২ দিনের পরিকল্পনা', prompt: 'অনুমোদিত গাইড তথ্যের ভিত্তিতে মহীশূরে ২ দিনের ভ্রমণ পরিকল্পনা দিন।' },
      { label: 'কুর্গ ভ্রমণের সেরা সময়', prompt: 'কুর্গ ভ্রমণের সেরা সময় এবং প্রধান আকর্ষণগুলো কী কী?' },
      { label: 'হাম্পি ভ্রমণ টিপস', prompt: 'হাম্পি ভ্রমণের প্রধান আকর্ষণ ও দরকারি টিপস দিন।' },
      { label: 'জরুরি হেল্পলাইন', prompt: 'ভারতে জরুরি অবস্থায় কোন নম্বরে কল করতে হবে?' },
    ],
    starterPrompts: [
      { title: 'মহীশূর ২ দিন', prompt: 'অনুমোদিত গাইড তথ্যের ভিত্তিতে মহীশূরে ২ দিনের ভ্রমণ পরিকল্পনা দিন।' },
      { title: 'কুর্গ পাহাড়', prompt: 'কুর্গ ও সেরা ভ্রমণ মাস সম্পর্কে অনুমোদিত গাইডে কী বলা হয়েছে?' },
      { title: 'হাম্পি ঐতিহ্য', prompt: 'হাম্পির প্রধান আকর্ষণ, পরিবহন ও টিপস শেয়ার করুন।' },
      { title: 'গোকর্ণ উপকূল', prompt: 'গোকর্ণের সৈকত, থাকা ও আদর্শ সময়কাল সম্পর্কে বলুন।' },
    ],
  },
  explore: {
    eyebrow: 'গন্তব্য অনুসন্ধান',
    title: 'গন্তব্য খুঁজুন',
    subtitle: 'সেরা মৌসুম, আনুমানিক দৈনিক খরচ এবং স্পষ্ট ছবির ক্রেডিটসহ নির্বাচিত গাইড।',
    searchPlaceholder: 'শহর, জেলা, থিম বা আকর্ষণ খুঁজুন...',
    allInterests: 'সব আগ্রহ',
    allDistricts: 'সব জেলা',
    allTags: 'সব ট্যাগ',
    anyBudget: 'যেকোনো বাজেট',
    anyMonth: 'যেকোনো মাস',
    savedOnly: 'শুধু সংরক্ষিত',
    clearFilters: 'ফিল্টার মুছুন',
    viewGuide: 'গাইড দেখুন',
    planTrip: 'ট্রিপ প্ল্যান',
    save: 'সংরক্ষণ',
    saved: 'সংরক্ষিত',
    compare: 'তুলনা',
    whyPrefix: 'কেন',
    yourMatches: 'আপনার পছন্দের গন্তব্য',
    recommendedForYou: 'আপনার জন্য প্রস্তাবিত',
    photoComingSoon: 'ছবি শীঘ্রই আসছে',
    noApprovedTitle: 'এখনো কোনো অনুমোদিত গন্তব্য লাইভ হয়নি',
    noMatchingTitle: 'কোনো মিল পাওয়া যায়নি',
    noMatchingDesc: 'ফিল্টার মুছে দেখুন বা অন্য কিছু লিখে খুঁজুন।',
    backToExplore: 'অন্বেষণে ফিরুন',
  },
  planner: { eyebrow: 'ভ্রমণ স্টুডিও', title: 'ট্রিপ প্ল্যানার' },
  groups: { eyebrow: 'যৌথ ভ্রমণ', title: 'গ্রুপ ও খরচ' },
  safety: { eyebrow: 'ভ্রমণ প্রস্তুতি', title: 'সুরক্ষা কেন্দ্র' },
  account: {
    eyebrow: 'ব্যক্তিগত ওয়ার্কস্পেস',
    title: 'অ্যাকাউন্ট',
    preferredLanguage: 'পছন্দের ভাষা',
    savedDestinations: 'সংরক্ষিত গন্তব্য',
    noSavedDestinations: 'এখনো কোনো সংরক্ষিত গন্তব্য নেই। অন্বেষণে হার্ট আইকনে ট্যাপ করুন।',
  },
};

const MR: UIStrings = {
  nav: {
    chat: 'प्रवास चॅट',
    explore: 'ठिकाणे शोधा',
    planner: 'ट्रिप प्लॅनर',
    groups: 'गट आणि खर्च',
    safety: 'सुरक्षा केंद्र',
    about: 'Taverse AI बद्दल',
    contact: 'संपर्क आणि मदत',
    account: 'खाते',
    admin: 'अ‍ॅडमिन स्टुडिओ',
    overview: 'मुख्यपृष्ठ',
  },
  common: {
    signIn: 'साइन इन',
    guest: 'पाहुणे',
    guestSession: 'पाहुणे सत्र',
    newChat: 'नवीन चॅट',
    lightMode: 'लाइट मोड',
    darkMode: 'डार्क मोड',
    close: 'बंद करा',
    loading: 'लोड होत आहे...',
    language: 'भाषा',
    chooseLanguage: 'भाषा निवडा',
    languageSyncNote: 'इंटरफेस, सहाय्यक उत्तरे आणि व्हॉइस इनपुट भाषा एकत्र बदलते.',
    recentChats: 'अलीकडील चॅट्स',
    noSavedChats: 'अजून कोणतीही जतन केलेली चॅट नाही.',
  },
  hero: {
    badge: 'भारत-प्रथम आणि जागतिक प्रवास साथीदार',
    headline: 'एका शांत संभाषणातून प्रत्येक प्रवासाचे नियोजन करा',
    subtitle:
      'सात भाषांमध्ये संवाद साधा, दिवसनिहाय प्रवास आराखडा बनवा आणि केवळ मंजूर मार्गदर्शक माहितीवर आधारित सल्ला मिळवा.',
    askPlaceholder: 'म्हैसूरमध्ये २ दिवसांचे नियोजन करा',
    askCta: 'Taverse ला विचारा',
    openWorkspace: 'वर्कस्पेस उघडा',
    footerNote: 'मोफत · मंजूर प्रवास मार्गदर्शकांवर आधारित',
    featuredRegion: 'हिमाचल प्रदेश · विशेष प्रदेश',
    featuredTitle: 'हिमालयातील दऱ्या आणि वारसा निवास',
    draftItinerary: 'प्लॅनरमध्ये मसुदा बनवा',
  },
  chat: {
    welcomeTitle: 'तुम्हाला कुठे प्रवास करायला आवडेल',
    welcomeSubtitle:
      'सात भाषांमध्ये केवळ मंजूर मार्गदर्शक माहितीवरून मार्ग, हंगाम आणि उपयुक्त टिप्स मिळवा.',
    composerPlaceholder: 'म्हैसूर, कूर्ग, हम्पी, मार्ग किंवा हंगामाबद्दल विचारा...',
    quotaReached: 'दैनिक संदेश मर्यादा पूर्ण झाली',
    guestNotice: 'पाहुणे मोडमध्ये इतिहास जतन न करता दररोज १० AI संदेश मिळतात.',
    thinking: 'मंजूर मार्गदर्शक तपासत आहे',
    send: 'पाठवा',
    speak: 'बोला',
    stop: 'थांबा',
    cancel: 'रद्द करा',
    listeningLabel: 'ऐकत आहे',
    processingLabel: 'आवाज प्रक्रिया सुरू आहे...',
    tapStopReview: 'स्पष्ट बोला, आणि पाठवण्यापूर्वी दुरुस्त करण्यासाठी थांबा दाबा.',
    copy: 'कॉपी',
    copied: 'कॉपी झाले',
    listen: 'ऐका',
    stopReading: 'थांबा',
    openInPlanner: 'प्लॅनरमध्ये उघडा',
    helpful: 'उपयुक्त',
    notHelpful: 'अनुपयुक्त',
    approvedSources: 'मंजूर मार्गदर्शक स्रोत',
    disclaimer: 'उत्तरे केवळ मंजूर मार्गदर्शक माहितीचे भाषांतर करतात. बुकिंगपूर्वी अधिकृत स्रोत तपासा.',
    suggestionChips: [
      { label: 'म्हैसूरमध्ये २ दिवसांचा आराखडा', prompt: 'मंजूर मार्गदर्शक माहितीच्या आधारे म्हैसूरमध्ये २ दिवसांचा प्रवास आराखडा द्या.' },
      { label: 'कूर्ग भेटीचा उत्तम काळ', prompt: 'कूर्गला भेट देण्याचा उत्तम काळ आणि प्रमुख आकर्षणे कोणती?' },
      { label: 'हम्पी प्रवास टिप्स', prompt: 'हम्पी भेटीसाठी प्रमुख ठिकाणे आणि उपयुक्त टिप्स सांगा.' },
      { label: 'आपत्कालीन क्रमांक', prompt: 'भारतात आपत्कालीन परिस्थितीत कोणत्या क्रमांकावर कॉल करावा?' },
    ],
    starterPrompts: [
      { title: 'म्हैसूर २ दिवस', prompt: 'मंजूर मार्गदर्शक माहितीच्या आधारे म्हैसूरमध्ये २ दिवसांचा प्रवास आराखडा द्या.' },
      { title: 'कूर्ग डोंगर', prompt: 'कूर्ग आणि भेट देण्याच्या उत्तम महिन्यांबद्दल मंजूर मार्गदर्शक काय सांगते?' },
      { title: 'हम्पी वारसा', prompt: 'हम्पीची प्रमुख आकर्षणे, वाहतूक आणि टिप्स शेअर करा.' },
      { title: 'गोकर्ण किनारा', prompt: 'गोकर्ण समुद्रकिनारे, निवास आणि योग्य दिवसांबद्दल सांगा.' },
    ],
  },
  explore: {
    eyebrow: 'ठिकाणांचा शोध',
    title: 'ठिकाणे शोधा',
    subtitle: 'उत्तम हंगाम, अंदाजे दैनिक खर्च आणि स्पष्ट छायाचित्र श्रेयासह निवडक मार्गदर्शक.',
    searchPlaceholder: 'शहर, जिल्हा, थीम किंवा आकर्षण शोधा...',
    allInterests: 'सर्व आवडी',
    allDistricts: 'सर्व जिल्हे',
    allTags: 'सर्व टॅग्स',
    anyBudget: 'कोणतेही बजेट',
    anyMonth: 'कोणताही महिना',
    savedOnly: 'फक्त जतन केलेली',
    clearFilters: 'फिल्टर काढा',
    viewGuide: 'मार्गदर्शक पहा',
    planTrip: 'प्रवास आखा',
    save: 'जतन करा',
    saved: 'जतन केले',
    compare: 'तुलना',
    whyPrefix: 'का',
    yourMatches: 'तुमच्यासाठी जुळणारी ठिकाणे',
    recommendedForYou: 'तुमच्यासाठी शिफारसी',
    photoComingSoon: 'फोटो लवकरच येत आहे',
    noApprovedTitle: 'अजून कोणतेही मंजूर ठिकाण लाइव्ह नाही',
    noMatchingTitle: 'जुळणारे ठिकाण सापडले नाही',
    noMatchingDesc: 'फिल्टर काढून पहा किंवा वेगळा शब्द शोधा.',
    backToExplore: 'शोधकडे परत जा',
  },
  planner: { eyebrow: 'प्रवास स्टुडिओ', title: 'ट्रिप प्लॅनर' },
  groups: { eyebrow: 'सामायिक सहली', title: 'गट आणि खर्च' },
  safety: { eyebrow: 'प्रवास तयारी', title: 'सुरक्षा केंद्र' },
  account: {
    eyebrow: 'वैयक्तिक कार्यक्षेत्र',
    title: 'खाते',
    preferredLanguage: 'पसंतीची भाषा',
    savedDestinations: 'जतन केलेली ठिकाणे',
    noSavedDestinations: 'अजून कोणतीही जतन केलेली ठिकाणे नाहीत. शोधमध्ये हृदय आयकॉनवर टॅप करा.',
  },
};

export const UI_TRANSLATIONS: Record<SupportedLanguage, UIStrings> = {
  en: EN,
  hi: HI,
  kn: KN,
  ta: TA,
  te: TE,
  bn: BN,
  mr: MR,
};
