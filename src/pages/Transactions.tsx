import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Plus, ReceiptText, Search, Upload } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { accountById, filterTxns, txnBase } from '../domain/logic';
import { addDaysISO, addMonths, currentMonth, formatDate, monthLabel, todayISO } from '../domain/dates';
import { formatMoney } from '../domain/money';
import { categoryLabel, groupLabel } from '../db/seed';
import type { Lang, Transaction, TxnType } from '../domain/types';
import { EmptyState, PageHeader } from '../components/ui';
import { TransactionRow } from '../components/TransactionRow';

function dayLabel(date: string, lang: Lang): string {
  const today = todayISO();
  if (date === today) return lang === 'ru' ? 'Сегодня' : 'Today';
  if (date === addDaysISO(today, -1)) return lang === 'ru' ? 'Вчера' : 'Yesterday';
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return formatDate(date, lang, sameYear ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

export function Transactions() {
  const { vault, lang } = useVaultData();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  const [q, setQ] = useState('');
  const search = useDeferredValue(q);
  const [type, setType] = useState<TxnType | 'all'>('all');
  const [accountId, setAccountId] = useState('all');
  const [categoryId, setCategoryId] = useState('all');
  const [month, setMonth] = useState<string>('all');

  const months = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < 18; i++) set.add(addMonths(currentMonth(), -i));
    for (const tx of vault.transactions) set.add(tx.date.slice(0, 7));
    return [...set].sort().reverse();
  }, [vault.transactions]);

  const filtered = useMemo(
    () => filterTxns(vault, { search, type, accountId, categoryId, month }),
    [vault, search, type, accountId, categoryId, month],
  );

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      const b = txnBase(vault, tx);
      if (tx.type === 'income') income += b;
      else if (tx.type === 'expense') expense += b;
    }
    return { income, expense };
  }, [filtered, vault]);

  const grouped = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of filtered) {
      const arr = map.get(tx.date);
      if (arr) arr.push(tx);
      else map.set(tx.date, [tx]);
    }
    return [...map.entries()];
  }, [filtered]);

  const dayNet = (date: string, list: Transaction[]) => {
    let net = 0;
    for (const tx of list) {
      const b = txnBase(vault, tx);
      if (tx.type === 'income') net += b;
      else if (tx.type === 'expense') net -= b;
    }
    return net;
  };

  const groups = useMemo(() => vault.groups.slice().sort((a, b) => a.kind.localeCompare(b.kind) || a.sort - b.sort), [vault.groups]);
  const hasAny = vault.transactions.length > 0;
  const filtersActive = q !== '' || type !== 'all' || accountId !== 'all' || categoryId !== 'all' || month !== 'all';

  const clearFilters = () => {
    setQ('');
    setType('all');
    setAccountId('all');
    setCategoryId('all');
    setMonth('all');
  };

  return (
    <>
      <PageHeader
        title={t('tx.title')}
        sub={filtersActive ? t('tx.filtered', { n: filtered.length }) : undefined}
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/import')}>
              <Upload size={16} /> <span className="desktop-only" style={{ display: 'inline' }}>{t('nav.import')}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => navigate('/add')}>
              <Plus size={17} /> {t('common.add')}
            </button>
          </>
        }
      />

      {hasAny && (
        <>
          <div className="grid-2 mb-16" style={{ gap: 12 }}>
            <div className="stat-card" style={{ padding: '13px 16px' }}>
              <div className="stat-label">{t('dashboard.income')}</div>
              <div className="stat-value num positive" style={{ fontSize: 21 }}>+{formatMoney(summary.income, base, l)}</div>
            </div>
            <div className="stat-card" style={{ padding: '13px 16px' }}>
              <div className="stat-label">{t('dashboard.expenses')}</div>
              <div className="stat-value num negative" style={{ fontSize: 21 }}>−{formatMoney(summary.expense, base, l)}</div>
            </div>
          </div>

          <div className="filter-bar">
            <div className="search-box">
              <Search size={17} />
              <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tx.searchPlaceholder')} aria-label={t('common.search')} />
            </div>
            <select className="select select-sm" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={t('budgets.month')}>
              <option value="all">{t('tx.allTime')}</option>
              {months.map((m) => (
                <option key={m} value={m}>{monthLabel(m, l)}</option>
              ))}
            </select>
            <select className="select select-sm" value={type} onChange={(e) => setType(e.target.value as TxnType | 'all')} aria-label={t('tx.type')}>
              <option value="all">{t('tx.anyType')}</option>
              <option value="expense">{t('tx.expense')}</option>
              <option value="income">{t('tx.income')}</option>
              <option value="transfer">{t('tx.transfer')}</option>
            </select>
            <select className="select select-sm" value={accountId} onChange={(e) => setAccountId(e.target.value)} aria-label={t('common.account')}>
              <option value="all">{t('tx.anyAccount')}</option>
              {vault.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            <select className="select select-sm" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t('common.category')}>
              <option value="all">{t('tx.anyCategory')}</option>
              {groups.map((g) => {
                const cats = vault.categories.filter((c) => c.groupId === g.id).sort((a, b) => a.sort - b.sort);
                if (cats.length === 0) return null;
                return (
                  <optgroup key={g.id} label={groupLabel(g, l)}>
                    {cats.map((c) => (
                      <option key={c.id} value={c.id}>{categoryLabel(c, l)}</option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            {filtersActive && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                {t('common.reset')}
              </button>
            )}
          </div>
        </>
      )}

      {filtered.length === 0 ? (
        <div className="card">
          {hasAny ? (
            <EmptyState
              icon={<Search size={24} />}
              title={t('tx.noTransactions')}
              sub={t('tx.noTransactionsSub')}
              action={<button type="button" className="btn btn-secondary" onClick={clearFilters}>{t('common.reset')}</button>}
            />
          ) : (
            <EmptyState
              icon={<ReceiptText size={24} />}
              title={t('tx.noTransactionsAtAll')}
              sub={t('tx.noTransactionsAtAllSub')}
              action={<button type="button" className="btn btn-primary" onClick={() => navigate('/add')}><Plus size={17} /> {t('dashboard.addFirst')}</button>}
            />
          )}
        </div>
      ) : (
        <div className="card card-pad-sm" style={{ paddingTop: 6, paddingBottom: 10 }}>
          {grouped.map(([date, list]) => {
            const net = dayNet(date, list);
            return (
              <div key={date}>
                <div className="day-head">
                  <span className="day-date">{dayLabel(date, l)}</span>
                  <span className="num">{net === 0 ? '' : `${net > 0 ? '+' : '−'}${formatMoney(Math.abs(net), base, l)}`}</span>
                </div>
                <div className="tx-list">
                  {list.map((tx) => (
                    <TransactionRow key={tx.id} txn={tx} onClick={() => navigate(`/tx/${tx.id}`)} />
                  ))}
                </div>
              </div>
            );
          })}
          <div className="hint center mt-12" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <ArrowLeftRight size={13} /> {t('tx.filtered', { n: filtered.length })}
          </div>
        </div>
      )}
    </>
  );
}
