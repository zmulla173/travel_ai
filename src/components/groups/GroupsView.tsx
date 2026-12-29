import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Download,
  Edit3,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { EASE_LUXURY, ScrollReveal } from '../motion/MotionPrimitives';
import { SupportedCurrency } from '../../types/account';
import { BUDGET_CATEGORIES, BudgetCategory, CURRENCY_OPTIONS } from '../../types/trip';
import {
  ExpenseSplitType,
  GroupExpense,
  GroupMember,
  GroupSettlement,
  TripGroup,
} from '../../types/group';
import {
  addGroupExpense,
  createTripGroup,
  deleteGroupExpense,
  deleteTripGroup,
  listGroupExpenses,
  listGroupSettlementsSafe,
  listUserGroups,
  updateTripGroup,
  upsertGroupSettlement,
} from '../../features/groups/groupRepository';
import {
  buildExpenseSummaryText,
  buildSettlementId,
  computeEqualSplits,
  computeGroupBalances,
  computeMinimalSettlements,
  validateExactSplits,
} from '../../lib/expenses';
import { formatMoney, triggerFileDownload } from '../../lib/budget';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { generateSafeId } from '../../lib/validation';
import {
  AnimatedCounter,
  ChartSegment,
  ComparisonBarItem,
  ContributionBars,
  LUXURY_CHART_PALETTE,
  MemberAvatarStack,
  resolveCoverPhotoUrl,
  SpendDonutChart,
  ToastStack,
  useKarnatakaPhotoMap,
  useToastQueue,
} from '../common/TravelOsPrimitives';

interface GroupsViewProps {
  onOpenAuth: (mode?: 'signin' | 'register') => void;
}

interface ActivityFeedItem {
  id: string;
  kind: 'expense' | 'settlement-paid' | 'settlement-pending';
  title: string;
  subtitle: string;
  amount: number;
  dateLabel: string;
  sortKey: number;
}

function toTimestampMs(value: unknown, fallbackIso?: string): number {
  if (value && typeof value === 'object') {
    const maybeTs = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000;
    }
  }
  if (fallbackIso) {
    const parsed = Date.parse(fallbackIso);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function formatShortDate(iso: string): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return iso;
  }
}

export function GroupsView({ onOpenAuth }: GroupsViewProps) {
  const { user, profile, isVerified, authReady } = useAuth();
  const { t } = useLanguage();
  const prefersReduced = useReducedMotion();
  const { toasts, push: pushToast, dismiss: dismissToast } = useToastQueue();
  const photoMap = useKarnatakaPhotoMap();
  const canUse = Boolean(authReady && user && isVerified && profile);

  const [groups, setGroups] = useState<TripGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [expenses, setExpenses] = useState<GroupExpense[]>([]);
  const [settlementRecords, setSettlementRecords] = useState<GroupSettlement[]>([]);
  const [settlementsRulesPending, setSettlementsRulesPending] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [updatingSettlementId, setUpdatingSettlementId] = useState<string | null>(null);

  // Interactive ledger filters
  const [selectedCategory, setSelectedCategory] = useState<BudgetCategory | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Group modal (create or edit)
  const [groupModal, setGroupModal] = useState<{
    mode: 'create' | 'edit';
    name: string;
    destination: string;
    currency: SupportedCurrency;
    members: GroupMember[];
    newMemberName: string;
  } | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);

  // Add Expense modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<BudgetCategory>('food');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expPaidBy, setExpPaidBy] = useState('');
  const [expSplitType, setExpSplitType] = useState<ExpenseSplitType>('equal');
  const [expEqualSelected, setExpEqualSelected] = useState<string[]>([]);
  const [expExactAmounts, setExpExactAmounts] = useState<Record<string, string>>({});
  const [expNote, setExpNote] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);
  const [confirmDeleteExpId, setConfirmDeleteExpId] = useState<string | null>(null);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) || null,
    [groups, activeGroupId],
  );

  // Keyboard Escape handler for modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (expenseModalOpen && !savingExpense) setExpenseModalOpen(false);
        if (groupModal && !savingGroup) setGroupModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expenseModalOpen, savingExpense, groupModal, savingGroup]);

  const loadGroups = useCallback(async () => {
    if (!canUse || !user) return;
    setLoadingGroups(true);
    setError(null);
    try {
      const list = await listUserGroups(user.uid);
      setGroups(list);
      setActiveGroupId((prev) =>
        prev && list.some((g) => g.id === prev) ? prev : list[0]?.id || null,
      );
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setLoadingGroups(false);
    }
  }, [canUse, user]);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  const loadGroupDetails = useCallback(async (groupId: string | null) => {
    if (!groupId || !canUse) {
      setExpenses([]);
      setSettlementRecords([]);
      setSettlementsRulesPending(false);
      return;
    }
    setLoadingDetails(true);
    setError(null);
    try {
      const [expList, settlementRes] = await Promise.all([
        listGroupExpenses(groupId),
        listGroupSettlementsSafe(groupId),
      ]);
      setExpenses(expList);
      setSettlementRecords(settlementRes.settlements);
      setSettlementsRulesPending(settlementRes.rulesPending);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setLoadingDetails(false);
    }
  }, [canUse]);

  useEffect(() => {
    setConfirmDeleteGroup(false);
    setConfirmDeleteExpId(null);
    setSelectedCategory(null);
    setSearchQuery('');
    void loadGroupDetails(activeGroupId);
  }, [activeGroupId, loadGroupDetails]);

  const { totalSpent, balances } = useMemo(
    () =>
      activeGroup
        ? computeGroupBalances(activeGroup.members, expenses)
        : { totalSpent: 0, balances: [] },
    [activeGroup, expenses],
  );

  const settlements = useMemo(() => computeMinimalSettlements(balances), [balances]);

  const settlementRecordMap = useMemo(() => {
    const map = new Map<string, GroupSettlement>();
    for (const rec of settlementRecords) {
      map.set(rec.id, rec);
    }
    return map;
  }, [settlementRecords]);

  const paidSettlementIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of settlements) {
      const id = buildSettlementId(s.fromMemberId, s.toMemberId);
      const rec = settlementRecordMap.get(id);
      if (rec && rec.status === 'paid') {
        set.add(id);
      }
    }
    return set;
  }, [settlements, settlementRecordMap]);

  const pendingSettlementAmount = useMemo(() => {
    return settlements.reduce((sum, s) => {
      const id = buildSettlementId(s.fromMemberId, s.toMemberId);
      return paidSettlementIds.has(id) ? sum : sum + s.amount;
    }, 0);
  }, [settlements, paidSettlementIds]);

  const categorySegments = useMemo<ChartSegment[]>(() => {
    const totals = new Map<BudgetCategory, { amount: number; count: number }>();
    for (const exp of expenses) {
      const prev = totals.get(exp.category) || { amount: 0, count: 0 };
      totals.set(exp.category, { amount: prev.amount + exp.amount, count: prev.count + 1 });
    }
    const result: ChartSegment[] = [];
    BUDGET_CATEGORIES.forEach((cat, idx) => {
      const entry = totals.get(cat.key);
      if (!entry || entry.amount <= 0) return;
      result.push({
        key: cat.key,
        label: cat.label,
        value: Math.round(entry.amount * 100) / 100,
        color: LUXURY_CHART_PALETTE[idx % LUXURY_CHART_PALETTE.length],
        meta: `${entry.count} ${entry.count === 1 ? 'entry' : 'entries'}`,
      });
    });
    return result.sort((a, b) => b.value - a.value);
  }, [expenses]);

  const contributionBars = useMemo<ComparisonBarItem[]>(() => {
    if (!activeGroup) return [];
    return balances.map((b) => {
      const rounded = Math.round(b.netBalance * 100) / 100;
      const tone = rounded > 0 ? 'positive' : rounded < 0 ? 'negative' : 'neutral';
      const trailingLabel =
        rounded > 0
          ? `+${formatMoney(rounded, activeGroup.currency)}`
          : rounded < 0
            ? `−${formatMoney(Math.abs(rounded), activeGroup.currency)}`
            : 'Settled';
      return {
        key: b.memberId,
        label: b.name,
        primaryValue: b.paidTotal,
        secondaryValue: b.shareTotal,
        subLabel: `Paid ${formatMoney(b.paidTotal, activeGroup.currency)}`,
        trailingLabel,
        trailingTone: tone,
        color: '#C5A46D',
      };
    });
  }, [activeGroup, balances]);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    if (activeGroup) {
      for (const m of activeGroup.members) {
        map.set(m.id, m.name);
      }
    }
    return map;
  }, [activeGroup]);

  const activityFeed = useMemo<ActivityFeedItem[]>(() => {
    if (!activeGroup) return [];
    const items: ActivityFeedItem[] = [];

    for (const exp of expenses) {
      const payer = memberNameById.get(exp.paidByMemberId) || 'Former member';
      items.push({
        id: `exp-${exp.id}`,
        kind: 'expense',
        title: exp.title,
        subtitle: `Paid by ${payer} · ${exp.splitType === 'equal' ? 'Equal' : 'Exact'} split`,
        amount: exp.amount,
        dateLabel: formatShortDate(exp.expenseDate),
        sortKey: toTimestampMs(exp.createdAt, exp.expenseDate),
      });
    }

    for (const rec of settlementRecords) {
      const fromName = memberNameById.get(rec.fromMemberId) || 'Member';
      const toName = memberNameById.get(rec.toMemberId) || 'Member';
      const dateIso = rec.status === 'paid' ? rec.settledAt : '';
      items.push({
        id: `set-${rec.id}`,
        kind: rec.status === 'paid' ? 'settlement-paid' : 'settlement-pending',
        title: rec.status === 'paid' ? 'Settlement marked paid' : 'Settlement reopened',
        subtitle: `${fromName} → ${toName}`,
        amount: rec.amount,
        dateLabel: dateIso ? formatShortDate(dateIso) : 'Updated',
        sortKey: toTimestampMs(rec.updatedAt, dateIso),
      });
    }

    return items.sort((a, b) => b.sortKey - a.sortKey).slice(0, 8);
  }, [activeGroup, expenses, settlementRecords, memberNameById]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (selectedCategory && exp.category !== selectedCategory) return false;
      if (!q) return true;
      const payer = (memberNameById.get(exp.paidByMemberId) || '').toLowerCase();
      const catLabel = (
        BUDGET_CATEGORIES.find((c) => c.key === exp.category)?.label || exp.category
      ).toLowerCase();
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.note.toLowerCase().includes(q) ||
        payer.includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [expenses, selectedCategory, searchQuery, memberNameById]);

  const activeGroupCover = useMemo(
    () => (activeGroup ? resolveCoverPhotoUrl(activeGroup.destination || activeGroup.name, photoMap) : ''),
    [activeGroup, photoMap],
  );

  // Live exact split reconciliation helper for Add Expense modal
  const exactSplitCheck = useMemo(() => {
    if (!activeGroup) return { sum: 0, diff: 0, valid: false };
    const total = Number(expAmount) || 0;
    const sum = activeGroup.members.reduce((acc, m) => acc + (Number(expExactAmounts[m.id]) || 0), 0);
    const diff = Math.round((total - sum) * 100) / 100;
    return {
      sum: Math.round(sum * 100) / 100,
      diff,
      valid: total > 0 && Math.abs(diff) < 0.005,
    };
  }, [activeGroup, expAmount, expExactAmounts]);

  const openCreateGroupModal = () => {
    setGroupModal({
      mode: 'create',
      name: '',
      destination: '',
      currency: profile?.currency || 'INR',
      members: [{ id: generateSafeId('mem'), name: profile?.displayName || 'You' }],
      newMemberName: '',
    });
    setError(null);
  };

  const openEditGroupModal = () => {
    if (!activeGroup) return;
    setGroupModal({
      mode: 'edit',
      name: activeGroup.name,
      destination: activeGroup.destination,
      currency: activeGroup.currency,
      members: [...activeGroup.members],
      newMemberName: '',
    });
    setError(null);
  };

  const handleAddMemberToDraft = () => {
    if (!groupModal) return;
    const clean = groupModal.newMemberName.trim();
    if (!clean || groupModal.members.length >= 15) return;
    setGroupModal({
      ...groupModal,
      members: [...groupModal.members, { id: generateSafeId('mem'), name: clean.slice(0, 60) }],
      newMemberName: '',
    });
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupModal || !user) return;
    if (!groupModal.name.trim()) {
      setError('Please enter a group name.');
      return;
    }
    if (groupModal.members.length === 0) {
      setError('Add at least one traveller to split expenses.');
      return;
    }

    setSavingGroup(true);
    setError(null);
    try {
      if (groupModal.mode === 'create') {
        const created = await createTripGroup(user.uid, {
          name: groupModal.name,
          destination: groupModal.destination,
          currency: groupModal.currency,
          members: groupModal.members,
        });
        setGroupModal(null);
        await loadGroups();
        setActiveGroupId(created.id);
        pushToast(`Created group "${created.name}"`, 'success');
      } else if (activeGroup) {
        await updateTripGroup(activeGroup, {
          name: groupModal.name,
          destination: groupModal.destination,
          currency: groupModal.currency,
          members: groupModal.members,
        });
        setGroupModal(null);
        await loadGroups();
        pushToast('Group details updated', 'success');
      }
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setError(msg);
      pushToast(msg, 'error');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!activeGroup) return;
    const removedName = activeGroup.name;
    setError(null);
    try {
      await deleteTripGroup(activeGroup.id);
      setConfirmDeleteGroup(false);
      await loadGroups();
      pushToast(`Deleted group "${removedName}"`, 'info');
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setError(msg);
      pushToast(msg, 'error');
    }
  };

  const openAddExpenseModal = () => {
    if (!activeGroup) return;
    const allIds = activeGroup.members.map((m) => m.id);
    setExpTitle('');
    setExpCategory('food');
    setExpAmount('');
    setExpDate(new Date().toISOString().slice(0, 10));
    setExpPaidBy(allIds[0] || '');
    setExpSplitType('equal');
    setExpEqualSelected(allIds);
    setExpExactAmounts({});
    setExpNote('');
    setError(null);
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !user) return;
    const numericAmount = Number(expAmount);
    if (!expTitle.trim()) {
      setError('Please enter a short description for the expense.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }

    let finalSplits;
    if (expSplitType === 'equal') {
      if (expEqualSelected.length === 0) {
        setError('Select at least one traveller for an equal split.');
        return;
      }
      finalSplits = computeEqualSplits(numericAmount, expEqualSelected);
    } else {
      const candidate = activeGroup.members.map((m) => ({
        memberId: m.id,
        amount: Number(expExactAmounts[m.id] || 0),
      }));
      const check = validateExactSplits(numericAmount, candidate);
      if (!check.valid) {
        setError(
          `Exact split amounts must add up to ${formatMoney(numericAmount, activeGroup.currency)} (difference: ${formatMoney(
            Math.abs(check.diff),
            activeGroup.currency,
          )}).`,
        );
        return;
      }
      finalSplits = check.normalized;
    }

    setSavingExpense(true);
    setError(null);
    try {
      await addGroupExpense(user.uid, activeGroup.id, {
        title: expTitle,
        category: expCategory,
        amount: numericAmount,
        paidByMemberId: expPaidBy || activeGroup.members[0].id,
        splitType: expSplitType,
        splits: finalSplits,
        note: expNote,
        expenseDate: expDate,
      });
      setExpenseModalOpen(false);
      await loadGroupDetails(activeGroup.id);
      pushToast(`Logged ${formatMoney(numericAmount, activeGroup.currency)} for ${expTitle.trim()}`, 'success');
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setError(msg);
      pushToast(msg, 'error');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string, title: string) => {
    if (!activeGroup) return;
    setError(null);
    try {
      await deleteGroupExpense(activeGroup.id, expenseId);
      setConfirmDeleteExpId(null);
      await loadGroupDetails(activeGroup.id);
      pushToast(`Removed "${title}"`, 'info');
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setError(msg);
      pushToast(msg, 'error');
    }
  };

  const handleToggleSettlementStatus = async (
    fromMemberId: string,
    fromName: string,
    toMemberId: string,
    toName: string,
    amount: number,
    currentlyPaid: boolean,
  ) => {
    if (!activeGroup || !user) return;
    if (settlementsRulesPending) {
      pushToast('Publish updated firestore.rules in Firebase Console to save payment statuses.', 'info');
      return;
    }
    const settlementId = buildSettlementId(fromMemberId, toMemberId);
    const nextStatus = currentlyPaid ? 'pending' : 'paid';
    setUpdatingSettlementId(settlementId);
    setError(null);
    try {
      const saved = await upsertGroupSettlement(user.uid, activeGroup.id, {
        fromMemberId,
        toMemberId,
        amount,
        status: nextStatus,
        note: '',
        settledAt: nextStatus === 'paid' ? new Date().toISOString() : '',
      });
      setSettlementRecords((prev) => {
        const idx = prev.findIndex((r) => r.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next;
        }
        return [...prev, saved];
      });
      pushToast(
        nextStatus === 'paid'
          ? `Marked ${fromName} → ${toName} as paid`
          : `Reopened ${fromName} → ${toName}`,
        nextStatus === 'paid' ? 'success' : 'info',
      );
    } catch (err) {
      const msg = getFriendlyFirestoreMessage(err);
      setError(msg);
      pushToast(msg, 'error');
    } finally {
      setUpdatingSettlementId(null);
    }
  };

  const handleCopySummary = async () => {
    if (!activeGroup) return;
    const text = buildExpenseSummaryText(
      activeGroup,
      expenses,
      totalSpent,
      balances,
      settlements,
      paidSettlementIds,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      pushToast('Expense summary copied to clipboard', 'success');
      window.setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      triggerFileDownload(
        `${activeGroup.name.toLowerCase().replace(/\s+/g, '-')}-expenses.txt`,
        text,
        'text/plain',
      );
      pushToast('Summary downloaded as text file', 'info');
    }
  };

  const handleExportSummary = () => {
    if (!activeGroup) return;
    const text = buildExpenseSummaryText(
      activeGroup,
      expenses,
      totalSpent,
      balances,
      settlements,
      paidSettlementIds,
    );
    triggerFileDownload(
      `${activeGroup.name.toLowerCase().replace(/\s+/g, '-')}-expenses.txt`,
      text,
      'text/plain',
    );
    pushToast('Exported expense summary', 'success');
  };

  if (!canUse) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#C5A46D]/15 border border-[#C5A46D]/30 text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-balance">
          Groups & Shared Expenses
        </h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/70 leading-relaxed">
          Sign in with a verified account to create trip groups, log shared expenses, track paid settlements, and calculate exact who-owes-whom balances in integer minor units.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth(user ? 'register' : 'signin')}
          className="px-6 py-2.5 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b5935a] transition-colors cursor-pointer"
        >
          {user ? 'Create Verified Account' : 'Sign In'}
        </button>
      </div>
    );
  }

  const settledCount = paidSettlementIds.size;
  const totalSettlements = settlements.length;
  const settlementProgress = totalSettlements > 0 ? settledCount / totalSettlements : 1;

  return (
    <div className="min-h-screen bg-transparent transition-colors">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10 space-y-8">
        {/* Top Command Header */}
        <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#D8C5A5]/60 dark:border-[#D6AD65]/18">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8A6D3B] dark:text-[#D6AD65]">
              {t.groups.eyebrow}
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#18181B] dark:text-[#F3EFE8]">
              {t.groups.title}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#292722]/65 dark:text-[#F6F0E5]/60 max-w-xl leading-relaxed">
              Collaborative trip ledger reconciled in integer minor units (paise/cents), with persisted settlement statuses synced to your account.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeGroup && (
              <button
                type="button"
                onClick={openAddExpenseModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/28 bg-white dark:bg-[#11100E]/86 text-[#18181B] dark:text-[#F3EFE8] text-xs font-semibold hover:border-[#C5A46D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />
                <span>Add Expense</span>
              </button>
            )}
            <button
              type="button"
              onClick={openCreateGroupModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Trip Group</span>
            </button>
          </div>
        </ScrollReveal>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-500/30 text-xs text-rose-900 dark:text-rose-200 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="leading-snug">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                void loadGroups();
                void loadGroupDetails(activeGroupId);
              }}
              className="text-[11px] font-semibold underline underline-offset-2 shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Group Selector Deck — Horizontal Cover Cards */}
        <section aria-label="Your trip groups" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#292722]/60 dark:text-[#F6F0E5]/55">
              Your Groups · {groups.length}
            </h2>
          </div>

          {loadingGroups ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-36 rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/60 dark:border-[#D6AD65]/18 taverse-skeleton-shimmer"
                />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/80 dark:border-[#D6AD65]/18 p-10 sm:p-14 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#C5A46D]/15 text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                Launch your first shared trip ledger
              </h3>
              <p className="text-xs sm:text-sm text-[#292722]/65 dark:text-[#F6F0E5]/60 max-w-md mx-auto leading-relaxed">
                Add companions by name (no account required for them), log shared stays, food, and cabs, and reconcile minimal settlements automatically.
              </p>
              <button
                type="button"
                onClick={openCreateGroupModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Group</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {groups.map((grp) => {
                const isSelected = grp.id === activeGroupId;
                const coverUrl = resolveCoverPhotoUrl(grp.destination || grp.name, photoMap);
                return (
                  <motion.button
                    key={grp.id}
                    type="button"
                    whileHover={prefersReduced ? undefined : { y: -2 }}
                    transition={{ duration: 0.2, ease: EASE_LUXURY }}
                    onClick={() => setActiveGroupId(grp.id)}
                    className={`group relative h-36 rounded-2xl overflow-hidden text-left border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#C5A46D] ring-1 ring-[#C5A46D]/60 shadow-[0_14px_32px_-12px_rgba(197,164,109,0.28)]'
                        : 'border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 hover:border-[#C5A46D]/60'
                    }`}
                  >
                    {coverUrl ? (
                      <img
                        src={coverUrl}
                        alt={grp.destination || grp.name}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-[#23211D] via-[#1B1A1C] to-[#111113]" />
                    )}
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-[#0E0E10]/92 via-[#0E0E10]/55 to-[#0E0E10]/25"
                      aria-hidden="true"
                    />
                    <div className="relative h-full p-4 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E3C996]">
                          {grp.currency} · {grp.members.length}{' '}
                          {grp.members.length === 1 ? 'traveller' : 'travellers'}
                        </span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-[#C5A46D] text-[#141416] flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-serif text-xl font-semibold text-[#F6F0E5] leading-tight truncate">
                            {grp.name}
                          </div>
                          <div className="text-[11px] text-[#F6F0E5]/70 truncate mt-0.5">
                            {grp.destination || 'Shared trip group'}
                          </div>
                        </div>
                        <MemberAvatarStack
                          names={grp.members.map((m) => m.name)}
                          max={3}
                          size="xs"
                        />
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Group Workspace */}
        <AnimatePresence mode="wait">
          {activeGroup && (
            <motion.div
              key={activeGroup.id}
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: prefersReduced ? 0 : 0.28, ease: EASE_LUXURY }}
              className="space-y-6"
            >
              {/* Cinematic Group Banner */}
              <section className="relative rounded-3xl overflow-hidden border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 bg-[#161618]">
                {activeGroupCover ? (
                  <img
                    src={activeGroupCover}
                    alt={activeGroup.destination || activeGroup.name}
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                  />
                ) : (
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(197,164,109,0.18),transparent_60%),linear-gradient(135deg,#1C1B19_0%,#111113_100%)]" />
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#101012]/95 via-[#101012]/80 to-[#101012]/55"
                  aria-hidden="true"
                />

                <div className="relative p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-3 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium uppercase tracking-[0.16em] text-[#DFC492]">
                      <span>{activeGroup.currency} Ledger</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeGroup.destination || 'No destination set'}
                      </span>
                    </div>
                    <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F6F0E5] tracking-tight leading-tight">
                      {activeGroup.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <MemberAvatarStack
                        names={activeGroup.members.map((m) => m.name)}
                        max={6}
                        size="sm"
                      />
                      <span className="text-xs text-[#F6F0E5]/75">
                        {activeGroup.members.map((m) => m.name).join(', ')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopySummary()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[#F6F0E5] text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedNotice ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedNotice ? 'Copied' : 'Copy Summary'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportSummary}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[#F6F0E5] text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export TXT</span>
                    </button>
                    <button
                      type="button"
                      onClick={openEditGroupModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[#F6F0E5] text-xs font-medium backdrop-blur-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    {!confirmDeleteGroup ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGroup(true)}
                        aria-label="Delete group"
                        className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl bg-white/8 hover:bg-rose-500/25 border border-white/15 hover:border-rose-400/50 text-[#F6F0E5]/85 hover:text-rose-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteGroup()}
                          className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGroup(false)}
                          className="px-2.5 py-2 rounded-xl bg-white/10 border border-white/20 text-[#F6F0E5] text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Single-Elevation KPI Strip */}
              <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-5 space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                    Total Group Spend
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    <AnimatedCounter
                      value={totalSpent}
                      format={(v) => formatMoney(v, activeGroup.currency)}
                    />
                  </div>
                  <div className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                    Reconciled in {activeGroup.currency}
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-5 space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                    Avg Per Traveller
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    <AnimatedCounter
                      value={
                        activeGroup.members.length > 0
                          ? totalSpent / activeGroup.members.length
                          : 0
                      }
                      format={(v) => formatMoney(v, activeGroup.currency)}
                    />
                  </div>
                  <div className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                    Across {activeGroup.members.length} member
                    {activeGroup.members.length === 1 ? '' : 's'}
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-5 space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                    Pending Settlements
                  </div>
                  <div
                    className={`font-serif text-2xl sm:text-3xl font-semibold ${
                      pendingSettlementAmount > 0
                        ? 'text-[#8A6D3B] dark:text-[#E0BE80]'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    <AnimatedCounter
                      value={pendingSettlementAmount}
                      format={(v) => formatMoney(v, activeGroup.currency)}
                    />
                  </div>
                  <div className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50 tabular-nums">
                    {totalSettlements === 0
                      ? 'All balanced'
                      : `${settledCount} of ${totalSettlements} marked paid`}
                  </div>
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-5 space-y-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                    Recorded Entries
                  </div>
                  <div className="font-serif text-2xl sm:text-3xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    <AnimatedCounter value={expenses.length} />
                  </div>
                  <div className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                    {categorySegments.length}{' '}
                    {categorySegments.length === 1 ? 'category' : 'categories'} used
                  </div>
                </div>
              </section>

              {/* Analytics Band: Interactive Donut + Member Contributions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                        Spend Breakdown
                      </h3>
                      <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 mt-0.5">
                        Click a category slice or row to filter the expense ledger below.
                      </p>
                    </div>
                    {selectedCategory && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategory(null)}
                        className="text-[11px] font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline shrink-0 cursor-pointer"
                      >
                        Clear filter
                      </button>
                    )}
                  </div>

                  {loadingDetails ? (
                    <div className="h-44 rounded-2xl bg-[#F6F0E5]/60 dark:bg-white/[0.04] taverse-skeleton-shimmer" />
                  ) : (
                    <SpendDonutChart
                      segments={categorySegments}
                      totalLabel="Group Total"
                      formatValue={(v) => formatMoney(v, activeGroup.currency)}
                      selectedKey={selectedCategory}
                      onSelectKey={(k) => setSelectedCategory(k as BudgetCategory | null)}
                      emptyMessage="Log an expense to see your interactive category breakdown."
                    />
                  )}
                </section>

                <section className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-5">
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8] flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-[#C5A46D]" />
                      <span>Contributions & Balances</span>
                    </h3>
                    <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 mt-0.5">
                      Compare what each traveller paid against their exact share.
                    </p>
                  </div>

                  {loadingDetails ? (
                    <div className="h-44 rounded-2xl bg-[#F6F0E5]/60 dark:bg-white/[0.04] taverse-skeleton-shimmer" />
                  ) : (
                    <ContributionBars
                      items={contributionBars}
                      primaryLegend="Total Paid"
                      secondaryLegend="Fair Share"
                      formatValue={(v) => formatMoney(v, activeGroup.currency)}
                      emptyMessage="No balances yet. Add an expense to calculate contributions."
                    />
                  )}
                </section>
              </div>

              {/* Settlements Deck + Activity Feed */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                        Settlements
                      </h3>
                      <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 mt-0.5">
                        Minimal transfers to settle all balances. Paid statuses are saved to your group ledger.
                      </p>
                    </div>
                    {totalSettlements > 0 && (
                      <div className="text-right tabular-nums">
                        <div className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65]">
                          {settledCount}/{totalSettlements} settled
                        </div>
                        <div className="w-28 h-1.5 rounded-full bg-[#E8DFCE]/70 dark:bg-white/10 overflow-hidden mt-1.5">
                          <motion.div
                            className="h-full bg-emerald-500 rounded-full origin-left"
                            initial={prefersReduced ? false : { scaleX: 0 }}
                            animate={{ scaleX: settlementProgress }}
                            transition={{ duration: prefersReduced ? 0 : 0.45, ease: EASE_LUXURY }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {settlementsRulesPending && !loadingDetails && (
                    <div className="mb-3 rounded-xl border border-[#C5A46D]/35 bg-[#C5A46D]/10 px-3.5 py-2.5 text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80 leading-relaxed">
                      Suggested transfers below are live from your saved expenses. To save{' '}
                      <span className="font-semibold">Paid / Pending</span> statuses, publish the
                      updated <span className="font-mono text-[11px]">firestore.rules</span> file in
                      Firebase Console for project{' '}
                      <span className="font-mono text-[11px]">gen-lang-client-0043190902</span>.
                    </div>
                  )}

                  {loadingDetails ? (
                    <div className="space-y-2.5">
                      {[0, 1].map((i) => (
                        <div
                          key={i}
                          className="h-16 rounded-2xl bg-[#F6F0E5]/60 dark:bg-white/[0.04] taverse-skeleton-shimmer"
                        />
                      ))}
                    </div>
                  ) : settlements.length === 0 ? (
                    <div className="py-10 text-center space-y-2 rounded-2xl bg-[#F6F0E5]/50 dark:bg-white/[0.03] border border-dashed border-[#D8C5A5]/70 dark:border-[#D6AD65]/18">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                      <div className="text-sm font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                        Everyone is settled up
                      </div>
                      <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55">
                        Zero pending transfers right now.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {settlements.map((s) => {
                        const sid = buildSettlementId(s.fromMemberId, s.toMemberId);
                        const rec = settlementRecordMap.get(sid);
                        const isPaid = rec?.status === 'paid';
                        const isBusy = updatingSettlementId === sid;
                        return (
                          <motion.li
                            key={sid}
                            layout
                            transition={{ duration: prefersReduced ? 0 : 0.25, ease: EASE_LUXURY }}
                            className={`p-4 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isPaid
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-500/30'
                                : 'bg-[#F6F0E5]/55 dark:bg-[#080807] border-[#D8C5A5]/65 dark:border-[#D6AD65]/18'
                            }`}
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                                  {s.fromName}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#C5A46D] shrink-0" />
                                <span className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                                  {s.toName}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/55 flex items-center gap-1.5">
                                {isPaid ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                    <span>
                                      Marked paid
                                      {rec?.settledAt ? ` · ${formatShortDate(rec.settledAt)}` : ''}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3 h-3 text-[#C5A46D]" />
                                    <span>Pending settlement</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <span
                                className={`font-serif text-xl font-semibold tabular-nums ${
                                  isPaid
                                    ? 'line-through opacity-65 text-[#18181B] dark:text-[#F3EFE8]'
                                    : 'text-[#18181B] dark:text-[#F3EFE8]'
                                }`}
                              >
                                {formatMoney(s.amount, activeGroup.currency)}
                              </span>

                              <button
                                type="button"
                                disabled={isBusy || settlementsRulesPending}
                                title={
                                  settlementsRulesPending
                                    ? 'Publish updated firestore.rules to save payment statuses'
                                    : undefined
                                }
                                onClick={() =>
                                  void handleToggleSettlementStatus(
                                    s.fromMemberId,
                                    s.fromName,
                                    s.toMemberId,
                                    s.toName,
                                    s.amount,
                                    isPaid,
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                  isPaid
                                    ? 'border border-[#D8C5A5] dark:border-[#D6AD65]/28 bg-white dark:bg-[#11100E]/86 text-[#292722] dark:text-[#F6F0E5]/85 hover:border-[#C5A46D]'
                                    : 'bg-[#C5A46D] text-[#141416] hover:bg-[#b8955d]'
                                }`}
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isPaid ? (
                                  <RotateCcw className="w-3.5 h-3.5" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                <span>{isPaid ? 'Reopen' : 'Mark Paid'}</span>
                              </button>
                            </div>
                          </motion.li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Recent Group Activity Feed (100% real data) */}
                <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-5">
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8] flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#C5A46D]" />
                      <span>Recent Activity</span>
                    </h3>
                    <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 mt-0.5">
                      Latest recorded expenses and settlement updates.
                    </p>
                  </div>

                  {loadingDetails ? (
                    <div className="space-y-3">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="h-12 rounded-xl bg-[#F6F0E5]/60 dark:bg-white/[0.04] taverse-skeleton-shimmer"
                        />
                      ))}
                    </div>
                  ) : activityFeed.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 space-y-2">
                      <Compass className="w-5 h-5 text-[#C5A46D] mx-auto opacity-80" />
                      <p>Activity will appear here as soon as you log an expense.</p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#D8C5A5]/45 dark:divide-white/[0.07]">
                      {activityFeed.map((item) => (
                        <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                                item.kind === 'settlement-paid'
                                  ? 'bg-emerald-500'
                                  : item.kind === 'settlement-pending'
                                    ? 'bg-[#7A8DA3]'
                                    : 'bg-[#C5A46D]'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/55 truncate">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-semibold text-[#18181B] dark:text-[#F3EFE8] tabular-nums">
                              {formatMoney(item.amount, activeGroup.currency)}
                            </div>
                            <div className="text-[10px] text-[#292722]/50 dark:text-[#F6F0E5]/45">
                              {item.dateLabel}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Searchable & Filterable Shared Expense Ledger */}
              <section className="rounded-3xl bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                      Shared Expense Ledger
                    </h3>
                    <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 mt-0.5 tabular-nums">
                      Showing {filteredExpenses.length} of {expenses.length}{' '}
                      {expenses.length === 1 ? 'entry' : 'entries'}
                      {selectedCategory
                        ? ` · Filtered by ${
                            BUDGET_CATEGORIES.find((c) => c.key === selectedCategory)?.label ||
                            selectedCategory
                          }`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 sm:flex-initial sm:w-56">
                      <Search className="w-3.5 h-3.5 text-[#292722]/45 dark:text-[#F6F0E5]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search ledger..."
                        aria-label="Search expenses"
                        className="w-full pl-8 pr-3 py-2 min-h-[38px] rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 text-xs text-[#18181B] dark:text-[#F3EFE8] focus:outline-none focus:border-[#C5A46D]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={openAddExpenseModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Expense</span>
                    </button>
                  </div>
                </div>

                {/* Category Filter Bar */}
                {expenses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedCategory === null
                          ? 'bg-[#18181B] text-[#F6F0E5] dark:bg-[#D6AD65] dark:text-[#080807]'
                          : 'bg-[#F6F0E5]/60 dark:bg-white/[0.04] text-[#292722]/75 dark:text-[#F6F0E5]/70 hover:bg-[#E8DFCE]/70 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      All
                    </button>
                    {categorySegments.map((seg) => {
                      const active = selectedCategory === seg.key;
                      return (
                        <button
                          key={seg.key}
                          type="button"
                          onClick={() =>
                            setSelectedCategory(active ? null : (seg.key as BudgetCategory))
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#18181B] text-[#F6F0E5] dark:bg-[#D6AD65] dark:text-[#080807]'
                              : 'bg-[#F6F0E5]/60 dark:bg-white/[0.04] text-[#292722]/75 dark:text-[#F6F0E5]/70 hover:bg-[#E8DFCE]/70 dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          {seg.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {loadingDetails ? (
                  <div className="space-y-2">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-14 rounded-xl bg-[#F6F0E5]/60 dark:bg-white/[0.04] taverse-skeleton-shimmer"
                      />
                    ))}
                  </div>
                ) : expenses.length === 0 ? (
                  <div className="py-12 text-center rounded-2xl bg-[#F6F0E5]/45 dark:bg-white/[0.02] border border-dashed border-[#D8C5A5]/70 dark:border-[#D6AD65]/18 space-y-3">
                    <Sparkles className="w-6 h-6 text-[#C5A46D] mx-auto" />
                    <div className="text-sm font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                      No expenses recorded yet
                    </div>
                    <p className="text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 max-w-sm mx-auto">
                      Tap Add Expense to log your first stay, meal, cab, or ticket and compute instant balances.
                    </p>
                  </div>
                ) : filteredExpenses.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#292722]/60 dark:text-[#F6F0E5]/55 space-y-2">
                    <p>No expenses match your current filter.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSearchQuery('');
                      }}
                      className="font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-2 px-2">
                    <table className="w-full text-left border-collapse min-w-[640px]">
                      <thead>
                        <tr className="border-b border-[#D8C5A5]/55 dark:border-[#D6AD65]/18 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#292722]/55 dark:text-[#F6F0E5]/50">
                          <th className="py-2.5 pr-4">Expense</th>
                          <th className="py-2.5 px-3">Category</th>
                          <th className="py-2.5 px-3">Paid By</th>
                          <th className="py-2.5 px-3">Split</th>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3 text-right">Amount</th>
                          <th className="py-2.5 pl-3 text-right w-20">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D8C5A5]/40 dark:divide-white/[0.06] text-xs">
                        {filteredExpenses.map((exp) => {
                          const payer = memberNameById.get(exp.paidByMemberId) || 'Former member';
                          const catLabel =
                            BUDGET_CATEGORIES.find((c) => c.key === exp.category)?.label ||
                            exp.category;
                          return (
                            <tr
                              key={exp.id}
                              className="group hover:bg-[#F6F0E5]/45 dark:hover:bg-white/[0.03] transition-colors"
                            >
                              <td className="py-3.5 pr-4 min-w-[180px]">
                                <div className="font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                                  {exp.title}
                                </div>
                                {exp.note && (
                                  <div className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/50 truncate max-w-xs mt-0.5">
                                    {exp.note}
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-3 text-[#292722]/75 dark:text-[#F6F0E5]/70 whitespace-nowrap">
                                {catLabel}
                              </td>
                              <td className="py-3.5 px-3 font-medium text-[#18181B] dark:text-[#F3EFE8] whitespace-nowrap">
                                {payer}
                              </td>
                              <td className="py-3.5 px-3 text-[#292722]/65 dark:text-[#F6F0E5]/60 whitespace-nowrap">
                                {exp.splitType === 'equal' ? 'Equal' : 'Exact'} · {exp.splits.length}
                              </td>
                              <td className="py-3.5 px-3 text-[#292722]/65 dark:text-[#F6F0E5]/60 tabular-nums whitespace-nowrap">
                                {formatShortDate(exp.expenseDate)}
                              </td>
                              <td className="py-3.5 px-3 text-right font-serif text-base font-semibold text-[#18181B] dark:text-[#F3EFE8] tabular-nums whitespace-nowrap">
                                {formatMoney(exp.amount, activeGroup.currency)}
                              </td>
                              <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                                {confirmDeleteExpId === exp.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteExpense(exp.id, exp.title)}
                                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteExpId(null)}
                                      className="px-1.5 py-1 rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/28 text-[10px] cursor-pointer"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label={`Delete ${exp.title}`}
                                    onClick={() => setConfirmDeleteExpId(exp.id)}
                                    className="p-1.5 rounded-lg border border-transparent hover:border-rose-400/50 hover:text-rose-600 dark:hover:text-rose-400 text-[#292722]/50 dark:text-[#F6F0E5]/45 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Group Create/Edit Modal */}
      <AnimatePresence>
        {groupModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.08 : 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !savingGroup) setGroupModal(null);
            }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.form
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_LUXURY }}
              onSubmit={(e) => void handleSaveGroup(e)}
              className="bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65]">
                    Shared Ledger
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    {groupModal.mode === 'create' ? 'New Trip Group' : 'Edit Group'}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close group modal"
                  onClick={() => setGroupModal(null)}
                  className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#18181B] dark:text-[#F3EFE8]">
                  Group Name
                </span>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={groupModal.name}
                  onChange={(e) => setGroupModal({ ...groupModal, name: e.target.value })}
                  placeholder="e.g. Coorg Coffee Escape"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:border-[#C5A46D]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#18181B] dark:text-[#F3EFE8]">
                    Destination (optional)
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={groupModal.destination}
                    onChange={(e) => setGroupModal({ ...groupModal, destination: e.target.value })}
                    placeholder="e.g. Coorg"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#18181B] dark:text-[#F3EFE8]">
                    Currency
                  </span>
                  <select
                    value={groupModal.currency}
                    onChange={(e) =>
                      setGroupModal({
                        ...groupModal,
                        currency: e.target.value as SupportedCurrency,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium block text-[#18181B] dark:text-[#F3EFE8]">
                  Travellers ({groupModal.members.length}/15)
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={groupModal.newMemberName}
                    onChange={(e) =>
                      setGroupModal({ ...groupModal, newMemberName: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMemberToDraft();
                      }
                    }}
                    placeholder="Add companion name..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                  />
                  <button
                    type="button"
                    onClick={handleAddMemberToDraft}
                    className="px-3.5 py-2.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/28 text-xs font-semibold hover:border-[#C5A46D] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                  {groupModal.members.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] text-xs"
                    >
                      <span className="font-medium">{m.name}</span>
                      {groupModal.members.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${m.name}`}
                          onClick={() =>
                            setGroupModal({
                              ...groupModal,
                              members: groupModal.members.filter((item) => item.id !== m.id),
                            })
                          }
                          className="text-[#292722]/50 dark:text-[#F6F0E5]/50 hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGroupModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/28 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] disabled:opacity-60 cursor-pointer"
                >
                  {savingGroup ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{savingGroup ? 'Saving...' : 'Save Group'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Expense Modal */}
      <AnimatePresence>
        {expenseModalOpen && activeGroup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0.08 : 0.18 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !savingExpense) setExpenseModalOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.form
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: prefersReduced ? 0 : 0.22, ease: EASE_LUXURY }}
              onSubmit={(e) => void handleSaveExpense(e)}
              className="bg-white dark:bg-[#11100E]/86 rounded-3xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8A6D3B] dark:text-[#D6AD65]">
                    {activeGroup.name}
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    Add Shared Expense
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Close expense modal"
                  onClick={() => setExpenseModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#18181B] dark:text-[#F3EFE8]">
                  Description
                </span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="e.g. Estate dinner & filter coffee"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:border-[#C5A46D]"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Amount ({activeGroup.currency})</span>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs tabular-nums focus:outline-none focus:border-[#C5A46D]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium">Date</span>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                  />
                </label>

                <label className="block space-y-1.5 col-span-2 sm:col-span-1">
                  <span className="text-xs font-medium">Category</span>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as BudgetCategory)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                  >
                    {BUDGET_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Paid By</span>
                <select
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                >
                  {activeGroup.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl p-0.5 bg-[#F6F0E5]/80 dark:bg-[#0B0A08] border border-[#D8C5A5]/60 dark:border-[#D6AD65]/18">
                    <button
                      type="button"
                      onClick={() => setExpSplitType('equal')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        expSplitType === 'equal'
                          ? 'bg-[#18181B] text-[#F6F0E5] dark:bg-[#D6AD65] dark:text-[#080807]'
                          : 'text-[#292722]/70 dark:text-[#F6F0E5]/70'
                      }`}
                    >
                      Equal Split
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpSplitType('exact')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        expSplitType === 'exact'
                          ? 'bg-[#18181B] text-[#F6F0E5] dark:bg-[#D6AD65] dark:text-[#080807]'
                          : 'text-[#292722]/70 dark:text-[#F6F0E5]/70'
                      }`}
                    >
                      Exact Amounts
                    </button>
                  </div>

                  {expSplitType === 'exact' && Number(expAmount) > 0 && (
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        exactSplitCheck.valid
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {exactSplitCheck.valid
                        ? 'Matches total'
                        : `${exactSplitCheck.diff > 0 ? 'Remaining' : 'Over'}: ${formatMoney(
                            Math.abs(exactSplitCheck.diff),
                            activeGroup.currency,
                          )}`}
                    </span>
                  )}
                  {expSplitType === 'equal' &&
                    Number(expAmount) > 0 &&
                    expEqualSelected.length > 0 && (
                      <span className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60 tabular-nums">
                        ≈{' '}
                        {formatMoney(
                          Number(expAmount) / expEqualSelected.length,
                          activeGroup.currency,
                        )}{' '}
                        each
                      </span>
                    )}
                </div>

                {expSplitType === 'equal' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {activeGroup.members.map((m) => {
                      const checked = expEqualSelected.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className={`flex items-center gap-2.5 text-xs px-3 py-2 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#C5A46D]/12 border-[#C5A46D]/45'
                              : 'bg-[#F6F0E5]/45 dark:bg-[#0B0A08] border-transparent'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            className="accent-[#C5A46D]"
                            onChange={() =>
                              setExpEqualSelected((prev) =>
                                checked ? prev.filter((id) => id !== m.id) : [...prev, m.id],
                              )
                            }
                          />
                          <span className="font-medium truncate">{m.name}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeGroup.members.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl bg-[#F6F0E5]/55 dark:bg-[#0B0A08]"
                      >
                        <span className="font-medium">{m.name}</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={expExactAmounts[m.id] || ''}
                          onChange={(e) =>
                            setExpExactAmounts((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }))
                          }
                          className="w-28 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#11100E]/86 border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-right text-xs tabular-nums focus:outline-none focus:border-[#C5A46D]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium">Note (optional)</span>
                <input
                  type="text"
                  maxLength={240}
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  placeholder="Receipt reference or note..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#0B0A08] border border-[#D8C5A5]/80 dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:border-[#C5A46D]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/28 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A46D] text-[#141416] text-xs font-semibold hover:bg-[#b8955d] disabled:opacity-60 cursor-pointer"
                >
                  {savingExpense ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{savingExpense ? 'Saving...' : 'Save Expense'}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
