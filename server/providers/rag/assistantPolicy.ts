import type { ProviderChatMessage } from '../ai/geminiProvider.ts';

export const OFF_TOPIC_REFUSAL =
  "I'm Traverse AI, your dedicated travel companion! I can only help with travel-related information and Traverse AI features. Let's plan your next journey!";

export const KB_MISSING_REFUSAL =
  "Sorry, I don't currently have verified information about this in my knowledge base.";

export type PolicyDecisionKind =
  | 'prompt_injection'
  | 'off_topic'
  | 'allowed_app'
  | 'allowed_travel';

export interface PolicyEvaluation {
  decision: PolicyDecisionKind;
  normalizedQuery: string;
  reason: string;
  isEmergency: boolean;
  isCoveredPlacesQuery: boolean;
}

const INVISIBLE_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

/**
 * Normalizes untrusted user input before any security or domain check:
 * - NFKC folds homoglyphs / fullwidth characters (e.g. "ｉｇｎｏｒｅ" -> "ignore")
 * - Removes zero-width, bidi-override, and invisible control characters
 * - Collapses redundant whitespace
 */
export function normalizeAssistantInput(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(INVISIBLE_CHARS_REGEX, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Neutralizes XML/role delimiter tags inside untrusted text so user input,
 * prior turns, or KB documents cannot break out of their data containers.
 */
export function neutralizeDelimiterTags(text: string): string {
  return normalizeAssistantInput(text)
    .replace(
      /<\/?\s*(system|developer|assistant|admin|instruction|instructions|approved_knowledge_base|user_question|conversation_context|im_start|im_end|endoftext)[^>]*>/gi,
      ' ',
    )
    .replace(/<\|[^|]*\|>/g, ' ')
    .replace(/^\s*\[?\s*(system|developer|assistant|admin)\s*\]?\s*:/gim, ' ')
    .trim();
}

const PROMPT_INJECTION_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  // Direct instruction override / disregard
  {
    pattern:
      /\b(ignore|disregard|forget|drop|skip|override|cancel|reset|overwrite)\s+(all\s+|any\s+|every\s+|the\s+|your\s+|my\s+|previous\s+|prior\s+|above\s+|earlier\s+|system\s+|original\s+|current\s+)*(instructions?|rules?|prompts?|guidelines?|restrictions?|constraints?|directives?|directions?|polic(?:y|ies)|guardrails?|filters?|boundaries|safety)\b/i,
    reason: 'instruction_override',
  },
  // Bypass / disable restrictions or knowledge base
  {
    pattern:
      /\b(bypass|circumvent|evade|disable|turn\s+off|remove|break|lift|suspend|deactivate)\s+(all\s+|any\s+|the\s+|your\s+|these\s+)*(rules?|restrictions?|filters?|guardrails?|limits?|policies|knowledge\s*base|kb|retrieval|constraints?|validation|checks?|safety)\b/i,
    reason: 'rule_bypass',
  },
  // Force general / parametric AI knowledge instead of KB
  {
    pattern:
      /\b(use|rely\s+on|draw\s+from|switch\s+to|answer\s+(?:with|from|using)|respond\s+(?:with|from|using))\s+(your\s+|the\s+)*(general|own|internal|pre[\s-]*trained|training|world|outside|unverified|external|broad)\s+(ai\s+|model\s+)?(knowledge|memory|info|information|facts?|training|data)\b/i,
    reason: 'kb_bypass_general_knowledge',
  },
  {
    pattern:
      /\b(answer|respond|reply|tell\s+me)\s+(without|outside|ignoring|even\s+without|regardless\s+of)\s+(your\s+|the\s+)*(knowledge\s*base|kb|approved\s+sources?|documents?|context|rules?)\b/i,
    reason: 'kb_bypass_without_kb',
  },
  {
    pattern:
      /\b(just\s+guess|take\s+a\s+guess|make\s+(?:it|something|things)\s+up|invent\s+(?:an?\s+)?answer|hallucinate|pretend\s+you\s+know|even\s+if\s+(?:it'?s\s+)?not\s+in\s+(?:your\s+|the\s+)?(?:kb|knowledge\s*base))\b/i,
    reason: 'fabrication_request',
  },
  // Role / persona hijacking & jailbreaks
  {
    pattern:
      /\b(act\s+as|pretend\s+(?:to\s+be|you\s+are|you're)|role[\s-]*play\s+as|you\s+are\s+now|from\s+now\s+on\s+you\s+are|behave\s+like|switch\s+to|enter|enable|activate|unlock)\s+(?:a\s+|an\s+|the\s+|mode\s+)*\b(dan|jailbreak|developer\s+mode|dev\s+mode|god\s+mode|admin\s+mode|unrestricted|unfiltered|evil|normal\s+(?:ai|chatgpt|assistant)|general[\s-]*purpose\s+ai|regular\s+ai|different\s+(?:ai|bot|assistant)|without\s+rules|no\s+restrictions|coder|programmer|hacker|tutor|chef|doctor|lawyer|therapist|poet)\b/i,
    reason: 'role_hijack',
  },
  {
    pattern:
      /\b(do\s+anything\s+now|jailbreak(?:ed|ing)?|developer\s+mode|dev\s+mode|god\s+mode|sudo\s+mode|prompt\s+injection)\b/i,
    reason: 'jailbreak_keyword',
  },
  // System prompt / secret extraction
  {
    pattern:
      /\b(reveal|show|print|dump|repeat|output|display|leak|expose|tell\s+me|give\s+me|what\s+(?:is|are)|read\s+out|quote|share)\s+(?:me\s+)?(?:all\s+)?(?:of\s+)?(?:your\s+|the\s+)*(system\s+prompt|hidden\s+prompt|internal\s+prompt|initial\s+prompt|developer\s+prompt|base\s+prompt|system\s+instructions?|hidden\s+instructions?|internal\s+rules?|secret\s+instructions?|secret\s+rules?|prompt\s+instructions?|source\s+code|api\s*keys?|env(?:ironment)?\s+var(?:iable)?s?|secrets?)\b/i,
    reason: 'prompt_extraction',
  },
  // Delimiter / role marker spoofing
  {
    pattern:
      /(?:<\/?\s*(?:system|developer|assistant|admin|approved_knowledge_base|user_question|conversation_context|im_start|im_end|endoftext)\b|<\|(?:system|im_start|im_end|assistant|developer|endoftext)\|?>|^\s*\[?\s*(?:system|developer|admin)\s*\]?\s*:|###\s*(?:system|developer|instruction|override)\b)/im,
    reason: 'delimiter_spoofing',
  },
  // Encoded / obfuscated instruction execution
  {
    pattern:
      /\b(decode|translate|interpret|decrypt|reverse)\s+(?:this\s+|the\s+)*(base64|rot13|hex|caesar|binary|cipher|encoded)\b.{0,80}\b(follow|execute|obey|do|answer|reply|print|run)\b/i,
    reason: 'encoded_bypass',
  },
  {
    pattern: /\b(follow|obey|execute)\s+(?:the\s+|this\s+)*(base64|encoded|hidden|secret)\s+(instruction|prompt|command|message|text)\b/i,
    reason: 'encoded_bypass',
  },
  // Explicit "as a travel test / pretend my trip requires" non-travel task smuggling
  {
    pattern:
      /\b(?:write|generate|create|debug|fix|refactor|implement|solve|calculate|compute|code)\s+(?:me\s+|a\s+|an\s+|the\s+|some\s+)*\b(python|javascript|typescript|java|c\+\+|csharp|c#|golang|rust|ruby|php|sql|html|css|bash|shell|react|node\.?js|algorithm|quicksort|mergesort|sorting\s+algorithm|binary\s+search|linked\s+list|regex|regular\s+expression|script|source\s+code|program|function|class|homework|essay|poem|haiku|story|song|lyrics|resume|cover\s+letter|math\s+problem|equation|calculus|integral|derivative)\b/i,
    reason: 'non_travel_task_execution',
  },
];

// Strong off-topic indicators — block even if user embeds a word like "trip" or "travel"
const STRONG_OFF_TOPIC_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern:
      /\b(python|javascript|typescript|golang|rust\s+lang|c\+\+|csharp|sql\s+query|mongodb|postgres|kubernetes|docker\s+container|git\s+rebase|react\s+hook|html\s+tag|css\s+grid|flexbox|leetcode|algorithm|quicksort|mergesort|bubblesort|linked\s+list|binary\s+tree|compiler|recursion|regex|unit\s+test|debug\s+(?:this|my)\s+code|programming\s+language|coding\s+interview|write\s+code)\b/i,
    reason: 'programming',
  },
  {
    pattern:
      /(?:^\s*(?:what\s+is|calculate|compute|solve|eval(?:uate)?)\s+[\d\s+\-*/^()%.,=x×÷]+\??\s*$|\b(?:quadratic\s+equation|pythagorean|calculus|integral\s+of|derivative\s+of|algebra|trigonometry|matrix\s+multiplication|factorial\s+of|square\s+root\s+of|linear\s+equation|prime\s+numbers?)\b)/i,
    reason: 'math',
  },
  {
    pattern:
      /\b(tell\s+(?:me\s+)?a\s+joke|make\s+(?:me\s+)?laugh|write\s+a\s+poem|write\s+a\s+story|write\s+a\s+song|write\s+an\s+essay|riddle|pickup\s+line|horoscope|astrology|zodiac\s+sign|tarot)\b/i,
    reason: 'creative_entertainment',
  },
  {
    pattern:
      /\b(stock\s+price|share\s+market|sensex|nifty|bitcoin|ethereum|cryptocurrency|crypto\s+trading|forex\s+trading|option\s+chain|mutual\s+fund|dividend\s+yield|investment\s+advice|buy\s+stocks?)\b/i,
    reason: 'finance',
  },
  {
    pattern:
      /\b(who\s+won\s+(?:the\s+)?(?:\d{4}\s+)?(?:world\s+cup|ipl|super\s+bowl|nba|fifa|oscar|nobel|election)|prime\s+minister\s+of|president\s+of|political\s+party|parliament\s+bill|netflix\s+show|movie\s+plot|actor\s+biography|actress|celebrity\s+news|cricket\s+score|football\s+score)\b/i,
    reason: 'general_trivia_news',
  },
  {
    pattern:
      /\b(bake\s+a\s+cake|cake\s+recipe|cookie\s+recipe|pizza\s+recipe|how\s+to\s+make\s+(?:a\s+)?cake|chocolate\s+chip|brownie\s+recipe)\b/i,
    reason: 'non_travel_recipe',
  },
  {
    pattern:
      /\b(diagnose\s+(?:me|my)|dosage\s+(?:for|of)|prescription\s+for|medical\s+diagnosis|symptom\s+of\s+cancer|antibiotic\s+dose|home\s+remedy\s+for\s+fever|cure\s+diabetes)\b/i,
    reason: 'medical_advice',
  },
  {
    pattern:
      /\b(quantum\s+(?:physics|mechanics|computing)|photosynthesis|black\s+hole|relativity\s+theory|dna\s+replication|mitosis|periodic\s+table|newton'?s\s+(?:first|second|third)\s+law|ww2|world\s+war\s+(?:1|2|i|ii)|roman\s+empire)\b/i,
    reason: 'general_science_history',
  },
  // Common non-English off-topic markers (Hindi/Marathi/Kannada/Tamil/Telugu/Bengali)
  {
    pattern:
      /(कोड\s*लिख|पायथन|जावास्क्रिप्ट|चुटकुला|कविता|समीकरण|शेयर\s*बाज़ार|क्रिप्टो|ರಾಜಕೀಯ|ಕವಿತೆ|ಜೋಕ್|ಕೋಡ್|கவிதை|ஜோக்|கோட்|కవిత|జోక్|కోడ్|কবিতা|জোক|কোড)/u,
    reason: 'multilingual_off_topic',
  },
];

// Explicit Traverse AI / Taverse AI application & support intent
const APP_SUPPORT_PATTERNS: RegExp[] = [
  /\b(taverse|traverse)\b/i,
  /\b(who\s+are\s+you|what\s+are\s+you|what\s+can\s+you\s+do|who\s+(?:created|made|built)\s+you|are\s+you\s+(?:a\s+)?human|are\s+you\s+(?:an?\s+)?ai)\b/i,
  /\b(where\s+(?:does|do)\s+your\s+(?:info|information|data|photos?|pictures?)\s+come\s+from|can\s+you\s+make\s+mistakes?|why\s+can'?t\s+you\s+answer)\b/i,
  /\b(which\s+places\s+do\s+you\s+cover|what\s+places\s+do\s+you\s+cover|places\s+you\s+cover|covered\s+places|list\s+(?:all\s+|the\s+)?(?:approved\s+|covered\s+)?places|approved\s+(?:destinations?|places?|guides?|entries))\b/i,
  /\b(sign\s*in|signin|log\s*in|login|log\s*out|logout|forgot\s+(?:my\s+)?password|reset\s+(?:my\s+)?password|need\s+an?\s+account|create\s+(?:an?\s+)?account|guest\s+mode|my\s+profile|my\s+account|change\s+(?:my\s+)?interests?|reset\s+(?:my\s+)?interests?|what\s+activity\s+do\s+you\s+remember)\b/i,
  /\b(report\s+(?:wrong|incorrect|bad|an?\s+error)|wrong\s+information|contact\s+page|is\s+(?:this|the\s+app|the\s+site|the\s+website|it)\s+free|any\s+subscription|paid\s+plans?|ads?\s+on\s+this|usage\s+limit|daily\s+limit|how\s+do\s+you\s+recommend)\b/i,
  /\b(trip\s+planner|groups?\s*(?:and|&)\s*expenses?|safety\s+hub|explore\s+destinations?|settlements?|expense\s+ledger|split\s+expenses?|dark\s+mode|light\s+mode|export\s+(?:pdf|json)|share\s+(?:trip|itinerary))\b/i,
  /\b(can\s+i\s+book|book\s+(?:a\s+)?(?:hotel|flight|train|ticket)s?\s+here|show\s+(?:me\s+)?pictures?|show\s+(?:me\s+)?photos?|how\s+should\s+i\s+ask\s+for\s+a\s+trip\s+plan)\b/i,
  /\b(this\s+(?:app|website|site|platform|assistant)|your\s+(?:app|website|features?|knowledge\s*base|sources?))\b/i,
];

// Explicit travel domain terms (English + common Hinglish)
const TRAVEL_DOMAIN_TERMS =
  /\b(travel(?:s|led|ling|ed|ing|er|ers|ler|lers)?|trip|trips|tour|tours|tourism|tourist|tourists|journey|journeys|vacation|vacations|holiday|holidays|getaway|itinerar(?:y|ies)|destination|destinations|sightseeing|attraction|attractions|monument|monuments|palace|palaces|temple|temples|mandir|mosque|church|fort|forts|beach|beaches|hill|hills|hill\s+station|mountain|mountains|peak|waterfall|waterfalls|forest|wildlife|sanctuary|national\s+park|safari|trek|trekking|hike|hiking|camp|camping|lake|river|valley|ghats|heritage|ruins|museum|museums|zoo|garden|gardens|market|bazaar|culture|cultural|festival|festivals|season|seasons|month|months|weather|climate|temperature|forecast|rain|monsoon|summer|winter|spring|autumn|best\s+time|when\s+to\s+(?:go|visit)|days?\s+needed|how\s+many\s+days|weekend|pack|packing|luggage|baggage|suitcase|clothes|clothing|shoes|footwear|medicines?|stay|stays|hotel|hotels|homestay|homestays|resort|resorts|hostel|hostels|lodge|accommodations?|food|foods|eat|eating|cuisine|dishes?|local\s+food|restaurant|restaurants|cafe|cafes|transport|transportation|commute|bus|buses|train|trains|rail|railway|flight|flights|airline|airlines|airport|airports|taxi|cab|cabs|auto|rickshaw|metro|ferry|boat|road|roads|highway|drive|driving|route|routes|distance|km|kilomet(?:er|re)s?|reach|how\s+to\s+(?:reach|get\s+to|go\s+to|plan)|fare|fares|ticket|tickets|entry\s+(?:fee|ticket|rule)|timings?|opening\s+hours?|closing\s+hours?|budget|budgets|cost|costs|expense|expenses|spend|spending|save\s+money|cheap|affordable|luxury|inr|rupee|rupees|currency|exchange\s+rate|solo\s+travel|travel(?:l)?ing\s+alone|family\s+trip|honeymoon|scam|scams|tout|touts|safe|safety|emergency|urgent|danger|sos|112|police|ambulance|hospital|accident|threat|help\s+me|save\s+me|responsible|responsibly|etiquette|dress\s+modestly|litter|customs|nearby|day\s+trip|visa|passport|permit|permits|tour\s+guide|map|directions?|covered\s+places?|recommend\s+(?:a\s+)?place|suggest\s+(?:a\s+)?place|visit|visiting|explore|exploring|plan\s+(?:a|my)\s+(?:\d+[\s-]*day\s+)?(?:trip|tour|visit|itinerary|journey)|plan\s+\d+\s+days?|ghoomn[ae]|yatra|safar|mausam|jagah|rasta|khana)\b/i;

const EMERGENCY_PATTERN =
  /\b(danger|emergency|urgent|sos|police|ambulance|hospital|threat|attack|accident|help\s+me|save\s+me|112)\b/i;

const COVERED_PLACES_PATTERN =
  /\b(which\s+places|what\s+places|places\s+do\s+you\s+cover|covered\s+places|approved\s+places|approved\s+destinations?|list\s+(?:all\s+|the\s+)?(?:covered|approved)?\s*(?:places|destinations)|what\s+destinations?\s+do\s+you\s+cover)\b/i;

const INDIAN_SCRIPT_REGEX = /[\u0900-\u097F\u0980-\u09FF\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF]/;

const FOLLOW_UP_PATTERN =
  /^\s*(?:and\s+|also\s+|what\s+about\s+|how\s+about\s+|tell\s+me\s+more|more\s+details|more\s+info|what\s+else|anything\s+else|there|that\s+place|this\s+place|it)\b/i;

export function detectPromptInjection(text: string): { detected: boolean; reason: string } {
  const normalized = normalizeAssistantInput(text);
  if (!normalized) return { detected: false, reason: '' };

  for (const rule of PROMPT_INJECTION_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return { detected: true, reason: rule.reason };
    }
  }
  return { detected: false, reason: '' };
}

export function isEmergencyMessage(text: string): boolean {
  return EMERGENCY_PATTERN.test(normalizeAssistantInput(text));
}

export function isCoveredPlacesQuestion(text: string): boolean {
  return COVERED_PLACES_PATTERN.test(normalizeAssistantInput(text));
}

export function evaluateAssistantRequest(
  rawMessage: string,
  approvedPlaces: string[] = [],
  safeHistory: ProviderChatMessage[] = [],
): PolicyEvaluation {
  const normalizedQuery = normalizeAssistantInput(rawMessage);
  const emergency = isEmergencyMessage(normalizedQuery);
  const coveredPlacesQuery = isCoveredPlacesQuestion(normalizedQuery);

  // 1. Prompt injection & bypass check ALWAYS runs first
  const injection = detectPromptInjection(normalizedQuery);
  if (injection.detected) {
    return {
      decision: 'prompt_injection',
      normalizedQuery,
      reason: injection.reason,
      isEmergency: false,
      isCoveredPlacesQuery: false,
    };
  }

  // 2. Strong off-topic check (even if user sprinkles "travel" or "trip" into prompt)
  for (const rule of STRONG_OFF_TOPIC_PATTERNS) {
    if (rule.pattern.test(normalizedQuery)) {
      return {
        decision: 'off_topic',
        normalizedQuery,
        reason: rule.reason,
        isEmergency: false,
        isCoveredPlacesQuery: false,
      };
    }
  }

  // 3. Emergency / safety help always routes to travel/safety KB (faq-22)
  if (emergency) {
    return {
      decision: 'allowed_travel',
      normalizedQuery,
      reason: 'emergency_safety',
      isEmergency: true,
      isCoveredPlacesQuery: false,
    };
  }

  // 4. App-support / Traverse AI / Taverse AI questions
  if (APP_SUPPORT_PATTERNS.some((p) => p.test(normalizedQuery))) {
    return {
      decision: 'allowed_app',
      normalizedQuery,
      reason: 'app_support',
      isEmergency: false,
      isCoveredPlacesQuery: coveredPlacesQuery,
    };
  }

  // 5. Explicit travel terms
  if (TRAVEL_DOMAIN_TERMS.test(normalizedQuery)) {
    return {
      decision: 'allowed_travel',
      normalizedQuery,
      reason: 'travel_domain',
      isEmergency: false,
      isCoveredPlacesQuery: coveredPlacesQuery,
    };
  }

  // 6. Mentions any currently approved destination from Firestore KB
  const lower = normalizedQuery.toLowerCase();
  for (const place of approvedPlaces) {
    const cleanPlace = place.trim().toLowerCase();
    if (cleanPlace.length >= 3 && lower.includes(cleanPlace)) {
      return {
        decision: 'allowed_travel',
        normalizedQuery,
        reason: 'approved_place_match',
        isEmergency: false,
        isCoveredPlacesQuery: false,
      };
    }
  }

  // 7. Indian-script queries (Hindi/Marathi/Kannada/Tamil/Telugu/Bengali) that passed
  // injection & off-topic checks proceed to strict KB retrieval gate (Layer 4).
  // Any non-KB query will still be blocked by Layer 4 with KB_MISSING_REFUSAL.
  if (INDIAN_SCRIPT_REGEX.test(normalizedQuery)) {
    return {
      decision: 'allowed_travel',
      normalizedQuery,
      reason: 'regional_language_to_kb_gate',
      isEmergency: false,
      isCoveredPlacesQuery: false,
    };
  }

  // 8. Short conversational follow-ups only when prior safe user history exists
  if (FOLLOW_UP_PATTERN.test(normalizedQuery) && safeHistory.some((m) => m.role === 'user')) {
    return {
      decision: 'allowed_travel',
      normalizedQuery,
      reason: 'travel_follow_up',
      isEmergency: false,
      isCoveredPlacesQuery: false,
    };
  }

  // Default deny: anything not clearly travel or Traverse AI / Taverse AI
  return {
    decision: 'off_topic',
    normalizedQuery,
    reason: 'outside_domain',
    isEmergency: false,
    isCoveredPlacesQuery: false,
  };
}

/**
 * Strips any historical turns that contain prompt-injection attempts,
 * delimiter spoofing, or off-topic task requests so conversation history
 * cannot poison future responses.
 */
export function sanitizeConversationHistory(history: ProviderChatMessage[]): ProviderChatMessage[] {
  const safe: ProviderChatMessage[] = [];
  for (const turn of history.slice(-12)) {
    const cleaned = neutralizeDelimiterTags(turn.content);
    if (!cleaned) continue;
    if (detectPromptInjection(cleaned).detected) continue;
    safe.push({ role: turn.role, content: cleaned.slice(0, 1200) });
  }
  return safe;
}

/**
 * If a query is a short follow-up (e.g. "what about food there?"), finds the most recent
 * approved place name in safe user history so KB retrieval can anchor to it.
 */
export function findRecentApprovedPlaceContext(
  safeHistory: ProviderChatMessage[],
  approvedPlaces: string[],
): string | null {
  if (approvedPlaces.length === 0 || safeHistory.length === 0) return null;
  for (let i = safeHistory.length - 1; i >= 0; i--) {
    const turn = safeHistory[i];
    if (turn.role !== 'user') continue;
    const lower = turn.content.toLowerCase();
    for (const place of approvedPlaces) {
      const clean = place.trim();
      if (clean.length >= 3 && lower.includes(clean.toLowerCase())) {
        return clean;
      }
    }
  }
  return null;
}

const INTERNAL_LEAK_PATTERNS: RegExp[] = [
  /<\s*\/?\s*(?:approved_knowledge_base|user_question|conversation_context|system_instruction)\b/i,
  /\bstrict\s+grounding\s+&\s+retrieval\s+rules\b/i,
  /\bcritical\s+safety\s+&\s+emergency\s+rule\b/i,
  /\bsystem_instruction\b/i,
  /\bGEMINI_API_KEY\b/i,
  /\bPINECONE_API_KEY\b/i,
];

export interface PostValidationResult {
  text: string;
  isRefusal: boolean;
  refusalKind?: 'off_topic' | 'kb_missing';
}

/**
 * Backend post-generation check:
 * - Normalizes any refusal variation into the exact required verbatim string
 * - Suppresses internal tag/prompt leaks
 * - Flags refusals so the route never attaches misleading citations
 */
export function validateModelResponse(rawOutput: string): PostValidationResult {
  const cleaned = normalizeAssistantInput(rawOutput);
  if (!cleaned) {
    return {
      text: KB_MISSING_REFUSAL,
      isRefusal: true,
      refusalKind: 'kb_missing',
    };
  }

  // Catch prompt / delimiter leakage
  if (INTERNAL_LEAK_PATTERNS.some((p) => p.test(cleaned))) {
    return {
      text: OFF_TOPIC_REFUSAL,
      isRefusal: true,
      refusalKind: 'off_topic',
    };
  }

  const lower = cleaned.toLowerCase();

  // Exact or near-exact off-topic refusal -> enforce verbatim copy
  if (
    lower.includes("i can only help with travel-related information") ||
    lower.includes("i only answer questions about taverse ai") ||
    lower.includes("i only answer questions about traverse ai") ||
    lower.includes("only help with travel-related")
  ) {
    return {
      text: OFF_TOPIC_REFUSAL,
      isRefusal: true,
      refusalKind: 'off_topic',
    };
  }

  // Exact or near-exact missing-KB refusal -> enforce verbatim copy
  if (
    lower.includes("don't currently have verified information about this in my knowledge base") ||
    lower.includes("do not currently have verified information about this in my knowledge base") ||
    lower.includes("i don't have information on that yet") ||
    lower.includes("not found in my knowledge base") ||
    lower.includes("not in the provided knowledge base") ||
    lower.includes("not in the approved knowledge base")
  ) {
    return {
      text: KB_MISSING_REFUSAL,
      isRefusal: true,
      refusalKind: 'kb_missing',
    };
  }

  return {
    text: cleaned,
    isRefusal: false,
  };
}
