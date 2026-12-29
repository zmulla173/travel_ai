import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Loader2,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import { auth } from '../../lib/firebase';

type RouteKey = 'chat' | 'itinerary_generate' | 'itinerary_day' | 'itinerary_change';

interface RouteBreakdown {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

interface UserTokenRow {
  key: string;
  tier: 'guest' | 'registered';
  uid: string | null;
  email: string | null;
  label: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  avgTokensPerRequest: number;
  lastModel: string;
  lastRoute: RouteKey;
  lastActiveAt: string;
  byRoute: Partial<Record<RouteKey, RouteBreakdown>>;
}

interface TokenUsageApiResponse {
  trackingStartedAt: string;
  sourceNote: string;
  totals: {
    totalRequests: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    activeUsers: number;
    avgTokensPerUser: number;
    avgTokensPerRequest: number;
  };
  users: UserTokenRow[];
  selectedUser: UserTokenRow | null;
  error?: string;
}

const ROUTE_LABELS: Record<RouteKey, string> = {
  chat: 'Travel Chat',
  itinerary_generate: 'Full Itinerary',
  itinerary_day: 'Day Regeneration',
  itinerary_change: 'Itinerary Change',
};

function fmt(n: number): string {
  return n.toLocaleString('en-IN');
}

interface AdminTokenUsagePanelProps {
  refreshSignal?: number;
}

export function AdminTokenUsagePanel({ refreshSignal = 0 }: AdminTokenUsagePanelProps) {
  const [data, setData] = useState<TokenUsageApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedUserKey, setSelectedUserKey] = useState<string>('all');
  const [searchText, setSearchText] = useState('');

  const loadTokenUsage = useCallback(async (userKey = selectedUserKey) => {
    setLoading(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setError('Sign in again with your admin account to view token usage.');
        return;
      }
      const query =
        userKey && userKey !== 'all' ? `?userKey=${encodeURIComponent(userKey)}` : '';
      const resp = await fetch(`/api/admin/token-usage${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await resp.json()) as TokenUsageApiResponse;
      if (!resp.ok) {
        setError(json.error || 'Unable to load token usage.');
        return;
      }
      setData(json);
    } catch {
      setError('Unable to reach server token usage endpoint.');
    } finally {
      setLoading(false);
    }
  }, [selectedUserKey]);

  useEffect(() => {
    void loadTokenUsage(selectedUserKey);
  }, [loadTokenUsage, selectedUserKey, refreshSignal]);

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = searchText.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.label.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.uid || '').toLowerCase().includes(q) ||
        u.tier.toLowerCase().includes(q),
    );
  }, [data?.users, searchText]);

  const activeUserDetail = useMemo(() => {
    if (selectedUserKey === 'all') return null;
    return data?.selectedUser || data?.users.find((u) => u.key === selectedUserKey) || null;
  }, [data, selectedUserKey]);

  return (
    <section className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#C5A46D]" />
            <h2 className="font-serif text-2xl font-bold">AI Token Usage by User</h2>
          </div>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-2xl">
            {data?.sourceNote ||
              'Verified token counts reported directly by Gemini API responses (in-memory since last server start).'}
            {data?.trackingStartedAt && (
              <>
                {' '}
                Tracking since{' '}
                <span className="font-medium">
                  {new Date(data.trackingStartedAt).toLocaleString('en-IN')}
                </span>
                .
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadTokenUsage(selectedUserKey)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-60 self-start"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          <span>Refresh Usage</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-4 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
          <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Total Tokens</div>
          <div className="font-serif text-2xl font-bold mt-1 tabular-nums">
            {data ? fmt(data.totals.totalTokens) : '—'}
          </div>
          <div className="text-[10px] text-[#8A6D3B] dark:text-[#D6AD65] mt-0.5">
            {data ? `${fmt(data.totals.totalRequests)} requests · Verified` : 'Loading...'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
          <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Avg Tokens / User</div>
          <div className="font-serif text-2xl font-bold mt-1 tabular-nums">
            {data ? fmt(data.totals.avgTokensPerUser) : '—'}
          </div>
          <div className="text-[10px] text-[#292722]/60 dark:text-[#F6F0E5]/60 mt-0.5">
            {data ? `${data.totals.activeUsers} active user${data.totals.activeUsers === 1 ? '' : 's'}` : 'Loading...'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
          <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Avg Tokens / Request</div>
          <div className="font-serif text-2xl font-bold mt-1 tabular-nums">
            {data ? fmt(data.totals.avgTokensPerRequest) : '—'}
          </div>
          <div className="text-[10px] text-[#292722]/60 dark:text-[#F6F0E5]/60 mt-0.5">
            Across chat & trip tools
          </div>
        </div>

        <div className="p-4 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
          <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Input / Output</div>
          <div className="font-serif text-lg font-bold mt-1 tabular-nums">
            {data ? `${fmt(data.totals.totalInputTokens)} / ${fmt(data.totals.totalOutputTokens)}` : '—'}
          </div>
          <div className="text-[10px] text-[#292722]/60 dark:text-[#F6F0E5]/60 mt-0.5">
            Prompt vs response tokens
          </div>
        </div>
      </div>

      {/* User Picker & Search Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22">
          <Search className="w-4 h-4 text-[#C5A46D] shrink-0" />
          <input
            type="text"
            placeholder="Filter users by email, UID, or tier..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-[#C5A46D] shrink-0" />
          <select
            aria-label="Inspect particular user token usage"
            value={selectedUserKey}
            onChange={(e) => setSelectedUserKey(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-medium"
          >
            <option value="all">All Users (overview)</option>
            {(data?.users || []).map((u) => (
              <option key={u.key} value={u.key}>
                {u.label} — {fmt(u.totalTokens)} tokens
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Selected User Detail Card */}
      {activeUserDetail && (
        <div className="p-5 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#C5A46D]/60 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                Selected User · {activeUserDetail.tier}
              </div>
              <h3 className="font-serif text-xl font-bold">{activeUserDetail.label}</h3>
              {activeUserDetail.uid && (
                <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60 font-mono">
                  UID: {activeUserDetail.uid}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedUserKey('all')}
              className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
            >
              Show all users
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Total Tokens</div>
              <div className="font-bold text-base mt-0.5 tabular-nums">{fmt(activeUserDetail.totalTokens)}</div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Input / Output</div>
              <div className="font-bold text-sm mt-0.5 tabular-nums">
                {fmt(activeUserDetail.inputTokens)} / {fmt(activeUserDetail.outputTokens)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Requests</div>
              <div className="font-bold text-base mt-0.5 tabular-nums">{fmt(activeUserDetail.requests)}</div>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22">
              <div className="text-[#292722]/60 dark:text-[#F6F0E5]/60">Avg / Request</div>
              <div className="font-bold text-base mt-0.5 tabular-nums">{fmt(activeUserDetail.avgTokensPerRequest)}</div>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold">Breakdown by Feature</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(Object.entries(activeUserDetail.byRoute) as Array<[RouteKey, RouteBreakdown]>).map(
                ([route, stats]) => (
                  <div
                    key={route}
                    className="p-3 rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5]/50 dark:border-[#D6AD65]/22 space-y-0.5"
                  >
                    <div className="font-semibold">{ROUTE_LABELS[route] || route}</div>
                    <div className="text-[#292722]/75 dark:text-[#F6F0E5]/75 tabular-nums">
                      {fmt(stats.totalTokens)} tokens · {stats.requests} req
                    </div>
                    <div className="text-[10px] text-[#292722]/55 dark:text-[#F6F0E5]/55 tabular-nums">
                      In: {fmt(stats.inputTokens)} · Out: {fmt(stats.outputTokens)}
                    </div>
                  </div>
                ),
              )}
            </div>
            <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
              Last model: {activeUserDetail.lastModel} · Last active:{' '}
              {new Date(activeUserDetail.lastActiveAt).toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {/* Per-User Table */}
      {loading && !data ? (
        <div className="py-8 text-center text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
          Loading token usage...
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="p-8 rounded-xl bg-[#F6F0E5]/50 dark:bg-[#11100E]/86 border border-[#D8C5A5]/50 dark:border-[#D6AD65]/22 text-center text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 space-y-1">
          <div className="font-semibold">
            {data && data.users.length > 0
              ? 'No users match your search filter.'
              : 'No token usage recorded yet in this server session.'}
          </div>
          <p>
            Send a chat message or generate an itinerary to see verified per-user token counts appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 rounded-xl">
          <table className="w-full text-xs text-left min-w-[640px]">
            <thead className="bg-[#F6F0E5]/80 dark:bg-[#11100E]/86 text-[#292722]/75 dark:text-[#F6F0E5]/75">
              <tr>
                <th className="py-2.5 px-3 font-semibold">User</th>
                <th className="py-2.5 px-3 font-semibold">Tier</th>
                <th className="py-2.5 px-3 font-semibold text-right">Requests</th>
                <th className="py-2.5 px-3 font-semibold text-right">Input</th>
                <th className="py-2.5 px-3 font-semibold text-right">Output</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                <th className="py-2.5 px-3 font-semibold text-right">Avg / Req</th>
                <th className="py-2.5 px-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8C5A5]/40 dark:divide-[#3A352C]">
              {filteredUsers.map((u) => {
                const isSelected = u.key === selectedUserKey;
                return (
                  <tr
                    key={u.key}
                    className={
                      isSelected
                        ? 'bg-[#C5A46D]/15 dark:bg-[#C5A46D]/10'
                        : 'hover:bg-[#F6F0E5]/40 dark:hover:bg-[#171612]/60'
                    }
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-semibold truncate max-w-[220px]" title={u.label}>
                        {u.label}
                      </div>
                      <div className="text-[10px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                        {new Date(u.lastActiveAt).toLocaleTimeString('en-IN')} · {ROUTE_LABELS[u.lastRoute] || u.lastRoute}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 capitalize">{u.tier}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{fmt(u.requests)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{fmt(u.inputTokens)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{fmt(u.outputTokens)}</td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums">{fmt(u.totalTokens)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{fmt(u.avgTokensPerRequest)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedUserKey(isSelected ? 'all' : u.key)}
                        className="font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
                      >
                        {isSelected ? 'Clear' : 'Inspect'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
