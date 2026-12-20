import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, CalendarRange, Download, PieChart as PieIcon, Sparkles, TrendingUp, Users } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import {
  incomeByCategoryRange, monthlySeries, netWorthSeries, savingsRate, spendByCategoryRange, spendByGroupRange, topPayees, totalsForRange, txnBase,
} from '../domain/logic';
import {
  addMonths, currentMonth, daysInMonth, diffDays, formatDate, monthBounds, monthLabel, monthShort, pad2, todayISO,
} from '../domain/dates';
import { formatCompact, formatMoney } from '../domain/money';
import { categoryLabel, groupLabel } from '../db/seed';
import { downloadFile, txnsToCsv } from '../lib/csv';
import type { CategoryGroup, Lang } from '../domain/types';
import { EmptyState, PageHeader, Progress, Segmented } from '../components/ui';
import { CategoryIcon } from '../components/CategoryIcon';
import { catDisplay } from '../components/catUtils';

type Preset = 'thisMonth' | 'lastMonth' | 'last3' | 'last6' | 'last12' | 'thisYear' | 'allTime';

const PRESETS: Preset[] = ['thisMonth', 'lastMonth', 'last3', 'last6', 'last12', 'thisYear', 'allTime'];

function presetRange(vault: { transactions: { date: string }[] }, preset: Preset): { start: string; end: string } {
  const now = currentMonth();
  const today = todayISO();
  switch (preset) {
    case 'thisMonth': {
      const b = monthBounds(now);
      return { start: b.start, end: today < b.end ? today : b.end };
    }
    case 'lastMonth': {
      const b = monthBounds(addMonths(now, -1));
      return { start: b.start, end: b.end };
    }
    case 'last3':
      return { start: `${addMonths(now, -2)}-01`, end: today };
    case 'last6':
      return { start: `${addMonths(now, -5)}-01`, end: today };
    case 'last12':
      return { start: `${addMonths(now, -11)}-01`, end: today };
    case 'thisYear':
      return { start: `${today.slice(0, 4)}-01-01`, end: today };
    case 'allTime': {
      if (vault.transactions.length === 0) return monthBounds(now);
      let min = '9999-12-31';
      let max = '0001-01-01';
      for (const tx of vault.transactions) {
        if (tx.date < min) min = tx.date;
        if (tx.date > max) max = tx.date;
      }
      return { start: min, end: max > today ? max : today };
    }
  }
}

function groupForCategory(vault: { categories: { id: string; groupId: string }[]; groups: CategoryGroup[] }, catId: string): CategoryGroup | undefined {
  const cat = vault.categories.find((c) => c.id === catId);
  return vault.groups.find((g) => g.id === cat?.groupId);
}

export function Reports() {
  const { vault, lang } = useVaultData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  const [preset, setPreset] = useState<Preset>('thisMonth');
  const [donutMode, setDonutMode] = useState<'expense' | 'income'>('expense');
  const [heatMonth, setHeatMonth] = useState(currentMonth());

  const range = useMemo(() => presetRange(vault, preset), [vault, preset]);
  const { start, end } = range;

  const data = useMemo(() => {
    const cur = totalsForRange(vault, start, end);
    const days = Math.max(1, diffDays(end, start) + 1);
    const startDate = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
    startDate.setDate(startDate.getDate() - days);
    const prevStart = `${startDate.getFullYear()}-${pad2(startDate.getMonth() + 1)}-${pad2(startDate.getDate())}`;
    const prevEndDate = new Date(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
    prevEndDate.setDate(prevEndDate.getDate() - 1);
    const prevEndStr = `${prevEndDate.getFullYear()}-${pad2(prevEndDate.getMonth() + 1)}-${pad2(prevEndDate.getDate())}`;
    const prev = totalsForRange(vault, prevStart, prevEndStr);

    const byGroup = spendByGroupRange(vault, start, end);
    const catSpend = spendByCategoryRange(vault, start, end);

    // Income groups
    const incCats = incomeByCategoryRange(vault, start, end);
    const incByGroup = new Map<string, { group: CategoryGroup; total: number }>();
    for (const [catId, total] of incCats) {
      const g = groupForCategory(vault, catId);
      if (!g) continue;
      const entry = incByGroup.get(g.id) ?? { group: g, total: 0 };
      entry.total += total;
      incByGroup.set(g.id, entry);
    }
    const incGroups = [...incByGroup.values()].sort((a, b) => b.total - a.total);

    const payees = topPayees(vault, start, end, 8);

    // Trend months
    let monthsCount = 0;
    const sm = start.slice(0, 7);
    const em = end.slice(0, 7);
    {
      let m = sm;
      while (m <= em && monthsCount < 36) {
        monthsCount++;
        m = addMonths(m, 1);
      }
    }
    const trendCount = monthsCount < 2 ? 6 : monthsCount;
    const trend = monthlySeries(vault, em, trendCount).map((s) => ({
      label: monthShort(s.month, l),
      income: s.income,
      expense: s.expense,
      net: s.income - s.expense,
    }));

    const nw = netWorthSeries(vault, currentMonth(), 12).map((p) => ({
      label: monthShort(p.month, l),
      net: p.net,
      assets: p.assets,
      liabilities: p.liabilities,
    }));

    // daily spend in range (for highest day / avg)
    let highest = { date: '', amount: 0 };
    const daily = new Map<string, number>();
    for (const tx of vault.transactions) {
      if (tx.type !== 'expense' || tx.date < start || tx.date > end) continue;
      const amt = txnBase(vault, tx);
      const d = (daily.get(tx.date) ?? 0) + amt;
      daily.set(tx.date, d);
      if (d > highest.amount) highest = { date: tx.date, amount: d };
    }
    const txCount = vault.transactions.filter((tx) => tx.date >= start && tx.date <= end).length;
    const dailyList = [...daily.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

    return { cur, prev, days, byGroup, catSpend, incGroups, payees, trend, nw, highest, txCount, dailyList };
  }, [vault, start, end, l]);

  const { cur, prev, days, byGroup, catSpend, incGroups, payees, trend, nw, txCount } = data;
  const rate = savingsRate(cur);
  const prevRate = savingsRate(prev);
  const avgPerDay = Math.round(cur.expense / Math.max(1, days));

  const catRows = useMemo(() => {
    const total = cur.expense;
    return [...catSpend.entries()]
      .filter(([, amt]) => amt > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([catId, amount]) => {
        const disp = catDisplay(vault, catId, l);
        return { catId, amount, pct: total > 0 ? amount / total : 0, ...disp };
      });
  }, [catSpend, cur.expense, vault, l]);

  const donutData = useMemo(() => {
    if (donutMode === 'expense') {
      const total = byGroup.reduce((s, g) => s + g.total, 0);
      const top = byGroup.slice(0, 7);
      const rest = byGroup.slice(7).reduce((s, g) => s + g.total, 0);
      const items = top.map((g) => ({ id: g.group.id, name: groupLabel(g.group, l), value: g.total, color: g.group.color }));
      if (rest > 0) items.push({ id: 'other', name: t('reports.otherGroups'), value: rest, color: '#9aa39c' });
      return { items, total };
    }
    const total = incGroups.reduce((s, g) => s + g.total, 0);
    const top = incGroups.slice(0, 7);
    const rest = incGroups.slice(7).reduce((s, g) => s + g.total, 0);
    const items = top.map((g) => ({ id: g.group.id, name: groupLabel(g.group, l), value: g.total, color: g.group.color }));
    if (rest > 0) items.push({ id: 'other', name: t('reports.otherGroups'), value: rest, color: '#9aa39c' });
    return { items, total };
  }, [donutMode, byGroup, incGroups, l, t]);

  const heat = useMemo(() => {
    const dim = daysInMonth(heatMonth);
    const firstDow = new Date(Number(heatMonth.slice(0, 4)), Number(heatMonth.slice(5, 7)) - 1, 1).getDay();
    const firstDay = vault.settings.firstDayOfWeek;
    const lead = (firstDow - firstDay + 7) % 7;
    const map = new Map<string, number>();
    const b = monthBounds(heatMonth);
    for (const tx of vault.transactions) {
      if (tx.type !== 'expense' || tx.date < b.start || tx.date > b.end) continue;
      map.set(tx.date, (map.get(tx.date) ?? 0) + txnBase(vault, tx));
    }
    let max = 0;
    let total = 0;
    for (const v of map.values()) {
      if (v > max) max = v;
      total += v;
    }
    const cells: { day: number | null; date?: string; amount: number; level: number; isToday: boolean }[] = [];
    for (let i = 0; i < lead; i++) cells.push({ day: null, amount: 0, level: 0, isToday: false });
    const today = todayISO();
    for (let d = 1; d <= dim; d++) {
      const date = `${heatMonth}-${pad2(d)}`;
      const amount = map.get(date) ?? 0;
      const level = amount <= 0 || max <= 0 ? 0 : Math.min(5, Math.max(1, Math.ceil((amount / max) * 5)));
      cells.push({ day: d, date, amount, level, isToday: date === today });
    }
    const dowNames: string[] = [];
    const baseDate = new Date(2024, 0, 7); // Sunday
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() + firstDay + i);
      dowNames.push(formatDate(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, l, { weekday: 'short' }));
    }
    return { cells, max, total, dowNames };
  }, [vault, heatMonth, l]);

  const exportCsv = () => {
    const txns = vault.transactions.filter((tx) => tx.date >= start && tx.date <= end);
    const csv = txnsToCsv(vault, txns, l);
    downloadFile(`nest-transactions-${start}_${end}.csv`, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    toast(t('reports.exportCsv'));
  };

  const delta = (now: number, before: number): number | null => (before > 0 ? (now - before) / before : null);

  return (
    <>
      <PageHeader
        title={t('reports.title')}
        sub={t('reports.period', {
          from: formatDate(start, l, { day: 'numeric', month: 'short', year: 'numeric' }),
          to: formatDate(end, l, { day: 'numeric', month: 'short', year: 'numeric' }),
        })}
        actions={
          <button type="button" className="btn btn-secondary" onClick={exportCsv}>
            <Download size={16} /> {t('reports.exportCsv')}
          </button>
        }
      />

      <div className="chip-row mb-16">
        {PRESETS.map((p) => (
          <button key={p} type="button" className={`chip ${preset === p ? 'active' : ''}`} onClick={() => setPreset(p)}>
            {t(`reports.${p}`)}
          </button>
        ))}
      </div>

      <section className="grid-4">
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon income"><ArrowDownRight size={16} /></span> {t('reports.income')}</div>
          <div className="stat-value num positive">{formatMoney(cur.income, base, l)}</div>
          <div className="stat-meta">
            {delta(cur.income, prev.income) !== null ? (
              <>
                {delta(cur.income, prev.income)! >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {Math.abs(Math.round(delta(cur.income, prev.income)! * 100))}% {t('reports.compared')}
              </>
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon expense"><ArrowUpRight size={16} /></span> {t('reports.expenses')}</div>
          <div className="stat-value num negative">{formatMoney(cur.expense, base, l)}</div>
          <div className="stat-meta">
            {delta(cur.expense, prev.expense) !== null ? (
              <>
                {delta(cur.expense, prev.expense)! >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {Math.abs(Math.round(delta(cur.expense, prev.expense)! * 100))}% {t('reports.compared')}
              </>
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon net"><TrendingUp size={16} /></span> {t('reports.net')}</div>
          <div className={`stat-value num ${cur.net < 0 ? 'negative' : ''}`}>{formatMoney(cur.net, base, l)}</div>
          <div className="stat-meta">{t('reports.txCount')}: {txCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label"><span className="stat-icon savings"><Sparkles size={16} /></span> {t('reports.savingsRate')}</div>
          <div className="stat-value num">{rate !== null ? `${Math.round(rate * 100)}%` : '—'}</div>
          <div className="stat-meta">
            {rate !== null && prevRate !== null
              ? `${Math.round((rate - prevRate) * 100) >= 0 ? '+' : ''}${Math.round((rate - prevRate) * 100)} pp ${t('reports.compared')}`
              : `${t('reports.avgPerDay')}: ${formatMoney(avgPerDay, base, l)}`}
          </div>
        </div>
      </section>

      <section className="grid-3 mt-16">
        <div className="stat-card" style={{ padding: '13px 16px' }}>
          <div className="stat-label">{t('reports.avgPerDay')}</div>
          <div className="stat-value num" style={{ fontSize: 20 }}>{formatMoney(avgPerDay, base, l)}</div>
        </div>
        <div className="stat-card" style={{ padding: '13px 16px' }}>
          <div className="stat-label">{t('reports.highestDay')}</div>
          <div className="stat-value num" style={{ fontSize: 20 }}>
            {data.highest.amount > 0 ? formatMoney(data.highest.amount, base, l) : '—'}
          </div>
          <div className="stat-meta">{data.highest.date ? formatDate(data.highest.date, l, { day: 'numeric', month: 'short' }) : ''}</div>
        </div>
        <div className="stat-card" style={{ padding: '13px 16px' }}>
          <div className="stat-label">{t('reports.avgMonth')}</div>
          <div className="stat-value num" style={{ fontSize: 20 }}>
            {formatMoney(Math.round(cur.expense / Math.max(1, days) * 30.44), base, l)}
          </div>
        </div>
      </section>

      <div className="cols-2 section">
        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title"><PieIcon size={18} /> {donutMode === 'expense' ? t('reports.spendingByGroup') : t('reports.incomeByGroup')}</h2>
              <p className="section-sub">{donutMode === 'expense' ? formatMoney(cur.expense, base, l) : formatMoney(cur.income, base, l)}</p>
            </div>
            <Segmented<'expense' | 'income'>
              value={donutMode}
              onChange={setDonutMode}
              options={[
                { value: 'expense', label: t('reports.expenses') },
                { value: 'income', label: t('reports.income') },
              ]}
            />
          </div>
          {donutData.items.length === 0 ? (
            <EmptyState icon={<PieIcon size={24} />} title={donutMode === 'expense' ? t('reports.noSpending') : t('reports.noIncome')} />
          ) : (
            <div className="cols-2-even" style={{ gap: 20, alignItems: 'center' }}>
              <div className="chart-box" style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData.items}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="62%"
                      outerRadius="94%"
                      paddingAngle={2}
                      stroke="none"
                    >
                      {donutData.items.map((item) => (
                        <Cell key={item.id} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: any) => formatMoney(Number(v), base, l)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="legend">
                {donutData.items.map((item) => (
                  <div key={item.id} className="legend-item">
                    <span className="swatch" style={{ background: item.color }} />
                    <span className="lname">{item.name}</span>
                    <span className="lval num">{formatMoney(item.value, base, l)}</span>
                    <span className="lpct">{Math.round((item.value / Math.max(1, donutData.total)) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title">{t('reports.byCategory')}</h2>
              <p className="section-sub">{formatMoney(cur.expense, base, l)}</p>
            </div>
          </div>
          {catRows.length === 0 ? (
            <EmptyState icon={<PieIcon size={24} />} title={t('reports.noSpending')} />
          ) : (
            <div>
              {catRows.map((row) => (
                <div key={row.catId} className="cat-bar-row">
                  <div className="cat-bar-top">
                    <span className="cat-avatar sm" style={{ ['--c' as string]: row.color }}>
                      <CategoryIcon name={row.icon} size={15} />
                    </span>
                    <span className="cat-bar-name">{row.name}</span>
                    <span className="cat-bar-val num">{formatMoney(row.amount, base, l)}</span>
                    <span className="lpct num muted small" style={{ width: 38, textAlign: 'right' }}>{Math.round(row.pct * 100)}%</span>
                  </div>
                  <Progress pct={row.pct} size="thin" warnAt={2} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card section">
        <div className="section-head">
          <div>
            <h2 className="section-title"><CalendarRange size={18} /> {t('reports.trend')}</h2>
            <p className="section-sub">{t('reports.period', { from: formatDate(start, l), to: formatDate(end, l) })}</p>
          </div>
          <div className="row gap-12 small muted wrap">
            <span className="row gap-4"><span className="cat-dot" style={{ ['--c' as string]: 'var(--accent)' }} />{t('reports.income')}</span>
            <span className="row gap-4"><span className="cat-dot" style={{ ['--c' as string]: 'var(--negative)' }} />{t('reports.expenses')}</span>
          </div>
        </div>
        {cur.income === 0 && cur.expense === 0 ? (
          <EmptyState icon={<CalendarRange size={24} />} title={t('reports.noTxns')} />
        ) : (
          <div className="chart-box tall">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={{ top: 8, right: 4, left: -10, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis tickFormatter={(v: number) => formatCompact(v, base, l)} tickLine={false} axisLine={false} width={56} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)' }}
                  formatter={(v: any, name: any) => [formatMoney(Number(v), base, l), name === 'income' ? t('reports.income') : t('reports.expenses')]}
                />
                <Bar dataKey="income" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expense" fill="var(--negative)" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="cols-2-even section">
        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title"><TrendingUp size={18} /> {t('reports.netWorth')}</h2>
              <p className="section-sub">{t('reports.netWorthHint', { currency: base })}</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={nw} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
                <YAxis tickFormatter={(v: number) => formatCompact(v, base, l)} tickLine={false} axisLine={false} width={56} />
                <Tooltip formatter={(v: any) => [formatMoney(Number(v), base, l), t('reports.netWorth')]} />
                <Line type="monotone" dataKey="net" stroke="var(--accent)" strokeWidth={2.6} dot={{ r: 2.5, strokeWidth: 0, fill: 'var(--accent)' }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title"><Users size={18} /> {t('reports.topPayees')}</h2>
              <p className="section-sub">{formatMoney(cur.expense, base, l)}</p>
            </div>
          </div>
          {payees.length === 0 ? (
            <EmptyState icon={<Users size={24} />} title={t('reports.noSpending')} />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{t('tx.payee')}</th>
                    <th className="num">{t('reports.amount')}</th>
                    <th className="num">{t('reports.shareCol')}</th>
                  </tr>
                </thead>
                <tbody>
                  {payees.map((p, i) => (
                    <tr key={p.payee}>
                      <td className="muted num">{i + 1}</td>
                      <td>
                        <span className="strong">{p.payee}</span>
                        <span className="muted small"> · {p.count}</span>
                      </td>
                      <td className="num strong">{formatMoney(p.total, base, l)}</td>
                      <td className="num muted">{Math.round((p.total / Math.max(1, cur.expense)) * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card section">
        <div className="section-head">
          <div>
            <h2 className="section-title"><CalendarRange size={18} /> {t('reports.calendar')}</h2>
            <p className="section-sub">{t('reports.dailySpend', { month: monthLabel(heatMonth, l) })} · {formatMoney(heat.total, base, l)}</p>
          </div>
          <div className="row gap-8">
            <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setHeatMonth(addMonths(heatMonth, -1))} aria-label={t('common.back')}>
              ‹
            </button>
            <span className="strong small" style={{ minWidth: 92, textAlign: 'center', textTransform: 'capitalize' }}>{monthLabel(heatMonth, l, 'short')}</span>
            <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => setHeatMonth(addMonths(heatMonth, 1))} aria-label={t('common.next')} disabled={heatMonth >= currentMonth()}>
              ›
            </button>
          </div>
        </div>
        <div className="heatmap" style={{ maxWidth: 620 }}>
          {heat.dowNames.map((d, i) => (
            <div key={i} className="hm-dow">{d}</div>
          ))}
          {heat.cells.map((c, i) => (
            <div
              key={i}
              className={`hm-cell ${c.day === null ? 'empty' : ''} ${c.level > 0 ? `l${c.level}` : ''} ${c.isToday ? 'today' : ''}`}
              title={c.date ? `${formatDate(c.date, l, { day: 'numeric', month: 'short' })}: ${formatMoney(c.amount, base, l)}` : undefined}
            >
              {c.day !== null && (
                <>
                  <span>{c.day}</span>
                  {c.amount > 0 && <span className="hm-amt">{formatCompact(c.amount, base, l)}</span>}
                </>
              )}
            </div>
          ))}
        </div>
        <div className="hm-legend" style={{ maxWidth: 620 }}>
          <span>{t('reports.less')}</span>
          <i style={{ background: 'var(--surface-2)' }} />
          <i style={{ background: 'color-mix(in srgb, var(--accent) 12%, var(--surface))' }} />
          <i style={{ background: 'color-mix(in srgb, var(--accent) 28%, var(--surface))' }} />
          <i style={{ background: 'color-mix(in srgb, var(--accent) 50%, var(--surface))' }} />
          <i style={{ background: 'color-mix(in srgb, var(--accent) 78%, var(--surface))' }} />
          <i style={{ background: 'var(--accent)' }} />
          <span>{t('reports.more')}</span>
        </div>
      </section>
    </>
  );
}
