import { SupportedCurrency } from './account';
import { BudgetCategory } from './trip';

export interface GroupMember {
  id: string;
  name: string;
}

export interface TripGroup {
  id: string;
  ownerId: string;
  memberUids: string[];
  name: string;
  destination: string;
  currency: SupportedCurrency;
  members: GroupMember[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExpenseSplitType = 'equal' | 'exact';

export interface ExpenseSplit {
  memberId: string;
  amount: number;
}

export interface GroupExpense {
  id: string;
  groupId: string;
  ownerId: string;
  title: string;
  category: BudgetCategory;
  amount: number;
  paidByMemberId: string;
  splitType: ExpenseSplitType;
  splits: ExpenseSplit[];
  note: string;
  expenseDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberBalance {
  memberId: string;
  name: string;
  paidTotal: number;
  shareTotal: number;
  netBalance: number;
}

export interface SettlementTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
}

export type SettlementStatus = 'paid' | 'pending';

export interface GroupSettlement {
  id: string;
  groupId: string;
  ownerId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  status: SettlementStatus;
  note: string;
  settledAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

