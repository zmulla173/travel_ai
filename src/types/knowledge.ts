import { SupportedLanguage } from './account';

export type KnowledgeTopic =
  | 'visa'
  | 'safety'
  | 'transport'
  | 'culture'
  | 'budget'
  | 'season'
  | 'food'
  | 'guide'
  | 'other';

export type KnowledgeStatus = 'draft' | 'approved' | 'archived';

export interface KnowledgeDoc {
  id: string;
  title: string;
  place: string;
  topic: KnowledgeTopic;
  language: SupportedLanguage;
  content: string;
  sourceName: string;
  sourceUrl: string;
  reviewDate: string;
  status: KnowledgeStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KnowledgeCitation {
  index: number;
  docId: string;
  title: string;
  heading: string;
  place: string;
  topic: KnowledgeTopic;
  sourceName: string;
  sourceUrl: string;
  reviewDate: string;
  snippet: string;
}

export const KNOWLEDGE_TOPIC_OPTIONS: Array<{ key: KnowledgeTopic; label: string }> = [
  { key: 'guide', label: 'Destination Guide' },
  { key: 'season', label: 'Seasons & Weather' },
  { key: 'transport', label: 'Transport & Rail' },
  { key: 'budget', label: 'Budget & Costs' },
  { key: 'culture', label: 'Culture & Etiquette' },
  { key: 'food', label: 'Food & Dining' },
  { key: 'safety', label: 'Safety & Health' },
  { key: 'visa', label: 'Visas & Entry' },
  { key: 'other', label: 'Other' },
];

export const KNOWLEDGE_STATUS_OPTIONS: Array<{ key: KnowledgeStatus; label: string; help: string }> = [
  { key: 'draft', label: 'Draft', help: 'Hidden from users and AI retrieval.' },
  { key: 'approved', label: 'Approved', help: 'Live for AI retrieval and citations.' },
  { key: 'archived', label: 'Archived', help: 'Retired from AI retrieval.' },
];
