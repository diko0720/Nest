import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, CreditCard, Info, Pencil, Plus, TrendingDown, Wallet } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { accountBaseBalance, computeBalances, isLiability, latestRate, simulatePayoff, type DebtInput } from '../domain/logic';
import { addMonths, currentMonth, formatDate, monthShort } from '../domain/dates';
import { convertMinor, currencySymbol, formatCompact, formatMoney, parseAmount } from '../domain/money';
import type { Account, Lang } from '../domain/types';
import { EmptyState, PageHeader, Progress, Segmented } from '../components/ui';
import { AccountIcon, ACCOUNT_COLORS } from '../components/AccountIcon';
import { AccountForm } from '../components/AccountForm';

export function Debts() {
  const { vault, lang } = useVaultData();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  const [extraStr, setExtraStr] = useState('');
  const [strategy, setStrategy] = useState<'avalanche' | 'snowball'>('avalanche');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | undefined>();

  const { debts, balances, totalOwedBase, totalMinBase } = useMemo(() => {
    const b = computeBalances(vault);
    const debts = vault.accounts
      .filter((a) => isLiability(a) && !a.archived)
      .map((a) => ({ account: a, balance: b[a.id] ?? 0, base: accountBaseBalance(vault, a, b) }));
    const totalOwedBase = debts.reduce((s, d) => s + Math.max(0, -d.base), 0);
    const totalMinBase = debts.reduce((s, d) => {
      const min = d.account.minPayment ?? 0;
      return s + convertMinor(min, latestRate(vault, d.account.currency), d.account.currency, base);
    }, 0);
    return { debts, balances: b, totalOwedBase, totalMinBase };
  }, [vault, base]);

  const inputs: DebtInput[] = useMemo(
    () =>
      debts
        .filter((d) => d.balance < 0)
        .map((d) => ({
          id: d.account.id,
          name: d.account.name,
          balance: -d.base > 0 ? -d.base : 0,
          apr: d.account.apr ?? 0,
          minPayment: convertMinor(d.account.minPayment ?? 0, latestRate(vault, d.account.currency), d.account.currency, base),
        })),
    [debts, vault, base],
  );

  const hasMin = inputs.some((d) => d.minPayment > 0);
  const extraMinor = extraStr.trim() ? parseAmount(extraStr, base) ?? 0 : 0;
  const result = useMemo(() => {
    if (inputs.length === 0 || !hasMin) return null;
    return simulatePayoff(inputs, Math.max(0, extraMinor), strategy);
  }, [inputs, extraMinor, strategy, hasMin]);

  const scheduleData = useMemo(() => {
    if (!result || result.schedule.length === 0) return [];
    const now = currentMonth();
    return result.schedule.map((p) => ({
      label: monthShort(addMonths(now, p.month), l),
      balance: p.totalBalance,
      interest: p.interest,
    }));
  }, [result, l]);

  const openNew = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (a: Account) => {
    setEditing(a);
    setFormOpen(true);
  };

  const orderNames = result ? result.order.map((id) => inputs.find((d) => d.id === id)?.name ?? '').filter(Boolean) : [];

  return (
    <>
      <PageHeader
        title={t('debts.title')}
        sub={t('debts.sub')}
        actions={
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={17} /> {t('debts.addDebt')}
          </button>
        }
      />

      {debts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<CreditCard size={24} />}
            title={t('debts.noDebts')}
            sub={t('debts.noDebtsSub')}
            action={<button type="button" className="btn btn-primary" onClick={openNew}><Plus size={17} /> {t('debts.addDebt')}</button>}
          />
        </div>
      ) : (
        <>
          <section className="card mb-16">
            <div className="networth-card">
              <div>
                <div className="stat-label">{t('debts.balance')} · {t('accounts.totalInBase', { currency: base })}</div>
                <div className="nw-figure num negative" style={{ marginTop: 6 }}>{formatMoney(totalOwedBase, base, l)}</div>
              </div>
              <div className="nw-split">
                <div>
                  <div className="k">{t('debts.minPayment')}</div>
                  <div className="v num">{formatMoney(totalMinBase, base, l)} {t('common.perMonth')}</div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid-2-even mb-20">
            {debts.map(({ account, balance, base: baseBal }) => {
              const owed = Math.max(0, -balance);
              const util = account.creditLimit && account.type === 'credit' ? owed / account.creditLimit : null;
              return (
                <article key={account.id} className="card debt-card">
                  <div className="row-top">
                    <span className="acct-icon" style={{ ['--c' as string]: account.color || ACCOUNT_COLORS[account.type] }}>
                      <AccountIcon type={account.type} size={21} />
                    </span>
                    <div className="grow">
                      <div className="goal-name">{account.name}</div>
                      <div className="muted small mt-4">
                        {t(`accounts.accountType.${account.type}`)} · {account.currency}
                        {account.institution ? ` · ${account.institution}` : ''}
                      </div>
                    </div>
                    <div className="row gap-4">
                      <button type="button" className="icon-btn-plain" onClick={() => openEdit(account)} aria-label={t('common.edit')}>
                        <Pencil size={16} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="stat-label">{t('debts.balance')}</div>
                    <div className="num negative" style={{ fontSize: 26, fontWeight: 780, letterSpacing: '-0.02em', marginTop: 2 }}>
                      {formatMoney(balance, account.currency, l)}
                    </div>
                    {account.currency !== base && <div className="hint">≈ {formatMoney(baseBal, base, l)}</div>}
                  </div>

                  {util !== null && account.creditLimit && (
                    <div>
                      <Progress pct={util} size="thin" warnAt={0.3} />
                      <div className="hint mt-4">
                        {t('accounts.ofLimit', { pct: Math.round(util * 100), limit: formatMoney(account.creditLimit, account.currency, l) })}
                      </div>
                    </div>
                  )}

                  <div className="debt-stats">
                    <div className="debt-stat">
                      <div className="k">{t('debts.apr')}</div>
                      <div className="v">{account.apr !== undefined ? `${account.apr}%` : '—'}</div>
                    </div>
                    <div className="debt-stat">
                      <div className="k">{t('debts.minPayment')}</div>
                      <div className="v">{account.minPayment ? formatMoney(account.minPayment, account.currency, l) : '—'}</div>
                    </div>
                    <div className="debt-stat">
                      <div className="k">{t('debts.dueDay')}</div>
                      <div className="v">{account.dueDay ?? '—'}</div>
                    </div>
                  </div>

                  <div className="row gap-8 wrap">
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => navigate(`/accounts/${account.id}`)}>
                      <Wallet size={15} /> {t('accounts.detailTitle')}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/add')}>
                      <Plus size={15} /> {t('tx.transfer')}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <section className="card">
            <div className="section-head">
              <div>
                <h2 className="section-title"><TrendingDown size={19} /> {t('debts.payoffPlanner')}</h2>
                <p className="section-sub">{t('debts.interestNote')}</p>
              </div>
            </div>

            <div className="form-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr)' }}>
              <div className="field">
                <label className="label" htmlFor="debt-extra">{t('debts.extra')}</label>
                <div className="input-wrap">
                  <span className="prefix">{currencySymbol(base)}</span>
                  <input
                    id="debt-extra"
                    className="input num"
                    inputMode="decimal"
                    value={extraStr}
                    onChange={(e) => setExtraStr(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div className="hint">{t('debts.extraHint', { currency: base })}</div>
              </div>
              <div className="field">
                <span className="label">{t('debts.strategy')}</span>
                <Segmented<'avalanche' | 'snowball'>
                  block
                  value={strategy}
                  onChange={setStrategy}
                  options={[
                    { value: 'avalanche', label: t('debts.avalanche') },
                    { value: 'snowball', label: t('debts.snowball') },
                  ]}
                />
                <div className="hint">{strategy === 'avalanche' ? t('debts.avalancheDesc') : t('debts.snowballDesc')}</div>
              </div>
            </div>

            {!hasMin || !result ? (
              <div className="alert mt-16">
                <Info size={17} />
                <div>{t('debts.noResult')}</div>
              </div>
            ) : !result.feasible ? (
              <div className="alert negative mt-16">
                <Info size={17} />
                <div>
                  {t('debts.never')}
                  {totalMinBase > 0 && <> {t('debts.onePayment', { amount: formatMoney(totalMinBase + Math.max(0, extraMinor), base, l) })}.</>}
                </div>
              </div>
            ) : (
              <>
                <div className="result-grid">
                  <div className="result-cell">
                    <div className="k">{t('debts.debtFreeBy')}</div>
                    <div className="v">
                      {result.payoffDate ? formatDate(result.payoffDate, l, { month: 'long', year: 'numeric' }) : '—'}
                    </div>
                  </div>
                  <div className="result-cell">
                    <div className="k">{t('debts.totalInterest')}</div>
                    <div className="v negative">{formatMoney(result.totalInterest, base, l)}</div>
                  </div>
                  <div className="result-cell">
                    <div className="k">{t('debts.months')}</div>
                    <div className="v">{result.months}</div>
                  </div>
                </div>

                {scheduleData.length > 1 && (
                  <div className="chart-box mt-16">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={scheduleData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="debtGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--negative)" stopOpacity={0.28} />
                            <stop offset="100%" stopColor="var(--negative)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                        <YAxis tickFormatter={(v: number) => formatCompact(v, base, l)} tickLine={false} axisLine={false} width={56} />
                        <Tooltip formatter={(v: any) => [formatMoney(Number(v), base, l), t('debts.balance')]} />
                        <Area type="monotone" dataKey="balance" stroke="var(--negative)" strokeWidth={2.4} fill="url(#debtGrad)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="mt-16">
                  <div className="label mb-8">{t('debts.order')}</div>
                  <ol className="row wrap gap-8">
                    {orderNames.map((name, i) => (
                      <li key={name + i} className="badge badge-accent" style={{ padding: '5px 11px', fontSize: 12.5 }}>
                        {i + 1}. {name}
                      </li>
                    ))}
                  </ol>
                  <div className="row between mt-12 small muted">
                    <span>{t('debts.totalPaid')}: <span className="strong num" style={{ color: 'var(--ink)' }}>{formatMoney(result.totalPaid, base, l)}</span></span>
                    {result.payoffDate && (
                      <span className="row gap-4"><CalendarDays size={13} /> {t('debts.debtFreeBy')} {formatDate(result.payoffDate, l, { month: 'short', year: 'numeric' })}</span>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}

      <AccountForm open={formOpen} onClose={() => setFormOpen(false)} account={editing} defaultType="credit" />
    </>
  );
}
