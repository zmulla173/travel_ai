import { SupportedLanguage } from './account';
import { KnowledgeCitation } from './knowledge';

export type ChatLanguage = 'auto' | SupportedLanguage;
export type ChatRole = 'user' | 'assistant';
export type MessageFeedback = 'none' | 'up' | 'down';

export interface ChatSession {
  id: string;
  ownerId: string;
  title: string;
  language: ChatLanguage;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  chatId: string;
  role: ChatRole;
  content: string;
  language: ChatLanguage;
  feedback: MessageFeedback;
  citations?: KnowledgeCitation[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatUsageSnapshot {
  tier: 'guest' | 'registered';
  used: number;
  limit: number;
  remaining: number;
  globalUsed: number;
  globalLimit: number;
  resetsAt: string;
  model?: string;
}

export const CHAT_LANGUAGE_OPTIONS: { code: ChatLanguage; label: string; nativeLabel: string }[] = [
  { code: 'auto', label: 'Auto-detect', nativeLabel: 'Auto / Hinglish' },
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
];
