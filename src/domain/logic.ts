import type { Account, Budget, Category, CategoryGroup, Transaction, TxnType, VaultData } from './types';
import { addDaysISO, addMonths, daysInMonth, lastMonths, monthBounds, monthOf, parseISODate, toISODate, todayISO } from './dates';
import { convertMinor } from './money';

export const isLiability = (a: Account): boolean => a.type === 'credit' || a.type === 'loan';
export const isAsset = (a: Account): boolean => !isLiability(a);

export function accountById(vault: VaultData, id: string | undefined): Account | undefined {
  return id ? vault.accounts.find((a) => a.id === id) : undefined;
}
export function categoryById(vault: VaultData, id: string | undefined): Category | undefined {
  return id ? vault.categories.find((c) => c.id === id) : undefined;
}
export function groupById(vault: VaultData, id: string | undefined): CategoryGroup | undefined {
  return id ? vault.groups.find((g) => g.id === id) : undefined;
}

/** Latest known rate to base (base units per 1 unit of `currency`). */
export function latestRate(vault: VaultData, currency: string): number {
  if (currency === vault.settings.baseCurrency) return 1;
  let best: { date: string; rate: number } | undefined;
  for (const r of vault.rates) {
    if (r.currency !== currency) continue;
    if (!best || r.date > best.date) best = r;
  }
  return best?.rate ?? 1;
}

/** Rate to base on a given date (or the latest one before it, falling back to the earliest/latest known). */
export function rateForDate(vault: VaultData, currency: string, date: string): number {
  if (currency === vault.settings.baseCurrency) return 1;
  let before: { date: string; rate: number } | undefined;
  let after: { date: string; rate: number } | undefined;
  for (const r of vault.rates) {
    if (r.currency !== currency) continue;
    if (r.date <= date && (!before || r.date > before.date)) before = r;
    if (r.date > date && (!after || r.date < after.date)) after = r;
  }
  return (before ?? after)?.rate ?? 1;
}

export function txnBase(vault: VaultData, txn: Transaction): number {
  const acc = accountById(vault, txn.accountId);
  return convertMinor(txn.amount, txn.rate, acc?.currency ?? vault.settings.baseCurrency, vault.settings.baseCurrency);
}

export interface TxnLine {
  categoryId?: string;
  amount: number;
  base: number;
}

/** Split a transaction into its category lines (one line for regular transactions). */
export function txnLines(vault: VaultData, txn: Transaction): TxnLine[] {
  const cur = accountById(vault, txn.accountId)?.currency ?? vault.settings.baseCurrency;
  const base = vault.settings.baseCurrency;
  if (txn.entries && txn.entries.length > 0) {
    return txn.entries.map((e) => ({
      categoryId: e.categoryId,
      amount: e.amount,
      base: convertMinor(e.amount, txn.rate, cur, base),
    }));
  }
  return [{ categoryId: txn.categoryId, amount: txn.amount, base: convertMinor(txn.amount, txn.rate, cur, base) }];
}

/** Balances of all accounts in their own currencies. */
export function computeBalances(vault: VaultData): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of vault.accounts) out[a.id] = a.openingBalance;
  for (const t of vault.transactions) {
    if (t.type === 'transfer') {
      if (out[t.accountId] !== undefined) out[t.accountId] -= t.amount;
      if (t.toAccountId && out[t.toAccountId] !== undefined) out[t.toAccountId] += t.toAmount ?? t.amount;
    } else if (out[t.accountId] !== undefined) {
      out[t.accountId] += t.type === 'income' ? t.amount : -t.amount;
    }
  }
  return out;
}

export function accountBalance(vault: VaultData, accountId: string): number {
  return computeBalances(vault)[accountId] ?? 0;
}

export function accountBalanceAt(vault: VaultData, accountId: string, date: string): number {
  const acc = accountById(vault, accountId);
  if (!acc) return 0;
  let bal = acc.openingBalance;
  for (const t of vault.transactions) {
    if (t.date > date) continue;
    if (t.type === 'transfer') {
      if (t.accountId === accountId) bal -= t.amount;
      if (t.toAccountId === accountId) bal += t.toAmount ?? t.amount;
    } else if (t.accountId === accountId) {
      bal += t.type === 'income' ? t.amount : -t.amount;
    }
  }
  return bal;
}

export function netWorth(vault: VaultData, asOf?: string): number {
  const base = vault.settings.baseCurrency;
  let total = 0;
  for (const a of vault.accounts) {
    if (a.archived) continue;
    const bal = asOf ? accountBalanceAt(vault, a.id, asOf) : accountBalance(vault, a.id);
    const rate = asOf ? rateForDate(vault, a.currency, asOf) : latestRate(vault, a.currency);
    total += convertMinor(bal, rate, a.currency, base);
  }
  return total;
}

export function accountBaseBalance(vault: VaultData, account: Account, balances?: Record<string, number>): number {
  const bal = balances ? balances[account.id] ?? 0 : accountBalance(vault, account.id);
  return convertMinor(bal, latestRate(vault, account.currency), account.currency, vault.settings.baseCurrency);
}

export interface Totals {
  income: number;
  expense: number;
  savings: number;
  net: number;
}

export function txnsInRange(vault: VaultData, start: string, end: string): Transaction[] {
  return vault.transactions.filter((t) => t.date >= start && t.date <= end);
}

export function totalsForRange(vault: VaultData, start: string, end: string): Totals {
  let income = 0;
  let expense = 0;
  let savings = 0;
  for (const t of vault.transactions) {
    if (t.date < start || t.date > end) continue;
    const base = txnBase(vault, t);
    if (t.type === 'income') income += base;
    else if (t.type === 'expense') expense += base;
    else if (t.type === 'transfer' && t.categoryId && categoryById(vault, t.categoryId)?.kind === 'savings') savings += base;
  }
  return { income, expense, savings, net: income - expense };
}

export function monthTotals(vault: VaultData, month: string): Totals {
  const { start, end } = monthBounds(month);
  return totalsForRange(vault, start, end);
}

export function monthlySeries(vault: VaultData, endMonth: string, count: number): (Totals & { month: string })[] {
  return lastMonths(endMonth, count).map((m) => ({ month: m, ...monthTotals(vault, m) }));
}

export function savingsRate(t: Totals): number | null {
  if (t.income <= 0) return null;
  return (t.income - t.expense) / t.income;
}

export function spendByCategoryRange(vault: VaultData, start: string, end: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of vault.transactions) {
    if (t.type !== 'expense' || t.date < start || t.date > end) continue;
    for (const line of txnLines(vault, t)) {
      const key = line.categoryId ?? 'misc.uncategorized';
      map.set(key, (map.get(key) ?? 0) + line.base);
    }
  }
  return map;
}

export function spendByCategory(vault: VaultData, month: string): Map<string, number> {
  const { start, end } = monthBounds(month);
  return spendByCategoryRange(vault, start, end);
}

export function incomeByCategoryRange(vault: VaultData, start: string, end: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of vault.transactions) {
    if (t.type !== 'income' || t.date < start || t.date > end) continue;
    for (const line of txnLines(vault, t)) {
      const key = line.categoryId ?? 'otherIncome.other';
      map.set(key, (map.get(key) ?? 0) + line.base);
    }
  }
  return map;
}

export function spendByGroupRange(vault: VaultData, start: string, end: string): { group: CategoryGroup; total: number }[] {
  const catSpend = spendByCategoryRange(vault, start, end);
  const byGroup = new Map<string, number>();
  for (const [catId, total] of catSpend) {
    const cat = categoryById(vault, catId);
    const gid = cat?.groupId ?? 'misc';
    byGroup.set(gid, (byGroup.get(gid) ?? 0) + total);
  }
  const out: { group: CategoryGroup; total: number }[] = [];
  for (const g of vault.groups) {
    const total = byGroup.get(g.id) ?? 0;
    if (total > 0) out.push({ group: g, total });
  }
  out.sort((a, b) => b.total - a.total);
  return out;
}

export interface BudgetLine {
  category: Category;
  group: CategoryGroup | undefined;
  target: number;
  carryIn: number;
  available: number;
  spent: number;
  remaining: number;
  rollover: boolean;
  hasTarget: boolean;
  pct: number;
}

export interface BudgetView {
  lines: BudgetLine[];
  unbudgeted: { category: Category; group: CategoryGroup | undefined; spent: number }[];
  totalTarget: number;
  totalCarry: number;
  totalSpent: number;
  totalRemaining: number;
}

/**
 * Monthly envelope status with rollover.
 * Carry is computed from the first month that has a budget target for each category.
 */
export function budgetView(vault: VaultData, month: string): BudgetView {
  const rolloverById = new Map(vault.categories.map((c) => [c.id, c.rollover]));
  const budgetByCat = new Map<string, Map<string, number>>();
  for (const b of vault.budgets) {
    if (b.month > month) continue;
    let m = budgetByCat.get(b.categoryId);
    if (!m) {
      m = new Map();
      budgetByCat.set(b.categoryId, m);
    }
    m.set(b.month, b.target);
  }
  const spentByCat = new Map<string, Map<string, number>>();
  for (const t of vault.transactions) {
    if (t.type !== 'expense') continue;
    const m = monthOf(t.date);
    if (m > month) continue;
    for (const line of txnLines(vault, t)) {
      const catId = line.categoryId ?? 'misc.uncategorized';
      let byMonth = spentByCat.get(catId);
      if (!byMonth) {
        byMonth = new Map();
        spentByCat.set(catId, byMonth);
      }
      byMonth.set(m, (byMonth.get(m) ?? 0) + line.base);
    }
  }

  const groupSort = new Map(vault.groups.map((g) => [g.id, g.sort]));
  const lines: BudgetLine[] = [];
  const unbudgeted: BudgetView['unbudgeted'] = [];

  for (const cat of vault.categories) {
    if (cat.kind !== 'expense' || !cat.budgetable) continue;
    const budgetMonths = budgetByCat.get(cat.id);
    const spentMonths = spentByCat.get(cat.id);
    const rollover = cat.rollover;
    const target = budgetMonths?.get(month) ?? 0;
    const spent = spentMonths?.get(month) ?? 0;
    const hasTarget = !!budgetMonths?.has(month);

    let carry = 0;
    if (rollover && budgetMonths) {
      const keys = [...budgetMonths.keys()].filter((k) => k <= month).sort();
      const first = keys[0];
      if (first && first < month) {
        for (let m = first; m < month; m = addMonths(m, 1)) {
          const t = budgetMonths.get(m) ?? 0;
          const s = spentMonths?.get(m) ?? 0;
          carry = carry + t - s;
        }
      }
    }
    const available = target + (rollover ? carry : 0);
    const show = hasTarget || spent > 0 || (rollover && carry !== 0);
    if (!show || cat.archived) {
      if (spent > 0 && cat.archived) {
        // keep archived categories visible only when they have spending this month
      } else {
        continue;
      }
    }
    const group = groupById(vault, cat.groupId);
    if (!hasTarget && carry === 0 && spent > 0) {
      unbudgeted.push({ category: cat, group, spent });
      continue;
    }
    lines.push({
      category: cat,
      group,
      target,
      carryIn: rollover ? carry : 0,
      available,
      spent,
      remaining: available - spent,
      rollover,
      hasTarget,
      pct: available > 0 ? spent / available : spent > 0 ? 1 : 0,
    });
  }

  lines.sort((a, b) => {
    const ga = groupSort.get(a.category.groupId) ?? 0;
    const gb = groupSort.get(b.category.groupId) ?? 0;
    if (ga !== gb) return ga - gb;
    return a.category.sort - b.category.sort;
  });
  unbudgeted.sort((a, b) => b.spent - a.spent);

  return {
    lines,
    unbudgeted,
    totalTarget: lines.reduce((s, l) => s + l.target, 0),
    totalCarry: lines.reduce((s, l) => s + l.carryIn, 0),
    totalSpent: lines.reduce((s, l) => s + l.spent, 0),
    totalRemaining: lines.reduce((s, l) => s + l.remaining, 0),
  };
}

/** Average spending per category over the N complete months before `month`. */
export function averageSpend(vault: VaultData, month: string, months = 3): Map<string, number> {
  const totals = new Map<string, number>();
  const keys = Array.from({ length: months }, (_, i) => addMonths(month, -(i + 1)));
  for (const m of keys) {
    const { start, end } = monthBounds(m);
    for (const [catId, amt] of spendByCategoryRange(vault, start, end)) {
      totals.set(catId, (totals.get(catId) ?? 0) + amt);
    }
  }
  const out = new Map<string, number>();
  for (const [catId, total] of totals) {
    const avg = Math.round(total / months);
    if (avg > 0) out.set(catId, avg);
  }
  return out;
}

export interface PayeeTotal {
  payee: string;
  total: number;
  count: number;
}

export function topPayees(vault: VaultData, start: string, end: string, limit = 8): PayeeTotal[] {
  const map = new Map<string, PayeeTotal>();
  for (const t of vault.transactions) {
    if (t.type !== 'expense' || t.date < start || t.date > end) continue;
    const payee = (t.payee ?? '').trim();
    if (!payee) continue;
    const cur = map.get(payee) ?? { payee, total: 0, count: 0 };
    cur.total += txnBase(vault, t);
    cur.count += 1;
    map.set(payee, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}

export function dailySpend(vault: VaultData, month: string): Map<string, number> {
  const { start, end } = monthBounds(month);
  const map = new Map<string, number>();
  for (const t of vault.transactions) {
    if (t.type !== 'expense' || t.date < start || t.date > end) continue;
    map.set(t.date, (map.get(t.date) ?? 0) + txnBase(vault, t));
  }
  return map;
}

export interface NetWorthPoint {
  month: string;
  assets: number;
  liabilities: number;
  net: number;
}

export function netWorthSeries(vault: VaultData, endMonth: string, count: number): NetWorthPoint[] {
  return lastMonths(endMonth, count).map((m) => {
    const date = `${m}-${String(daysInMonth(m)).padStart(2, '0')}`;
    let assets = 0;
    let liabilities = 0;
    for (const a of vault.accounts) {
      if (a.archived && !isLiability(a)) continue;
      const bal = accountBalanceAt(vault, a.id, date);
      const base = convertMinor(bal, rateForDate(vault, a.currency, date), a.currency, vault.settings.baseCurrency);
      if (isLiability(a)) liabilities += -base;
      else assets += base;
    }
    return { month: m, assets, liabilities, net: assets - liabilities };
  });
}

/** Balance history for one account within a month range (one point per day that has transactions, plus ends). */
export function accountHistory(vault: VaultData, accountId: string, start: string, end: string): { date: string; balance: number }[] {
  const acc = accountById(vault, accountId);
  if (!acc) return [];
  const points = new Map<string, number>();
  points.set(start, accountBalanceAt(vault, accountId, addDaysISO(start, -1)));
  const dates = [...new Set(vault.transactions.filter((t) => t.date >= start && t.date <= end && (t.accountId === accountId || t.toAccountId === accountId)).map((t) => t.date))].sort();
  for (const d of dates) points.set(d, accountBalanceAt(vault, accountId, d));
  points.set(end, accountBalanceAt(vault, accountId, end));
  return [...points.entries()].map(([date, balance]) => ({ date, balance }));
}

/** Apply categorization rules to a payee/note. Returns a category id of the matching kind, if any. */
export function applyRules(vault: VaultData, payee: string | undefined, note: string | undefined, kind: 'expense' | 'income'): string | undefined {
  const hay = { payee: (payee ?? '').toLowerCase(), note: (note ?? '').toLowerCase() };
  const rules = [...vault.rules].sort((a, b) => b.value.length - a.value.length);
  for (const r of rules) {
    const needle = r.value.trim().toLowerCase();
    if (!needle) continue;
    const haystack = hay[r.field];
    let ok = false;
    if (r.op === 'contains') ok = haystack.includes(needle);
    else if (r.op === 'equals') ok = haystack === needle;
    else ok = haystack.startsWith(needle);
    if (!ok) continue;
    const cat = categoryById(vault, r.categoryId);
    if (!cat || cat.archived) continue;
    if (cat.kind !== kind) continue;
    return cat.id;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Debt payoff simulation
// ---------------------------------------------------------------------------

export interface DebtInput {
  id: string;
  name: string;
  /** Outstanding balance in base minor units (positive). */
  balance: number;
  apr: number;
  /** Minimum monthly payment in base minor units. */
  minPayment: number;
}

export interface PayoffResult {
  feasible: boolean;
  months: number;
  totalInterest: number;
  totalPaid: number;
  order: string[];
  payoffDate: string | null;
  schedule: { month: number; totalBalance: number; interest: number }[];
}

export function simulatePayoff(debts: DebtInput[], extraMonthly: number, strategy: 'avalanche' | 'snowball'): PayoffResult {
  const active = debts.filter((d) => d.balance > 0).map((d) => ({ ...d }));
  if (active.length === 0) {
    return { feasible: true, months: 0, totalInterest: 0, totalPaid: 0, order: [], payoffDate: null, schedule: [] };
  }
  const order = [...active]
    .sort((a, b) => (strategy === 'avalanche' ? b.apr - a.apr || a.balance - b.balance : a.balance - b.balance || b.apr - a.apr))
    .map((d) => d.id);

  const MAX_MONTHS = 600;
  let totalInterest = 0;
  let totalPaid = 0;
  let month = 0;
  const schedule: PayoffResult['schedule'] = [];
  const start = new Date();
  let feasible = true;

  while (active.some((d) => d.balance > 0) && month < MAX_MONTHS) {
    month++;
    let monthInterest = 0;
    // Interest and minimum payments
    for (const d of active) {
      if (d.balance <= 0) continue;
      const interest = Math.round((d.balance * (d.apr / 100)) / 12);
      d.balance += interest;
      monthInterest += interest;
      totalInterest += interest;
      const pay = Math.min(Math.max(d.minPayment, 0), d.balance);
      d.balance -= pay;
      totalPaid += pay;
    }
    // Extra payment goes to the target debt in order
    let extra = Math.max(0, extraMonthly);
    for (const id of order) {
      if (extra <= 0) break;
      const d = active.find((x) => x.id === id);
      if (!d || d.balance <= 0) continue;
      const pay = Math.min(extra, d.balance);
      d.balance -= pay;
      extra -= pay;
      totalPaid += pay;
    }
    schedule.push({ month, totalBalance: active.reduce((s, d) => s + Math.max(0, d.balance), 0), interest: monthInterest });
    // Detect runaway balances: if nothing is being paid down and there is no extra, it will never pay off.
    if (month === 12 && active.some((d) => d.balance > 0) && active.reduce((s, d) => s + d.balance, 0) > debts.reduce((s, d) => s + d.balance, 0)) {
      feasible = false;
      break;
    }
  }
  const remaining = active.reduce((s, d) => s + Math.max(0, d.balance), 0);
  if (remaining > 0) feasible = false;
  const end = new Date(start.getFullYear(), start.getMonth() + month, 1);
  return {
    feasible,
    months: month,
    totalInterest,
    totalPaid,
    order,
    payoffDate: feasible ? toISODate(end) : null,
    schedule,
  };
}

export function goalMonthlyNeeded(goal: { target: number; saved: number; targetDate?: string }): number | null {
  if (!goal.targetDate) return null;
  const today = todayISO();
  if (goal.targetDate <= today) return null;
  const months = Math.max(1, Math.round((parseISODate(goal.targetDate).getTime() - parseISODate(today).getTime()) / (30.44 * 86_400_000)));
  return Math.max(0, Math.ceil((goal.target - goal.saved) / months));
}

export function txnSignForAccount(txn: Transaction, accountId: string): number {
  if (txn.type === 'transfer') {
    if (txn.accountId === accountId) return -1;
    if (txn.toAccountId === accountId) return 1;
    return 0;
  }
  if (txn.accountId !== accountId) return 0;
  return txn.type === 'income' ? 1 : -1;
}

export function filterTxns(
  vault: VaultData,
  filters: { search?: string; accountId?: string; categoryId?: string; type?: TxnType | 'all'; month?: string; tag?: string },
): Transaction[] {
  const q = (filters.search ?? '').trim().toLowerCase();
  const { start, end } = filters.month && filters.month !== 'all' ? monthBounds(filters.month) : { start: '', end: '' };
  return vault.transactions
    .filter((t) => {
      if (filters.type && filters.type !== 'all' && t.type !== filters.type) return false;
      if (filters.accountId && filters.accountId !== 'all' && t.accountId !== filters.accountId && t.toAccountId !== filters.accountId) return false;
      if (filters.month && filters.month !== 'all' && (t.date < start || t.date > end)) return false;
      if (filters.categoryId && filters.categoryId !== 'all') {
        const ids = t.entries?.map((e) => e.categoryId) ?? [t.categoryId];
        if (!ids.includes(filters.categoryId)) return false;
      }
      if (filters.tag && !t.tags.includes(filters.tag)) return false;
      if (q) {
        const acc = accountById(vault, t.accountId);
        const catNames = (t.entries?.map((e) => categoryById(vault, e.categoryId)) ?? [categoryById(vault, t.categoryId)])
          .filter(Boolean)
          .map((c) => c?.name ?? '')
          .join(' ');
        const hay = [t.payee, t.note, t.tags.join(' '), acc?.name, catNames].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

/** Find a plausible duplicate (same date, account, type and amount) for CSV import. */
export function duplicateKey(t: { date: string; accountId: string; type: string; amount: number }): string {
  return `${t.date}|${t.accountId}|${t.type}|${t.amount}`;
}

export function monthlyBudgetTotals(vault: VaultData, month: string): { target: number; spent: number } {
  const { start, end } = monthBounds(month);
  const target = vault.budgets.filter((b) => b.month === month).reduce((s, b) => s + b.target, 0);
  const spent = totalsForRange(vault, start, end).expense;
  return { target, spent };
}

export type { Budget };
