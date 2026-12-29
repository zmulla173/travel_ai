import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Compass,
  Database,
  HelpCircle,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AdminOverviewCounts,
  AdminRuntimeStatus,
  AuditLogEntry,
  fetchAdminCounts,
  fetchAdminRuntimeStatus,
  listRecentAuditLogsAdmin,
} from '../../features/admin/adminOverviewRepository';
import {
  PineconeSearchTestHit,
  PineconeStatusResponse,
  fetchPineconeStatus,
  testPineconeSearch,
  triggerPineconeResync,
} from '../../features/admin/pineconeSync';
import { extractMillis } from '../../features/account/notificationsRepository';
import { auth, getFriendlyFirestoreMessage } from '../../lib/firebase';
import { AdminTokenUsagePanel } from './AdminTokenUsagePanel';

export type AdminStudioSection = 'overview' | 'destinations' | 'knowledge' | 'faqs' | 'users' | 'notifications';

interface AdminOverviewViewProps {
  onNavigateSection: (section: AdminStudioSection) => void;
}

const LAUNCH_CHECKLIST_ITEMS = [
  'Gemini moved to paid tier if real users share personal travel notes or chats',
  'Budget alerts and daily global caps reviewed (GLOBAL_DAILY_AI_LIMIT)',
  'Privacy policy, terms, and disclaimers finalized for public visitors',
  'Account deletion tested cleanly across trips, chats, notes, and profile',
  'Native speakers reviewed each of the 7 supported languages',
];

export function AdminOverviewView({ onNavigateSection }: AdminOverviewViewProps) {
  const { authReady, user, isVerified, isAdmin } = useAuth();
  const allowed = Boolean(authReady && user && isVerified && isAdmin);

  const [counts, setCounts] = useState<AdminOverviewCounts | null>(null);
  const [runtime, setRuntime] = useState<AdminRuntimeStatus | null>(null);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [cacheFeedback, setCacheFeedback] = useState<string | null>(null);
  const [pineconeStatus, setPineconeStatus] = useState<PineconeStatusResponse | null>(null);
  const [pineconeError, setPineconeError] = useState<string | null>(null);
  const [syncingPinecone, setSyncingPinecone] = useState(false);
  const [pineconeFeedback, setPineconeFeedback] = useState<string | null>(null);
  const [pineconeQuery, setPineconeQuery] = useState('');
  const [pineconeSearching, setPineconeSearching] = useState(false);
  const [pineconeHits, setPineconeHits] = useState<PineconeSearchTestHit[] | null>(null);
  const [tokenRefreshSignal, setTokenRefreshSignal] = useState(0);

  const loadSnapshot = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setErrorMessage(null);
    setRuntimeError(null);
    setPineconeError(null);

    try {
      const [c, recentLogs] = await Promise.all([
        fetchAdminCounts(),
        listRecentAuditLogsAdmin(),
      ]);
      setCounts(c);
      setLogs(recentLogs);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    }

    try {
      const [status, pcStatus] = await Promise.all([
        fetchAdminRuntimeStatus(),
        fetchPineconeStatus().catch((err) => {
          setPineconeError(err instanceof Error ? err.message : 'Unable to check Pinecone status.');
          return null;
        }),
      ]);
      setRuntime(status);
      if (pcStatus) setPineconeStatus(pcStatus);
    } catch (err) {
      setRuntimeError(err instanceof Error ? err.message : 'Unable to load runtime status.');
    } finally {
      setLoading(false);
      setTokenRefreshSignal((n) => n + 1);
    }
  }, [allowed]);

  useEffect(() => {
    if (allowed) {
      void loadSnapshot();
    }
  }, [allowed, loadSnapshot]);

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
          Only verified Taverse AI administrators can view the Admin Studio overview.
        </p>
      </div>
    );
  }

  const handleRefreshKnowledgeCache = async () => {
    setRefreshingCache(true);
    setCacheFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in required.');
      const resp = await fetch('/api/knowledge/refresh', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error('Failed to refresh cache.');
      setCacheFeedback('Knowledge cache cleared — next chat query will reload approved guides.');
      const nextRuntime = await fetchAdminRuntimeStatus().catch(() => null);
      if (nextRuntime) setRuntime(nextRuntime);
    } catch (err) {
      setCacheFeedback(err instanceof Error ? err.message : 'Cache refresh failed.');
    } finally {
      setRefreshingCache(false);
    }
  };

  const handlePineconeResync = async () => {
    setSyncingPinecone(true);
    setPineconeFeedback(null);
    setPineconeError(null);
    try {
      const res = await triggerPineconeResync();
      if (!res.configured) {
        setPineconeFeedback(
          res.errors[0] || 'Pinecone is not configured yet. Add PINECONE_API_KEY and PINECONE_INDEX_HOST in Settings -> Secrets.',
        );
      } else {
        setPineconeFeedback(
          `Re-synced ${res.upserted}/${res.totalApproved} approved record(s), removed ${res.deleted} stale record(s)` +
            (res.failed > 0 ? `, ${res.failed} failed` : '') +
            '.' +
            (res.errors.length > 0 ? ` First error: ${res.errors[0]}` : ''),
        );
      }
      const nextStatus = await fetchPineconeStatus().catch(() => null);
      if (nextStatus) setPineconeStatus(nextStatus);
    } catch (err) {
      setPineconeError(err instanceof Error ? err.message : 'Pinecone re-sync failed.');
    } finally {
      setSyncingPinecone(false);
    }
  };

  const handlePineconeTestSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = pineconeQuery.trim();
    if (!q) return;
    setPineconeSearching(true);
    setPineconeError(null);
    setPineconeHits(null);
    try {
      const res = await testPineconeSearch(q, 5);
      if (!res.configured) {
        setPineconeFeedback('Pinecone is not configured yet. Add server secrets first.');
        return;
      }
      setPineconeHits(res.hits);
    } catch (err) {
      setPineconeError(err instanceof Error ? err.message : 'Search test failed.');
    } finally {
      setPineconeSearching(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#C5A46D]">
            <ShieldCheck className="w-4 h-4" />
            <span>Admin · Operations Overview</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Admin Studio</h1>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-2xl">
            Live database counts, server AI quota, knowledge cache health, and operational workflows. All numbers below are live counts — zero placeholder analytics.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSnapshot()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#C5A46D] text-[#292722] hover:bg-[#b08f5a] disabled:opacity-60 transition-colors self-start sm:self-auto"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>Refresh Snapshot</span>
        </button>
      </div>

      {errorMessage && (
        <div role="alert" className="p-4 rounded-xl bg-white dark:bg-[#161411] border border-red-700/30 text-xs text-red-900 dark:text-red-200">
          {errorMessage}
        </div>
      )}

      {/* Top Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[#8A6D3B] dark:text-[#D6AD65] font-medium">
              <span>Destinations</span>
              <Compass className="w-4 h-4" />
            </div>
            <div className="font-serif text-3xl font-bold">
              {counts ? counts.destinationsTotal : '—'}
            </div>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
              {counts
                ? `${counts.destinationsPublished} published · ${counts.destinationsDraft} drafts · ${counts.destinationsFeatured} featured`
                : 'Loading Firestore counts...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('destinations')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#292722] dark:text-[#D6AD65] hover:underline w-fit"
          >
            <span>Manage Destinations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[#8A6D3B] dark:text-[#D6AD65] font-medium">
              <span>Knowledge Base</span>
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="font-serif text-3xl font-bold">
              {counts ? counts.knowledgeTotal : '—'}
            </div>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
              {counts
                ? `${counts.knowledgeApproved} approved (in AI) · ${counts.knowledgeDraft} draft · ${counts.knowledgeArchived} archived`
                : 'Loading Firestore counts...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('knowledge')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#292722] dark:text-[#D6AD65] hover:underline w-fit"
          >
            <span>Manage Knowledge</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[#8A6D3B] dark:text-[#D6AD65] font-medium">
              <span>User Accounts</span>
              <Users className="w-4 h-4" />
            </div>
            <div className="font-serif text-3xl font-bold">
              {counts ? counts.usersTotal : '—'}
            </div>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
              {counts
                ? `${counts.usersRegistered} registered · ${counts.usersGuest} guest sessions`
                : 'Loading Firestore counts...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('users')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#292722] dark:text-[#D6AD65] hover:underline w-fit"
          >
            <span>Open User Directory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[#8A6D3B] dark:text-[#D6AD65] font-medium">
              <span>Global AI Daily Cap</span>
              <Activity className="w-4 h-4" />
            </div>
            <div className="font-serif text-3xl font-bold">
              {runtime ? `${runtime.ai.globalUsed}/${runtime.ai.globalLimit}` : '—'}
            </div>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
              {runtime
                ? `Model: ${runtime.ai.model} · Key ${runtime.ai.keyConfigured ? 'configured' : 'missing'}`
                : runtimeError || 'Checking server status...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('notifications')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#292722] dark:text-[#D6AD65] hover:underline w-fit"
          >
            <span>Send User Advisory</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Server & Providers + RAG Cache */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#C5A46D]" />
              <h2 className="font-serif text-2xl font-bold">Active Providers & Tiers</h2>
            </div>
            {runtime && (
              <span className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                Uptime: {Math.floor(runtime.serverUptimeSeconds / 60)}m {runtime.serverUptimeSeconds % 60}s
              </span>
            )}
          </div>

          {runtime ? (
            <div className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
              {runtime.providers.map((p) => (
                <div key={p.name} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-[#292722]/65 dark:text-[#F6F0E5]/65">{p.role}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 font-medium">
                    {p.tier}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
              {runtimeError || 'Loading provider status...'}
            </p>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-2xl font-bold">RAG Retrieval Cache</h2>
            <button
              type="button"
              disabled={refreshingCache}
              onClick={() => void handleRefreshKnowledgeCache()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-60"
            >
              {refreshingCache ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Clear Cache</span>
            </button>
          </div>

          {runtime ? (
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
                <dt className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Approved Docs Cached</dt>
                <dd className="font-serif text-xl font-bold mt-0.5">{runtime.knowledgeCache.docCount}</dd>
              </div>
              <div className="p-3 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
                <dt className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Indexed Chunks</dt>
                <dd className="font-serif text-xl font-bold mt-0.5">{runtime.knowledgeCache.chunkCount}</dd>
              </div>
              <div className="col-span-2 p-3 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
                <dt className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Cache State</dt>
                <dd className="font-medium mt-0.5">
                  {runtime.knowledgeCache.cacheActive
                    ? `Warm · refreshed ${runtime.knowledgeCache.lastLoadedAt ? new Date(runtime.knowledgeCache.lastLoadedAt).toLocaleTimeString('en-IN') : 'recently'}`
                    : 'Cold (loads automatically on next chat or search)'}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">Loading cache metrics...</p>
          )}

          {cacheFeedback && (
            <p role="status" className="text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80">
              {cacheFeedback}
            </p>
          )}

          <div className="pt-2 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/22 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigateSection('faqs')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Manage Assistant FAQs</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('notifications')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Open Notifications Studio</span>
            </button>
          </div>
        </section>
      </div>

      {/* AI Token Usage by User (Stage G) */}
      <AdminTokenUsagePanel refreshSignal={tokenRefreshSignal} />

      {/* Pinecone Vector Search Index (Stage B) */}
      <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#C5A46D]" />
              <h2 className="font-serif text-2xl font-bold">Pinecone Search Index</h2>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                  pineconeStatus?.configured
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                }`}
              >
                {pineconeStatus ? (pineconeStatus.configured ? 'Configured' : 'Not Configured') : 'Checking...'}
              </span>
            </div>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
              Free Starter · AWS us-east-1 · cosine · {pineconeStatus?.dimensions ?? 768} dims ·{' '}
              {pineconeStatus?.embeddingModel ?? 'gemini-embedding-2'}. Only approved places, FAQs, and guides are indexed.
            </p>
          </div>

          <button
            type="button"
            disabled={syncingPinecone || !pineconeStatus?.configured}
            onClick={() => void handlePineconeResync()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#C5A46D] text-[#171612] hover:bg-[#b08f5a] disabled:opacity-50 transition-colors self-start sm:self-auto"
          >
            {syncingPinecone ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>{syncingPinecone ? 'Re-syncing...' : 'Re-sync Approved'}</span>
          </button>
        </div>

        {pineconeStatus && !pineconeStatus.configured && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-semibold">Setup needed in Settings → Secrets (server-only):</p>
            <p>
              {pineconeStatus.reason || 'Add PINECONE_API_KEY and PINECONE_INDEX_HOST.'}{' '}
              (Key: {pineconeStatus.keySet ? 'set' : 'missing'} · Host: {pineconeStatus.hostSet ? (pineconeStatus.hostValid ? 'set' : 'invalid') : 'missing'})
            </p>
          </div>
        )}

        {pineconeStatus?.configured && (
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <dt className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Total Vectors</dt>
              <dd className="font-serif text-xl font-bold mt-0.5">
                {pineconeStatus.indexStats ? pineconeStatus.indexStats.totalVectorCount : '—'}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <dt className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Index Dimension</dt>
              <dd className="font-serif text-xl font-bold mt-0.5">
                {pineconeStatus.indexStats?.dimension ?? pineconeStatus.dimensions}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <dt className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Last Re-sync</dt>
              <dd className="font-medium mt-1">
                {pineconeStatus.lastSyncedAt
                  ? new Date(pineconeStatus.lastSyncedAt).toLocaleTimeString('en-IN')
                  : 'Not run this session'}
              </dd>
            </div>
          </dl>
        )}

        {pineconeStatus?.statsError && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            Pinecone stats check: {pineconeStatus.statsError}
          </p>
        )}
        {pineconeError && (
          <p role="alert" className="text-xs text-red-700 dark:text-red-300">
            {pineconeError}
          </p>
        )}
        {pineconeFeedback && (
          <p role="status" className="text-xs text-[#292722]/85 dark:text-[#F6F0E5]/85">
            {pineconeFeedback}
          </p>
        )}

        {pineconeStatus?.configured && (
          <form onSubmit={(e) => void handlePineconeTestSearch(e)} className="space-y-3 pt-2 border-t border-[#D8C5A5]/50 dark:border-[#D6AD65]/22">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22">
                <Search className="w-3.5 h-3.5 text-[#C5A46D] shrink-0" />
                <input
                  type="text"
                  value={pineconeQuery}
                  onChange={(e) => setPineconeQuery(e.target.value)}
                  placeholder="Test semantic search (e.g. ancient ruins, emergency help, coffee hills)..."
                  className="w-full bg-transparent text-xs focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={pineconeSearching || !pineconeQuery.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-50"
              >
                {pineconeSearching ? 'Searching...' : 'Test Search'}
              </button>
            </div>

            {pineconeHits && (
              pineconeHits.length === 0 ? (
                <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                  No matching vectors found. Make sure you have approved entries and clicked Re-sync Approved.
                </p>
              ) : (
                <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C] text-xs">
                  {pineconeHits.map((hit) => (
                    <li key={hit.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-semibold">{hit.title}</span>{' '}
                        <span className="text-[#292722]/60 dark:text-[#F6F0E5]/60">
                          · {hit.docType}:{hit.docId}
                          {hit.district ? ` · ${hit.district}` : hit.category ? ` · ${hit.category}` : ''}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded bg-[#F6F0E5] dark:bg-[#11100E]/86">
                        {hit.score.toFixed(3)}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            )}
          </form>
        )}

        <p className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
          Note: <code>pinecone-records.jsonl</code> was not attached, so records use our default blank-free schema (<code>destination:slug</code>, <code>faq:id</code>, <code>knowledge:id</code>) with metadata for type, ID, title, category, district, and interest tags.
        </p>
      </section>

      {/* Audit Logs + Launch Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#C5A46D]" />
              <h2 className="font-serif text-2xl font-bold">Audit Logs</h2>
            </div>
            <span className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/60">
              Total: {counts ? counts.auditLogsTotal : '—'}
            </span>
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 leading-relaxed">
              No audit log records stored in Firestore yet. Automatic server-side audit writes require IAM / Firebase Admin SDK (Blaze); client writes to auditLogs are intentionally blocked by security rules.
            </p>
          ) : (
            <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C] max-h-64 overflow-y-auto">
              {logs.map((log) => {
                const ms = extractMillis(log.createdAt);
                return (
                  <li key={log.id} className="py-2.5 text-xs flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold">{log.action}</div>
                      <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Actor: {log.actorUid}</div>
                    </div>
                    <span className="text-[#292722]/60 dark:text-[#F6F0E5]/60 shrink-0">
                      {ms ? new Date(ms).toLocaleString('en-IN') : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-6 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#C5A46D]" />
            <h2 className="font-serif text-2xl font-bold">Public Launch Review List</h2>
          </div>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
            Operational checks required before inviting broader public traffic:
          </p>
          <ul className="space-y-2 text-xs text-[#292722]/85 dark:text-[#F6F0E5]/85 list-disc pl-4">
            {LAUNCH_CHECKLIST_ITEMS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      {/* Zero-Billing Error Monitor */}
      <section className="bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-lg tracking-tight">Recent Client & Server Errors</h2>
            <p className="text-xs text-[#52525B] dark:text-[#A6A19A]">
              Last 20 sanitized runtime errors held in server memory (zero billing, emails & tokens scrubbed).
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#71717A]">
            {runtime?.recentErrors ? `${runtime.recentErrors.length} recorded` : '0 recorded'}
          </span>
        </div>

        {!runtime?.recentErrors || runtime.recentErrors.length === 0 ? (
          <p className="text-xs text-[#52525B] dark:text-[#A6A19A]">
            No client or server errors recorded since the server started.
          </p>
        ) : (
          <ul className="divide-y divide-[#18181B]/10 dark:divide-white/10 max-h-64 overflow-y-auto">
            {runtime.recentErrors.map((err) => (
              <li key={err.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="font-mono text-[11px] text-[#9A6D2E] dark:text-[#D6AD65]">
                      {err.source}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{err.name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px] text-[#71717A]">{err.route}</span>
                  </div>
                  <p className="text-[#52525B] dark:text-[#A6A19A] break-words">{err.message}</p>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-[#71717A] shrink-0">
                  {new Date(err.timestamp).toLocaleTimeString('en-IN')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
