import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  HelpCircle,
  Lock,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FAQ, deleteFaqAdmin, listAllFaqsAdmin, saveFaqAdmin } from '../../features/admin/faqRepository';
import { syncPineconeRecord } from '../../features/admin/pineconeSync';
import { auth, getFriendlyFirestoreMessage } from '../../lib/firebase';

const VALID_FAQ_ID = /^[a-zA-Z0-9_\-]+$/;

type FaqFilter = 'all' | FAQ['status'];

interface ParsedFaqPreviewRow {
  rowNumber: number;
  faq: FAQ;
  exists: boolean;
  errors: string[];
}

async function pingKnowledgeCacheRefresh(): Promise<void> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/knowledge/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Non-blocking: cache also auto-expires within 2 minutes
  }
}

function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(cur.trim());
      cur = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cur.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      cur = '';
    } else {
      cur += char;
    }
  }
  row.push(cur.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function makeEmptyFaq(): FAQ {
  return {
    id: `faq-${Math.floor(Math.random() * 900 + 100)}`,
    category: 'Website',
    question: '',
    answer: '',
    status: 'draft',
  };
}

export function AdminFaqsView() {
  const { user, isVerified, isAdmin, authReady } = useAuth();
  const allowed = Boolean(authReady && user && isVerified && isAdmin);

  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<FaqFilter>('all');
  const [editing, setEditing] = useState<{ faq: FAQ; isNew: boolean } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [importPreviewOpen, setImportPreviewOpen] = useState(false);
  const [importSourceLabel, setImportSourceLabel] = useState('faqs_94cd60cb.csv');
  const [parsedCsvRows, setParsedCsvRows] = useState<ParsedFaqPreviewRow[]>([]);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [importing, setImporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshList = async () => {
    if (!allowed) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const list = await listAllFaqsAdmin();
      setFaqs(list);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (allowed) {
      void refreshList();
    }
  }, [allowed]);

  const counts = useMemo(() => {
    let draft = 0;
    let approved = 0;
    let archived = 0;
    for (const f of faqs) {
      if (f.status === 'approved') approved += 1;
      else if (f.status === 'archived') archived += 1;
      else draft += 1;
    }
    return { all: faqs.length, draft, approved, archived };
  }, [faqs]);

  const filteredFaqs = useMemo(() => {
    if (filter === 'all') return faqs;
    return faqs.filter((f) => f.status === filter);
  }, [faqs, filter]);

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
          Only verified Taverse AI administrators can manage FAQs.
        </p>
      </div>
    );
  }

  const openEditor = (faq: FAQ, isNew: boolean) => {
    setEditing({ faq: { ...faq }, isNew });
    setErrorMessage(null);
  };

  const buildPreviewFromCsvText = (text: string, sourceLabel: string) => {
    const matrix = parseCsvRows(text);
    if (matrix.length < 2) {
      throw new Error('CSV file is empty or missing data rows.');
    }

    const headers = matrix[0].map((h) => h.trim().toLowerCase());
    const idxOf = (name: string) => headers.indexOf(name);
    const idIdx = idxOf('id');
    const categoryIdx = idxOf('category');
    const questionIdx = idxOf('question');
    const answerIdx = idxOf('answer');

    if (idIdx === -1 || questionIdx === -1 || answerIdx === -1) {
      throw new Error('CSV must include id, question, and answer header columns.');
    }

    const existingIds = new Set(faqs.map((f) => f.id));
    const seenInFile = new Set<string>();
    const preview: ParsedFaqPreviewRow[] = [];

    for (let i = 1; i < matrix.length; i++) {
      const cols = matrix[i];
      const id = (cols[idIdx] || '').trim();
      const category = categoryIdx >= 0 ? (cols[categoryIdx] || '').trim() : '';
      const question = (cols[questionIdx] || '').trim();
      const answer = (cols[answerIdx] || '').trim();

      const errors: string[] = [];
      if (!id) errors.push('Missing id.');
      else if (id.length > 128 || !VALID_FAQ_ID.test(id)) {
        errors.push('ID may only contain letters, numbers, hyphens, and underscores.');
      } else if (seenInFile.has(id)) {
        errors.push(`Duplicate id "${id}" inside CSV.`);
      }
      if (id) seenInFile.add(id);

      if (!question) errors.push('Missing question.');
      else if (question.length > 300) errors.push('Question exceeds 300 characters.');

      if (!answer) errors.push('Missing answer.');
      else if (answer.length > 1500) errors.push('Answer exceeds 1500 characters.');

      if (category.length > 60) errors.push('Category exceeds 60 characters.');

      preview.push({
        rowNumber: i + 1,
        faq: {
          id,
          category: category || 'Website',
          question,
          answer,
          status: 'draft', // Always import as draft
        },
        exists: Boolean(id && existingIds.has(id)),
        errors,
      });
    }

    setImportSourceLabel(sourceLabel);
    setParsedCsvRows(preview);
    setOverwriteExisting(false);
    setImportPreviewOpen(true);
  };

  const handleFetchBundledCsvPreview = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      let resp = await fetch('/assets/aistudio/faqs_94cd60cb.csv');
      if (!resp.ok) {
        resp = await fetch('/public/assets/aistudio/faqs_94cd60cb.csv');
      }
      if (!resp.ok) {
        throw new Error('Could not load faqs_94cd60cb.csv from public assets.');
      }
      const text = await resp.text();
      buildPreviewFromCsvText(text, 'faqs_94cd60cb.csv');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to parse FAQ CSV.');
    }
  };

  const handleUploadCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      buildPreviewFromCsvText(text, file.name);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to read uploaded CSV.');
    }
  };

  const handleConfirmImport = async () => {
    const validRows = parsedCsvRows.filter((r) => r.errors.length === 0);
    const toSave = validRows.filter((r) => !r.exists || overwriteExisting);
    const skippedExisting = validRows.filter((r) => r.exists && !overwriteExisting).length;
    const skippedErrors = parsedCsvRows.length - validRows.length;

    if (toSave.length === 0) {
      setImportPreviewOpen(false);
      setStatusMessage(
        `No FAQs saved (${skippedExisting} existing skipped, ${skippedErrors} with errors).`,
      );
      return;
    }

    setImporting(true);
    setErrorMessage(null);
    try {
      let createdCount = 0;
      let updatedCount = 0;
      for (const row of toSave) {
        await saveFaqAdmin({ ...row.faq, status: 'draft' }, !row.exists);
        if (row.exists) updatedCount += 1;
        else createdCount += 1;
      }
      await refreshList();
      void pingKnowledgeCacheRefresh();
      setImportPreviewOpen(false);
      setStatusMessage(
        `Imported ${createdCount} new draft${createdCount === 1 ? '' : 's'}` +
          (updatedCount > 0 ? `, updated ${updatedCount} existing as draft` : '') +
          (skippedExisting > 0 ? `, skipped ${skippedExisting} existing` : '') +
          (skippedErrors > 0 ? `, skipped ${skippedErrors} with errors` : '') +
          '.',
      );
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const handleQuickStatus = async (faq: FAQ, nextStatus: FAQ['status']) => {
    setBusyId(faq.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveFaqAdmin({ ...faq, status: nextStatus }, false);
      setFaqs((prev) => prev.map((f) => (f.id === faq.id ? { ...f, status: nextStatus } : f)));
      void pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord(
        'faq',
        faq.id,
        nextStatus === 'approved' ? 'upsert' : 'delete',
      );
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? nextStatus === 'approved'
            ? ' Search index updated.'
            : ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setStatusMessage(
        (nextStatus === 'approved'
          ? `Approved "${faq.id}". It is now eligible for assistant answers.`
          : `Set "${faq.id}" to ${nextStatus}. It is hidden from assistant answers.`) + syncNote,
      );
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      await saveFaqAdmin(editing.faq, editing.isNew);
      await refreshList();
      void pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord(
        'faq',
        editing.faq.id,
        editing.faq.status === 'approved' ? 'upsert' : 'delete',
      );
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? editing.faq.status === 'approved'
            ? ' Search index updated.'
            : ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setEditing(null);
      setStatusMessage(
        (editing.isNew ? `Created FAQ "${editing.faq.id}".` : `Updated FAQ "${editing.faq.id}".`) +
          syncNote,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : getFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMessage(null);
    try {
      await deleteFaqAdmin(id);
      setFaqs((prev) => prev.filter((f) => f.id !== id));
      void pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord('faq', id, 'delete');
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setConfirmDeleteId(null);
      setStatusMessage(`FAQ deleted.${syncNote}`);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    }
  };

  const validPreviewCount = parsedCsvRows.filter((r) => r.errors.length === 0).length;
  const errorPreviewCount = parsedCsvRows.length - validPreviewCount;
  const existingPreviewCount = parsedCsvRows.filter((r) => r.errors.length === 0 && r.exists).length;
  const newPreviewCount = parsedCsvRows.filter((r) => r.errors.length === 0 && !r.exists).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65] mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Only</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Manage FAQs</h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 mt-1">
            Import, add, edit, approve, or delete FAQs. Only approved FAQs are used in assistant answers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleUploadCsvFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void handleFetchBundledCsvPreview()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openEditor(makeEmptyFaq(), true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
          >
            <Plus className="w-4 h-4" />
            <span>New FAQ</span>
          </button>
        </div>
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'draft', 'approved', 'archived'] as FaqFilter[]).map((key) => {
          const active = filter === key;
          const label = key === 'all' ? 'All' : key.charAt(0).toUpperCase() + key.slice(1);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D]'
                  : 'bg-white dark:bg-[#161411] border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]'
              }`}
            >
              {label} ({counts[key]})
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div role="alert" className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMessage}
          </span>
          <button type="button" onClick={() => setErrorMessage(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div role="status" className="p-3.5 rounded-2xl bg-white dark:bg-[#161411] border border-[#C5A46D] text-xs flex items-center justify-between gap-3">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
            Loading FAQs from Firestore...
          </div>
        ) : filteredFaqs.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <HelpCircle className="w-8 h-8 text-[#C5A46D] mx-auto" />
            <h2 className="font-serif text-2xl font-bold">
              {faqs.length === 0 ? 'No FAQs in Firestore yet' : `No ${filter} FAQs`}
            </h2>
            <p className="text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-md mx-auto">
              {faqs.length === 0
                ? 'Click Import CSV to preview and save the 27 FAQs as drafts, or upload your own CSV file.'
                : 'Switch filter tabs to view other FAQs.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#D8C5A5]/50 dark:divide-[#2f2b24]">
            {filteredFaqs.map((faq) => (
              <div key={faq.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-sm">{faq.id}</span>
                    <span className="px-2 py-0.5 rounded bg-[#F6F0E5] dark:bg-[#11100E]/86 text-[11px]">{faq.category}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        faq.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                          : faq.status === 'archived'
                          ? 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                      }`}
                    >
                      {faq.status}
                    </span>
                  </div>
                  <h3 className="font-medium text-sm">{faq.question}</h3>
                  <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 line-clamp-2">{faq.answer}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {faq.status !== 'approved' ? (
                    <button
                      type="button"
                      disabled={busyId === faq.id}
                      onClick={() => void handleQuickStatus(faq, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === faq.id}
                      onClick={() => void handleQuickStatus(faq, 'draft')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400/70 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 disabled:opacity-60"
                    >
                      <span>Unapprove</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditor(faq, false)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteId === faq.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDelete(faq.id)}
                        className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-xl border border-[#D8C5A5] text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(faq.id)}
                      aria-label={`Delete ${faq.id}`}
                      className="p-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-red-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit / Create FAQ Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-bold">
                {editing.isNew ? 'New FAQ' : `Edit ${editing.faq.id}`}
              </h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">FAQ ID *</label>
                <input
                  type="text"
                  required
                  disabled={!editing.isNew}
                  value={editing.faq.id}
                  onChange={(e) => setEditing({ ...editing, faq: { ...editing.faq, id: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <input
                  type="text"
                  value={editing.faq.category}
                  onChange={(e) => setEditing({ ...editing, faq: { ...editing.faq, category: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Question *</label>
                <textarea
                  rows={2}
                  required
                  value={editing.faq.question}
                  onChange={(e) => setEditing({ ...editing, faq: { ...editing.faq, question: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Answer *</label>
                <textarea
                  rows={4}
                  required
                  value={editing.faq.answer}
                  onChange={(e) => setEditing({ ...editing, faq: { ...editing.faq, answer: e.target.value } })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={editing.faq.status}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      faq: { ...editing.faq, status: e.target.value as FAQ['status'] },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                >
                  <option value="draft">Draft (Hidden from Assistant)</option>
                  <option value="approved">Approved (Used in Answers)</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save FAQ'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Import Preview Modal */}
      {importPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-3xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between shrink-0 gap-3">
              <div>
                <h2 className="font-serif text-2xl font-bold">FAQ CSV Import Preview</h2>
                <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-0.5">
                  Source: <strong>{importSourceLabel}</strong> · {newPreviewCount} new ·{' '}
                  {existingPreviewCount} already in Firestore · {errorPreviewCount} with errors. Every imported row is saved as <strong>draft</strong>.
                </p>
              </div>
              <button type="button" onClick={() => setImportPreviewOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {existingPreviewCount > 0 && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                <span>
                  Overwrite existing FAQs with the same ID ({existingPreviewCount} found). Leave unchecked to keep your edits untouched.
                </span>
              </label>
            )}

            <div className="flex-1 overflow-y-auto border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 rounded-2xl p-4 space-y-3">
              {parsedCsvRows.map((row) => {
                const hasErrors = row.errors.length > 0;
                const willSkip = !hasErrors && row.exists && !overwriteExisting;
                return (
                  <div
                    key={`${row.rowNumber}-${row.faq.id}`}
                    className={`p-3 rounded-xl text-xs space-y-1 border ${
                      hasErrors
                        ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                        : willSkip
                        ? 'bg-zinc-50 dark:bg-zinc-900/50 border-[#D8C5A5]/40 dark:border-[#D6AD65]/16 opacity-75'
                        : 'bg-[#F6F0E5]/50 dark:bg-[#11100E]/86 border-transparent'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span>
                        Row {row.rowNumber} · {row.faq.id || '(no id)'} · {row.faq.category}
                      </span>
                      <span
                        className={
                          hasErrors
                            ? 'text-red-700 dark:text-red-300'
                            : row.exists
                            ? overwriteExisting
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-zinc-500'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }
                      >
                        {hasErrors
                          ? 'Error'
                          : row.exists
                          ? overwriteExisting
                            ? 'Will overwrite as Draft'
                            : 'Exists (will skip)'
                          : 'New Draft'}
                      </span>
                    </div>
                    <p className="font-medium">{row.faq.question || '(blank question)'}</p>
                    <p className="text-[#292722]/70 dark:text-[#F6F0E5]/70">
                      {row.faq.answer || '(blank answer)'}
                    </p>
                    {hasErrors && (
                      <p className="text-red-700 dark:text-red-300 font-medium">
                        {row.errors.join(' ')}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 shrink-0 pt-2">
              <button
                type="button"
                onClick={() => setImportPreviewOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>
                  {importing
                    ? 'Importing...'
                    : `Save ${newPreviewCount + (overwriteExisting ? existingPreviewCount : 0)} as Drafts`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
