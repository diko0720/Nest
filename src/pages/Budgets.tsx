import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Check, Copy, Pencil, Plus, Sparkles, Trash2, TriangleAlert, Wallet, X } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { averageSpend, budgetView, groupById, monthTotals, type BudgetLine } from '../domain/logic';
import { addMonths, currentMonth, daysInMonth, monthLabel, todayISO } from '../domain/dates';
import { amountToInput, formatMoney, parseAmount } from '../domain/money';
import { groupLabel } from '../db/seed';
import type { Lang } from '../domain/types';
import { ConfirmDialog, EmptyState, MonthNav, Progress } from '../components/ui';
import { CategoryIcon } from '../components/CategoryIcon';
import { CategoryPicker } from '../components/CategoryPicker';
import { catDisplay } from '../components/catUtils';
import { newId } from '../lib/idb';

type ConfirmKind = 'auto' | 'copy' | 'clear' | null;

export function Budgets() {
  const { vault, update, lang } = useVaultData();
  const { t } = useTranslation();
  const { toast } = useToast();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  const [month, setMonth] = useState(currentMonth());
  const [showAll, setShowAll] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirm, setConfirm] = useState<ConfirmKind>(null);

  const bv = useMemo(() => budgetView(vault, month), [vault, month]);
  const monthBudgets = useMemo(() => vault.budgets.filter((b) => b.month === month), [vault.budgets, month]);
  const totals = useMemo(() => monthTotals(vault, month), [vault, month]);

  const lines = useMemo(() => {
    if (!showAll) return bv.lines;
    const present = new Set(bv.lines.map((line) => line.category.id));
    const extra: BudgetLine[] = vault.categories
      .filter((c) => c.kind === 'expense' && c.budgetable && !c.archived && !present.has(c.id))
      .map((c) => ({
        category: c,
        group: groupById(vault, c.groupId),
        target: 0,
        carryIn: 0,
        available: 0,
        spent: 0,
        remaining: 0,
        rollover: c.rollover,
        hasTarget: false,
        pct: 0,
      }));
    return [...bv.lines, ...extra].sort((a, b) => {
      const ga = a.group?.sort ?? 0;
      const gb = b.group?.sort ?? 0;
      if (ga !== gb) return ga - gb;
      return a.category.sort - b.category.sort;
    });
  }, [bv, showAll, vault]);

  const upsertBudget = (categoryId: string, target: number) => {
    update((v) => {
      const idx = v.budgets.findIndex((b) => b.month === month && b.categoryId === categoryId);
      if (idx >= 0) {
        return { ...v, budgets: v.budgets.map((b, i) => (i === idx ? { ...b, target } : b)) };
      }
      return { ...v, budgets: [...v.budgets, { id: newId('bdg_'), month, categoryId, target }] };
    });
  };

  const removeBudget = (categoryId: string) => {
    update((v) => ({ ...v, budgets: v.budgets.filter((b) => !(b.month === month && b.categoryId === categoryId)) }));
  };

  const startEdit = (catId: string, current: number) => {
    setEditingId(catId);
    setEditValue(current > 0 ? amountToInput(current, base) : '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditValue('');
  };

  const saveTarget = (catId: string) => {
    const parsed = editValue.trim() === '' ? 0 : parseAmount(editValue, base);
    if (parsed === null || parsed < 0) {
      toast(t('tx.invalidAmount'), { tone: 'error' });
      return;
    }
    if (parsed === 0) removeBudget(catId);
    else upsertBudget(catId, parsed);
    setEditingId(null);
    setEditValue('');
    toast(t('budgets.targetSaved'));
  };

  const onPickCategory = (catId: string) => {
    const existing = monthBudgets.find((b) => b.categoryId === catId);
    if (!existing) upsertBudget(catId, 0);
    startEdit(catId, existing?.target ?? 0);
  };

  const runAutoFill = () => {
    const avg = averageSpend(vault, month, 3);
    const existing = new Set(monthBudgets.map((b) => b.categoryId));
    const additions = [...avg.entries()]
      .filter(([catId, amount]) => amount > 0 && !existing.has(catId) && vault.categories.some((c) => c.id === catId && c.kind === 'expense' && !c.archived))
      .map(([categoryId, target]) => ({ id: newId('bdg_'), month, categoryId, target }));
    if (additions.length > 0) update((v) => ({ ...v, budgets: [...v.budgets, ...additions] }));
    setConfirm(null);
    toast(t('budgets.autoFilled'));
  };

  const runCopyPrev = () => {
    const prevMonth = addMonths(month, -1);
    const existing = new Set(monthBudgets.map((b) => b.categoryId));
    const additions = vault.budgets
      .filter((b) => b.month === prevMonth && b.target > 0 && !existing.has(b.categoryId))
      .map((b) => ({ id: newId('bdg_'), month, categoryId: b.categoryId, target: b.target }));
    if (additions.length > 0) update((v) => ({ ...v, budgets: [...v.budgets, ...additions] }));
    setConfirm(null);
    toast(t('budgets.copied'));
  };

  const runClear = () => {
    update((v) => ({ ...v, budgets: v.budgets.filter((b) => b.month !== month) }));
    setConfirm(null);
    toast(t('budgets.cleared'));
  };

  const now = currentMonth();
  let pacePerDay: number | null = null;
  let daysLeft = 0;
  const totalAvailable = bv.totalTarget + bv.totalCarry;
  if (totalAvailable > 0 && month >= now) {
    daysLeft = month === now ? daysInMonth(month) - Number(todayISO().slice(8, 10)) + 1 : daysInMonth(month);
    if (daysLeft > 0) pacePerDay = Math.max(0, Math.floor(bv.totalRemaining / daysLeft));
  }
  const heroPct = totalAvailable > 0 ? bv.totalSpent / totalAvailable : 0;

  const empty = lines.length === 0 && bv.unbudgeted.length === 0;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('budgets.title')}</h1>
          <p className="page-sub">{t('budgets.carryNote')}</p>
        </div>
        <div className="page-actions">
          <MonthNav month={month} onChange={setMonth} />
        </div>
      </div>

      <section className="hero">
        <div className="hero-label"><Wallet size={15} /> {t('budgets.totalRemaining')} · {monthLabel(month, l)}</div>
        <div className="hero-value">{formatMoney(bv.totalRemaining, base, l)}</div>
        <div className="mt-12" style={{ position: 'relative', zIndex: 1 }}>
          <div className="progress" style={{ background: 'rgba(255,255,255,.2)' }}>
            <span style={{ width: `${Math.min(100, Math.max(0, heroPct * 100))}%`, background: '#fff' }} />
          </div>
        </div>
        <div className="budget-summary">
          <div className="bs-cell">
            <div className="k">{t('budgets.totalBudget')}</div>
            <div className="v">{formatMoney(totalAvailable, base, l)}</div>
          </div>
          <div className="bs-cell">
            <div className="k">{t('budgets.totalSpent')}</div>
            <div className="v">{formatMoney(bv.totalSpent, base, l)}</div>
          </div>
          <div className="bs-cell">
            <div className="k">{t('dashboard.income')}</div>
            <div className="v">{formatMoney(totals.income, base, l)}</div>
          </div>
        </div>
      </section>

      {totalAvailable > 0 && month >= now && pacePerDay !== null && (
        <div className={`alert mt-16 ${bv.totalRemaining < 0 ? 'negative' : 'ok'}`}>
          {bv.totalRemaining < 0 ? <TriangleAlert size={17} /> : <CalendarClock size={17} />}
          <div>
            {bv.totalRemaining < 0
              ? t('budgets.overPace')
              : t('budgets.todayPace', { amount: formatMoney(pacePerDay, base, l) })}
          </div>
        </div>
      )}

      <div className="row wrap gap-8 mt-16 mb-16">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setPickerOpen(true)}>
          <Plus size={16} /> {t('budgets.addBudget')}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirm('auto')}>
          <Sparkles size={15} /> {t('budgets.autoFill')}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirm('copy')}>
          <Copy size={15} /> {t('budgets.copyPrev')}
        </button>
        {monthBudgets.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm('clear')}>
            <Trash2 size={15} /> {t('budgets.clearMonth')}
          </button>
        )}
        <span className="grow" />
        <button type="button" className={`chip chip-soft ${showAll ? 'active' : ''}`} onClick={() => setShowAll((v) => !v)}>
          {showAll ? t('budgets.showActive') : t('budgets.showInactive')}
        </button>
      </div>

      {empty ? (
        <div className="card">
          <EmptyState
            icon={<Wallet size={24} />}
            title={t('budgets.noBudgets')}
            sub={t('budgets.noBudgetsSub')}
            action={
              <div className="row wrap gap-8" style={{ justifyContent: 'center' }}>
                <button type="button" className="btn btn-primary" onClick={() => setConfirm('copy')}>
                  <Copy size={16} /> {t('budgets.copyPrev')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setConfirm('auto')}>
                  <Sparkles size={16} /> {t('budgets.autoFill')}
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <>
          {lines.length > 0 && (
            <div className="card">
              {lines.map((line, idx) => {
                const prev = lines[idx - 1];
                const showGroup = !prev || prev.category.groupId !== line.category.groupId;
                const disp = catDisplay(vault, line.category.id, l);
                const editing = editingId === line.category.id;
                const pct = line.available > 0 ? line.spent / line.available : line.spent > 0 ? 1 : 0;
                const groupName = line.group ? groupLabel(line.group, l) : '';
                return (
                  <div key={line.category.id}>
                    {showGroup && (
                      <div className="budget-group-head" style={{ paddingTop: idx === 0 ? 4 : 16 }}>
                        <span className="cat-dot" style={{ ['--c' as string]: line.group?.color }} />
                        {groupName}
                      </div>
                    )}
                    <div className="budget-row">
                      <div className="budget-row-top">
                        <span className="cat-avatar sm" style={{ ['--c' as string]: disp.color }}>
                          <CategoryIcon name={disp.icon} size={15} />
                        </span>
                        <div className="grow">
                          <div className="budget-name">
                            <span className="ellipsis">{disp.name}</span>
                            {line.rollover && (
                              <span className="badge badge-outline" title={t('categories.rolloverHint')}>↻ {t('budgets.rollover')}</span>
                            )}
                          </div>
                        </div>
                        <div className="budget-nums">
                          <div className="big num">{formatMoney(line.spent, base, l)}</div>
                          <div className="small num">
                            {line.target > 0 || line.carryIn !== 0 ? `/ ${formatMoney(line.available, base, l)}` : ''}
                          </div>
                        </div>
                      </div>
                      <Progress pct={pct} size="thin" />
                      <div className="budget-meta">
                        {editing ? (
                          <div className="target-edit">
                            <input
                              className="input num"
                              inputMode="decimal"
                              autoFocus
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  saveTarget(line.category.id);
                                } else if (e.key === 'Escape') cancelEdit();
                              }}
                              aria-label={t('budgets.target')}
                            />
                            <button type="button" className="btn btn-primary btn-sm btn-icon" onClick={() => saveTarget(line.category.id)} aria-label={t('common.save')}>
                              <Check size={15} />
                            </button>
                            <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={cancelEdit} aria-label={t('common.cancel')}>
                              <X size={15} />
                            </button>
                          </div>
                        ) : (
                          <button type="button" className="target-btn" onClick={() => startEdit(line.category.id, line.target)}>
                            <Pencil size={12} />
                            {line.target > 0 ? `${t('budgets.target')}: ${formatMoney(line.target, base, l)}` : t('budgets.setTarget')}
                          </button>
                        )}
                        <span className="num">
                          {line.remaining < 0 ? (
                            <span className="negative strong">{t('budgets.over', { amount: formatMoney(-line.remaining, base, l) })}</span>
                          ) : line.target > 0 || line.carryIn !== 0 ? (
                            <span>{t('budgets.left', { amount: formatMoney(line.remaining, base, l) })}</span>
                          ) : null}
                        </span>
                      </div>
                      {line.rollover && line.carryIn !== 0 && (
                        <div className="hint mt-4">
                          ↻ {t('budgets.carry')}: {line.carryIn > 0 ? '+' : '−'}{formatMoney(Math.abs(line.carryIn), base, l)} → {t('budgets.available')}: {formatMoney(line.available, base, l)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {bv.unbudgeted.length > 0 && (
            <section className="card section">
              <div className="section-head">
                <div>
                  <h2 className="section-title">{t('budgets.unbudgeted')}</h2>
                  <p className="section-sub">{formatMoney(bv.unbudgeted.reduce((s, u) => s + u.spent, 0), base, l)}</p>
                </div>
              </div>
              {bv.unbudgeted.map((u) => {
                const disp = catDisplay(vault, u.category.id, l);
                return (
                  <div key={u.category.id} className="budget-row">
                    <div className="budget-row-top" style={{ marginBottom: 0 }}>
                      <span className="cat-avatar sm" style={{ ['--c' as string]: disp.color }}>
                        <CategoryIcon name={disp.icon} size={15} />
                      </span>
                      <div className="grow">
                        <div className="budget-name ellipsis">{disp.name}</div>
                      </div>
                      <div className="budget-nums">
                        <div className="big num">{formatMoney(u.spent, base, l)}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        onClick={() => {
                          upsertBudget(u.category.id, 0);
                          startEdit(u.category.id, 0);
                        }}
                      >
                        <Plus size={14} /> {t('budgets.target')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}

      <CategoryPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        kind="expense"
        onSelect={onPickCategory}
        title={t('budgets.pickCategory')}
      />

      <ConfirmDialog
        open={confirm === 'auto'}
        onClose={() => setConfirm(null)}
        onConfirm={runAutoFill}
        danger={false}
        title={t('budgets.autoFill')}
        body={t('budgets.autoFillConfirm')}
        confirmLabel={t('common.confirm')}
      />
      <ConfirmDialog
        open={confirm === 'copy'}
        onClose={() => setConfirm(null)}
        onConfirm={runCopyPrev}
        danger={false}
        title={t('budgets.copyPrev')}
        body={t('budgets.copyConfirm')}
        confirmLabel={t('common.confirm')}
      />
      <ConfirmDialog
        open={confirm === 'clear'}
        onClose={() => setConfirm(null)}
        onConfirm={runClear}
        title={t('budgets.clearMonth')}
        body={t('budgets.noBudgetsSub')}
        confirmLabel={t('budgets.clearMonth')}
      />
    </>
  );
}

