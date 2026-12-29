import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ScrollReveal } from '../motion/MotionPrimitives';
import {
  DEFAULT_SAFETY_CHECKLIST,
  INDIA_EMERGENCY_HELPLINES,
  INTERNATIONAL_GENERAL_NUMBERS,
  OFFICIAL_ADVISORY_LINKS,
  SAFETY_GUIDE_SECTIONS,
} from '../../data/safetyReference';
import {
  createTravelNote,
  deleteTravelNote,
  listTravelNotes,
} from '../../features/account/travelNotesRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { generateSafeId, sanitizeText } from '../../lib/validation';
import { TravelChecklistItem, TravelNote } from '../../types/travelNote';

interface SafetyViewProps {
  onOpenAuth: (mode?: 'signin' | 'register') => void;
  onOpenAccount: () => void;
}

const CHECKLIST_STORAGE_KEY = 'taverse_safety_checklist_v1';
const MAX_CHECKLIST_ITEMS = 30;
const ID_NUMBER_GUARD = /\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b/;

type SafetySection = 'numbers' | 'checklist' | 'card';

function loadLocalChecklist(): TravelChecklistItem[] {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return DEFAULT_SAFETY_CHECKLIST.map((item) => ({ ...item }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_SAFETY_CHECKLIST.map((item) => ({ ...item }));
    }
    return parsed
      .slice(0, MAX_CHECKLIST_ITEMS)
      .filter((item): item is TravelChecklistItem =>
        Boolean(item && typeof item.id === 'string' && typeof item.text === 'string'),
      )
      .map((item) => ({
        id: item.id,
        text: item.text.slice(0, 160),
        done: Boolean(item.done),
      }));
  } catch {
    return DEFAULT_SAFETY_CHECKLIST.map((item) => ({ ...item }));
  }
}

export function SafetyView({ onOpenAuth, onOpenAccount }: SafetyViewProps) {
  const { user, profile, isGuest, isVerified } = useAuth();
  const { t } = useLanguage();
  const [section, setSection] = useState<SafetySection>('numbers');
  const [numberRegion, setNumberRegion] = useState<'india' | 'international'>('india');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Local pre-trip safety checklist (works offline & for guests)
  const [checklist, setChecklist] = useState<TravelChecklistItem[]>(() => loadLocalChecklist());
  const [newItemText, setNewItemText] = useState('');
  const [savingChecklistNote, setSavingChecklistNote] = useState(false);

  // Saved emergency contact cards (reuses owner-only /users/{uid}/documents with category 'contacts')
  const [contactNotes, setContactNotes] = useState<TravelNote[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [cardTitle, setCardTitle] = useState('');
  const [tripLabel, setTripLabel] = useState('');
  const [trustedContact, setTrustedContact] = useState('');
  const [insurerInfo, setInsurerInfo] = useState('');
  const [stayContact, setStayContact] = useState('');
  const [medicalNote, setMedicalNote] = useState('');
  const [cardBusy, setCardBusy] = useState(false);
  const [cardFeedback, setCardFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checklist));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, [checklist]);

  const loadContactCards = useCallback(async () => {
    if (!user || !isVerified || !profile) {
      setContactNotes([]);
      return;
    }
    setContactsLoading(true);
    setContactsError(null);
    try {
      const all = await listTravelNotes(user.uid);
      setContactNotes(all.filter((n) => n.category === 'contacts'));
    } catch (error) {
      setContactsError(getFriendlyFirestoreMessage(error));
    } finally {
      setContactsLoading(false);
    }
  }, [user, isVerified, profile]);

  useEffect(() => {
    void loadContactCards();
  }, [loadContactCards]);

  const showTempCopy = (id: string) => {
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showTempCopy(id);
    } catch {
      setStatusNotice('Copy is unavailable in this browser context. Please select and copy manually.');
    }
  };

  const handleToggleChecklist = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    );
  };

  const handleAddChecklistItem = (event: React.FormEvent) => {
    event.preventDefault();
    const text = sanitizeText(newItemText, 160);
    if (!text) return;
    if (checklist.length >= MAX_CHECKLIST_ITEMS) {
      setStatusNotice(`Maximum ${MAX_CHECKLIST_ITEMS} safety checklist items reached.`);
      return;
    }
    if (ID_NUMBER_GUARD.test(text)) {
      setStatusNotice('For your privacy, avoid adding ID or card numbers to your checklist.');
      return;
    }
    setChecklist((prev) => [...prev, { id: generateSafeId('sc'), text, done: false }]);
    setNewItemText('');
    setStatusNotice(null);
  };

  const handleDeleteChecklistItem = (id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetChecklist = () => {
    setChecklist(DEFAULT_SAFETY_CHECKLIST.map((item) => ({ ...item })));
    setStatusNotice('Checklist reset to default items.');
  };

  const buildSafetySummaryText = () => {
    const completed = checklist.filter((i) => i.done).length;
    const lines = [
      'Taverse AI — Travel Safety Summary',
      'Disclaimer: Static reference only. Verify official government advisories and local emergency numbers before departure.',
      '',
      '--- India National Emergency Helplines (Reference) ---',
      ...INDIA_EMERGENCY_HELPLINES.map((h) => `${h.label}: ${h.number} (${h.scope})`),
      '',
      `--- Pre-Trip Safety Checklist (${completed}/${checklist.length} completed) ---`,
      ...checklist.map((i) => `[${i.done ? 'x' : ' '}] ${i.text}`),
    ];

    if (contactNotes.length > 0) {
      lines.push('', '--- Saved Personal Emergency Contact Cards ---');
      contactNotes.forEach((card) => {
        lines.push(`\n${card.title}${card.tripLabel ? ` (${card.tripLabel})` : ''}`);
        if (card.notes) lines.push(card.notes);
      });
    }
    return lines.join('\n');
  };

  const handleExportTxt = () => {
    const blob = new Blob([buildSafetySummaryText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'taverse-safety-card.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveChecklistToAccount = async () => {
    if (!user || !isVerified || !profile) {
      onOpenAuth('signin');
      return;
    }
    setSavingChecklistNote(true);
    setStatusNotice(null);
    try {
      await createTravelNote(user.uid, {
        title: `Safety Checklist (${new Date().toLocaleDateString('en-IN')})`,
        category: 'checklist',
        tripLabel: 'Safety Hub',
        notes: 'Verify official government advisories and local emergency numbers before departure.',
        checklist,
      });
      setStatusNotice('Saved to your private Travel Notes in Account.');
    } catch (error) {
      setStatusNotice(getFriendlyFirestoreMessage(error));
    } finally {
      setSavingChecklistNote(false);
    }
  };

  const handleCreateContactCard = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !isVerified || !profile) return;
    setCardFeedback(null);

    const title = sanitizeText(cardTitle, 120);
    if (!title) {
      setCardFeedback({ type: 'err', text: 'Please give this emergency card a title.' });
      return;
    }

    const parts = [
      trustedContact.trim() ? `Trusted contact: ${trustedContact.trim()}` : '',
      insurerInfo.trim() ? `Travel insurance & helpline: ${insurerInfo.trim()}` : '',
      stayContact.trim() ? `Stay / front desk: ${stayContact.trim()}` : '',
      medicalNote.trim() ? `Health / allergy note: ${medicalNote.trim()}` : '',
    ].filter(Boolean);

    if (parts.length === 0) {
      setCardFeedback({ type: 'err', text: 'Enter at least one contact or helpline detail.' });
      return;
    }

    const combined = parts.join('\n');
    if (ID_NUMBER_GUARD.test(combined)) {
      setCardFeedback({
        type: 'err',
        text: 'For your safety, do not enter 12+ digit ID, Aadhaar, passport, or payment card numbers.',
      });
      return;
    }

    setCardBusy(true);
    try {
      const created = await createTravelNote(user.uid, {
        title,
        category: 'contacts',
        tripLabel: sanitizeText(tripLabel, 100),
        notes: combined,
        checklist: [],
      });
      setContactNotes((prev) => [...prev, created].sort((a, b) => a.title.localeCompare(b.title)));
      setCardTitle('');
      setTripLabel('');
      setTrustedContact('');
      setInsurerInfo('');
      setStayContact('');
      setMedicalNote('');
      setCardFeedback({ type: 'ok', text: 'Emergency contact card saved privately to your account.' });
    } catch (error) {
      setCardFeedback({ type: 'err', text: getFriendlyFirestoreMessage(error) });
    } finally {
      setCardBusy(false);
    }
  };

  const handleDeleteContactCard = async (noteId: string) => {
    if (!user) return;
    setContactsError(null);
    try {
      await deleteTravelNote(user.uid, noteId);
      setContactNotes((prev) => prev.filter((item) => item.id !== noteId));
      setConfirmDeleteId(null);
    } catch (error) {
      setContactsError(getFriendlyFirestoreMessage(error));
    }
  };

  const completedCount = checklist.filter((i) => i.done).length;
  const activeHelplines =
    numberRegion === 'india' ? INDIA_EMERGENCY_HELPLINES : INTERNATIONAL_GENERAL_NUMBERS;

  return (
    <div className="px-6 lg:px-12 py-14 max-w-6xl mx-auto space-y-10">
      {/* Header */}
      <ScrollReveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#C5A46D]">
            <ShieldCheck className="w-4 h-4" />
            <span>{t.safety.eyebrow}</span>
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold tracking-tight">
            {t.safety.title}
          </h1>
          <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 leading-relaxed">
            Public emergency references, official advisory portals, a pre-trip safety checklist, and private emergency contact cards stored strictly in your own account.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={() => void copyText(buildSafetySummaryText(), 'all-summary')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] transition-colors"
          >
            {copiedId === 'all-summary' ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedId === 'all-summary' ? 'Copied' : 'Copy Card'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportTxt}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .txt</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#C5A46D] text-[#292722] hover:bg-[#b08f5a] transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Card</span>
          </button>
        </div>
      </ScrollReveal>

      {/* Honest Disclaimer */}
      <div className="p-5 rounded-2xl bg-[#D8C5A5]/25 dark:bg-[#161411] border border-[#C5A46D]/60 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#8A6D3B] dark:text-[#D6AD65] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
          <p className="font-semibold text-[#292722] dark:text-[#F3EFE8]">
            Reference information only — not live advisories or emergency dispatch
          </p>
          <p>
            Taverse AI does not display real-time government alerts, visa status, embassy closures, or medical advice. Always confirm official government advisories, entry rules, and local emergency numbers before departure. In an immediate emergency, contact local authorities directly.
          </p>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-2 print:hidden" role="tablist" aria-label="Safety sections">
        {(
          [
            { id: 'numbers', label: 'Emergency Numbers & Portals' },
            { id: 'checklist', label: `Pre-Trip Checklist (${completedCount}/${checklist.length})` },
            { id: 'card', label: 'Personal Contacts & Guide' },
          ] as Array<{ id: SafetySection; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={section === tab.id}
            onClick={() => setSection(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              section === tab.id
                ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#D6AD65] dark:text-[#080807] dark:border-[#D6AD65]'
                : 'bg-white dark:bg-[#161411] text-[#292722]/75 dark:text-[#F6F0E5]/75 border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusNotice && (
        <p role="status" className="text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-xl px-4 py-3">
          {statusNotice}
        </p>
      )}

      {/* SECTION 1: Emergency Numbers & Official Advisory Portals */}
      {section === 'numbers' && (
        <div className="space-y-10">
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-bold">Public Emergency Helplines</h2>
                <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-0.5">
                  Well-known public reference numbers — verify for your exact state, region, or carrier before travelling.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 bg-white dark:bg-[#161411] p-1 self-start sm:self-auto print:hidden">
                <button
                  type="button"
                  onClick={() => setNumberRegion('india')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    numberRegion === 'india'
                      ? 'bg-[#C5A46D] text-[#292722]'
                      : 'text-[#292722]/70 dark:text-[#F6F0E5]/70'
                  }`}
                >
                  India
                </button>
                <button
                  type="button"
                  onClick={() => setNumberRegion('international')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    numberRegion === 'international'
                      ? 'bg-[#C5A46D] text-[#292722]'
                      : 'text-[#292722]/70 dark:text-[#F6F0E5]/70'
                  }`}
                >
                  International
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeHelplines.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-5 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-[#8A6D3B] dark:text-[#D6AD65] font-medium">
                      {item.scope}
                    </div>
                    <h3 className="font-semibold text-sm">{item.label}</h3>
                    <div className="font-serif text-2xl font-bold tracking-tight">
                      {item.number}
                    </div>
                    <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 leading-relaxed">
                      {item.note}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 shrink-0 print:hidden">
                    {item.dialHref && (
                      <a
                        href={item.dialHref}
                        aria-label={`Call ${item.label} at ${item.number}`}
                        className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[#C5A46D] text-[#292722] hover:bg-[#b08f5a] transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyText(item.number, item.id)}
                      aria-label={`Copy ${item.number}`}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-medium bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] transition-colors"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Official Advisory Portals */}
          <section className="space-y-4">
            <div>
              <h2 className="font-serif text-2xl font-bold">Official Government & Health Portals</h2>
              <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-0.5">
                Always check visa requirements, entry notices, and health guidance directly on official portals.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {OFFICIAL_ADVISORY_LINKS.map((portal) => (
                <a
                  key={portal.id}
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors group"
                >
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[#8A6D3B] dark:text-[#D6AD65]">
                      {portal.authority}
                    </div>
                    <h3 className="font-serif text-lg font-bold group-hover:text-[#C5A46D] transition-colors">
                      {portal.name}
                    </h3>
                    <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 leading-relaxed">
                      {portal.summary}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#292722] dark:text-[#D6AD65]">
                    <span>Visit Official Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: Interactive Pre-Trip Safety Checklist */}
      {section === 'checklist' && (
        <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl font-bold">Pre-Trip Safety Checklist</h2>
              <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-1">
                {completedCount} of {checklist.length} completed · Stored locally in this browser for quick offline use.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={handleResetChecklist}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                disabled={savingChecklistNote}
                onClick={() => void handleSaveChecklistToAccount()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#C5A46D] text-[#292722] hover:bg-[#b08f5a] disabled:opacity-60 transition-colors"
              >
                {savingChecklistNote ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                )}
                <span>{isVerified ? 'Save to Account Notes' : 'Sign In to Save'}</span>
              </button>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-[#F6F0E5] dark:bg-[#11100E]/86 overflow-hidden border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
            <div
              className="h-full bg-[#C5A46D] transition-all duration-300"
              style={{
                width: `${checklist.length ? Math.round((completedCount / checklist.length) * 100) : 0}%`,
              }}
            />
          </div>

          <form onSubmit={handleAddChecklistItem} className="flex flex-col sm:flex-row gap-3 print:hidden">
            <input
              type="text"
              maxLength={160}
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              placeholder="Add a custom safety reminder (e.g. Confirm hotel night desk number)"
              className="flex-1 px-4 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-semibold bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] hover:opacity-90 transition-opacity shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </form>

          <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
            {checklist.map((item) => (
              <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                <label className="flex items-start gap-3 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => handleToggleChecklist(item.id)}
                    className="mt-0.5 w-4 h-4 accent-[#C5A46D] rounded shrink-0"
                  />
                  <span
                    className={`text-sm leading-relaxed ${
                      item.done
                        ? 'line-through text-[#292722]/45 dark:text-[#F6F0E5]/45'
                        : 'text-[#292722] dark:text-[#F3EFE8]'
                    }`}
                  >
                    {item.text}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => handleDeleteChecklistItem(item.id)}
                  aria-label={`Remove ${item.text}`}
                  className="p-1.5 rounded-lg text-[#292722]/45 dark:text-[#F6F0E5]/45 hover:text-red-700 dark:hover:text-red-300 transition-colors print:hidden"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* SECTION 3: Personal Emergency Contact Cards & General Safety Guide */}
      {section === 'card' && (
        <div className="space-y-10">
          {/* Private Emergency Contact Cards */}
          <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8A6D3B] dark:text-[#D6AD65] mb-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Owner-only private storage</span>
                </div>
                <h2 className="font-serif text-2xl font-bold">Personal Emergency Contact Cards</h2>
                <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-1 max-w-2xl">
                  Saved in your private Travel Notes collection (even admins cannot view these). Do not store Aadhaar, passport numbers, passwords, or payment card digits.
                </p>
              </div>
              {isVerified && (
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline shrink-0"
                >
                  Manage all notes in Account
                </button>
              )}
            </div>

            {!isVerified || !profile ? (
              <div className="p-6 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold">
                    {isGuest
                      ? 'Create a verified account to save emergency cards'
                      : 'Sign in with a verified account to save emergency cards'}
                  </p>
                  <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                    Guest sessions cannot write private contact cards to the database.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth(isGuest ? 'register' : 'signin')}
                  className="px-5 py-2.5 bg-[#C5A46D] text-[#292722] text-xs font-semibold rounded-lg hover:bg-[#b08f5a] transition-colors shrink-0"
                >
                  {isGuest ? 'Create Account' : 'Sign In'}
                </button>
              </div>
            ) : (
              <>
                <form onSubmit={handleCreateContactCard} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="safety-card-title" className="block text-xs font-medium mb-1">
                      Card title
                    </label>
                    <input
                      id="safety-card-title"
                      type="text"
                      maxLength={120}
                      value={cardTitle}
                      onChange={(e) => setCardTitle(e.target.value)}
                      placeholder="e.g. Rajasthan Family Trip"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="safety-trip-label" className="block text-xs font-medium mb-1">
                      Destination / dates (optional)
                    </label>
                    <input
                      id="safety-trip-label"
                      type="text"
                      maxLength={100}
                      value={tripLabel}
                      onChange={(e) => setTripLabel(e.target.value)}
                      placeholder="e.g. Jaipur & Udaipur · Nov"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="safety-trusted-contact" className="block text-xs font-medium mb-1">
                      Trusted contact name & phone
                    </label>
                    <input
                      id="safety-trusted-contact"
                      type="text"
                      maxLength={160}
                      value={trustedContact}
                      onChange={(e) => setTrustedContact(e.target.value)}
                      placeholder="e.g. Priya Sharma · +91 98XXXXXX10"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="safety-insurer" className="block text-xs font-medium mb-1">
                      Travel insurer & assistance line
                    </label>
                    <input
                      id="safety-insurer"
                      type="text"
                      maxLength={160}
                      value={insurerInfo}
                      onChange={(e) => setInsurerInfo(e.target.value)}
                      placeholder="Provider name & helpline number"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="safety-stay" className="block text-xs font-medium mb-1">
                      Stay / front desk contact
                    </label>
                    <input
                      id="safety-stay"
                      type="text"
                      maxLength={160}
                      value={stayContact}
                      onChange={(e) => setStayContact(e.target.value)}
                      placeholder="Hotel name & 24h desk number"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="safety-medical" className="block text-xs font-medium mb-1">
                      Basic allergy / blood group note (optional)
                    </label>
                    <input
                      id="safety-medical"
                      type="text"
                      maxLength={160}
                      value={medicalNote}
                      onChange={(e) => setMedicalNote(e.target.value)}
                      placeholder="e.g. O+ · Penicillin allergy"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                    />
                  </div>
                  <div className="md:col-span-2 flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={cardBusy}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C5A46D] text-[#292722] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60 transition-colors"
                    >
                      {cardBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save Emergency Card</span>
                    </button>
                    {cardFeedback && (
                      <span
                        role={cardFeedback.type === 'err' ? 'alert' : 'status'}
                        className={`text-xs ${
                          cardFeedback.type === 'err'
                            ? 'text-red-800 dark:text-red-300'
                            : 'text-[#292722]/75 dark:text-[#F6F0E5]/75'
                        }`}
                      >
                        {cardFeedback.text}
                      </span>
                    )}
                  </div>
                </form>

                {contactsError && (
                  <p role="alert" className="text-xs text-red-800 dark:text-red-300">
                    {contactsError}
                  </p>
                )}

                {contactsLoading ? (
                  <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">Loading saved cards...</p>
                ) : contactNotes.length === 0 ? (
                  <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
                    No emergency contact cards saved yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    {contactNotes.map((card) => (
                      <div
                        key={card.id}
                        className="p-5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-semibold text-sm">{card.title}</h3>
                            {card.tripLabel && (
                              <p className="text-xs text-[#8A6D3B] dark:text-[#D6AD65]">
                                {card.tripLabel}
                              </p>
                            )}
                          </div>
                          {confirmDeleteId === card.id ? (
                            <div className="flex items-center gap-1.5 print:hidden">
                              <button
                                type="button"
                                onClick={() => void handleDeleteContactCard(card.id)}
                                className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-red-800 text-white hover:bg-red-900"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-md text-[11px] border border-[#D8C5A5] dark:border-[#D6AD65]/22"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(card.id)}
                              aria-label={`Delete ${card.title}`}
                              className="p-1.5 rounded-lg text-[#292722]/55 dark:text-[#F6F0E5]/55 hover:text-red-700 dark:hover:text-red-300 transition-colors print:hidden"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <pre className="text-xs whitespace-pre-wrap font-sans leading-relaxed text-[#292722]/85 dark:text-[#F6F0E5]/85">
                          {card.notes}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* General Travel Safety Playbook */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#C5A46D]" />
              <h2 className="font-serif text-2xl font-bold">General Travel Safety Guide</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SAFETY_GUIDE_SECTIONS.map((guide) => (
                <div
                  key={guide.id}
                  className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-3"
                >
                  <h3 className="font-serif text-xl font-bold">{guide.title}</h3>
                  <ul className="space-y-2 text-xs leading-relaxed text-[#292722]/80 dark:text-[#F6F0E5]/80 list-disc pl-4">
                    {guide.points.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
