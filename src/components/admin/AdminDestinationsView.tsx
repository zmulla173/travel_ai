import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Image as ImageIcon,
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
import {
  BUDGET_LEVEL_OPTIONS,
  BudgetLevel,
  DESTINATION_CATEGORY_OPTIONS,
  Destination,
  DestinationCategory,
  DestinationStatus,
  MONTHS_SHORT,
} from '../../types/destination';
import {
  deleteDestinationAdmin,
  listAllDestinationsAdmin,
  saveDestinationAdmin,
} from '../../features/discovery/destinationRepository';
import { auth, getFriendlyFirestoreMessage } from '../../lib/firebase';
import { isValidSlug, sanitizeSafeImageUrl, slugifyDestination } from '../../lib/validation';
import { syncPineconeRecord, triggerPineconeResync } from '../../features/admin/pineconeSync';
import { PhotoPickerModal, SelectedPhotoPayload } from './PhotoPickerModal';
import { PhotoCredit } from '../discovery/PhotoCredit';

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

function makeEmptyDestination(): Destination {
  return {
    slug: '',
    name: '',
    country: '',
    stateOrRegion: '',
    district: '',
    category: '',
    interestTags: [],
    tagline: '',
    overview: '',
    imageUrl: '',
    imageFiles: [],
    imageCredits: '',
    imageAuthor: '',
    imageLicense: '',
    imageLicenseUrl: '',
    imageSourcePage: '',
    imageProvider: '',
    categories: [],
    bestTime: '',
    bestMonths: [],
    daysNeeded: '',
    budgetLevel: '',
    estimatedDailyCostInr: 0,
    idealDays: 0,
    highlights: [],
    attractions: [],
    foodItems: [],
    foodNotes: '',
    cultureNotes: '',
    transportNotes: '',
    nearbyPlaces: [],
    stayNotes: '',
    costs: '',
    tips: [],
    faqs: [],
    source: '',
    reviewDate: '',
    status: 'draft',
    featured: false,
    editorsPick: false,
    published: false,
  };
}

function parseCsvLine(text: string): string[] {
  const result: string[] = [];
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
      result.push(cur.trim());
      cur = '';
    } else {
      cur += char;
    }
  }
  result.push(cur.trim());
  return result;
}

function splitSemicolon(raw: string): string[] {
  return raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

function mapBudgetLevel(raw: string): BudgetLevel | '' {
  const val = raw.trim().toLowerCase();
  if (val === 'budget' || val === 'midrange' || val === 'luxury') return val;
  if (val === 'mid-range' || val === 'mid') return 'midrange';
  return '';
}

function mapCategoryKeys(rawCategory: string): DestinationCategory[] {
  const c = rawCategory.trim().toLowerCase();
  const map: Record<string, DestinationCategory> = {
    heritage: 'heritage',
    hills: 'mountains',
    hill: 'mountains',
    mountains: 'mountains',
    beach: 'beaches',
    beaches: 'beaches',
    coast: 'beaches',
    coastal: 'beaches',
    pilgrimage: 'spiritual',
    spiritual: 'spiritual',
    nature: 'nature',
    wildlife: 'nature',
    adventure: 'nature',
    food: 'food',
    wellness: 'wellness',
  };
  return map[c] ? [map[c]] : [];
}

function getEffectiveStatus(dest: Destination): DestinationStatus {
  if (dest.status === 'draft' || dest.status === 'approved' || dest.status === 'archived') {
    return dest.status;
  }
  return dest.published ? 'approved' : 'draft';
}

interface ParsedCsvEntry {
  rowNumber: number;
  dest: Destination;
  existsInDb: boolean;
  warnings: string[];
}

export function AdminDestinationsView() {
  const { user, isVerified, isAdmin, authReady } = useAuth();
  const allowed = Boolean(authReady && user && isVerified && isAdmin);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | DestinationStatus>('all');
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<{ dest: Destination; isNew: boolean } | null>(null);
  const [interestTagsText, setInterestTagsText] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [foodItemsText, setFoodItemsText] = useState('');
  const [nearbyPlacesText, setNearbyPlacesText] = useState('');
  const [tipsText, setTipsText] = useState('');
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [photoPickerOpen, setPhotoPickerOpen] = useState(false);

  const [importPreviewOpen, setImportPreviewOpen] = useState(false);
  const [importSourceLabel, setImportSourceLabel] = useState('destinations_597ca0e9.csv');
  const [importMode, setImportMode] = useState<'draft' | 'approve'>('draft');
  const [promoteExistingDrafts, setPromoteExistingDrafts] = useState(true);
  const [parsedEntries, setParsedEntries] = useState<ParsedCsvEntry[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [importing, setImporting] = useState(false);

  const refreshList = async () => {
    if (!allowed) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const list = await listAllDestinationsAdmin();
      setDestinations(list);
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
    for (const d of destinations) {
      const s = getEffectiveStatus(d);
      if (s === 'approved') approved += 1;
      else if (s === 'archived') archived += 1;
      else draft += 1;
    }
    return { total: destinations.length, draft, approved, archived };
  }, [destinations]);

  const filteredDestinations = useMemo(() => {
    if (statusFilter === 'all') return destinations;
    return destinations.filter((d) => getEffectiveStatus(d) === statusFilter);
  }, [destinations, statusFilter]);

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
          Only verified Taverse AI administrators can open destination management. All writes are also enforced server-side by Firestore security rules.
        </p>
      </div>
    );
  }

  const openEditor = (dest: Destination, isNew: boolean) => {
    const status = getEffectiveStatus(dest);
    setEditing({
      dest: { ...dest, status, published: status === 'approved' },
      isNew,
    });
    setInterestTagsText((dest.interestTags || []).join('; '));
    setHighlightsText((dest.highlights || []).join('\n'));
    setFoodItemsText((dest.foodItems || []).join('; '));
    setNearbyPlacesText((dest.nearbyPlaces || []).join('; '));
    setTipsText((dest.tips || []).join('\n'));
    setErrorMessage(null);
  };

  const parseDestinationsCsvText = (rawText: string, sourceLabel: string) => {
    const text = rawText.replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV file is empty or missing data rows.');
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
    const idx = (key: string) => headers.indexOf(key);
    const col = (cols: string[], key: string): string => {
      const i = idx(key);
      return i >= 0 && i < cols.length ? cols[i].trim() : '';
    };

    const nameIdx = idx('name');
    if (nameIdx < 0) {
      throw new Error('CSV is missing the required "name" column.');
    }

    const existingSlugs = new Set(destinations.map((d) => d.slug));
    const seenInFile = new Set<string>();
    const entries: ParsedCsvEntry[] = [];
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const rowNumber = i + 1;
      const cols = parseCsvLine(lines[i]);
      const name = col(cols, 'name');
      if (!name) {
        errors.push(`Row ${rowNumber}: missing place name (skipped).`);
        continue;
      }

      const rawId = col(cols, 'id');
      const slug = rawId ? slugifyDestination(rawId) : slugifyDestination(name);
      if (!isValidSlug(slug)) {
        errors.push(`Row ${rowNumber} ("${name}"): invalid ID "${rawId || name}" (skipped).`);
        continue;
      }
      if (seenInFile.has(slug)) {
        errors.push(`Row ${rowNumber} ("${name}"): duplicate ID "${slug}" inside CSV (skipped).`);
        continue;
      }
      seenInFile.add(slug);

      const state = col(cols, 'state');
      const district = col(cols, 'district');
      const category = col(cols, 'category');
      const interestTags = splitSemicolon(col(cols, 'interest_tags'));
      const overview = col(cols, 'overview');
      const bestTime = col(cols, 'best_time');
      const daysNeeded = col(cols, 'days_needed');
      const budgetRaw = col(cols, 'budget_level');
      const budgetLevel = mapBudgetLevel(budgetRaw);
      const attractionsList = splitSemicolon(col(cols, 'attractions'));
      const foodList = splitSemicolon(col(cols, 'food'));
      const howToReach = col(cols, 'how_to_reach');
      const nearbyList = splitSemicolon(col(cols, 'nearby_places'));
      const costs = col(cols, 'costs');
      const tipsRaw = col(cols, 'tips');
      const imageFiles = splitSemicolon(col(cols, 'image_files'));
      const imageCredits = col(cols, 'image_credits');
      const source = col(cols, 'source');
      const dateChecked = col(cols, 'date_checked');

      const warnings: string[] = [];
      if (budgetRaw && !budgetLevel) {
        warnings.push(`Unrecognized budget_level "${budgetRaw}" left blank.`);
      }
      if (!overview) warnings.push('Overview is blank.');
      if (!source) warnings.push('Source is blank.');

      const firstDayNum = daysNeeded ? Number.parseInt(daysNeeded.match(/\d+/)?.[0] || '0', 10) : 0;

      entries.push({
        rowNumber,
        existsInDb: existingSlugs.has(slug),
        warnings,
        dest: {
          slug,
          name,
          country: state ? 'India' : '',
          stateOrRegion: state,
          district,
          category,
          interestTags,
          tagline: '',
          overview,
          imageUrl: '',
          imageFiles,
          imageCredits,
          categories: mapCategoryKeys(category),
          bestTime,
          bestMonths: [],
          daysNeeded,
          budgetLevel,
          estimatedDailyCostInr: 0,
          idealDays: Number.isFinite(firstDayNum) ? Math.min(30, Math.max(0, firstDayNum)) : 0,
          highlights: attractionsList,
          attractions: attractionsList.map((a) => ({
            name: a,
            description: '',
            durationLabel: '',
            costLabel: '',
          })),
          foodItems: foodList,
          foodNotes: foodList.join('; '),
          cultureNotes: '',
          transportNotes: howToReach,
          nearbyPlaces: nearbyList,
          stayNotes: '',
          costs,
          tips: tipsRaw ? splitSemicolon(tipsRaw) : [],
          faqs: [],
          source,
          reviewDate: dateChecked,
          status: 'draft', // Always imported as draft
          featured: false,
          editorsPick: false,
          published: false,
        },
      });
    }

    setImportSourceLabel(sourceLabel);
    setParsedEntries(entries);
    setParseErrors(errors);
    setOverwriteExisting(false);
    setImportPreviewOpen(true);
  };

  const handleLoadBundledCsv = async (mode: 'draft' | 'approve' = 'draft') => {
    setErrorMessage(null);
    setStatusMessage(null);
    setImportMode(mode);
    setPromoteExistingDrafts(mode === 'approve');
    try {
      let resp = await fetch('/assets/aistudio/destinations_597ca0e9.csv');
      if (!resp.ok) {
        resp = await fetch('/public/assets/aistudio/destinations_597ca0e9.csv');
      }
      if (!resp.ok) {
        throw new Error('Could not load destinations_597ca0e9.csv from public assets.');
      }
      const text = await resp.text();
      parseDestinationsCsvText(text, 'destinations_597ca0e9.csv');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to parse CSV.');
    }
  };

  const handleUploadLocalCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setImportMode('draft');
    setPromoteExistingDrafts(false);
    try {
      const text = await file.text();
      parseDestinationsCsvText(text, file.name);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to parse uploaded CSV.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    setImporting(true);
    setErrorMessage(null);
    const approveNow = importMode === 'approve';
    try {
      let createdCount = 0;
      let promotedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      const existingBySlug = new Map(destinations.map((d) => [d.slug, d]));

      for (const entry of parsedEntries) {
        const existing = existingBySlug.get(entry.dest.slug);
        if (existing) {
          const existingStatus = getEffectiveStatus(existing);
          if (overwriteExisting) {
            const payload: Destination = approveNow
              ? { ...entry.dest, status: 'approved', published: true }
              : entry.dest;
            await saveDestinationAdmin(payload, false);
            updatedCount += 1;
          } else if (approveNow && promoteExistingDrafts && existingStatus === 'draft') {
            await saveDestinationAdmin(
              { ...existing, status: 'approved', published: true },
              false,
            );
            promotedCount += 1;
          } else {
            skippedCount += 1;
          }
        } else {
          const payload: Destination = approveNow
            ? { ...entry.dest, status: 'approved', published: true }
            : entry.dest;
          await saveDestinationAdmin(payload, true);
          createdCount += 1;
        }
      }

      await refreshList();
      void pingKnowledgeCacheRefresh();
      let syncNote = '';
      if (approveNow && (createdCount > 0 || promotedCount > 0 || updatedCount > 0)) {
        const syncRes = await triggerPineconeResync().catch(() => null);
        if (syncRes?.configured) {
          syncNote = ` Search index synced (${syncRes.upserted}/${syncRes.totalApproved}).`;
        }
      }
      setImportPreviewOpen(false);
      setStatusMessage(
        (approveNow
          ? `Import & approve complete: ${createdCount} added & approved`
          : `Import complete: ${createdCount} added as drafts`) +
          (promotedCount > 0 ? `, ${promotedCount} existing draft(s) approved (edits preserved)` : '') +
          (updatedCount > 0 ? `, ${updatedCount} overwritten` : '') +
          (skippedCount > 0 ? `, ${skippedCount} existing skipped to protect your edits` : '') +
          '.' +
          syncNote +
          (approveNow ? ' Use "Find photo" on each row to attach credited Wikimedia Commons photos.' : ''),
      );
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const handleQuickStatus = async (dest: Destination, nextStatus: DestinationStatus) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const updated: Destination = {
        ...dest,
        status: nextStatus,
        published: nextStatus === 'approved',
      };
      await saveDestinationAdmin(updated, false);
      setDestinations((prev) => prev.map((d) => (d.slug === dest.slug ? updated : d)));
      void pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord(
        'destination',
        dest.slug,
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
          ? `Approved "${dest.name}". It is now visible in Explore and eligible for search.`
          : nextStatus === 'archived'
            ? `Archived "${dest.name}".`
            : `Moved "${dest.name}" back to draft.`) + syncNote,
      );
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const slug = editing.isNew
        ? slugifyDestination(editing.dest.slug || editing.dest.name)
        : editing.dest.slug;
      const status = getEffectiveStatus(editing.dest);
      const attractionsList = highlightsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 12);
      const foodList = foodItemsText
        .split(';')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 20);
      const payload: Destination = {
        ...editing.dest,
        slug,
        interestTags: interestTagsText
          .split(';')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 20),
        highlights: attractionsList,
        attractions: attractionsList.map((a) => ({
          name: a,
          description: '',
          durationLabel: '',
          costLabel: '',
        })),
        foodItems: foodList,
        foodNotes: foodList.join('; '),
        nearbyPlaces: nearbyPlacesText
          .split(';')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 20),
        tips: tipsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 12),
        status,
        published: status === 'approved',
      };
      await saveDestinationAdmin(payload, editing.isNew);
      await refreshList();
      void pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord(
        'destination',
        slug,
        status === 'approved' ? 'upsert' : 'delete',
      );
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? status === 'approved'
            ? ' Search index updated.'
            : ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setEditing(null);
      setStatusMessage(
        (editing.isNew ? `Created "${payload.name}".` : `Updated "${payload.name}".`) + syncNote,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : getFriendlyFirestoreMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (slug: string) => {
    setErrorMessage(null);
    try {
      await deleteDestinationAdmin(slug);
      setDestinations((prev) => prev.filter((d) => d.slug !== slug));
      void pingKnowledgeCacheRefresh();
      const syncRes = await syncPineconeRecord('destination', slug, 'delete');
      const syncNote = syncRes.configured
        ? syncRes.synced
          ? ' Removed from search index.'
          : ` Search sync warning: ${syncRes.message || 'failed'}.`
        : '';
      setConfirmDeleteSlug(null);
      setStatusMessage(`Destination deleted.${syncNote}`);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    }
  };

  const toggleCategory = (cat: DestinationCategory) => {
    if (!editing) return;
    const exists = editing.dest.categories.includes(cat);
    setEditing({
      ...editing,
      dest: {
        ...editing.dest,
        categories: exists
          ? editing.dest.categories.filter((c) => c !== cat)
          : [...editing.dest.categories, cat],
      },
    });
  };

  const toggleMonth = (month: string) => {
    if (!editing) return;
    const exists = editing.dest.bestMonths.includes(month);
    setEditing({
      ...editing,
      dest: {
        ...editing.dest,
        bestMonths: exists
          ? editing.dest.bestMonths.filter((m) => m !== month)
          : [...editing.dest.bestMonths, month],
      },
    });
  };

  const existingBySlugMap = useMemo(
    () => new Map(destinations.map((d) => [d.slug, d])),
    [destinations],
  );
  const existingInPreviewCount = parsedEntries.filter((e) => e.existsInDb).length;
  const existingDraftPreviewCount = parsedEntries.filter((e) => {
    const ex = existingBySlugMap.get(e.dest.slug);
    return ex && getEffectiveStatus(ex) === 'draft';
  }).length;
  const newInPreviewCount = parsedEntries.length - existingInPreviewCount;
  const previewActionTotal =
    importMode === 'approve'
      ? overwriteExisting
        ? parsedEntries.length
        : newInPreviewCount + (promoteExistingDrafts ? existingDraftPreviewCount : 0)
      : overwriteExisting
        ? parsedEntries.length
        : newInPreviewCount;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65] mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Only</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Manage Destinations</h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 mt-1">
            Import Karnataka places as drafts, review blanks honestly, and approve entries before they appear in Explore or search.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleUploadLocalCsv(e)}
          />
          <button
            type="button"
            onClick={() => void handleLoadBundledCsv('approve')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Import &amp; Approve 20 CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLoadBundledCsv('draft')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D]"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Import destinations.csv (drafts)</span>
          </button>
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
            onClick={() => openEditor(makeEmptyDestination(), true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
          >
            <Plus className="w-4 h-4" />
            <span>New Destination</span>
          </button>
        </div>
      </div>

      {/* Status Filter Strip */}
      <div className="inline-flex flex-wrap rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 bg-white dark:bg-[#161411] p-1 gap-1">
        {(
          [
            { id: 'all', label: `All (${counts.total})` },
            { id: 'draft', label: `Draft (${counts.draft})` },
            { id: 'approved', label: `Approved (${counts.approved})` },
            { id: 'archived', label: `Archived (${counts.archived})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              statusFilter === tab.id
                ? 'bg-[#C5A46D] text-[#171612]'
                : 'text-[#292722]/70 dark:text-[#F6F0E5]/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3"
        >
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
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-white dark:bg-[#161411] border border-[#C5A46D] text-xs flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
            Loading Firestore destinations...
          </div>
        ) : filteredDestinations.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <h2 className="font-serif text-2xl font-bold">
              {destinations.length === 0
                ? 'No destinations stored in Firestore yet'
                : 'No destinations match this status filter'}
            </h2>
            <p className="text-sm text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-md mx-auto">
              {destinations.length === 0
                ? 'Click "Import destinations.csv" above to preview and import your 20 Karnataka places as drafts, or add one manually.'
                : 'Switch status filter to view other records.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#D8C5A5]/50 dark:divide-[#2f2b24]">
            {filteredDestinations.map((dest) => {
              const status = getEffectiveStatus(dest);
              const thumbUrl = sanitizeSafeImageUrl(dest.imageUrl, '');
              return (
                <div key={dest.slug} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-16 h-12 rounded-xl overflow-hidden shrink-0 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 bg-[#EFE6D5] dark:bg-[#11100E]/86 flex items-center justify-center">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={dest.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#8A6D3B]/60 dark:text-[#C5A46D]/50" />
                      )}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-serif text-lg font-bold">{dest.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                            status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                              : status === 'archived'
                                ? 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                          }`}
                        >
                          {status}
                        </span>
                        {!thumbUrl && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#F6F0E5] dark:bg-[#11100E]/86 text-[#8A6D3B] dark:text-[#D6AD65] border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16">
                            No photo
                          </span>
                        )}
                        <span className="text-[#292722]/60 dark:text-[#F6F0E5]/60">
                          {[dest.district, dest.stateOrRegion].filter(Boolean).join(', ')}
                        </span>
                      </div>
                    <div className="text-[11px] text-[#292722]/70 dark:text-[#F6F0E5]/70">
                      ID: {dest.slug}
                      {dest.category ? ` · ${dest.category}` : ''}
                      {dest.bestTime ? ` · Best: ${dest.bestTime}` : ''}
                      {dest.daysNeeded ? ` · ${dest.daysNeeded} days` : ''}
                      {dest.reviewDate ? ` · Checked ${dest.reviewDate}` : ''}
                    </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {status !== 'approved' ? (
                      <button
                        type="button"
                        onClick={() => void handleQuickStatus(dest, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleQuickStatus(dest, 'draft')}
                        className="px-3 py-1.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-amber-500"
                      >
                        Unapprove
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditor(dest, false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-semibold hover:border-[#C5A46D]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {confirmDeleteSlug === dest.slug ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDelete(dest.slug)}
                          className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlug(null)}
                          className="px-2.5 py-1.5 rounded-xl border border-[#D8C5A5] text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlug(dest.slug)}
                        aria-label={`Delete ${dest.name}`}
                        className="p-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 hover:border-red-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-bold">
                {editing.isNew ? 'New Destination' : `Edit ${editing.dest.name}`}
              </h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Name *</label>
                <input
                  type="text"
                  required
                  value={editing.dest.name}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, name: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ID / Slug (kebab-case)</label>
                <input
                  type="text"
                  disabled={!editing.isNew}
                  placeholder="auto-generated-from-name"
                  value={editing.dest.slug}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, slug: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">State</label>
                <input
                  type="text"
                  value={editing.dest.stateOrRegion}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, stateOrRegion: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">District</label>
                <input
                  type="text"
                  value={editing.dest.district || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, district: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">CSV Category Label</label>
                <input
                  type="text"
                  placeholder="Heritage, Hills, Beach..."
                  value={editing.dest.category || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, category: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={getEffectiveStatus(editing.dest)}
                  onChange={(e) => {
                    const next = e.target.value as DestinationStatus;
                    setEditing({
                      ...editing,
                      dest: { ...editing.dest, status: next, published: next === 'approved' },
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="approved">Approved</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              {/* Destination Photo & Attribution */}
              <div className="sm:col-span-2 p-4 rounded-2xl bg-[#F6F0E5]/55 dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">Destination Photo</div>
                    <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
                      Display only (never a source of facts). Wikimedia Commons searched first. No AI-generated photos.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPhotoPickerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Find photo</span>
                    </button>
                    {editing.dest.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            dest: {
                              ...editing.dest,
                              imageUrl: '',
                              imageCredits: '',
                              imageAuthor: '',
                              imageLicense: '',
                              imageLicenseUrl: '',
                              imageSourcePage: '',
                              imageProvider: '',
                            },
                          })
                        }
                        className="px-3 py-1.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium hover:border-red-400 hover:text-red-600"
                      >
                        Remove photo
                      </button>
                    )}
                  </div>
                </div>

                {sanitizeSafeImageUrl(editing.dest.imageUrl, '') ? (
                  <div className="flex flex-col sm:flex-row gap-3 items-start">
                    <div className="w-full sm:w-36 aspect-[4/3] rounded-xl overflow-hidden border border-[#D8C5A5]/70 dark:border-[#D6AD65]/16 shrink-0 bg-[#EFE6D5] dark:bg-[#161411]">
                      <img
                        src={sanitizeSafeImageUrl(editing.dest.imageUrl, '')}
                        alt={editing.dest.name || 'Destination preview'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="space-y-1.5 text-[11px] min-w-0">
                      <PhotoCredit destination={editing.dest} variant="subtle" />
                      {editing.dest.imageAuthor && (
                        <div>
                          <span className="font-semibold">Author:</span> {editing.dest.imageAuthor}
                        </div>
                      )}
                      {editing.dest.imageLicense && (
                        <div>
                          <span className="font-semibold">Licence:</span> {editing.dest.imageLicense}
                        </div>
                      )}
                      {editing.dest.imageSourcePage && (
                        <div className="truncate max-w-md">
                          <span className="font-semibold">Source page:</span>{' '}
                          <a
                            href={editing.dest.imageSourcePage}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#8A6D3B] dark:hover:text-[#F6D18A]"
                          >
                            {editing.dest.imageSourcePage}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    No approved photo selected yet. Visitors will see a clean placeholder until you pick one.
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Overview</label>
                <textarea
                  rows={3}
                  maxLength={1600}
                  value={editing.dest.overview}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, overview: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Best Time (text)</label>
                <input
                  type="text"
                  placeholder="Oct–Feb"
                  value={editing.dest.bestTime || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, bestTime: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Days Needed (text)</label>
                <input
                  type="text"
                  placeholder="2–3"
                  value={editing.dest.daysNeeded || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, daysNeeded: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Budget Level</label>
                <select
                  value={editing.dest.budgetLevel}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      dest: { ...editing.dest, budgetLevel: e.target.value as BudgetLevel | '' },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                >
                  <option value="">Not specified (blank)</option>
                  {BUDGET_LEVEL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.key}>{b.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Costs (notes, blank allowed)</label>
                <input
                  type="text"
                  maxLength={400}
                  value={editing.dest.costs || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, costs: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Interest Tags (semicolon separated)</label>
                <input
                  type="text"
                  placeholder="history; temples; photography"
                  value={interestTagsText}
                  onChange={(e) => setInterestTagsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Attractions (one per line)</label>
                <textarea
                  rows={3}
                  value={highlightsText}
                  onChange={(e) => setHighlightsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Food (semicolon separated)</label>
                <input
                  type="text"
                  value={foodItemsText}
                  onChange={(e) => setFoodItemsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">How to Reach</label>
                <input
                  type="text"
                  maxLength={800}
                  value={editing.dest.transportNotes}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, transportNotes: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Nearby Places (semicolon separated)</label>
                <input
                  type="text"
                  value={nearbyPlacesText}
                  onChange={(e) => setNearbyPlacesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Tips (one per line)</label>
                <textarea
                  rows={2}
                  value={tipsText}
                  onChange={(e) => setTipsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Source</label>
                <input
                  type="text"
                  maxLength={200}
                  value={editing.dest.source}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, source: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Date Checked</label>
                <input
                  type="text"
                  placeholder="YYYY-MM-DD"
                  maxLength={32}
                  value={editing.dest.reviewDate}
                  onChange={(e) =>
                    setEditing({ ...editing, dest: { ...editing.dest, reviewDate: e.target.value } })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Explore Categories</label>
                <div className="flex flex-wrap gap-1.5">
                  {DESTINATION_CATEGORY_OPTIONS.map((c) => {
                    const active = editing.dest.categories.includes(c.key);
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => toggleCategory(c.key)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                          active
                            ? 'bg-[#C5A46D] text-[#171612] border-[#C5A46D] font-semibold'
                            : 'border-[#D8C5A5] dark:border-[#D6AD65]/16'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Best Months (optional structured filter)</label>
                <div className="flex flex-wrap gap-1.5">
                  {MONTHS_SHORT.map((m) => {
                    const active = editing.dest.bestMonths.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMonth(m)}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium ${
                          active
                            ? 'bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] border-transparent'
                            : 'border-[#D8C5A5] dark:border-[#D6AD65]/16'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-5 text-xs pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.dest.featured}
                    onChange={(e) =>
                      setEditing({ ...editing, dest: { ...editing.dest, featured: e.target.checked } })
                    }
                  />
                  <span>Featured</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.dest.editorsPick}
                    onChange={(e) =>
                      setEditing({ ...editing, dest: { ...editing.dest, editorsPick: e.target.checked } })
                    }
                  />
                  <span>Editor&apos;s Pick</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Destination'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Picker Modal */}
      {editing && (
        <PhotoPickerModal
          open={photoPickerOpen}
          placeName={editing.dest.name}
          initialQuery={[editing.dest.name, editing.dest.stateOrRegion || 'Karnataka']
            .filter(Boolean)
            .join(' ')}
          onClose={() => setPhotoPickerOpen(false)}
          onSelect={(photo: SelectedPhotoPayload) => {
            setEditing({
              ...editing,
              dest: {
                ...editing.dest,
                ...photo,
              },
            });
            setPhotoPickerOpen(false);
          }}
        />
      )}

      {/* CSV Import Preview Modal */}
      {importPreviewOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161411] rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/16 max-w-4xl w-full p-6 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h2 className="font-serif text-2xl font-bold">
                  {importMode === 'approve'
                    ? 'Import & Approve Preview'
                    : 'CSV Import Preview'}
                </h2>
                <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                  {importSourceLabel}: {parsedEntries.length} valid rows ({newInPreviewCount} new,{' '}
                  {existingInPreviewCount} already exist
                  {existingDraftPreviewCount > 0 ? `, ${existingDraftPreviewCount} currently draft` : ''}
                  ).{' '}
                  {importMode === 'approve' ? (
                    <>
                      New items will be saved as <strong>approved</strong> and visible in Explore immediately. Blank fields stay blank; use <strong>Find photo</strong> to confirm images.
                    </>
                  ) : (
                    <>
                      All imported items start as <strong>draft</strong> and blank fields stay blank.
                    </>
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setImportPreviewOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {parseErrors.length > 0 && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 space-y-1 shrink-0">
                <div className="font-semibold">Validation errors ({parseErrors.length}):</div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {parseErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {importMode === 'approve' && existingDraftPreviewCount > 0 && !overwriteExisting && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoteExistingDrafts}
                  onChange={(e) => setPromoteExistingDrafts(e.target.checked)}
                />
                <span>
                  Also approve the {existingDraftPreviewCount} existing draft(s) without overwriting your edited fields.
                </span>
              </label>
            )}

            {existingInPreviewCount > 0 && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                <span>
                  Overwrite the {existingInPreviewCount} existing place(s) with CSV values (leave unchecked to protect your edits).
                </span>
              </label>
            )}

            <div className="flex-1 overflow-y-auto border border-[#D8C5A5]/60 dark:border-[#D6AD65]/16 rounded-2xl p-4 space-y-3">
              {parsedEntries.map((entry) => {
                const { dest } = entry;
                const existing = existingBySlugMap.get(dest.slug);
                const isExistingDraft = existing ? getEffectiveStatus(existing) === 'draft' : false;
                const actionLabel = entry.existsInDb
                  ? overwriteExisting
                    ? importMode === 'approve'
                      ? 'Will overwrite & approve'
                      : 'Will overwrite'
                    : importMode === 'approve' && promoteExistingDrafts && isExistingDraft
                      ? 'Approve existing draft'
                      : 'Will skip (exists)'
                  : importMode === 'approve'
                    ? 'New · approve'
                    : 'New draft';
                return (
                  <div
                    key={dest.slug}
                    className="p-3 rounded-xl bg-[#F6F0E5]/50 dark:bg-[#11100E]/86 text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span>
                        Row {entry.rowNumber}. {dest.name}{' '}
                        <span className="font-normal text-[#292722]/60 dark:text-[#F6F0E5]/60">
                          ({dest.slug} · {[dest.district, dest.stateOrRegion].filter(Boolean).join(', ')})
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] ${
                          entry.existsInDb
                            ? overwriteExisting
                              ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                              : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                        }`}
                      >
                        {actionLabel}
                      </span>
                    </div>
                    {dest.overview && (
                      <p className="text-[#292722]/75 dark:text-[#F6F0E5]/75 line-clamp-2">
                        {dest.overview}
                      </p>
                    )}
                    <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
                      Category: {dest.category || '—'} · Tags: {dest.interestTags?.join(', ') || '—'} ·
                      Best: {dest.bestTime || '—'} · Days: {dest.daysNeeded || '—'} ·
                      Nearby: {dest.nearbyPlaces?.join(', ') || '—'}
                    </div>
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
                disabled={importing || previewActionTotal === 0}
                onClick={() => void handleConfirmImport()}
                className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-60 ${
                  importMode === 'approve'
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-[#C5A46D] text-[#171612] hover:bg-[#b08f5a]'
                }`}
              >
                {importMode === 'approve' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>
                  {importing
                    ? 'Saving...'
                    : importMode === 'approve'
                      ? `Confirm Import & Approve (${previewActionTotal} rows)`
                      : `Confirm Import (${previewActionTotal} rows)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
