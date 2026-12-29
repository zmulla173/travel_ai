import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Save,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  TRAVEL_NOTE_CATEGORIES,
  TravelChecklistItem,
  TravelNote,
  TravelNoteCategory,
} from '../../types/travelNote';
import {
  createTravelNote,
  deleteTravelNote,
  listTravelNotes,
  updateTravelNote,
} from '../../features/account/travelNotesRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { generateSafeId } from '../../lib/validation';

interface TravelNotesSectionProps {
  userId: string;
}

interface EditorDraft {
  id?: string;
  title: string;
  category: TravelNoteCategory;
  tripLabel: string;
  notes: string;
  checklist: TravelChecklistItem[];
}

function makeEmptyDraft(): EditorDraft {
  return {
    title: '',
    category: 'packing',
    tripLabel: '',
    notes: '',
    checklist: [],
  };
}

export function TravelNotesSection({ userId }: TravelNotesSectionProps) {
  const [items, setItems] = useState<TravelNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterCategory, setFilterCategory] = useState<'all' | TravelNoteCategory>('all');
  const [editor, setEditor] = useState<EditorDraft | null>(null);
  const [newCheckText, setNewCheckText] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listTravelNotes(userId);
      setItems(list);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleAddChecklistItem = () => {
    if (!editor) return;
    const text = newCheckText.trim();
    if (!text || editor.checklist.length >= 30) return;
    setEditor({
      ...editor,
      checklist: [...editor.checklist, { id: generateSafeId('chk'), text, done: false }],
    });
    setNewCheckText('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    if (!editor.title.trim()) {
      setError('Please enter a title for your note or checklist.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        title: editor.title,
        category: editor.category,
        tripLabel: editor.tripLabel,
        notes: editor.notes,
        checklist: editor.checklist,
      };
      if (editor.id) {
        await updateTravelNote(userId, editor.id, payload);
      } else {
        await createTravelNote(userId, payload);
      }
      setEditor(null);
      setNewCheckText('');
      await loadNotes();
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleChecklistLive = async (note: TravelNote, itemId: string) => {
    const nextChecklist = note.checklist.map((c) =>
      c.id === itemId ? { ...c, done: !c.done } : c,
    );
    setItems((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, checklist: nextChecklist } : n)),
    );
    try {
      await updateTravelNote(userId, note.id, {
        title: note.title,
        category: note.category,
        tripLabel: note.tripLabel,
        notes: note.notes,
        checklist: nextChecklist,
      });
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
      await loadNotes();
    }
  };

  const handleDelete = async (noteId: string) => {
    setError(null);
    try {
      await deleteTravelNote(userId, noteId);
      setConfirmDeleteId(null);
      setItems((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    }
  };

  const visibleItems =
    filterCategory === 'all' ? items : items.filter((n) => n.category === filterCategory);

  return (
    <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#C5A46D]" />
            <h2 className="font-serif text-2xl font-bold">Personal Travel Notes & Checklists</h2>
          </div>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-2xl">
            Private packing lists, hotel check-in details, local contacts, and reminders stored securely for your account only. (No PDF/image uploads needed—stays on the free tier.)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditor(makeEmptyDraft());
            setNewCheckText('');
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b5935c] shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Note / Checklist</span>
        </button>
      </div>

      {/* Privacy reminder */}
      <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-700/20 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
        <span>
          <strong>Privacy reminder:</strong> Never save passport numbers, Aadhaar/PAN, visas, passwords, or payment card numbers in plain travel notes.
        </span>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-800 dark:text-red-300">
          {error}
        </p>
      )}

      {/* Filter row */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
              filterCategory === 'all'
                ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#D6AD65] dark:text-[#080807] dark:border-[#D6AD65]'
                : 'border-[#D8C5A5] dark:border-[#D6AD65]/22 text-[#292722]/75 dark:text-[#F6F0E5]/75'
            }`}
          >
            All ({items.length})
          </button>
          {TRAVEL_NOTE_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setFilterCategory(cat.key)}
              className={`px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                filterCategory === cat.key
                  ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#D6AD65] dark:text-[#080807] dark:border-[#D6AD65]'
                  : 'border-[#D8C5A5] dark:border-[#D6AD65]/22 text-[#292722]/75 dark:text-[#F6F0E5]/75'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading your private notes...</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 py-2">
          {items.length === 0
            ? 'No travel notes yet. Create a packing list, booking reminder, or local contacts note.'
            : 'No notes in this category.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map((note) => {
            const doneCount = note.checklist.filter((c) => c.done).length;
            const catLabel =
              TRAVEL_NOTE_CATEGORIES.find((c) => c.key === note.category)?.label || note.category;
            return (
              <div
                key={note.id}
                className="p-4 rounded-xl bg-[#F6F0E5]/55 dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm truncate">{note.title}</h3>
                      <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                        {catLabel}
                        {note.tripLabel ? ` · ${note.tripLabel}` : ''}
                        {note.checklist.length > 0
                          ? ` · ${doneCount}/${note.checklist.length} done`
                          : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditor({
                            id: note.id,
                            title: note.title,
                            category: note.category,
                            tripLabel: note.tripLabel,
                            notes: note.notes,
                            checklist: [...note.checklist],
                          });
                          setNewCheckText('');
                        }}
                        aria-label={`Edit ${note.title}`}
                        className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 hover:border-[#C5A46D]"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      {confirmDeleteId === note.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDelete(note.id)}
                            className="px-2 py-1 rounded bg-red-700 text-white text-[10px] font-semibold"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-1 rounded border border-[#D8C5A5] text-[10px]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(note.id)}
                          aria-label={`Delete ${note.title}`}
                          className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#D6AD65]/22 hover:border-red-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {note.notes && (
                    <p className="text-xs leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80 whitespace-pre-wrap break-words">
                      {note.notes}
                    </p>
                  )}

                  {note.checklist.length > 0 && (
                    <ul className="space-y-1.5 pt-1">
                      {note.checklist.map((chk) => (
                        <li key={chk.id}>
                          <button
                            type="button"
                            onClick={() => void handleToggleChecklistLive(note, chk.id)}
                            className="w-full flex items-start gap-2 text-left text-xs group"
                          >
                            {chk.done ? (
                              <CheckSquare className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65] shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-[#292722]/45 dark:text-[#F6F0E5]/45 group-hover:text-[#C5A46D] shrink-0 mt-0.5" />
                            )}
                            <span
                              className={
                                chk.done
                                  ? 'line-through text-[#292722]/50 dark:text-[#F6F0E5]/50'
                                  : 'text-[#292722]/85 dark:text-[#F6F0E5]/85'
                              }
                            >
                              {chk.text}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Editor Modal */}
      {editor && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold">
                {editor.id ? 'Edit Travel Note' : 'New Travel Note'}
              </h3>
              <button
                type="button"
                onClick={() => setEditor(null)}
                aria-label="Close note editor"
                className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-[#161411]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium">Title</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editor.title}
                  onChange={(e) => setEditor({ ...editor, title: e.target.value })}
                  placeholder="e.g. Udaipur Winter Packing List"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Category</span>
                <select
                  value={editor.category}
                  onChange={(e) =>
                    setEditor({ ...editor, category: e.target.value as TravelNoteCategory })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs"
                >
                  {TRAVEL_NOTE_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Trip / Place (optional)</span>
                <input
                  type="text"
                  maxLength={100}
                  value={editor.tripLabel}
                  onChange={(e) => setEditor({ ...editor, tripLabel: e.target.value })}
                  placeholder="e.g. Udaipur Dec 2026"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium">Notes (check-in times, reminders, contacts)</span>
              <textarea
                rows={4}
                maxLength={4000}
                value={editor.notes}
                onChange={(e) => setEditor({ ...editor, notes: e.target.value })}
                placeholder="Write non-sensitive reminders here..."
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs leading-relaxed"
              />
            </label>

            <div className="space-y-2">
              <div className="text-xs font-medium">
                Checklist ({editor.checklist.length}/30)
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={160}
                  value={newCheckText}
                  onChange={(e) => setNewCheckText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  placeholder="Add an item (e.g. Light wool shawl)..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="px-3 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold hover:border-[#C5A46D]"
                >
                  Add
                </button>
              </div>
              {editor.checklist.length > 0 && (
                <ul className="space-y-1.5 max-h-40 overflow-y-auto pt-1">
                  {editor.checklist.map((chk) => (
                    <li
                      key={chk.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setEditor({
                            ...editor,
                            checklist: editor.checklist.map((i) =>
                              i.id === chk.id ? { ...i, done: !i.done } : i,
                            ),
                          })
                        }
                        className="flex items-center gap-2 text-left flex-1"
                      >
                        {chk.done ? (
                          <CheckSquare className="w-3.5 h-3.5 text-[#8A6D3B]" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-[#292722]/45" />
                        )}
                        <span className={chk.done ? 'line-through opacity-60' : ''}>{chk.text}</span>
                      </button>
                      <button
                        type="button"
                        aria-label="Remove checklist item"
                        onClick={() =>
                          setEditor({
                            ...editor,
                            checklist: editor.checklist.filter((i) => i.id !== chk.id),
                          })
                        }
                        className="text-[#292722]/50 hover:text-red-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Note'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
