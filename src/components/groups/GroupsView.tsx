import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Copy,
  FileText,
  Loader2,
  Lock,
  Plus,
  Save,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ScrollReveal } from '../motion/MotionPrimitives';
import { SupportedCurrency } from '../../types/account';
import { BUDGET_CATEGORIES, BudgetCategory, CURRENCY_OPTIONS } from '../../types/trip';
import {
  ExpenseSplitType,
  GroupExpense,
  GroupMember,
  TripGroup,
} from '../../types/group';
import {
  addGroupExpense,
  createTripGroup,
  deleteGroupExpense,
  deleteTripGroup,
  listGroupExpenses,
  listUserGroups,
  updateTripGroup,
} from '../../features/groups/groupRepository';
import {
  buildExpenseSummaryText,
  computeEqualSplits,
  computeGroupBalances,
  computeMinimalSettlements,
  validateExactSplits,
} from '../../lib/expenses';
import { formatMoney, triggerFileDownload } from '../../lib/budget';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { generateSafeId } from '../../lib/validation';

interface GroupsViewProps {
  onOpenAuth: (mode?: 'signin' | 'register') => void;
}

export function GroupsView({ onOpenAuth }: GroupsViewProps) {
  const { user, profile, isVerified, authReady } = useAuth();
  const { t } = useLanguage();
  const canUse = Boolean(authReady && user && isVerified && profile);

  const [groups, setGroups] = useState<TripGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [expenses, setExpenses] = useState<GroupExpense[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);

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

  const loadExpenses = useCallback(async (groupId: string | null) => {
    if (!groupId || !canUse) {
      setExpenses([]);
      return;
    }
    setLoadingExpenses(true);
    setError(null);
    try {
      const list = await listGroupExpenses(groupId);
      setExpenses(list);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setLoadingExpenses(false);
    }
  }, [canUse]);

  useEffect(() => {
    setConfirmDeleteGroup(false);
    setConfirmDeleteExpId(null);
    void loadExpenses(activeGroupId);
  }, [activeGroupId, loadExpenses]);

  const { totalSpent, balances } = useMemo(
    () =>
      activeGroup
        ? computeGroupBalances(activeGroup.members, expenses)
        : { totalSpent: 0, balances: [] },
    [activeGroup, expenses],
  );

  const settlements = useMemo(() => computeMinimalSettlements(balances), [balances]);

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
      } else if (activeGroup) {
        await updateTripGroup(activeGroup, {
          name: groupModal.name,
          destination: groupModal.destination,
          currency: groupModal.currency,
          members: groupModal.members,
        });
        setGroupModal(null);
        await loadGroups();
      }
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!activeGroup) return;
    setError(null);
    try {
      await deleteTripGroup(activeGroup.id);
      setConfirmDeleteGroup(false);
      await loadGroups();
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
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
      await loadExpenses(activeGroup.id);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!activeGroup) return;
    setError(null);
    try {
      await deleteGroupExpense(activeGroup.id, expenseId);
      setConfirmDeleteExpId(null);
      await loadExpenses(activeGroup.id);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    }
  };

  const handleCopySummary = async () => {
    if (!activeGroup) return;
    const text = buildExpenseSummaryText(activeGroup, expenses, totalSpent, balances, settlements);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      window.setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      triggerFileDownload(`${activeGroup.name.toLowerCase().replace(/\s+/g, '-')}-expenses.txt`, text, 'text/plain');
    }
  };

  const handleExportSummary = () => {
    if (!activeGroup) return;
    const text = buildExpenseSummaryText(activeGroup, expenses, totalSpent, balances, settlements);
    triggerFileDownload(`${activeGroup.name.toLowerCase().replace(/\s+/g, '-')}-expenses.txt`, text, 'text/plain');
  };

  if (!canUse) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#24221D] text-[#8A6D3B] dark:text-[#C5A46D] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Groups & Shared Expenses</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75 leading-relaxed">
          Sign in with a verified account to create trip groups, log shared expenses, and calculate exact who-owes-whom settlements deterministically.
        </p>
        <button
          type="button"
          onClick={() => onOpenAuth(user ? 'register' : 'signin')}
          className="px-6 py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
        >
          {user ? 'Create Verified Account' : 'Sign In'}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
      <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#C5A46D]">
            {t.groups.eyebrow}
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">{t.groups.title}</h1>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-xl">
            Every total, equal share, and settlement transfer is computed in integer minor units (paise/cents) so balances always reconcile exactly.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateGroupModal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Trip Group</span>
        </button>
      </ScrollReveal>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-700/25 text-xs text-red-900 dark:text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Group list */}
        <aside className="lg:col-span-3 bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60 px-2">
            Your Groups ({groups.length})
          </div>
          {loadingGroups ? (
            <div className="space-y-2 px-1 py-2">
              <div className="h-12 rounded-xl bg-[#F4F3EF] dark:bg-[#171612] taverse-skeleton-shimmer" />
              <div className="h-12 rounded-xl bg-[#F4F3EF] dark:bg-[#171612] taverse-skeleton-shimmer" />
            </div>
          ) : groups.length === 0 ? (
            <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 px-2 py-3 leading-relaxed">
              No trip groups yet. Create one to start splitting stays, food, cabs, and tickets with friends or family.
            </p>
          ) : (
            <ul className="space-y-1">
              {groups.map((grp) => (
                <li key={grp.id}>
                  <button
                    type="button"
                    onClick={() => setActiveGroupId(grp.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors ${
                      activeGroupId === grp.id
                        ? 'bg-[#D8C5A5]/35 dark:bg-[#171612] border border-[#C5A46D]/60'
                        : 'hover:bg-[#F6F0E5]/70 dark:hover:bg-[#171612]/60 border border-transparent'
                    }`}
                  >
                    <div className="font-semibold text-xs truncate">{grp.name}</div>
                    <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60 truncate">
                      {grp.members.length} traveller{grp.members.length === 1 ? '' : 's'} · {grp.currency}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Right: Active group details */}
        <div className="lg:col-span-9 space-y-6">
          {!activeGroup ? (
            <div className="bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] rounded-3xl p-12 text-center space-y-4">
              <Users className="w-8 h-8 text-[#C5A46D] mx-auto" />
              <h2 className="font-serif text-2xl font-bold">Start a shared trip ledger</h2>
              <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-md mx-auto">
                Add companions by name (they do not need an account), record who paid for each expense, and share the exact settlement summary.
              </p>
              <button
                type="button"
                onClick={openCreateGroupModal}
                className="px-5 py-2.5 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
              >
                Create First Group
              </button>
            </div>
          ) : (
            <>
              {/* Header & Actions */}
              <section className="bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] rounded-3xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-bold">{activeGroup.name}</h2>
                    <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-1">
                      {activeGroup.destination ? `${activeGroup.destination} · ` : ''}
                      {activeGroup.members.map((m) => m.name).join(', ')}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopySummary()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#3A352C] text-xs font-semibold hover:border-[#C5A46D]"
                    >
                      {copiedNotice ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedNotice ? 'Copied' : 'Copy Summary'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportSummary}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#3A352C] text-xs font-semibold hover:border-[#C5A46D]"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={openEditGroupModal}
                      className="px-3 py-2 rounded-xl border border-[#D8C5A5] dark:border-[#3A352C] text-xs font-semibold hover:border-[#C5A46D]"
                    >
                      Edit Group
                    </button>
                    {!confirmDeleteGroup ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGroup(true)}
                        aria-label="Delete group"
                        className="p-2 rounded-xl border border-[#D8C5A5] dark:border-[#3A352C] hover:border-red-500 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDeleteGroup()}
                          className="px-2.5 py-1.5 rounded-lg bg-red-700 text-white text-[11px] font-semibold"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGroup(false)}
                          className="px-2 py-1.5 rounded-lg border border-[#D8C5A5] text-[11px]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Deterministic KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#D8C5A5]/50 dark:border-[#3A352C]">
                  <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#171612]">
                    <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                      Total Spent
                    </div>
                    <div className="font-serif text-2xl font-bold mt-1">
                      {formatMoney(totalSpent, activeGroup.currency)}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#171612]">
                    <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                      Avg per Traveller
                    </div>
                    <div className="font-serif text-2xl font-bold mt-1">
                      {formatMoney(
                        activeGroup.members.length > 0 ? totalSpent / activeGroup.members.length : 0,
                        activeGroup.currency,
                      )}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#F6F0E5]/60 dark:bg-[#171612]">
                    <div className="text-[11px] uppercase tracking-wider text-[#292722]/60 dark:text-[#F6F0E5]/60">
                      Expenses Logged
                    </div>
                    <div className="font-serif text-2xl font-bold mt-1">{expenses.length}</div>
                  </div>
                </div>
              </section>

              {/* Balances & Settlements */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] rounded-3xl p-6 space-y-4">
                  <h3 className="font-serif text-xl font-bold flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-[#C5A46D]" />
                    <span>Member Balances</span>
                  </h3>
                  <ul className="divide-y divide-[#D8C5A5]/45 dark:divide-[#3A352C]">
                    {balances.map((b) => (
                      <li key={b.memberId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold">{b.name}</div>
                          <div className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                            Paid {formatMoney(b.paidTotal, activeGroup.currency)} · Share{' '}
                            {formatMoney(b.shareTotal, activeGroup.currency)}
                          </div>
                        </div>
                        <div
                          className={`font-semibold ${
                            b.netBalance > 0
                              ? 'text-emerald-800 dark:text-emerald-300'
                              : b.netBalance < 0
                              ? 'text-red-800 dark:text-red-300'
                              : 'text-[#292722]/60 dark:text-[#F6F0E5]/60'
                          }`}
                        >
                          {b.netBalance > 0
                            ? `+${formatMoney(b.netBalance, activeGroup.currency)}`
                            : formatMoney(b.netBalance, activeGroup.currency)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] rounded-3xl p-6 space-y-4">
                  <h3 className="font-serif text-xl font-bold">Suggested Settlements</h3>
                  {settlements.length === 0 ? (
                    <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                      Everyone is settled up right now.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {settlements.map((s, idx) => (
                        <li
                          key={`${s.fromMemberId}-${s.toMemberId}-${idx}`}
                          className="p-3 rounded-xl bg-[#F6F0E5]/65 dark:bg-[#171612] border border-[#D8C5A5]/60 dark:border-[#3A352C] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold truncate">{s.fromName}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#C5A46D] shrink-0" />
                            <span className="font-semibold truncate">{s.toName}</span>
                          </div>
                          <span className="font-serif font-bold text-sm shrink-0">
                            {formatMoney(s.amount, activeGroup.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {/* Expense Log */}
              <section className="bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-serif text-xl font-bold">Expense Log</h3>
                  <button
                    type="button"
                    onClick={openAddExpenseModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Expense</span>
                  </button>
                </div>

                {loadingExpenses ? (
                  <div className="flex items-center gap-2 text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 py-4">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Loading expenses...</span>
                  </div>
                ) : expenses.length === 0 ? (
                  <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 py-3">
                    No expenses logged yet. Tap <strong>Add Expense</strong> to record your first shared cost.
                  </p>
                ) : (
                  <div className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                    {expenses.map((exp) => {
                      const payer =
                        activeGroup.members.find((m) => m.id === exp.paidByMemberId)?.name ||
                        'Former member';
                      const catLabel =
                        BUDGET_CATEGORIES.find((c) => c.key === exp.category)?.label || exp.category;
                      return (
                        <div
                          key={exp.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="font-semibold text-sm">{exp.title}</div>
                            <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
                              {exp.expenseDate} · {catLabel} · Paid by <strong>{payer}</strong> ·{' '}
                              {exp.splitType === 'equal' ? 'Equal split' : 'Exact split'} ({exp.splits.length}{' '}
                              {exp.splits.length === 1 ? 'person' : 'people'})
                            </div>
                            {exp.note && (
                              <div className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                                {exp.note}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-serif text-lg font-bold">
                              {formatMoney(exp.amount, activeGroup.currency)}
                            </span>
                            {confirmDeleteExpId === exp.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteExpense(exp.id)}
                                  className="px-2 py-1 rounded bg-red-700 text-white text-[10px] font-semibold"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteExpId(null)}
                                  className="px-1.5 py-1 rounded border border-[#D8C5A5] text-[10px]"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Delete ${exp.title}`}
                                onClick={() => setConfirmDeleteExpId(exp.id)}
                                className="p-1.5 rounded-lg border border-[#D8C5A5]/70 dark:border-[#3A352C] hover:border-red-400 hover:text-red-600"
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
              </section>
            </>
          )}
        </div>
      </div>

      {/* Group Create/Edit Modal */}
      {groupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveGroup(e)}
            className="bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#3A352C] max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold">
                {groupModal.mode === 'create' ? 'New Trip Group' : 'Edit Group'}
              </h3>
              <button
                type="button"
                aria-label="Close group modal"
                onClick={() => setGroupModal(null)}
                className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-[#171612]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium">Group Name</span>
              <input
                type="text"
                required
                maxLength={100}
                value={groupModal.name}
                onChange={(e) => setGroupModal({ ...groupModal, name: e.target.value })}
                placeholder="e.g. Udaipur Winter Friends"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium">Destination (optional)</span>
                <input
                  type="text"
                  maxLength={120}
                  value={groupModal.destination}
                  onChange={(e) => setGroupModal({ ...groupModal, destination: e.target.value })}
                  placeholder="e.g. Udaipur"
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Currency</span>
                <select
                  value={groupModal.currency}
                  onChange={(e) =>
                    setGroupModal({
                      ...groupModal,
                      currency: e.target.value as SupportedCurrency,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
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
              <span className="text-xs font-medium block">
                Travellers ({groupModal.members.length}/15)
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={groupModal.newMemberName}
                  onChange={(e) => setGroupModal({ ...groupModal, newMemberName: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMemberToDraft();
                    }
                  }}
                  placeholder="Add companion name..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddMemberToDraft}
                  className="px-3 py-2 rounded-xl border border-[#D8C5A5] text-xs font-semibold hover:border-[#C5A46D]"
                >
                  Add
                </button>
              </div>
              <ul className="space-y-1 max-h-40 overflow-y-auto">
                {groupModal.members.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#F6F0E5]/60 dark:bg-[#171612] text-xs"
                  >
                    <span>{m.name}</span>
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
                        className="text-[#292722]/50 hover:text-red-600"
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
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingGroup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingGroup ? 'Saving...' : 'Save Group'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Expense Modal */}
      {expenseModalOpen && activeGroup && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveExpense(e)}
            className="bg-white dark:bg-[#24221D] rounded-3xl border border-[#D8C5A5] dark:border-[#3A352C] max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold">Add Shared Expense</h3>
              <button
                type="button"
                aria-label="Close expense modal"
                onClick={() => setExpenseModalOpen(false)}
                className="p-2 rounded-xl hover:bg-[#F6F0E5] dark:hover:bg-[#171612]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium">Description</span>
              <input
                type="text"
                required
                maxLength={120}
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. Lake Pichola boat ride & snacks"
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-sm"
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium">Amount ({activeGroup.currency})</span>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Date</span>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
                />
              </label>

              <label className="block space-y-1 col-span-2 sm:col-span-1">
                <span className="text-xs font-medium">Category</span>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as BudgetCategory)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
                >
                  {BUDGET_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium">Paid By</span>
              <select
                value={expPaidBy}
                onChange={(e) => setExpPaidBy(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
              >
                {activeGroup.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExpSplitType('equal')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    expSplitType === 'equal'
                      ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#C5A46D] dark:text-[#171612]'
                      : 'border-[#D8C5A5] dark:border-[#3A352C]'
                  }`}
                >
                  Equal Split
                </button>
                <button
                  type="button"
                  onClick={() => setExpSplitType('exact')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    expSplitType === 'exact'
                      ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#C5A46D] dark:text-[#171612]'
                      : 'border-[#D8C5A5] dark:border-[#3A352C]'
                  }`}
                >
                  Exact Amounts
                </button>
              </div>

              {expSplitType === 'equal' ? (
                <div className="space-y-1.5">
                  {activeGroup.members.map((m) => {
                    const checked = expEqualSelected.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-[#F6F0E5]/55 dark:bg-[#171612] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setExpEqualSelected((prev) =>
                              checked ? prev.filter((id) => id !== m.id) : [...prev, m.id],
                            )
                          }
                        />
                        <span>{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {activeGroup.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 text-xs px-3 py-1.5 rounded-lg bg-[#F6F0E5]/55 dark:bg-[#171612]"
                    >
                      <span>{m.name}</span>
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
                        className="w-28 px-2 py-1 rounded-lg bg-white dark:bg-[#24221D] border border-[#D8C5A5] dark:border-[#3A352C] text-right text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium">Note (optional)</span>
              <input
                type="text"
                maxLength={240}
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder="Receipt reference or note..."
                className="w-full px-3 py-2 rounded-xl bg-[#F6F0E5]/60 dark:bg-[#171612] border border-[#D8C5A5] dark:border-[#3A352C] text-xs"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#D8C5A5] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExpense}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingExpense ? 'Saving...' : 'Save Expense'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
