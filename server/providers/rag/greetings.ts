type GreetingKind = 'salam' | 'thanks' | 'greeting';

const SALAM_GREETINGS = new Set([
  'assalamu alaikum',
  'assalamualaikum',
  'assalam alaikum',
  'assalamualikum',
  'as salamu alaykum',
  'as salamu alaikum',
  'asalamu alaikum',
  'salam',
  'salam alaikum',
  'salaam',
  'salaam alaikum',
  'walaikum assalam',
  'अस्सलामु अलैकुम',
  'सलाम',
]);

const GENERAL_GREETINGS = new Set([
  'hi',
  'hii',
  'hiii',
  'hello',
  'helo',
  'hey',
  'heyy',
  'namaste',
  'namaskar',
  'namaskara',
  'namaskaram',
  'vanakkam',
  'vanakam',
  'nomoshkar',
  'sat sri akal',
  'pranam',
  'good morning',
  'good afternoon',
  'good evening',
  'gm',
  'how are you',
  'how r u',
  'नमस्ते',
  'नमस्कार',
  'ನಮಸ್ಕಾರ',
  'வணக்கம்',
  'నమస్కారం',
  'నమస్తే',
  'নমস্কার',
]);

const THANKS_PHRASES = new Set([
  'thanks',
  'thank you',
  'thank u',
  'thankyou',
  'ty',
  'thx',
  'dhanyawad',
  'dhanyavaad',
  'shukriya',
  'nandri',
  'dhanyavaadagalu',
  'धन्यवाद',
  'शुक्रिया',
  'ಧನ್ಯವಾದಗಳು',
  'நன்றி',
  'ధన్యవాదాలు',
  'ধন্যবাদ',
]);

function normalizeGreetingText(raw: string): string {
  return raw
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectPureGreeting(raw: string): GreetingKind | null {
  const normalized = normalizeGreetingText(raw);
  if (!normalized || normalized.length > 48) return null;
  if (SALAM_GREETINGS.has(normalized)) return 'salam';
  if (THANKS_PHRASES.has(normalized)) return 'thanks';
  if (GENERAL_GREETINGS.has(normalized)) return 'greeting';
  return null;
}

const LOCALIZED_REPLIES: Record<string, Record<GreetingKind, string>> = {
  en: {
    salam:
      'Wa alaikum assalam! Welcome to Taverse AI. Ask me about our approved travel destinations, best visiting seasons, local highlights, or safety tips.',
    greeting:
      'Hello! Welcome to Taverse AI. Ask me about our approved destinations—such as Mysuru, Coorg, or Hampi—best visiting months, or travel tips.',
    thanks:
      "You're welcome! Let me know whenever you'd like to check another approved destination or plan a trip.",
  },
  hi: {
    salam:
      'वालेकुम अस्सलाम! Taverse AI में आपका स्वागत है। आप हमारे स्वीकृत यात्रा स्थलों, घूमने के सही समय या सुरक्षा जानकारी के बारे में पूछ सकते हैं।',
    greeting:
      'नमस्ते! Taverse AI में आपका स्वागत है। आप हमारे स्वीकृत स्थलों (जैसे मैसूर, कूर्ग या हम्पी), मौसम और यात्रा सुझावों के बारे में पूछ सकते हैं।',
    thanks:
      'आपका स्वागत है! जब चाहें किसी और स्वीकृत स्थान या यात्रा योजना के बारे में पूछें।',
  },
  kn: {
    salam:
      'ವಾಲೈಕುಂ ಅಸ್ಸಲಾಂ! Taverse AI ಗೆ ಸ್ವಾಗತ. ನಮ್ಮ ಅನುಮೋದಿತ ಪ್ರವಾಸಿ ಸ್ಥಳಗಳು, ಉತ್ತಮ ಭೇಟಿ ಸಮಯ ಅಥವಾ ಸುರಕ್ಷತಾ ಮಾಹಿತಿ ಕುರಿತು ಕೇಳಿ.',
    greeting:
      'ನಮಸ್ಕಾರ! Taverse AI ಗೆ ಸ್ವಾಗತ. ಮೈಸೂರು, ಕೊಡಗು ಅಥವಾ ಹಂಪಿಯಂತಹ ನಮ್ಮ ಅನುಮೋದಿತ ಸ್ಥಳಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
    thanks:
      'ಧನ್ಯವಾದಗಳು! ಮತ್ತೊಂದು ಅನುಮೋದಿತ ಸ್ಥಳ ಅಥವಾ ಪ್ರವಾಸದ ಬಗ್ಗೆ ಕೇಳಬೇಕಾದರೆ ತಿಳಿಸಿ.',
  },
  ta: {
    salam:
      'வ அலைக்கும் அஸ்ஸலாம்! Taverse AI-க்கு வரவேற்கிறோம். எங்கள் அங்கீகரிக்கப்பட்ட பயண இடங்கள், சிறந்த பருவம் அல்லது பாதுகாப்பு குறிப்புகள் குறித்து கேளுங்கள்.',
    greeting:
      'வணக்கம்! Taverse AI-க்கு வரவேற்கிறோம். மைசூர், கூர்க், ஹம்பி போன்ற எங்கள் அங்கீகரிக்கப்பட்ட இடங்களைப் பற்றி கேளுங்கள்.',
    thanks:
      'நன்றி! வேறு எந்த அங்கீகரிக்கப்பட்ட இடத்தைப் பற்றியும் பயணத் திட்டத்தைப் பற்றியும் எப்போது வேண்டுமானாலும் கேளுங்கள்.',
  },
  te: {
    salam:
      'వాలైకుమ్ అస్సలాం! Taverse AI కు స్వాగతం. మా ఆమోదిత పర్యాటక ప్రదేశాలు, సందర్శించడానికి సరైన సమయం లేదా భద్రతా చిట్కాల గురించి అడగండి.',
    greeting:
      'నమస్కారం! Taverse AI కు స్వాగతం. మైసూరు, కూర్గ్ లేదా హంపి వంటి మా ఆమోదిత ప్రదేశాల గురించి అడగండి.',
    thanks:
      'ధన్యవాదాలు! మరొక ఆమోదిత ప్రదేశం లేదా ప్రయాణ ప్రణాళిక గురించి ఎప్పుడైనా అడగండి.',
  },
  bn: {
    salam:
      'ওয়া আলাইকুম আসসালাম! Taverse AI-তে স্বাগতম। আমাদের অনুমোদিত ভ্রমণ স্থান, সেরা সময় বা নিরাপত্তা টিপস সম্পর্কে জিজ্ঞাসা করুন।',
    greeting:
      'নমস্কার! Taverse AI-তে স্বাগতম। মহীশূর, কুর্গ বা হাম্পির মতো অনুমোদিত স্থান ও ভ্রমণ তথ্য সম্পর্কে জিজ্ঞাসা করুন।',
    thanks:
      'স্বাগতম! অন্য কোনো অনুমোদিত গন্তব্য বা ভ্রমণ পরিকল্পনা নিয়ে জানতে চাইলে বলুন।',
  },
  mr: {
    salam:
      'वालैकुम अस्सलाम! Taverse AI मध्ये स्वागत आहे. आमच्या मंजूर पर्यटन स्थळांबद्दल, योग्य ऋतूबद्दल किंवा प्रवास सुरक्षिततेबद्दल विचारा.',
    greeting:
      'नमस्कार! Taverse AI मध्ये स्वागत आहे. म्हैसूर, कूर्ग किंवा हंपी यांसारख्या आमच्या मंजूर ठिकाणांबद्दल विचारा.',
    thanks:
      'स्वागत आहे! आणखी कोणत्याही मंजूर ठिकाणाबद्दल किंवा प्रवास नियोजनाबद्दल कधीही विचारा.',
  },
};

export function buildGreetingReply(kind: GreetingKind, language: string): string {
  const table = LOCALIZED_REPLIES[language] || LOCALIZED_REPLIES.en;
  return table[kind];
}
