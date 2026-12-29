export type TravelNoteCategory = 'packing' | 'booking' | 'contacts' | 'checklist' | 'other';

export interface TravelChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TravelNote {
  id: string;
  ownerId: string;
  title: string;
  category: TravelNoteCategory;
  tripLabel: string;
  notes: string;
  checklist: TravelChecklistItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const TRAVEL_NOTE_CATEGORIES: Array<{ key: TravelNoteCategory; label: string }> = [
  { key: 'packing', label: 'Packing' },
  { key: 'booking', label: 'Booking Ref' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'contacts', label: 'Local Contacts' },
  { key: 'other', label: 'Other Notes' },
];
