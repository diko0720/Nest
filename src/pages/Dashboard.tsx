import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import {
  AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, PiggyBank, Plus, ShieldAlert, Sparkles, TrendingUp, Wallet,
} from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import {
  accountById, accountBaseBalance, budgetView, categoryById, computeBalances, isLiability, latestRate, monthTotals, monthlySeries,
  netWorth, savingsRate, spendByCategory,
} from '../domain/logic';
import { addMonths, currentMonth, daysInMonth, diffDays, formatDate, monthLabel, monthShort, todayISO } from '../domain/dates';
import { convertMinor, formatCompact, formatMoney } from '../domain/money';
import { categoryLabel } from '../db/seed';
import { MonthNav, Progress } from '../components/ui';
import { CategoryIcon } from '../components/CategoryIcon';
import { catDisplay } from '../components/catUtils';
import { TransactionRow } from '../components/TransactionRow';
import { AccountIcon, ACCOUNT_COLORS } from '../components/AccountIcon';
import type { Lang } from '../domain/types';

export function Dashboard() {
  const { vault, lang } = useVaultData();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [month, setMonth] = useState(currentMonth());
  const base = vault.settings.baseCurrency;
  const now = currentMonth();
  const l = lang as Lang;

  const data = useMemo(() => {
    const cur = monthTotals(vault, month);
    const prev = monthTotals(vault, addMonths(month, -1));
    const series = monthlySeries(vault, month, 6).map((s) => ({
      label: monthShort(s.month, l),
      income: s.income,
      expense: s.expense,
    }));
    const bv = budgetView(vault, month);
    const balances = computeBalances(vault);
    const accounts = vault.accounts.filter((a) => !a.archived).map((a) => ({ account: a, balance: balances[a.id] ?? 0, base: accountBaseBalance(vault, a, balances) }));
    const nw = netWorth(vault);
    const recent = [...vault.transactions].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date))).slice(0, 6);

    const spentMap = spendByCategory(vault, month);
    const uncategorizedCount = vault.transactions.filter((tx) => {
      if (tx.type !== 'expense' || tx.date.slice(0, 7) !== month) return false;
      if (tx.entries?.length) return tx.entries.some((e) => e.categoryId === 'misc.uncategorized');
      return !tx.categoryId || tx.categoryId === 'misc.uncategorized';
    }).length;

    const over = bv.lines.filter((line) => line.remaining < 0).sort((a, b) => a.remaining - b.remaining);
    const near = bv.lines.filter((line) => line.target > 0 && line.remaining >= 0 && line.pct >= 0.85).sort((a, b) => b.pct - a.pct);
    const unbudgetedTotal = bv.unbudgeted.reduce((s, u) => s + u.spent, 0);
    const savingsTransfer = cur.savings;

    // daily safe-to-spend
    let safePerDay: number | null = null;
    if (bv.totalTarget > 0) {
      let daysLeft: number;
      if (month === now) daysLeft = daysInMonth(month) - Number(todayISO().slice(8, 10)) + 1;
      else if (month > now) daysLeft = daysInMonth(month);
      else daysLeft = 0;
      if (daysLeft > 0) safePerDay = Math.max(0, Math.floor(bv.totalRemaining / daysLeft));
    }

    return { cur, prev, series, bv, accounts, nw, recent, uncategorizedCount, over, near, unbudgetedTotal, savingsTransfer, safePerDay, spentMap };
  }, [vault, month, l, now]);

  const { cur, prev, series, bv, accounts, nw, recent, uncategorizedCount, over, near, unbudgetedTotal, savingsTransfer, safePerDay } = data;
  const rate = savingsRate(cur);
  const prevRate = savingsRate(prev);
  const expenseDelta = prev.expense > 0 ? (cur.expense - prev.expense) / prev.expense : null;
  const hasAny = vault.transactions.length > 0;
  const hasMonth = vault.transactions.some((tx) => tx.date.startsWith(month));

  const backupDue = (() => {
    if (vault.transactions.length === 0) return false;
    const days = vault.settings.backupReminderDays;
    if (!days || days <= 0) return false;
    if (!vault.settings.lastBackupAt) return true;
    return diffDays(todayISO(), vault.settings.lastBackupAt.slice(0, 10)) >= days;
  })();

  const topBudgets = useMemo(
    () =>
      [...bv.lines]
        .filter((line) => line.target > 0 || line.spent > 0)
        .sort((a, b) => b.pct - a.pct || b.spent - a.spent)
        .slice(0, 5),
    [bv],
  );

  const alerts: { tone: 'warning' | 'negative'; icon: ReactNode; text: string }[] = [];
  if (over.length > 0) {
    const line = over[0];
    alerts.push({
      tone: 'negative',
      icon: <AlertTriangle size={17} />,
      text: t('dashboard.overBudget', { name: categoryLabel(line.category, l), amount: formatMoney(Math.abs(line.remaining), base, l) }),
    });
  }
  if (near.length > 0 && alerts.length < 3) {
    const line = near[0];
    alerts.push({
      tone: 'warning',
      icon: <ShieldAlert size={17} />,
      text: t('dashboard.nearBudget', { name: categoryLabel(line.category, l), pct: Math.round(line.pct * 100) }),
    });
  }
  if (unbudgetedTotal > 0) {
    alerts.push({ tone: 'warning', icon: <Wallet size={17} />, text: t('dashboard.unbudgeted', { amount: formatMoney(unbudgetedTotal, base, l) }) });
  }
  if (uncategorizedCount > 0) {
    alerts.push({ tone: 'warning', icon: <Sparkles size={17} />, text: t('dashboard.uncategorized', { n: uncategorizedCount }) });
  }
  if (backupDue) {
    alerts.push({ tone: 'warning', icon: <ShieldAlert size={17} />, text: t('dashboard.backupDue') });
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('dashboard.title')}</h1>
          <p className="page-sub">{monthLabel(month, l)} · {t('dashboard.net')}: {formatMoney(cur.net, base, l)}</p>
        </div>
        <div className="page-actions">
          <MonthNav month={month} onChange={setMonth} />
        </div>
      </div>

      {/* Hero */}
      <section className="hero">
        <div className="hero-label"><TrendingUp size={15} /> {t('dashboard.net')} · {monthLabel(month, l)}</div>
        <div className="hero-value">{formatMoney(cur.net, base, l)}</div>
        <div className="hero-meta">
          {rate !== null && (
            <span className="hero-pill">
              <PiggyBank size={14} /> {t('reports.savingsRate')}: {Math.round(rate * 100)}%
              {prevRate !== null ? ` (${prevRate >= 0 ? '+' : ''}${Math.round((rate - prevRate) * 100)} pp)` : ''}
            </span>
          )}
          {expenseDelta !== null && (
            <span className="hero-pill">
              {expenseDelta <= 0 ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}
              {t('dashboard.expenses')} {expenseDelta >= 0 ? '+' : ''}{Math.round(expenseDelta * 100)}% {t('dashboard.vsPrev')}
            </span>
          )}
          {rate === null && expenseDelta === null && <span className="hero-pill">{t('dashboard.noTransactions')}</span>}
        </div>
        <div className="hero-split">
          <div className="hero-cell">
            <div className="k"><ArrowDownRight size={13} /> {t('dashboard.income')}</div>
            <div className="v">{formatMoney(cur.income, base, l)}</div>
          </div>
          <div className="hero-cell">
            <div className="k"><ArrowUpRight size={13} /> {t('dashboard.expenses')}</div>
            <div className="v">{formatMoney(cur.expense, base, l)}</div>
          </div>
        </div>
      </section>

      {!hasAny && (
        <section className="card mt-16">
          <div className="empty" style={{ padding: '18px 8px' }}>
            <div className="empty-icon"><Sparkles size={24} /></div>
            <div className="empty-title">{t('dashboard.noTransactions')}</div>
            <p className="empty-sub">{t('tx.noTransactionsAtAllSub')}</p>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/add')}>
              <Plus size={17} /> {t('dashboard.addFirst')}
            </button>
          </div>
        </section>
      )}

      {/* Stat row */}
      <section className="grid-4 mt-16">
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon net"><TrendingUp size={16} /></span> {t('dashboard.accounts')} · {t('accounts.netWorth')}</div>
          <div className="stat-value num">{formatMoney(nw, base, l)}</div>
          <div className="stat-meta">{vault.accounts.filter((a) => !a.archived).length} {t('nav.accounts').toLowerCase()}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon savings"><PiggyBank size={16} /></span> {t('dashboard.savings')}</div>
          <div className="stat-value num">{formatMoney(savingsTransfer, base, l)}</div>
          <div className="stat-meta">{t('tx.savingsPurpose')}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon income"><Wallet size={16} /></span> {t('dashboard.remaining')}</div>
          <div className={`stat-value num ${bv.totalTarget > 0 && bv.totalRemaining < 0 ? 'negative' : ''}`}>
            {bv.totalTarget > 0 ? formatMoney(bv.totalRemaining, base, l) : '—'}
          </div>
          <div className="stat-meta">{t('dashboard.budgeted')}: {formatMoney(bv.totalTarget + bv.totalCarry, base, l)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon expense"><Sparkles size={16} /></span> {t('dashboard.safeToSpend')}</div>
          <div className="stat-value num">{safePerDay !== null ? formatMoney(safePerDay, base, l) : '—'}</div>
          <div className="stat-meta">{safePerDay !== null ? t('dashboard.perDay') : t('dashboard.setBudgets')}</div>
        </div>
      </section>

      {/* Alerts */}
      {hasAny && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">{t('dashboard.alerts')}</h2>
          </div>
          {alerts.length === 0 ? (
            <div className="alert ok">
              <CheckCircle2 size={17} />
              <div>{t('dashboard.allGood')}</div>
            </div>
          ) : (
            <div className="alert-list">
              {alerts.map((a, i) => (
                <div key={i} className={`alert ${a.tone === 'negative' ? 'negative' : ''}`}>
                  {a.icon}
                  <div className="grow">{a.text}</div>
                  {a.text === t('dashboard.backupDue') && (
                    <Link to="/settings" className="link" style={{ flex: 'none' }}>{t('nav.settings')}</Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="cols-2 section">
        <div className="stack gap-16">
          {/* Budget progress */}
          <section className="card">
            <div className="section-head">
              <div>
                <h2 className="section-title">{t('dashboard.topBudgets')}</h2>
                <p className="section-sub">{monthLabel(month, l)}</p>
              </div>
              <Link to="/budgets" className="link">{t('common.viewAll')} <ArrowRight size={14} /></Link>
            </div>
            {topBudgets.length === 0 ? (
              <div className="empty" style={{ padding: '18px 10px' }}>
                <div className="empty-icon"><Wallet size={22} /></div>
                <div className="empty-sub">{t('dashboard.noBudgets')}</div>
                <Link to="/budgets" className="btn btn-soft btn-sm">{t('dashboard.setBudgets')}</Link>
              </div>
            ) : (
              <div>
                {topBudgets.map((line) => {
                  const disp = catDisplay(vault, line.category.id, l);
                  return (
                    <div key={line.category.id} className="budget-row">
                      <div className="budget-row-top" style={{ marginBottom: 6 }}>
                        <span className="cat-avatar sm" style={{ ['--c' as string]: disp.color }}><CategoryIcon name={disp.icon} size={15} /></span>
                        <div className="grow">
                          <div className="budget-name" style={{ justifyContent: 'space-between' }}>
                            <span className="ellipsis">{disp.name}</span>
                          </div>
                        </div>
                        <div className="budget-nums">
                          <div className="big num">{formatMoney(line.spent, base, l)}</div>
                          <div className="small num">{line.target > 0 ? `/ ${formatMoney(line.available, base, l)}` : t('budgets.unbudgeted')}</div>
                        </div>
                      </div>
                      <Progress pct={line.target > 0 ? line.spent / Math.max(1, line.available) : 1} size="thin" />
                      <div className="budget-meta">
                        <span>{line.remaining >= 0 ? `${Math.round(Math.min(1, Math.max(0, line.pct)) * 100)}%` : ''}</span>
                        <span className={line.remaining < 0 ? 'negative strong' : ''}>
                          {line.target > 0
                            ? line.remaining >= 0
                              ? t('budgets.left', { amount: formatMoney(line.remaining, base, l) })
                              : t('budgets.over', { amount: formatMoney(-line.remaining, base, l) })
                            : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Cashflow chart */}
          <section className="card">
            <div className="section-head">
              <div>
                <h2 className="section-title">{t('dashboard.cashflow')}</h2>
                <p className="section-sub">{t('dashboard.last6')}</p>
              </div>
              <div className="row gap-12 small muted">
                <span className="row gap-4"><span className="cat-dot" style={{ ['--c' as string]: 'var(--accent)' }} />{t('dashboard.income')}</span>
                <span className="row gap-4"><span className="cat-dot" style={{ ['--c' as string]: 'var(--negative)' }} />{t('dashboard.expenses')}</span>
              </div>
            </div>
            <div className="chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 4, left: -12, bottom: 0 }} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                  <YAxis tickFormatter={(v: number) => formatCompact(v, base, l)} tickLine={false} axisLine={false} width={54} />
                  <Tooltip
                    cursor={{ fill: 'var(--surface-2)' }}
                    formatter={(v: any, name: any) => [formatMoney(Number(v), base, l), name === 'income' ? t('dashboard.income') : t('dashboard.expenses')]}
                  />
                  <Bar dataKey="income" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="expense" fill="var(--negative)" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <div className="stack gap-16">
          {/* Accounts */}
          <section className="card">
            <div className="section-head">
              <h2 className="section-title">{t('dashboard.accounts')}</h2>
              <Link to="/accounts" className="link">{t('common.viewAll')} <ArrowRight size={14} /></Link>
            </div>
            {accounts.length === 0 ? (
              <div className="empty-sub">{t('tx.chooseAccountFirst')}</div>
            ) : (
              <div className="stack-sm gap-8">
                {accounts.slice(0, 4).map(({ account, balance, base: baseBal }) => (
                  <button key={account.id} type="button" className="tx-row compact" onClick={() => navigate(account.id ? `/accounts/${account.id}` : '/accounts')}>
                    <span className="cat-avatar sm" style={{ ['--c' as string]: ACCOUNT_COLORS[account.type] }}>
                      <AccountIcon type={account.type} size={15} />
                    </span>
                    <span className="tx-main">
                      <span className="tx-title">{account.name}</span>
                      <span className="tx-sub">{t(`accounts.accountType.${account.type}`)} · {account.currency}</span>
                    </span>
                    <span className={`tx-amount ${balance < 0 ? 'negative' : ''}`}>
                      {formatMoney(balance, account.currency, l)}
                      {account.currency !== base && <small>≈ {formatMoney(baseBal, base, l)}</small>}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Recent */}
          <section className="card">
            <div className="section-head">
              <h2 className="section-title">{t('dashboard.recent')}</h2>
              <Link to="/transactions" className="link">{t('common.viewAll')} <ArrowRight size={14} /></Link>
            </div>
            {recent.length === 0 ? (
              <div className="empty-sub">{t('dashboard.noTransactions')}</div>
            ) : (
              <div className="tx-list">
                {recent.map((tx) => (
                  <TransactionRow key={tx.id} txn={tx} onClick={() => navigate(`/tx/${tx.id}`)} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {hasMonth && (
        <p className="hint mt-24 center" style={{ opacity: 0.7 }}>
          {formatDate(`${month}-01`, l, { month: 'long', year: 'numeric' })} · {t('settings.localOnly')}
        </p>
      )}
    </>
  );
}

