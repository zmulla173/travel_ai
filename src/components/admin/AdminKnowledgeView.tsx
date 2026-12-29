import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  FileText,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  KNOWLEDGE_STATUS_OPTIONS,
  KNOWLEDGE_TOPIC_OPTIONS,
  KnowledgeCitation,
  KnowledgeDoc,
  KnowledgeStatus,
  KnowledgeTopic,
} from '../../types/knowledge';
import { SupportedLanguage } from '../../types/account';
import {
  deleteKnowledgeDocAdmin,
  listAllKnowledgeDocsAdmin,
  saveKnowledgeDocAdmin,
  seedStarterKnowledgeDocsAdmin,
} from '../../features/knowledge/knowledgeRepository';
import { auth, getFriendlyFirestoreMessage } from '../../lib/firebase';
import { isValidSlug, slugifyDestination } from '../../lib/validation';
import { syncPineconeRecord } from '../../features/admin/pineconeSync';
import {
  KnowledgeFileImportDraft,
  MAX_KNOWLEDGE_DOC_CHARS,
  parseKnowledgeFileContent,
  refreshImportDraftParts,
  validateKnowledgeFileMeta,
} from '../../features/knowledge/knowledgeFileParser';

const LANGUAGE_CHOICES: Array<{ code: SupportedLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'kn', label: 'Kannada' },
  { code: 'te', label: 'Telugu' },
  { code: 'bn', label: 'Bengali' },
  { code: 'mr', label: 'Marathi' },
];

function makeEmptyDoc(): KnowledgeDoc {
  return {
    id: '',
    title: '',
    place: 'India',
    topic: 'guide',
    language: 'en',
    content: '',
    sourceName: 'Taverse Editorial Guide',
    sourceUrl: '',
    reviewDate: new Date().toISOString().slice(0, 10),
    status: 'draft',
  };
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
    // Non-blocking: cache also expires automatically within 2 minutes
  }
}

export function AdminKnowledgeView() {
  const { user, isVerified, isAdmin, authReady } = useAuth();
  const allowed = Boolean(authReady && user && isVerified && isAdmin);

  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [editing, setEditing] = useState<{ doc: KnowledgeDoc; isNew: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Live retrieval tester
  const [testQuery, setTestQuery] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResults, setTestResults] = useState<KnowledgeCitation[] | null>(null);

  // Knowledge file upload (.md / .txt) preview & draft save state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [uploadDraft, setUploadDraft] = useState<KnowledgeFileImportDraft | null>(null);
  const [activeUploadPartIdx, setActiveUploadPartIdx] = useState(0);
  const [uploadSavingProgress, setUploadSavingProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [uploadModalError, setUploadModalError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const existingIdSet = useMemo(() => new Set(docs.map((d) => d.id)), [docs]);

  const refreshList = async () => {
    if (!allowed) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const list = await listAllKnowledgeDocsAdmin();
      setDocs(list);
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

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
          Only verified Taverse AI administrators can manage the knowledge base. Draft and archived items are also blocked server-side by Firestore security rules.
        </p>
      </div>
    );
  }

  const handleSeed = async () => {
    setSeeding(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const added = await seedStarterKnowledgeDocsAdmin();
      await pingKnowledgeCacheRefresh();
      await refreshList();
      setStatusMessage(
        added > 0
          ? `Added ${added} starter knowledge guide${added === 1 ? '' : 's'} (approved & ready for citations).`
          : 'All starter knowledge guides are already in Firestore.',
      );
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const raw = editing.doc;
    const safeId = editing.isNew ? slugifyDestination(raw.id || raw.title) : raw.id;

    if (!safeId) {
      setErrorMessage('Please enter a valid title or slug ID (lowercase letters, numbers, hyphens).');
      return;
    }
    if (!raw.title.trim() || !raw.content.trim()) {
      setErrorMessage('Title and markdown content are required.');
      return;
    }
    if (raw.sourceUrl.trim() && !raw.sourceUrl.trim().startsWith('https://')) {
      setErrorMessage('Optional source URL must begin with https:// (or leave blank).');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveKnowledgeDocAdmin({ ...raw, id: safeId }, editing.isNew);
      await pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord(
        'knowledge',
        safeId,
        raw.status === 'approved' ? 'upsert' : 'delete',
      );
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? raw.status === 'approved'
            ? ' Search index updated.'
            : ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setEditing(null);
      await refreshList();
      setStatusMessage(
        `Saved "${raw.title.trim()}" (${raw.status}). ${
          raw.status === 'approved'
            ? 'It is now live for AI citations.'
            : 'It is blocked from public AI answers.'
        }${syncNote}`,
      );
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (item: KnowledgeDoc, nextStatus: KnowledgeStatus) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveKnowledgeDocAdmin({ ...item, status: nextStatus }, false);
      await pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord(
        'knowledge',
        item.id,
        nextStatus === 'approved' ? 'upsert' : 'delete',
      );
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? nextStatus === 'approved'
            ? ' Search index updated.'
            : ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      await refreshList();
      setStatusMessage(`Marked "${item.title}" as ${nextStatus}.${syncNote}`);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    }
  };

  const handleDelete = async (docId: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteKnowledgeDocAdmin(docId);
      await pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord('knowledge', docId, 'delete');
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setConfirmDeleteId(null);
      await refreshList();
      setStatusMessage(`Knowledge guide deleted.${syncNote}`);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    }
  };

  const handleTestRetrieval = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = testQuery.trim();
    if (!q) return;
    setTesting(true);
    setErrorMessage(null);
    try {
      await pingKnowledgeCacheRefresh();
      const resp = await fetch(`/api/knowledge/search?q=${encodeURIComponent(q)}`);
      const payload = (await resp.json().catch(() => ({}))) as {
        citations?: KnowledgeCitation[];
        error?: string;
      };
      if (!resp.ok) throw new Error(payload.error || 'Retrieval test failed.');
      setTestResults(payload.citations || []);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not run retrieval test.');
    } finally {
      setTesting(false);
    }
  };

  const processUploadedFile = async (file: File) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setUploadModalError(null);

    const metaError = validateKnowledgeFileMeta({ name: file.name, size: file.size });
    if (metaError) {
      if (uploadDraft) {
        setUploadModalError(metaError);
      } else {
        setErrorMessage(metaError);
      }
      return;
    }

    setReadingFile(true);
    try {
      const rawText = await file.text();
      const parsed = parseKnowledgeFileContent({
        fileName: file.name,
        fileSizeBytes: file.size,
        rawText,
        existingIds: existingIdSet,
      });

      if (parsed.error || !parsed.draft) {
        const msg = parsed.error || 'Could not parse knowledge file.';
        if (uploadDraft) {
          setUploadModalError(msg);
        } else {
          setErrorMessage(msg);
        }
        return;
      }

      setUploadDraft(parsed.draft);
      setActiveUploadPartIdx(0);
      setUploadModalError(null);
    } catch {
      const msg = 'Unable to read that file in your browser. Please verify it is a readable UTF-8 .md or .txt file.';
      if (uploadDraft) {
        setUploadModalError(msg);
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setReadingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUploadFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processUploadedFile(file);
    }
  };

  const handleUploadMetadataChange = (
    updater: (prev: KnowledgeFileImportDraft) => KnowledgeFileImportDraft,
  ) => {
    setUploadDraft((prev) => {
      if (!prev) return null;
      const updated = updater(prev);
      return refreshImportDraftParts(updated, existingIdSet);
    });
  };

  const handleSaveUploadedDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadDraft || uploadSavingProgress) return;
    setUploadModalError(null);

    if (!uploadDraft.baseTitle.trim()) {
      setUploadModalError('Please enter a title before saving.');
      return;
    }
    const cleanBaseSlug = slugifyDestination(uploadDraft.baseSlug);
    if (!cleanBaseSlug || !isValidSlug(cleanBaseSlug)) {
      setUploadModalError('Base document ID must use lowercase letters, numbers, and hyphens.');
      return;
    }
    if (!uploadDraft.sourceName.trim()) {
      setUploadModalError('Source Name is required.');
      return;
    }
    if (uploadDraft.sourceUrl.trim() && !uploadDraft.sourceUrl.trim().startsWith('https://')) {
      setUploadModalError('Optional Source URL must begin with https:// (or leave blank).');
      return;
    }

    for (let i = 0; i < uploadDraft.parts.length; i += 1) {
      const part = uploadDraft.parts[i];
      if (!part.title.trim()) {
        setActiveUploadPartIdx(i);
        setUploadModalError(`Part ${part.partNumber} needs a title.`);
        return;
      }
      if (!part.content.trim()) {
        setActiveUploadPartIdx(i);
        setUploadModalError(`Part ${part.partNumber} content cannot be empty.`);
        return;
      }
      if (part.content.trim().length > MAX_KNOWLEDGE_DOC_CHARS) {
        setActiveUploadPartIdx(i);
        setUploadModalError(
          `Part ${part.partNumber} has ${part.content.trim().length.toLocaleString()} characters (maximum ${MAX_KNOWLEDGE_DOC_CHARS.toLocaleString()}). Please shorten or split it.`,
        );
        return;
      }
      if (!isValidSlug(part.id)) {
        setActiveUploadPartIdx(i);
        setUploadModalError(`Part ${part.partNumber} has an invalid slug ID.`);
        return;
      }
      if (existingIdSet.has(part.id)) {
        setActiveUploadPartIdx(i);
        setUploadModalError(
          `Document ID "${part.id}" already exists in Stored Guides. Change the Base Document ID (slug) to avoid overwriting it.`,
        );
        return;
      }
    }

    const total = uploadDraft.parts.length;
    let savedCount = 0;

    for (let i = 0; i < total; i += 1) {
      const part = uploadDraft.parts[i];
      setUploadSavingProgress({ current: i + 1, total });
      try {
        await saveKnowledgeDocAdmin(
          {
            id: part.id,
            title: part.title.trim(),
            place: uploadDraft.place.trim(),
            topic: uploadDraft.topic,
            language: uploadDraft.language,
            content: part.content.trim(),
            sourceName: uploadDraft.sourceName.trim(),
            sourceUrl: uploadDraft.sourceUrl.trim(),
            reviewDate: uploadDraft.reviewDate,
            status: 'draft',
          },
          true,
        );
        savedCount += 1;
      } catch (err) {
        const errText = getFriendlyFirestoreMessage(err);
        setUploadSavingProgress(null);
        await refreshList();
        const remainingParts = uploadDraft.parts.slice(i);
        setUploadDraft({
          ...uploadDraft,
          parts: remainingParts,
        });
        setActiveUploadPartIdx(0);
        setUploadModalError(
          savedCount > 0
            ? `Saved ${savedCount} of ${total} draft part${total === 1 ? '' : 's'}, then failed on part ${part.partNumber}: ${errText}`
            : `Could not save draft: ${errText}`,
        );
        return;
      }
    }

    setUploadSavingProgress(null);
    const uploadedName = uploadDraft.fileName;
    const savedBaseTitle = uploadDraft.baseTitle.trim();
    setUploadDraft(null);
    await refreshList();
    setStatusMessage(
      total === 1
        ? `Uploaded "${uploadedName}" as Draft ("${savedBaseTitle}"). Review it below and change status to Approved when ready for chat answers.`
        : `Uploaded "${uploadedName}" as ${total} Draft parts ("${savedBaseTitle}"). Review them below and mark each part Approved when ready for chat answers.`,
    );
  };

  const approvedCount = docs.filter((d) => d.status === 'approved').length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65]">
            <ShieldCheck className="w-4 h-4" />
            <span>Admin · Knowledge Base (No-Blaze RAG)</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Curated Knowledge & Citations</h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 max-w-2xl">
            Manage markdown travel guides stored directly in Firestore (free tier, no PDF Storage required). Only <strong>Approved</strong> documents can be read by the server retriever and cited in AI answers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            onChange={handleUploadFileChange}
            className="hidden"
            aria-label="Upload Markdown or text knowledge file"
          />
          <button
            type="button"
            disabled={readingFile}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/30 text-xs font-semibold hover:border-[#C5A46D] disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5 text-[#C5A46D]" />
            <span>{readingFile ? 'Reading File...' : 'Upload File (.md / .txt)'}</span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeed()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D] disabled:opacity-60"
          >
            <Database className="w-3.5 h-3.5 text-[#C5A46D]" />
            <span>{seeding ? 'Seeding...' : 'Seed Starter Guides'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing({ doc: makeEmptyDoc(), isNew: true });
              setErrorMessage(null);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Guide</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-700/25 text-xs text-emerald-900 dark:text-emerald-200">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-700/25 text-xs text-red-900 dark:text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Retrieval Tester */}
      <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65]">
            Test Live AI Retrieval ({approvedCount} Approved · {docs.length - approvedCount} Blocked)
          </div>
        </div>
        <form onSubmit={(e) => void handleTestRetrieval(e)} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Try: best winter season in Rajasthan or train tips..."
            className="flex-1 px-3.5 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs focus:outline-none focus:border-[#C5A46D]"
          />
          <button
            type="submit"
            disabled={testing || !testQuery.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#292722] dark:bg-[#D6AD65] text-[#F6F0E5] dark:text-[#080807] text-xs font-semibold disabled:opacity-60"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{testing ? 'Searching...' : 'Check Citations'}</span>
          </button>
        </form>
        {testResults && (
          <div className="pt-2 space-y-2">
            {testResults.length === 0 ? (
              <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                No approved guide snippets matched strongly enough for that query.
              </p>
            ) : (
              testResults.map((c) => (
                <div
                  key={`${c.docId}-${c.index}`}
                  className="p-3 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 text-xs space-y-1"
                >
                  <div className="font-semibold">
                    [{c.index}] {c.title} — {c.heading}
                  </div>
                  <p className="text-[#292722]/75 dark:text-[#F6F0E5]/75">{c.snippet}</p>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Documents List */}
      <section className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 overflow-hidden">
        <div className="px-6 py-4 border-b border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 flex items-center justify-between">
          <div className="flex items-center gap-2 font-serif text-lg font-bold">
            <BookOpen className="w-4 h-4 text-[#C5A46D]" />
            <span>Stored Guides ({docs.length})</span>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
            Loading knowledge base...
          </div>
        ) : docs.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
              No knowledge guides saved yet. Click <strong>Seed Starter Guides</strong> or add your first markdown guide.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#D8C5A5]/50 dark:divide-[#2f2b24]">
            {docs.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-sm">{item.title}</h2>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded border ${
                        item.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-700/30 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : item.status === 'draft'
                          ? 'bg-amber-50 text-amber-900 border-amber-700/30 dark:bg-amber-950/40 dark:text-amber-200'
                          : 'bg-[#F6F0E5] text-[#292722]/70 border-[#D8C5A5] dark:bg-[#11100E]/86 dark:text-[#F6F0E5]/70'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    {item.place || 'General'} · {item.topic} · {item.language.toUpperCase()} · {item.content.length.toLocaleString()} chars · Reviewed {item.reviewDate}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Change status for ${item.title}`}
                    value={item.status}
                    onChange={(e) => void handleQuickStatus(item, e.target.value as KnowledgeStatus)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  >
                    {KNOWLEDGE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing({ doc: { ...item }, isNew: false });
                      setErrorMessage(null);
                    }}
                    className="p-2 rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-[#C5A46D]"
                    aria-label={`Edit ${item.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-[11px] font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-[#D8C5A5] text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="p-2 rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-red-500 hover:text-red-600"
                      aria-label={`Delete ${item.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-bold">
                {editing.isNew ? 'New Knowledge Guide' : 'Edit Knowledge Guide'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-[#161411]"
                aria-label="Close editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium">Title</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={editing.doc.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setEditing((prev) =>
                      prev
                        ? {
                            ...prev,
                            doc: {
                              ...prev.doc,
                              title: nextTitle,
                              id: prev.isNew ? slugifyDestination(nextTitle) : prev.doc.id,
                            },
                          }
                        : null,
                    );
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Document ID (slug)</span>
                <input
                  type="text"
                  required
                  disabled={!editing.isNew}
                  maxLength={120}
                  value={editing.doc.id}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, doc: { ...prev.doc, id: e.target.value } } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs disabled:opacity-60"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Place / Region</span>
                <input
                  type="text"
                  maxLength={120}
                  value={editing.doc.place}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, doc: { ...prev.doc, place: e.target.value } } : null,
                    )
                  }
                  placeholder="e.g. Rajasthan, India"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Topic</span>
                <select
                  value={editing.doc.topic}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev
                        ? { ...prev, doc: { ...prev.doc, topic: e.target.value as KnowledgeTopic } }
                        : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                >
                  {KNOWLEDGE_TOPIC_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Language</span>
                <select
                  value={editing.doc.language}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev
                        ? {
                            ...prev,
                            doc: { ...prev.doc, language: e.target.value as SupportedLanguage },
                          }
                        : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                >
                  {LANGUAGE_CHOICES.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Approval Status</span>
                <select
                  value={editing.doc.status}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev
                        ? {
                            ...prev,
                            doc: { ...prev.doc, status: e.target.value as KnowledgeStatus },
                          }
                        : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                >
                  {KNOWLEDGE_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label} — {opt.help}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Review Date</span>
                <input
                  type="date"
                  required
                  value={editing.doc.reviewDate}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, doc: { ...prev.doc, reviewDate: e.target.value } } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Source Name</span>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={editing.doc.sourceName}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, doc: { ...prev.doc, sourceName: e.target.value } } : null,
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Official Source URL (optional, https://)</span>
                <input
                  type="url"
                  maxLength={500}
                  value={editing.doc.sourceUrl}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, doc: { ...prev.doc, sourceUrl: e.target.value } } : null,
                    )
                  }
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium">
                Content (Markdown supported — use ## headings for cleaner chunks & citations)
              </span>
              <textarea
                rows={10}
                required
                maxLength={15000}
                value={editing.doc.content}
                onChange={(e) =>
                  setEditing((prev) =>
                    prev ? { ...prev, doc: { ...prev.doc, content: e.target.value } } : null,
                  )
                }
                placeholder={'## Key Planning Advice\nShare verified guidance here...'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-mono leading-relaxed"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Guide'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upload File Preview & Edit Modal (Saves as Draft) */}
      {uploadDraft && (() => {
        const activePart =
          uploadDraft.parts[activeUploadPartIdx] || uploadDraft.parts[0];
        const anyConflict = uploadDraft.parts.some((p) => p.hasConflict);
        const anyOversized = uploadDraft.parts.some(
          (p) => p.content.trim().length === 0 || p.content.trim().length > MAX_KNOWLEDGE_DOC_CHARS,
        );
        const isSavingUpload = Boolean(uploadSavingProgress);

        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleSaveUploadedDraft(e)}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile && !isSavingUpload) {
                  void processUploadedFile(droppedFile);
                }
              }}
              className={`bg-white dark:bg-[#161411] rounded-3xl border max-w-3xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-8 space-y-5 shadow-2xl transition-colors ${
                isDraggingFile
                  ? 'border-[#C5A46D] ring-2 ring-[#C5A46D]/40'
                  : 'border-[#D8C5A5] dark:border-[#D6AD65]/20'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65]">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Preview & Edit Uploaded Knowledge</span>
                  </div>
                  <h2 className="font-serif text-xl sm:text-2xl font-bold">
                    Save Knowledge File as Draft
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={isSavingUpload}
                  onClick={() => {
                    setUploadDraft(null);
                    setUploadModalError(null);
                  }}
                  className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-[#11100E] disabled:opacity-50"
                  aria-label="Close upload preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* File Summary Bar */}
              <div className="p-3.5 rounded-2xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/90 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold truncate">{uploadDraft.fileName}</div>
                  <div className="text-[#292722]/70 dark:text-[#F6F0E5]/70">
                    {(uploadDraft.fileSizeBytes / 1024).toFixed(1)} KB ·{' '}
                    {uploadDraft.totalChars.toLocaleString()} chars ·{' '}
                    <span className="font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                      {uploadDraft.parts.length}{' '}
                      {uploadDraft.parts.length === 1 ? 'draft guide' : 'numbered parts'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-700/25 text-amber-900 dark:text-amber-200 text-[11px] font-semibold">
                    Status: Draft
                  </span>
                  <button
                    type="button"
                    disabled={isSavingUpload || readingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/25 hover:border-[#C5A46D] text-[11px] font-semibold disabled:opacity-50"
                  >
                    Choose Another File
                  </button>
                </div>
              </div>

              {uploadDraft.parts.length > 1 && (
                <div className="p-3 rounded-xl bg-[#F6F0E5]/50 dark:bg-[#11100E]/70 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/15 text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80">
                  This file exceeded {MAX_KNOWLEDGE_DOC_CHARS.toLocaleString()} characters, so it was split cleanly along heading and paragraph boundaries into{' '}
                  <strong>{uploadDraft.parts.length} parts</strong>.
                </div>
              )}

              {anyConflict && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-700/30 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    One or more generated Document IDs already exist in your Stored Guides. Update the{' '}
                    <strong>Base Document ID (slug)</strong> below so existing entries are not overwritten.
                  </span>
                </div>
              )}

              {uploadModalError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-700/30 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadModalError}</span>
                </div>
              )}

              {/* Shared Metadata Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium">Guide Title</span>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    disabled={isSavingUpload}
                    value={uploadDraft.baseTitle}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      handleUploadMetadataChange((prev) => ({
                        ...prev,
                        baseTitle: nextTitle,
                        baseSlug: prev.slugManuallyEdited
                          ? prev.baseSlug
                          : slugifyDestination(nextTitle) || 'uploaded-guide',
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Base Document ID (slug)</span>
                  <input
                    type="text"
                    required
                    maxLength={105}
                    disabled={isSavingUpload}
                    value={uploadDraft.baseSlug}
                    onChange={(e) => {
                      const nextSlug = e.target.value;
                      handleUploadMetadataChange((prev) => ({
                        ...prev,
                        baseSlug: nextSlug,
                        slugManuallyEdited: true,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-mono"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Place / Region</span>
                  <input
                    type="text"
                    maxLength={120}
                    disabled={isSavingUpload}
                    value={uploadDraft.place}
                    onChange={(e) =>
                      setUploadDraft((prev) =>
                        prev ? { ...prev, place: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. Karnataka, India"
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Topic</span>
                  <select
                    disabled={isSavingUpload}
                    value={uploadDraft.topic}
                    onChange={(e) =>
                      setUploadDraft((prev) =>
                        prev ? { ...prev, topic: e.target.value as KnowledgeTopic } : null,
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  >
                    {KNOWLEDGE_TOPIC_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Language</span>
                  <select
                    disabled={isSavingUpload}
                    value={uploadDraft.language}
                    onChange={(e) =>
                      setUploadDraft((prev) =>
                        prev
                          ? { ...prev, language: e.target.value as SupportedLanguage }
                          : null,
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  >
                    {LANGUAGE_CHOICES.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Review Date</span>
                  <input
                    type="date"
                    required
                    disabled={isSavingUpload}
                    value={uploadDraft.reviewDate}
                    onChange={(e) =>
                      setUploadDraft((prev) =>
                        prev ? { ...prev, reviewDate: e.target.value } : null,
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium">Source Name</span>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    disabled={isSavingUpload}
                    value={uploadDraft.sourceName}
                    onChange={(e) =>
                      setUploadDraft((prev) =>
                        prev ? { ...prev, sourceName: e.target.value } : null,
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  />
                </label>

                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-xs font-medium">Official Source URL (optional, https://)</span>
                  <input
                    type="url"
                    maxLength={500}
                    disabled={isSavingUpload}
                    value={uploadDraft.sourceUrl}
                    onChange={(e) =>
                      setUploadDraft((prev) =>
                        prev ? { ...prev, sourceUrl: e.target.value } : null,
                      )
                    }
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                  />
                </label>
              </div>

              {/* Part Switcher & Editor */}
              {activePart && (
                <div className="space-y-3 pt-1">
                  {uploadDraft.parts.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {uploadDraft.parts.map((part, idx) => {
                        const isActive = idx === activeUploadPartIdx;
                        const over = part.content.trim().length > MAX_KNOWLEDGE_DOC_CHARS;
                        const empty = part.content.trim().length === 0;
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => setActiveUploadPartIdx(idx)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                              isActive
                                ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D]'
                                : part.hasConflict || over || empty
                                ? 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border-red-500/40'
                                : 'bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/16'
                            }`}
                          >
                            Part {part.partNumber} ({part.content.trim().length.toLocaleString()})
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="p-4 rounded-2xl bg-[#F6F0E5]/45 dark:bg-[#11100E]/75 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-mono text-[11px] text-[#292722]/75 dark:text-[#F6F0E5]/75">
                        ID: <strong>{activePart.id}</strong>
                        {activePart.hasConflict && (
                          <span className="ml-2 text-red-600 dark:text-red-400 font-sans font-semibold">
                            (Already exists)
                          </span>
                        )}
                      </div>
                      <div
                        className={`font-semibold ${
                          activePart.content.trim().length > MAX_KNOWLEDGE_DOC_CHARS ||
                          activePart.content.trim().length === 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[#8A6D3B] dark:text-[#D6AD65]'
                        }`}
                      >
                        {activePart.content.trim().length.toLocaleString()} /{' '}
                        {MAX_KNOWLEDGE_DOC_CHARS.toLocaleString()} chars
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium">
                        {uploadDraft.parts.length > 1
                          ? `Part ${activePart.partNumber} Title`
                          : 'Saved Guide Title'}
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        disabled={isSavingUpload}
                        value={activePart.title}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setUploadDraft((prev) => {
                            if (!prev) return null;
                            const nextParts = prev.parts.map((p, idx) =>
                              idx === activeUploadPartIdx ? { ...p, title: nextVal } : p,
                            );
                            return { ...prev, parts: nextParts };
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium">Content Preview (Editable)</span>
                      <textarea
                        rows={9}
                        required
                        disabled={isSavingUpload}
                        value={activePart.content}
                        onChange={(e) => {
                          const nextContent = e.target.value;
                          setUploadDraft((prev) => {
                            if (!prev) return null;
                            const nextParts = prev.parts.map((p, idx) =>
                              idx === activeUploadPartIdx ? { ...p, content: nextContent } : p,
                            );
                            return { ...prev, parts: nextParts };
                          });
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-mono leading-relaxed"
                      />
                    </label>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/12">
                <div className="flex items-center gap-1.5 text-[11px] text-[#292722]/70 dark:text-[#F6F0E5]/70">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C5A46D] shrink-0" />
                  <span>
                    Saved guides stay hidden from chat & Pinecone until marked <strong>Approved</strong>.
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isSavingUpload}
                    onClick={() => {
                      setUploadDraft(null);
                      setUploadModalError(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingUpload || anyConflict || anyOversized}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {uploadSavingProgress
                        ? `Saving part ${uploadSavingProgress.current} of ${uploadSavingProgress.total}...`
                        : uploadDraft.parts.length === 1
                        ? 'Save as Draft'
                        : `Save ${uploadDraft.parts.length} Parts as Draft`}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}
