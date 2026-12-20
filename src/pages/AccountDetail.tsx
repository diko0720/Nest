import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, CalendarDays, Pencil, Percent, Plus, Trash2, Wallet } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { accountHistory, computeBalances, filterTxns, isLiability, latestRate } from '../domain/logic';
import { addMonths, currentMonth, formatDate, monthBounds, monthLabel, todayISO } from '../domain/dates';
import { convertMinor, formatCompact, formatMoney } from '../domain/money';
import type { Lang } from '../domain/types';
import { ConfirmDialog, EmptyState, Progress } from '../components/ui';
import { AccountIcon, ACCOUNT_COLORS } from '../components/AccountIcon';
import { AccountForm } from '../components/AccountForm';
import { TransactionRow } from '../components/TransactionRow';

export function AccountDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { vault, update, lang } = useVaultData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const account = vault.accounts.find((a) => a.id === id);

  const data = useMemo(() => {
    if (!account) return null;
    const balances = computeBalances(vault);
    const balance = balances[account.id] ?? 0;
    const month = currentMonth();
    const { start, end } = monthBounds(month);
    let moneyIn = 0;
    let moneyOut = 0;
    for (const tx of vault.transactions) {
      if (tx.date < start || tx.date > end) continue;
      if (tx.type === 'transfer') {
        if (tx.toAccountId === account.id && tx.accountId !== account.id) moneyIn += tx.toAmount ?? tx.amount;
        else if (tx.accountId === account.id && tx.toAccountId !== account.id) moneyOut += tx.amount;
        else if (tx.accountId === account.id && tx.toAccountId === account.id) {
          moneyOut += tx.amount;
          moneyIn += tx.toAmount ?? tx.amount;
        }
      } else if (tx.accountId === account.id) {
        if (tx.type === 'income') moneyIn += tx.amount;
        else moneyOut += tx.amount;
      }
    }
    const txns = filterTxns(vault, { accountId: account.id, type: 'all' });
    const histStart = `${addMonths(month, -5)}-01`;
    const histEnd = todayISO();
    const hist = accountHistory(vault, account.id, histStart, histEnd);
    const step = Math.max(1, Math.ceil(hist.length / 90));
    const points = hist
      .filter((_, i) => i % step === 0 || i === hist.length - 1)
      .map((p) => ({ date: p.date, label: formatDate(p.date, l), balance: p.balance }));
    // monthly aggregates for in/out chart
    const monthly = Array.from({ length: 6 }, (_, i) => {
      const m = addMonths(month, i - 5);
      const b = monthBounds(m);
      let inn = 0;
      let out = 0;
      for (const tx of vault.transactions) {
        if (tx.date < b.start || tx.date > b.end) continue;
        if (tx.type === 'transfer') {
          if (tx.toAccountId === account.id) inn += tx.toAmount ?? tx.amount;
          if (tx.accountId === account.id) out += tx.amount;
        } else if (tx.accountId === account.id) {
          if (tx.type === 'income') inn += tx.amount;
          else out += tx.amount;
        }
      }
      return { month: m, inn, out };
    });
    return { balance, month, moneyIn, moneyOut, txns, points, monthly };
  }, [vault, account, l]);

  if (!account || !data) {
    return (
      <>
        <div className="page-head">
          <h1 className="page-title">{t('accounts.detailTitle')}</h1>
        </div>
        <div className="card">
          <EmptyState
            icon={<Wallet size={24} />}
            title={t('accounts.title')}
            sub={t('accounts.noTxns')}
            action={<Link to="/accounts" className="btn btn-primary">{t('common.back')}</Link>}
          />
        </div>
      </>
    );
  }

  const liab = isLiability(account);
  const bal = data.balance;
  const baseBal = convertMinor(bal, latestRate(vault, account.currency), account.currency, base);
  const txCount = vault.transactions.filter((tx) => tx.accountId === account.id || tx.toAccountId === account.id).length;
  const color = account.color || ACCOUNT_COLORS[account.type];

  const doDelete = () => {
    if (txCount > 0) {
      toast(t('accounts.deleteBlocked'), { tone: 'error' });
      setConfirmDelete(false);
      return;
    }
    update((v) => ({
      ...v,
      accounts: v.accounts.filter((a) => a.id !== account.id),
      goals: v.goals,
    }));
    setConfirmDelete(false);
    toast(t('common.deleted'));
    navigate('/accounts');
  };

  return (
    <>
      <div className="row between mb-16 wrap gap-8">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/accounts')}>
          <ArrowLeft size={16} /> {t('accounts.title')}
        </button>
        <div className="row gap-8">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditOpen(true)}>
            <Pencil size={14} /> {t('common.edit')}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (txCount > 0) toast(t('accounts.deleteBlocked'), { tone: 'error' });
              else setConfirmDelete(true);
            }}
            aria-label={t('accounts.deleteAccount')}
          >
            <Trash2 size={15} style={{ color: 'var(--negative)' }} />
          </button>
        </div>
      </div>

      <section className="card" style={{ position: 'relative', overflow: 'hidden' }}>
        <div className="row-top" style={{ gap: 14 }}>
          <span className="acct-icon" style={{ ['--c' as string]: color, width: 52, height: 52, borderRadius: 16 }}>
            <AccountIcon type={account.type} size={25} />
          </span>
          <div className="grow">
            <h1 className="page-title" style={{ fontSize: 24, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {account.name}
              {account.archived && <span className="badge badge-outline">{t('accounts.archived')}</span>}
            </h1>
            <div className="muted small mt-4">
              {t(`accounts.accountType.${account.type}`)} · {account.currency}
              {account.institution ? ` · ${account.institution}` : ''}
            </div>
          </div>
        </div>
        <div className="mt-20">
          <div className="stat-label">{liab ? (bal < 0 ? t('accounts.owed') : t('accounts.detailTitle')) : t('common.total')}</div>
          <div className={`nw-figure num ${bal < 0 ? 'negative' : ''}`} style={{ marginTop: 6 }}>
            {formatMoney(bal, account.currency, l)}
          </div>
          {account.currency !== base && (
            <div className="hint mt-4">≈ {formatMoney(baseBal, base, l)} · 1 {account.currency} = {latestRate(vault, account.currency)} {base}</div>
          )}
        </div>

        {liab && account.creditLimit && account.type === 'credit' && (
          <div className="mt-16" style={{ maxWidth: 460 }}>
            <div className="row between small mb-8">
              <span className="muted">{t('accounts.creditUtilization')}</span>
              <span className="num strong">
                {t('accounts.ofLimit', {
                  pct: Math.round((Math.max(0, -bal) / account.creditLimit) * 100),
                  limit: formatMoney(account.creditLimit, account.currency, l),
                })}
              </span>
            </div>
            <Progress pct={Math.max(0, -bal) / account.creditLimit} warnAt={0.3} />
            <div className="hint mt-4">
              {t('accounts.availableCredit')}: {formatMoney(Math.max(0, account.creditLimit - Math.max(0, -bal)), account.currency, l)}
            </div>
          </div>
        )}

        {liab && (account.apr !== undefined || account.minPayment || account.dueDay) && (
          <div className="row wrap gap-8 mt-16">
            {account.apr !== undefined && (
              <span className="badge"><Percent size={12} /> {t('debts.apr')} {account.apr}%</span>
            )}
            {account.minPayment ? (
              <span className="badge">{t('debts.minPayment')}: {formatMoney(account.minPayment, account.currency, l)}</span>
            ) : null}
            {account.dueDay ? (
              <span className="badge"><CalendarDays size={12} /> {t('debts.dueDay')}: {account.dueDay}</span>
            ) : null}
          </div>
        )}
      </section>

      <section className="grid-2 mt-16">
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon income"><ArrowDownLeft size={16} /></span> {t('accounts.monthIn')}</div>
          <div className="stat-value num positive" style={{ fontSize: 22 }}>+{formatMoney(data.moneyIn, account.currency, l)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon expense"><ArrowUpRight size={16} /></span> {t('accounts.monthOut')}</div>
          <div className="stat-value num negative" style={{ fontSize: 22 }}>−{formatMoney(data.moneyOut, account.currency, l)}</div>
        </div>
      </section>

      <section className="card section">
        <div className="section-head">
          <div>
            <h2 className="section-title">{t('accounts.history')}</h2>
            <p className="section-sub">{monthLabel(currentMonth(), l)} · {t('dashboard.last6')}</p>
          </div>
        </div>
        <div className="chart-box tall">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.points} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <defs>
                <linearGradient id="acctGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.32} />
                  <stop offset="100%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} />
              <YAxis tickFormatter={(v: number) => formatCompact(v, account.currency, l)} tickLine={false} axisLine={false} width={58} />
              <Tooltip formatter={(v: any) => [formatMoney(Number(v), account.currency, l), '']} labelFormatter={(_, payload: any) => payload?.[0]?.payload?.date ? formatDate(payload[0].payload.date, l, { day: 'numeric', month: 'short', year: 'numeric' }) : ''} />
              <Area type="monotone" dataKey="balance" stroke={color} strokeWidth={2.4} fill="url(#acctGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card section" style={{ paddingBottom: 10 }}>
        <div className="section-head">
          <div>
            <h2 className="section-title">{t('tx.title')}</h2>
            <p className="section-sub">{t('tx.filtered', { n: data.txns.length })}</p>
          </div>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => navigate('/add')}>
            <Plus size={15} /> {t('common.add')}
          </button>
        </div>
        {data.txns.length === 0 ? (
          <EmptyState icon={<Wallet size={24} />} title={t('accounts.noTxns')} />
        ) : (
          <div className="tx-list">
            {data.txns.slice(0, 60).map((tx) => {
              const sign = tx.type === 'transfer'
                ? tx.accountId === account.id
                  ? -tx.amount
                  : tx.toAccountId === account.id
                    ? (tx.toAmount ?? tx.amount)
                    : 0
                : (tx.type === 'income' ? 1 : -1) * (tx.accountId === account.id ? tx.amount : 0);
              return (
                <div key={tx.id} className="row" style={{ gap: 0 }}>
                  <div className="grow">
                    <TransactionRow txn={tx} onClick={() => navigate(`/tx/${tx.id}`)} showAccount={false} />
                  </div>
                  {sign !== 0 && (
                    <span className={`num small strong ${sign > 0 ? 'positive' : 'muted'}`} style={{ marginLeft: 8, whiteSpace: 'nowrap' }}>
                      {sign > 0 ? '+' : '−'}{formatMoney(Math.abs(sign), account.currency, l)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <AccountForm open={editOpen} onClose={() => setEditOpen(false)} account={account} />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        title={t('accounts.deleteAccount')}
        body={t('accounts.deleteConfirm')}
        confirmLabel={t('common.delete')}
      />
    </>
  );
}
