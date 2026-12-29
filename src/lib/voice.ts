import { SupportedLanguage } from '../types/account';
import { ChatLanguage } from '../types/chat';

export const SPEECH_LOCALE_MAP: Record<ChatLanguage, string> = {
  auto: 'en-IN',
  en: 'en-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
  te: 'te-IN',
  bn: 'bn-IN',
  mr: 'mr-IN',
};

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    length: number;
    0: { transcript: string };
  }>;
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isVoiceInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechOutputSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getSpeechLocale(language: ChatLanguage, fallbackUiLang?: SupportedLanguage): string {
  if (language === 'auto' && fallbackUiLang) {
    return SPEECH_LOCALE_MAP[fallbackUiLang] || 'en-IN';
  }
  return SPEECH_LOCALE_MAP[language] || 'en-IN';
}

export type VoiceState = 'idle' | 'listening' | 'processing' | 'error';

export interface VoiceDiagnosticResult {
  ok: boolean;
  reason?:
    | 'unsupported'
    | 'insecure-context'
    | 'permission-denied'
    | 'iframe-blocked';
  message?: string;
}

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isIframeMicrophoneFeatureAllowed(): boolean | null {
  if (typeof document === 'undefined') return null;
  const docWithPolicy = document as Document & {
    featurePolicy?: { allowsFeature?: (feature: string) => boolean };
    permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
  };
  const policy = docWithPolicy.permissionsPolicy || docWithPolicy.featurePolicy;
  if (policy && typeof policy.allowsFeature === 'function') {
    try {
      return policy.allowsFeature('microphone');
    } catch {
      return null;
    }
  }
  return null;
}

export async function diagnoseVoiceEnvironment(): Promise<VoiceDiagnosticResult> {
  if (typeof window === 'undefined') {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Voice input runs only in a browser. Please type your message instead.',
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      reason: 'insecure-context',
      message:
        'Microphone access requires an HTTPS connection. Please open the HTTPS app URL or type your message below.',
    };
  }

  const featureAllowed = isIframeMicrophoneFeatureAllowed();
  if (featureAllowed === false) {
    return {
      ok: false,
      reason: 'iframe-blocked',
      message:
        'The preview frame currently blocks microphone access. Open the app directly in its own browser tab or keep typing below.',
    };
  }

  if (!isVoiceInputSupported()) {
    return {
      ok: false,
      reason: 'unsupported',
      message:
        'Speech recognition is not supported in this browser. Try Chrome, Edge, or Safari, or continue typing below.',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      });
      if (status.state === 'denied') {
        return {
          ok: false,
          reason: 'permission-denied',
          message: isInsideIframe()
            ? 'Microphone permission is blocked in your browser or preview frame. Click the site lock/tune icon to allow Microphone, or continue typing below.'
            : 'Microphone permission is blocked in your browser settings. Allow Microphone access for this site, or continue typing below.',
        };
      }
    } catch {
      // Safari / older WebViews throw for PermissionName 'microphone' — proceed cleanly to SpeechRecognition.start()
    }
  }

  return { ok: true };
}

export function getFriendlyVoiceError(errorCode: string, locale?: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return isInsideIframe()
        ? 'Microphone access was blocked by the browser or preview frame. Allow Microphone in site settings (or open in a new tab), or keep typing below.'
        : 'Microphone access was blocked. Allow microphone permission in your browser settings, or keep typing below.';
    case 'no-speech':
      return 'No speech was detected. Tap the microphone and speak clearly, or type your message below.';
    case 'audio-capture':
      return 'No working microphone was detected on this device. You can continue typing below.';
    case 'language-not-supported':
      return `Speech recognition for ${locale || 'this language'} is not available on this browser yet. Try switching voice language or typing your question.`;
    case 'network':
      return 'Voice recognition needs an active internet connection in this browser. Check your connection or type below.';
    default:
      return 'Voice recording stopped unexpectedly. Any captured words remain in the box above for editing.';
  }
}

export function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/\[(\d+)\]/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}
