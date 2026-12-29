import {
  ExpenseSplit,
  GroupExpense,
  GroupMember,
  MemberBalance,
  SettlementTransfer,
  TripGroup,
} from '../types/group';
import { formatMoney } from './budget';

function toMinorUnits(amount: number): number {
  return Math.round(amount * 100);
}

function fromMinorUnits(minor: number): number {
  return minor / 100;
}

/**
 * Splits an amount equally across memberIds using integer minor units (paise/cents)
 * so the sum of returned splits ALWAYS equals the exact input amount.
 */
export function computeEqualSplits(amount: number, memberIds: string[]): ExpenseSplit[] {
  if (memberIds.length === 0 || !Number.isFinite(amount) || amount <= 0) {
    return [];
  }
  const totalMinor = toMinorUnits(amount);
  const baseMinor = Math.floor(totalMinor / memberIds.length);
  const remainder = totalMinor - baseMinor * memberIds.length;

  return memberIds.map((memberId, idx) => ({
    memberId,
    amount: fromMinorUnits(baseMinor + (idx < remainder ? 1 : 0)),
  }));
}

/**
 * Validates exact split amounts in minor units so they reconcile strictly to the expense total.
 */
export function validateExactSplits(
  amount: number,
  splits: ExpenseSplit[],
): { valid: boolean; diff: number; normalized: ExpenseSplit[] } {
  const totalMinor = toMinorUnits(amount);
  const normalized = splits
    .filter((s) => s.amount > 0)
    .map((s) => ({
      memberId: s.memberId,
      amount: fromMinorUnits(toMinorUnits(s.amount)),
    }));
  const sumMinor = normalized.reduce((acc, s) => acc + toMinorUnits(s.amount), 0);
  const diffMinor = totalMinor - sumMinor;
  return {
    valid: normalized.length > 0 && diffMinor === 0,
    diff: fromMinorUnits(diffMinor),
    normalized,
  };
}

/**
 * Computes exact per-member paid totals, share totals, and net balance (paid - share).
 * Positive net balance means the member should receive money; negative means they owe.
 */
export function computeGroupBalances(
  members: GroupMember[],
  expenses: GroupExpense[],
): {
  totalSpent: number;
  balances: MemberBalance[];
} {
  const paidMap = new Map<string, number>();
  const shareMap = new Map<string, number>();
  const nameMap = new Map<string, string>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    shareMap.set(m.id, 0);
    nameMap.set(m.id, m.name);
  }

  let totalMinor = 0;

  for (const exp of expenses) {
    const expMinor = toMinorUnits(exp.amount);
    totalMinor += expMinor;
    paidMap.set(exp.paidByMemberId, (paidMap.get(exp.paidByMemberId) || 0) + expMinor);
    for (const sp of exp.splits) {
      shareMap.set(sp.memberId, (shareMap.get(sp.memberId) || 0) + toMinorUnits(sp.amount));
    }
  }

  // Ensure any historical member referenced by older expenses still appears
  const allIds = Array.from(new Set([...members.map((m) => m.id), ...paidMap.keys(), ...shareMap.keys()]));

  const balances: MemberBalance[] = allIds.map((memberId) => {
    const paidMinor = paidMap.get(memberId) || 0;
    const shareMinor = shareMap.get(memberId) || 0;
    return {
      memberId,
      name: nameMap.get(memberId) || 'Former member',
      paidTotal: fromMinorUnits(paidMinor),
      shareTotal: fromMinorUnits(shareMinor),
      netBalance: fromMinorUnits(paidMinor - shareMinor),
    };
  });

  return {
    totalSpent: fromMinorUnits(totalMinor),
    balances,
  };
}

/**
 * Computes a minimal greedy list of settlement transfers ("who owes whom") using integer minor units.
 */
export function computeMinimalSettlements(balances: MemberBalance[]): SettlementTransfer[] {
  const creditors: Array<{ memberId: string; name: string; minor: number }> = [];
  const debtors: Array<{ memberId: string; name: string; minor: number }> = [];

  for (const b of balances) {
    const minor = toMinorUnits(b.netBalance);
    if (minor > 0) creditors.push({ memberId: b.memberId, name: b.name, minor });
    if (minor < 0) debtors.push({ memberId: b.memberId, name: b.name, minor: -minor });
  }

  creditors.sort((a, b) => b.minor - a.minor);
  debtors.sort((a, b) => b.minor - a.minor);

  const transfers: SettlementTransfer[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const cred = creditors[ci];
    const debt = debtors[di];
    const settleMinor = Math.min(cred.minor, debt.minor);
    if (settleMinor > 0) {
      transfers.push({
        fromMemberId: debt.memberId,
        fromName: debt.name,
        toMemberId: cred.memberId,
        toName: cred.name,
        amount: fromMinorUnits(settleMinor),
      });
    }
    cred.minor -= settleMinor;
    debt.minor -= settleMinor;
    if (cred.minor === 0) ci += 1;
    if (debt.minor === 0) di += 1;
  }

  return transfers;
}

function hashStringHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Produces a deterministic, Firestore-safe settlement document ID for a directed member pair.
 */
export function buildSettlementId(fromMemberId: string, toMemberId: string): string {
  const safeFrom = fromMemberId.replace(/[^a-zA-Z0-9_\-]/g, '');
  const safeTo = toMemberId.replace(/[^a-zA-Z0-9_\-]/g, '');
  const combined = `set_${safeFrom}__${safeTo}`;
  if (combined.length <= 128) return combined;
  const digest = hashStringHex(`${fromMemberId}::${toMemberId}`);
  return `set_${safeFrom.slice(0, 50)}__${safeTo.slice(0, 50)}_${digest}`;
}

export function buildExpenseSummaryText(
  group: TripGroup,
  expenses: GroupExpense[],
  totalSpent: number,
  balances: MemberBalance[],
  settlements: SettlementTransfer[],
  paidSettlementIds?: Set<string>,
): string {
  const lines: string[] = [
    `Taverse AI — Trip Expense Summary`,
    `Group: ${group.name}${group.destination ? ` (${group.destination})` : ''}`,
    `Currency: ${group.currency}`,
    `Total Spent: ${formatMoney(totalSpent, group.currency)}`,
    `Expenses Recorded: ${expenses.length}`,
    '',
    'Balances:',
    ...balances.map((b) => {
      const sign = b.netBalance > 0 ? '+' : '';
      return `- ${b.name}: Paid ${formatMoney(b.paidTotal, group.currency)}, Share ${formatMoney(
        b.shareTotal,
        group.currency,
      )}, Net ${sign}${formatMoney(b.netBalance, group.currency)}`;
    }),
    '',
    'Suggested Settlements:',
  ];

  if (settlements.length === 0) {
    lines.push('- Everyone is settled up.');
  } else {
    for (const s of settlements) {
      const sid = buildSettlementId(s.fromMemberId, s.toMemberId);
      const tag = paidSettlementIds?.has(sid) ? ' [PAID]' : ' [PENDING]';
      lines.push(`- ${s.fromName} pays ${s.toName}: ${formatMoney(s.amount, group.currency)}${tag}`);
    }
  }

  if (expenses.length > 0) {
    lines.push('', 'Expense Log:');
    for (const e of expenses) {
      const payer = group.members.find((m) => m.id === e.paidByMemberId)?.name || 'Unknown';
      lines.push(
        `- ${e.expenseDate} · ${e.title}: ${formatMoney(e.amount, group.currency)} (paid by ${payer}, ${e.splitType} split)`,
      );
    }
  }

  return lines.join('\n');
}
