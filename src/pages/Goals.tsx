import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, Pencil, PiggyBank, Plus, Target, Trash2, TrendingUp } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { goalMonthlyNeeded, latestRate } from '../domain/logic';
import { convertMinor, CURRENCIES, currencyDecimals, currencySymbol, formatMoney, parseAmount, amountToInput } from '../domain/money';
import { formatDate, nowISO, todayISO } from '../domain/dates';
import { newId } from '../lib/idb';
import type { Goal, Lang } from '../domain/types';
import { ConfirmDialog, EmptyState, PageHeader, Progress, Sheet } from '../components/ui';

const GOAL_COLORS = ['#157a5a', '#4a7fa5', '#d98e4a', '#b07aa1', '#c2553f', '#3f8e9e', '#7c6bb0', '#d4a03c'];

export function Goals() {
  const { vault, update, lang } = useVaultData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | undefined>();
  const [contribFor, setContribFor] = useState<Goal | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);

  // form
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [currency, setCurrency] = useState(base);
  const [targetDate, setTargetDate] = useState('');
  const [note, setNote] = useState('');
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [error, setError] = useState('');

  // contribution
  const [contrib, setContrib] = useState('');

  useEffect(() => {
    if (!formOpen) return;
    setError('');
    if (editing) {
      setName(editing.name);
      setTarget(amountToInput(editing.target, editing.currency));
      setSaved(amountToInput(editing.saved, editing.currency));
      setCurrency(editing.currency);
      setTargetDate(editing.targetDate ?? '');
      setNote(editing.note ?? '');
      setColor(editing.color);
    } else {
      setName('');
      setTarget('');
      setSaved('');
      setCurrency(base);
      setTargetDate('');
      setNote('');
      setColor(GOAL_COLORS[Math.floor(Math.random() * GOAL_COLORS.length)]);
    }
  }, [formOpen, editing, base]);

  const totalSavedBase = useMemo(
    () => vault.goals.reduce((sum, g) => sum + convertMinor(g.saved, latestRate(vault, g.currency), g.currency, base), 0),
    [vault.goals, vault, base],
  );

  const openNew = () => {
    setEditing(undefined);
    setFormOpen(true);
  };
  const openEdit = (g: Goal) => {
    setEditing(g);
    setFormOpen(true);
  };

  const save = () => {
    if (!name.trim()) {
      setError(t('goals.name'));
      return;
    }
    const targetMinor = parseAmount(target, currency);
    if (targetMinor === null || targetMinor <= 0) {
      setError(t('tx.invalidAmount'));
      return;
    }
    const savedMinor = saved.trim() === '' ? 0 : parseAmount(saved, currency);
    if (savedMinor === null || savedMinor < 0) {
      setError(t('tx.invalidAmount'));
      return;
    }
    const goal: Goal = {
      id: editing?.id ?? newId('goal_'),
      name: name.trim(),
      target: targetMinor,
      saved: savedMinor,
      currency,
      targetDate: targetDate || undefined,
      note: note.trim() || undefined,
      color,
      createdAt: editing?.createdAt ?? nowISO(),
    };
    update((v) => ({
      ...v,
      goals: editing ? v.goals.map((g) => (g.id === editing.id ? goal : g)) : [...v.goals, goal],
    }));
    toast(editing ? t('goals.updated') : t('goals.created'));
    setFormOpen(false);
  };

  const openContrib = (g: Goal) => {
    setContrib('');
    setContribFor(g);
  };

  const addContribution = () => {
    if (!contribFor) return;
    const goal = contribFor;
    const amt = parseAmount(contrib, goal.currency);
    if (amt === null || amt <= 0) {
      toast(t('tx.invalidAmount'), { tone: 'error' });
      return;
    }
    update((v) => ({ ...v, goals: v.goals.map((g) => (g.id === goal.id ? { ...g, saved: g.saved + amt } : g)) }));
    toast(t('goals.contributed'));
    setContribFor(null);
  };

  const remove = () => {
    if (!deleting) return;
    update((v) => ({ ...v, goals: v.goals.filter((g) => g.id !== deleting.id) }));
    toast(t('goals.deleted'));
    setDeleting(null);
  };

  const sorted = useMemo(() => [...vault.goals].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [vault.goals]);
  const contribGoal = contribFor ? vault.goals.find((g) => g.id === contribFor.id) ?? contribFor : null;

  return (
    <>
      <PageHeader
        title={t('goals.title')}
        sub={vault.goals.length > 0 ? `${t('goals.totalSaved')}: ${formatMoney(totalSavedBase, base, l)}` : undefined}
        actions={
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={17} /> {t('goals.addTitle')}
          </button>
        }
      />

      {sorted.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Target size={24} />}
            title={t('goals.noGoals')}
            sub={t('goals.noGoalsSub')}
            action={<button type="button" className="btn btn-primary" onClick={openNew}><Plus size={17} /> {t('goals.addTitle')}</button>}
          />
        </div>
      ) : (
        <div className="grid-2">
          {sorted.map((g) => {
            const pct = g.target > 0 ? g.saved / g.target : 0;
            const done = g.saved >= g.target && g.target > 0;
            const monthly = goalMonthlyNeeded(g);
            const overdue = !!g.targetDate && g.targetDate < todayISO() && !done;
            return (
              <article key={g.id} className="card goal-card">
                <div className="goal-top">
                  <span className="cat-avatar lg" style={{ ['--c' as string]: g.color, borderRadius: 16 }}>
                    <Target size={24} />
                  </span>
                  <div className="grow">
                    <div className="goal-name">{g.name}</div>
                    {g.note && <div className="hint mt-4">{g.note}</div>}
                    <div className="row wrap gap-4 mt-8">
                      {g.targetDate && (
                        <span className={`badge ${overdue ? 'badge-negative' : 'badge-outline'}`}>
                          <CalendarDays size={12} /> {formatDate(g.targetDate, l, { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      )}
                      {done && <span className="badge badge-positive">✓ {t('goals.completed')}</span>}
                    </div>
                  </div>
                  <div className="row gap-4">
                    <button type="button" className="icon-btn-plain" onClick={() => openEdit(g)} aria-label={t('common.edit')}>
                      <Pencil size={16} />
                    </button>
                    <button type="button" className="icon-btn-plain" onClick={() => setDeleting(g)} aria-label={t('common.delete')}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="goal-figures">
                    <span className="goal-saved num">{formatMoney(g.saved, g.currency, l)}</span>
                    <span className="goal-target num">{t('goals.progress', { pct: Math.min(100, Math.round(pct * 100)) })} · {formatMoney(g.target, g.currency, l)}</span>
                  </div>
                  <div className="mt-8">
                    <Progress pct={pct} size="lg" warnAt={2} />
                  </div>
                </div>

                <div className="row between wrap gap-8">
                  <div className="hint" style={{ flex: '1 1 160px' }}>
                    {monthly !== null && !done
                      ? t('goals.monthlyNeeded', { amount: formatMoney(monthly, g.currency, l) })
                      : overdue
                        ? t('goals.overdue')
                        : !g.targetDate
                          ? t('goals.noDate')
                          : ''}
                  </div>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => openContrib(g)}>
                    <PiggyBank size={15} /> {t('goals.addContribution')}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / edit goal */}
      <Sheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('goals.editTitle') : t('goals.addTitle')}
        wide
      >
        <div className="form-grid">
          <div className="field span-2">
            <label className="label" htmlFor="goal-name">{t('goals.name')}</label>
            <input id="goal-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('goals.namePlaceholder')} autoFocus />
          </div>
          <div className="field">
            <label className="label" htmlFor="goal-target">{t('goals.target')}</label>
            <div className="input-wrap">
              <span className="prefix">{currencySymbol(currency)}</span>
              <input id="goal-target" className="input num" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="0.00" />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="goal-saved">{t('goals.saved')}</label>
            <div className="input-wrap">
              <span className="prefix">{currencySymbol(currency)}</span>
              <input id="goal-saved" className="input num" inputMode="decimal" value={saved} onChange={(e) => setSaved(e.target.value)} placeholder="0.00" />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="goal-cur">{t('goals.currency')}</label>
            <select
              id="goal-cur"
              className="select"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setTarget('');
                setSaved('');
              }}
            >
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="goal-date">{t('goals.targetDate')} <span className="opt">({t('common.optional')})</span></label>
            <input id="goal-date" className="input" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
          <div className="field span-2">
            <label className="label" htmlFor="goal-note">{t('goals.note')} <span className="opt">({t('common.optional')})</span></label>
            <input id="goal-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="field span-2">
            <span className="label">{t('goals.color')}</span>
            <div className="color-swatches">
              {GOAL_COLORS.map((c) => (
                <button key={c} type="button" className={`swatch ${color === c ? 'selected' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
              ))}
            </div>
          </div>
        </div>
        {error && <div className="form-error mt-12">{error}</div>}
        <div className="sheet-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={save}>{t('common.save')}</button>
        </div>
      </Sheet>

      {/* Contribution */}
      <Sheet open={!!contribGoal} onClose={() => setContribFor(null)} title={contribGoal ? contribGoal.name : ''} subtitle={t('goals.addContribution')}>
        {contribGoal && (
          <>
            <div className="row between mb-12">
              <span className="muted small">{t('goals.saved')}</span>
              <span className="num strong">{formatMoney(contribGoal.saved, contribGoal.currency, l)}</span>
            </div>
            <Progress pct={contribGoal.target > 0 ? contribGoal.saved / contribGoal.target : 0} size="lg" warnAt={2} />
            <div className="field mt-16">
              <label className="label" htmlFor="goal-contrib">{t('goals.contributionAmount')} ({contribGoal.currency})</label>
              <div className="input-wrap">
                <span className="prefix">{currencySymbol(contribGoal.currency)}</span>
                <input
                  id="goal-contrib"
                  className="input num"
                  inputMode="decimal"
                  value={contrib}
                  onChange={(e) => setContrib(e.target.value)}
                  placeholder="0.00"
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && addContribution()}
                />
              </div>
            </div>
            <div className="row wrap gap-8 mt-12">
              {[100, 500, 1000].map((d) => (
                <button
                  key={d}
                  type="button"
                  className="chip"
                  onClick={() => setContrib(amountToInput(d * 10 ** currencyDecimals(contribGoal.currency), contribGoal.currency))}
                >
                  +{formatMoney(d * 10 ** currencyDecimals(contribGoal.currency), contribGoal.currency, l)}
                </button>
              ))}
            </div>
            <div className="sheet-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setContribFor(null)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn-primary" onClick={addContribution}><TrendingUp size={16} /> {t('goals.addContribution')}</button>
            </div>
          </>
        )}
      </Sheet>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        title={t('goals.deleteConfirm')}
        body={deleting?.name}
        confirmLabel={t('common.delete')}
      />
    </>
  );
}
