import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowDownLeft, ArrowLeft, ArrowLeftRight, ArrowUpRight, ChevronRight, Plus, Tag, Trash2, X,
} from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { CategoryPicker } from '../components/CategoryPicker';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog, Segmented, Switch } from '../components/ui';
import { catDisplay, pickableCategories } from '../components/catUtils';
import { categoryById, applyRules, rateForDate, txnLines } from '../domain/logic';
import { amountToInput, convertMinor, currencySymbol, formatMoney, parseAmount } from '../domain/money';
import { addDaysISO, nowISO, todayISO } from '../domain/dates';
import { newId } from '../lib/idb';
import { categoryLabel } from '../db/seed';
import type { Lang, Transaction, TxnEntry, TxnType } from '../domain/types';

interface EntryDraft {
  categoryId?: string;
  amount: string;
}

export function TransactionForm() {
  const { id } = useParams();
  const { vault, update, lang } = useVaultData();
  const { t } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  const existing = id ? vault.transactions.find((tx) => tx.id === id) : undefined;
  const accounts = useMemo(() => vault.accounts.filter((a) => !a.archived), [vault.accounts]);
  const initAccId = existing?.accountId ?? accounts[0]?.id ?? '';
  const initToId = existing?.toAccountId ?? accounts.find((a) => a.id !== initAccId)?.id ?? '';
  const initAccCur = accountCurrency(vault, initAccId, base);
  const initToCur = accountCurrency(vault, initToId, base);

  const [type, setType] = useState<TxnType>(existing?.type ?? 'expense');
  const [accountId, setAccountId] = useState(initAccId);
  const [toAccountId, setToAccountId] = useState(initToId);
  const [amountStr, setAmountStr] = useState(existing ? amountToInput(existing.amount, initAccCur) : '');
  const [date, setDate] = useState(existing?.date ?? todayISO());
  const [payee, setPayee] = useState(existing?.payee ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [tagsStr, setTagsStr] = useState(existing?.tags.join(', ') ?? '');
  const [categoryId, setCategoryId] = useState<string | undefined>(existing?.categoryId);
  const [split, setSplit] = useState(!!existing?.entries?.length);
  const [entries, setEntries] = useState<EntryDraft[]>(
    existing?.entries?.map((e) => ({ categoryId: e.categoryId, amount: amountToInput(e.amount, initAccCur) })) ?? [],
  );
  const [rateStr, setRateStr] = useState(existing ? String(existing.rate) : String(rateForDate(vault, initAccCur, date)));
  const [toAmountStr, setToAmountStr] = useState(existing?.toAmount !== undefined ? amountToInput(existing.toAmount, initToCur) : '');
  const [toAmountTouched, setToAmountTouched] = useState(!!existing?.toAccountId);
  const [picker, setPicker] = useState<{ kind: 'expense' | 'income' | 'savings'; lineIndex?: number } | null>(null);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  const acc = accounts.find((a) => a.id === accountId) ?? vault.accounts.find((a) => a.id === accountId);
  const toAcc = vault.accounts.find((a) => a.id === toAccountId);
  const selectAccounts = acc && !accounts.some((a) => a.id === acc.id) ? [...accounts, acc] : accounts;
  const selectToAccounts = selectAccounts.filter((a) => a.id !== accountId || a.id === toAccountId).filter((a) => a.id !== accountId);
  const toOptions = toAcc && !selectToAccounts.some((a) => a.id === toAcc.id) ? [...selectToAccounts, toAcc] : selectToAccounts;
  const accCur = acc?.currency ?? base;
  const toCur = toAcc?.currency ?? base;
  const amountMinor = parseAmount(amountStr, accCur) ?? 0;
  const kind = type === 'income' ? 'income' : 'expense';

  const recentCats = useMemo(() => {
    if (type === 'transfer') return [];
    const cutoff = addDaysISO(todayISO(), -120);
    const counts = new Map<string, number>();
    for (const tx of vault.transactions) {
      if (tx.date < cutoff || tx.entries?.length || tx.type !== type || !tx.categoryId) continue;
      const cat = categoryById(vault, tx.categoryId);
      if (!cat || cat.archived || cat.kind !== kind) continue;
      counts.set(cat.id, (counts.get(cat.id) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([catId]) => categoryById(vault, catId))
      .filter((c): c is NonNullable<typeof c> => !!c);
  }, [vault, type, kind]);

  if (id && !existing) {
    return (
      <div className="form-page">
        <div className="form-topbar">
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => navigate('/transactions')} aria-label={t('common.back')}>
            <ArrowLeft size={20} />
          </button>
          <div className="form-topbar-title">{t('tx.editTitle')}</div>
          <span style={{ width: 40 }} />
        </div>
        <div className="card center">
          <div className="empty-sub mb-12">{t('common.error')}</div>
          <Link to="/transactions" className="btn btn-primary">{t('tx.title')}</Link>
        </div>
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="form-page">
        <div className="form-topbar">
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => navigate(-1)} aria-label={t('common.back')}>
            <ArrowLeft size={20} />
          </button>
          <div className="form-topbar-title">{existing ? t('tx.editTitle') : t('tx.addTitle')}</div>
          <span style={{ width: 40 }} />
        </div>
        <div className="card center">
          <div className="empty-sub mb-12">{t('tx.chooseAccountFirst')}</div>
          <Link to="/accounts" className="btn btn-primary">{t('accounts.addTitle')}</Link>
        </div>
      </div>
    );
  }

  const crossCurrency = type === 'transfer' && accCur !== toCur;

  const receivedFor = (amountInput: string, fromCur: string, targetCur: string, dateStr: string): string => {
    const amt = parseAmount(amountInput, fromCur);
    if (amt === null || amt <= 0) return '';
    const cross = rateForDate(vault, fromCur, dateStr) / rateForDate(vault, targetCur, dateStr);
    return amountToInput(convertMinor(amt, cross, fromCur, targetCur), targetCur);
  };

  const changeType = (next: TxnType) => {
    setError('');
    setType(next);
    setCategoryId(undefined);
    setSplit(false);
    setEntries([]);
    if (next === 'transfer') {
      if (toAccountId === accountId) {
        const other = accounts.find((a) => a.id !== accountId);
        setToAccountId(other?.id ?? '');
      }
    }
  };

  const changeAccount = (nextId: string) => {
    setAccountId(nextId);
    const cur = accountCurrency(vault, nextId, base);
    setRateStr(String(rateForDate(vault, cur, date)));
    if (nextId === toAccountId) {
      const other = accounts.find((a) => a.id !== nextId);
      setToAccountId(other?.id ?? '');
    } else if (type === 'transfer' && !toAmountTouched) {
      setToAmountStr(receivedFor(amountStr, cur, toCur, date));
    }
  };

  const changeDate = (d: string) => {
    setDate(d);
    setRateStr(String(rateForDate(vault, accCur, d)));
  };

  const changeAmount = (v: string) => {
    setAmountStr(v);
    if (crossCurrency && !toAmountTouched) {
      setToAmountStr(receivedFor(v, accCur, toCur, date));
    }
  };

  const changeToAccount = (nextId: string) => {
    setToAccountId(nextId);
    setToAmountTouched(false);
    const cur = accountCurrency(vault, nextId, base);
    if (type === 'transfer' && cur !== accCur) {
      setToAmountStr(receivedFor(amountStr, accCur, cur, date));
    } else {
      setToAmountStr('');
    }
  };

  const suggestCategory = () => {
    if (type === 'transfer' || split || categoryId) return;
    const found = applyRules(vault, payee, note, kind);
    if (found) setCategoryId(found);
  };

  const chooseCategory = (catId: string) => {
    if (picker?.lineIndex !== undefined) {
      setEntries((list) => list.map((e, i) => (i === picker.lineIndex ? { ...e, categoryId: catId } : e)));
    } else {
      setCategoryId(catId);
    }
    setPicker(null);
  };

  const toggleSplit = (on: boolean) => {
    setSplit(on);
    if (on) {
      setEntries([
        { categoryId, amount: amountStr },
        { categoryId: undefined, amount: '' },
      ]);
    } else {
      setEntries([]);
    }
  };

  const addLine = () => setEntries((list) => [...list, { categoryId: undefined, amount: '' }]);
  const removeLine = (index: number) => setEntries((list) => list.filter((_, i) => i !== index));
  const updateLine = (index: number, patch: Partial<EntryDraft>) =>
    setEntries((list) => list.map((e, i) => (i === index ? { ...e, ...patch } : e)));

  const save = (andNew: boolean) => {
    setError('');
    if (!acc) {
      setError(t('tx.chooseAccountFirst'));
      return;
    }
    const amount = parseAmount(amountStr, accCur);
    if (amount === null || amount <= 0) {
      setError(t('tx.invalidAmount'));
      return;
    }
    let rate = 1;
    if (accCur !== base) {
      rate = Number(rateStr.replace(',', '.'));
      if (!Number.isFinite(rate) || rate <= 0) {
        setError(t('tx.invalidRate'));
        return;
      }
    }
    let parsedEntries: TxnEntry[] | undefined;
    let finalCategory: string | undefined;
    if (type === 'transfer') {
      if (!toAcc || toAccountId === accountId) {
        setError(t('tx.invalidAccounts'));
        return;
      }
      if (categoryId && categoryById(vault, categoryId)?.kind !== 'savings') {
        // ignore mismatched purpose
      }
    } else if (split) {
      if (entries.length < 2) {
        setError(t('tx.splitNeedTwo'));
        return;
      }
      parsedEntries = [];
      let sum = 0;
      for (const e of entries) {
        const lineAmt = parseAmount(e.amount, accCur);
        if (!e.categoryId || lineAmt === null || lineAmt <= 0) {
          setError(t('tx.invalidCategory'));
          return;
        }
        sum += lineAmt;
        parsedEntries.push({ categoryId: e.categoryId, amount: lineAmt });
      }
      if (sum !== amount) {
        setError(t('tx.splitMismatch'));
        return;
      }
    } else {
      if (!categoryId || !categoryById(vault, categoryId)) {
        setError(t('tx.invalidCategory'));
        return;
      }
      finalCategory = categoryId;
    }

    let toAmount: number | undefined;
    if (type === 'transfer') {
      if (crossCurrency) {
        const parsed = parseAmount(toAmountStr, toCur);
        if (parsed === null || parsed <= 0) {
          setError(t('tx.invalidAmount'));
          return;
        }
        toAmount = parsed;
      } else {
        toAmount = amount;
      }
    }

    const tags = [...new Set(tagsStr.split(',').map((s) => s.trim().replace(/^#/, '')).filter(Boolean))];
    const txn: Transaction = {
      id: existing?.id ?? newId('txn_'),
      date,
      type,
      accountId,
      amount,
      rate,
      categoryId: type === 'transfer' ? categoryId : split ? undefined : finalCategory,
      entries: type !== 'transfer' && split ? parsedEntries : undefined,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      toAmount: type === 'transfer' ? toAmount : undefined,
      payee: payee.trim() || undefined,
      note: note.trim() || undefined,
      tags,
      importBatchId: existing?.importBatchId,
      createdAt: existing?.createdAt ?? nowISO(),
    };
    const savedType = type;
    update((v) => ({
      ...v,
      transactions: existing ? v.transactions.map((x) => (x.id === existing.id ? txn : x)) : [...v.transactions, txn],
    }));
    localStorage.setItem('nest.lastAccount', accountId);
    toast(existing ? t('tx.updated') : t('tx.created'));
    if (andNew) {
      setAmountStr('');
      setCategoryId(undefined);
      setPayee('');
      setNote('');
      setTagsStr('');
      setSplit(false);
      setEntries([]);
      setRateStr(String(rateForDate(vault, accCur, date)));
      setToAmountTouched(false);
      if (savedType === 'transfer') setToAmountStr('');
      setError('');
      amountRef.current?.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      navigate(-1);
    }
  };

  const doDelete = () => {
    if (!existing) return;
    update((v) => ({ ...v, transactions: v.transactions.filter((x) => x.id !== existing.id) }));
    setConfirmDelete(false);
    toast(t('tx.deleted'));
    navigate(-1);
  };

  const disp = catDisplay(vault, categoryId, l);
  const purpose = type === 'transfer' && categoryId ? catDisplay(vault, categoryId, l) : null;
  const splitSum = entries.reduce((s, e) => s + (parseAmount(e.amount, accCur) ?? 0), 0);
  const baseEquiv = accCur !== base && amountMinor > 0 ? Math.round(amountMinor * (Number(rateStr.replace(',', '.')) || 0)) : null;
  const savingsSections = type === 'transfer' ? pickableCategories(vault, 'savings') : [];

  return (
    <div className="form-page">
      <div className="form-topbar">
        <button type="button" className="btn btn-ghost btn-icon" onClick={() => navigate(-1)} aria-label={t('common.back')}>
          <ArrowLeft size={20} />
        </button>
        <div className="form-topbar-title">{existing ? t('tx.editTitle') : t('tx.addTitle')}</div>
        {existing ? (
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => setConfirmDelete(true)} aria-label={t('tx.delete')}>
            <Trash2 size={19} style={{ color: 'var(--negative)' }} />
          </button>
        ) : (
          <span style={{ width: 40 }} />
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        noValidate
      >
        <div className="amount-card">
          <Segmented<TxnType>
            block
            large
            value={type}
            onChange={changeType}
            options={[
              { value: 'expense', label: t('tx.expense'), icon: <ArrowUpRight size={16} /> },
              { value: 'income', label: t('tx.income'), icon: <ArrowDownLeft size={16} /> },
              { value: 'transfer', label: t('tx.transfer'), icon: <ArrowLeftRight size={16} /> },
            ]}
          />
          <div className="amount-row">
            <span className="amount-cur">{currencySymbol(accCur)}</span>
            <input
              ref={amountRef}
              className="amount-input"
              inputMode="decimal"
              placeholder={t('tx.amountPlaceholder')}
              value={amountStr}
              onChange={(e) => changeAmount(e.target.value)}
              aria-label={t('tx.amount')}
              autoFocus={!existing}
            />
          </div>
          <div className="amount-sub">
            <span className="ellipsis">{acc ? acc.name : ''}</span>
            <span className="num">
              {baseEquiv !== null && baseEquiv > 0 ? `≈ ${formatMoney(baseEquiv, base, l)}` : accCur}
            </span>
          </div>
        </div>

        {error && (
          <div className="alert negative mt-12" role="alert">
            <X size={17} />
            <div>{error}</div>
          </div>
        )}

        <div className="stack gap-16 mt-16">
          {/* Category / purpose */}
          {type !== 'transfer' ? (
            <section className="card stack">
              {!split ? (
                <div className="field">
                  <span className="label">{t('tx.category')}</span>
                  <button type="button" className="pick-btn" onClick={() => setPicker({ kind })}>
                    {categoryId ? (
                      <span className="cat-avatar sm" style={{ ['--c' as string]: disp.color }}>
                        <CategoryIcon name={disp.icon} size={16} />
                      </span>
                    ) : (
                      <span className="cat-avatar sm" style={{ ['--c' as string]: 'var(--accent)' }}>
                        <Tag size={15} />
                      </span>
                    )}
                    <span className="pb-main">
                      <span className="pb-title">{categoryId && disp.name ? disp.name : t('tx.chooseCategory')}</span>
                      <span className="pb-sub">{categoryId ? t('tx.changeCategory') : t('tx.ruleHint')}</span>
                    </span>
                    <ChevronRight size={18} className="muted" />
                  </button>
                  {recentCats.length > 0 && (
                    <div className="recent-cats mt-4">
                      {recentCats.map((c) => {
                        const cd = catDisplay(vault, c.id, l);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className={`chip ${categoryId === c.id ? 'active' : ''}`}
                            onClick={() => setCategoryId(categoryId === c.id ? undefined : c.id)}
                          >
                            <span className="cat-dot" style={{ ['--c' as string]: categoryId === c.id ? 'currentColor' : cd.color }} />
                            {cd.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="field">
                  <span className="label">{t('tx.split')}</span>
                  <div className="stack-sm">
                    {entries.map((e, i) => {
                      const ed = catDisplay(vault, e.categoryId, l);
                      return (
                        <div key={i} className="split-line">
                          <button type="button" className="pick-btn" style={{ padding: '8px 10px' }} onClick={() => setPicker({ kind, lineIndex: i })}>
                            {e.categoryId ? (
                              <span className="cat-avatar sm" style={{ ['--c' as string]: ed.color }}>
                                <CategoryIcon name={ed.icon} size={15} />
                              </span>
                            ) : (
                              <span className="cat-avatar sm" style={{ ['--c' as string]: 'var(--accent)' }}>
                                <Tag size={14} />
                              </span>
                            )}
                            <span className="pb-main">
                              <span className="pb-title ellipsis" style={{ display: 'block', fontSize: 13 }}>{e.categoryId ? ed.name : t('tx.chooseCategory')}</span>
                            </span>
                          </button>
                          <input
                            className="input num"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={e.amount}
                            onChange={(ev) => updateLine(i, { amount: ev.target.value })}
                            aria-label={t('tx.amount')}
                          />
                          <button type="button" className="icon-btn-plain" onClick={() => removeLine(i)} aria-label={t('tx.removeLine')} disabled={entries.length <= 2}>
                            <X size={16} />
                          </button>
                        </div>
                      );
                    })}
                    <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={addLine}>
                      <Plus size={15} /> {t('tx.addLine')}
                    </button>
                  </div>
                  <div className={`hint ${splitSum !== amountMinor && entries.length > 0 ? 'negative' : ''}`}>
                    {t('tx.splitTotal', { amount: formatMoney(splitSum, accCur, l), total: formatMoney(amountMinor, accCur, l) })}
                  </div>
                </div>
              )}
              <div className="switch-row" style={{ borderTop: '1px solid var(--line)', paddingBottom: 0 }}>
                <div>
                  <div className="setting-name">{t('tx.split')}</div>
                  <div className="setting-desc">{t('tx.splitHint')}</div>
                </div>
                <Switch on={split} onChange={toggleSplit} label={t('tx.split')} />
              </div>
            </section>
          ) : (
            <section className="card stack">
              <div className="field">
                <span className="label">{t('tx.savingsPurpose')} <span className="opt">({t('common.optional')})</span></span>
                {purpose ? (
                  <button
                    type="button"
                    className="pick-btn"
                    onClick={() => {
                      setCategoryId(undefined);
                      setPicker({ kind: 'savings' });
                    }}
                  >
                    <span className="cat-avatar sm" style={{ ['--c' as string]: purpose.color }}>
                      <CategoryIcon name={purpose.icon} size={16} />
                    </span>
                    <span className="pb-main">
                      <span className="pb-title">{purpose.name}</span>
                      <span className="pb-sub">{t('tx.changeCategory')}</span>
                    </span>
                    <X size={17} className="muted" onClick={(e) => { e.stopPropagation(); setCategoryId(undefined); }} />
                  </button>
                ) : (
                  <button type="button" className="pick-btn" onClick={() => setPicker({ kind: 'savings' })}>
                    <span className="cat-avatar sm" style={{ ['--c' as string]: 'var(--accent)' }}>
                      <Tag size={15} />
                    </span>
                    <span className="pb-main">
                      <span className="pb-title">{t('tx.chooseCategory')}</span>
                      <span className="pb-sub">{t('tx.savingsPurposeHint')}</span>
                    </span>
                    <ChevronRight size={18} className="muted" />
                  </button>
                )}
                {!purpose && savingsSections.length > 0 && (
                  <div className="recent-cats mt-4">
                    {savingsSections
                      .flatMap((s) => s.cats)
                      .slice(0, 5)
                      .map((c) => {
                        const cd = catDisplay(vault, c.id, l);
                        return (
                          <button key={c.id} type="button" className="chip" onClick={() => setCategoryId(c.id)}>
                            <span className="cat-dot" style={{ ['--c' as string]: cd.color }} />
                            {cd.name}
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Accounts and details */}
          <section className="card">
            <div className="form-grid">
              <div className="field">
                <label className="label" htmlFor="tx-account">{type === 'transfer' ? t('tx.account') : t('common.account')}</label>
                <select id="tx-account" className="select" value={accountId} onChange={(e) => changeAccount(e.target.value)}>
                  {selectAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                  ))}
                </select>
              </div>
              {type === 'transfer' && (
                <div className="field">
                  <label className="label" htmlFor="tx-to">{t('tx.toAccount')}</label>
                  <select id="tx-to" className="select" value={toAccountId} onChange={(e) => changeToAccount(e.target.value)}>
                    {toOptions.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="field">
                <label className="label" htmlFor="tx-date">{t('tx.date')}</label>
                <input id="tx-date" className="input" type="date" value={date} onChange={(e) => changeDate(e.target.value)} />
              </div>
              <div className="field">
                <label className="label" htmlFor="tx-payee">{t('tx.payee')} <span className="opt">({t('common.optional')})</span></label>
                <input
                  id="tx-payee"
                  className="input"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                  onBlur={suggestCategory}
                  placeholder={t('tx.payeePlaceholder')}
                />
              </div>
              <div className="field span-2">
                <label className="label" htmlFor="tx-note">{t('tx.note')} <span className="opt">({t('common.optional')})</span></label>
                <input
                  id="tx-note"
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={suggestCategory}
                  placeholder={t('tx.notePlaceholder')}
                />
              </div>
              <div className="field span-2">
                <label className="label" htmlFor="tx-tags">{t('tx.tags')} <span className="opt">({t('common.optional')})</span></label>
                <input id="tx-tags" className="input" value={tagsStr} onChange={(e) => setTagsStr(e.target.value)} placeholder={t('tx.tagsPlaceholder')} />
                <div className="hint">{t('tx.tagsHint')}</div>
              </div>
            </div>
          </section>

          {/* Conversion */}
          {(accCur !== base || crossCurrency) && (
            <section className="card">
              <div className="form-grid">
                {accCur !== base && (
                  <div className="field">
                    <label className="label" htmlFor="tx-rate">{t('tx.rate')}</label>
                    <div className="row gap-8">
                      <span className="hint nowrap">1 {accCur} =</span>
                      <input
                        id="tx-rate"
                        className="input num"
                        style={{ maxWidth: 130 }}
                        inputMode="decimal"
                        value={rateStr}
                        onChange={(e) => setRateStr(e.target.value)}
                      />
                      <span className="hint nowrap">{base}</span>
                    </div>
                    <div className="hint">{t('tx.rateHint', { from: accCur, to: base })}</div>
                  </div>
                )}
                {crossCurrency && (
                  <div className="field">
                    <label className="label" htmlFor="tx-to-amount">{t('tx.received')} ({toCur})</label>
                    <div className="input-wrap">
                      <span className="prefix">{currencySymbol(toCur)}</span>
                      <input
                        id="tx-to-amount"
                        className="input num"
                        inputMode="decimal"
                        value={toAmountStr}
                        onChange={(e) => {
                          setToAmountStr(e.target.value);
                          setToAmountTouched(true);
                        }}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="hint">1 {accCur} → {toCur}</div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="sheet-actions" style={{ marginTop: 22 }}>
          {!existing && (
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => save(true)}>
              {t('tx.saveAndNew')}
            </button>
          )}
          <button type="submit" className="btn btn-primary btn-lg">
            {type === 'transfer' ? t('tx.saveTransfer') : t('tx.save')}
          </button>
        </div>
      </form>

      <CategoryPicker
        open={!!picker}
        onClose={() => setPicker(null)}
        kind={picker?.kind ?? 'expense'}
        value={picker?.lineIndex !== undefined ? entries[picker.lineIndex]?.categoryId : categoryId}
        onSelect={chooseCategory}
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={doDelete}
        title={t('tx.deleteConfirmTitle')}
        body={t('tx.deleteConfirmBody')}
        confirmLabel={t('tx.delete')}
      />
    </div>
  );
}

function accountCurrency(vault: { accounts: { id: string; currency: string }[] }, accountId: string, fallback: string): string {
  return vault.accounts.find((a) => a.id === accountId)?.currency ?? fallback;
}
