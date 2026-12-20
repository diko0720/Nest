import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { Sheet, Switch } from './ui';
import { ACCOUNT_COLORS } from './AccountIcon';
import { CURRENCIES, PALETTE, amountToInput, currencySymbol, parseAmount } from '../domain/money';
import { nowISO, todayISO } from '../domain/dates';
import { newId } from '../lib/idb';
import type { Account, AccountType } from '../domain/types';

const TYPES: AccountType[] = ['checking', 'cash', 'savings', 'investment', 'credit', 'loan'];

export function AccountForm({ open, onClose, account, defaultType }: { open: boolean; onClose: () => void; account?: Account; defaultType?: AccountType }) {
  const { vault, update } = useVaultData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const base = vault.settings.baseCurrency;

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [currency, setCurrency] = useState(base);
  const [opening, setOpening] = useState('');
  const [institution, setInstitution] = useState('');
  const [color, setColor] = useState(ACCOUNT_COLORS.checking);
  const [creditLimit, setCreditLimit] = useState('');
  const [apr, setApr] = useState('');
  const [minPayment, setMinPayment] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (account) {
      setName(account.name);
      setType(account.type);
      setCurrency(account.currency);
      const liab = account.type === 'credit' || account.type === 'loan';
      setOpening(amountToInput(liab ? Math.abs(account.openingBalance) : account.openingBalance, account.currency));
      setInstitution(account.institution ?? '');
      setColor(account.color);
      setCreditLimit(account.creditLimit ? amountToInput(account.creditLimit, account.currency) : '');
      setApr(account.apr !== undefined ? String(account.apr) : '');
      setMinPayment(account.minPayment ? amountToInput(account.minPayment, account.currency) : '');
      setDueDay(account.dueDay ? String(account.dueDay) : '');
      setArchived(!!account.archived);
    } else {
      const ty = defaultType ?? 'checking';
      setName('');
      setType(ty);
      setCurrency(base);
      setOpening('');
      setInstitution('');
      setColor(ACCOUNT_COLORS[ty]);
      setCreditLimit('');
      setApr('');
      setMinPayment('');
      setDueDay('');
      setArchived(false);
    }
  }, [open, account, base, defaultType]);

  const isLiab = type === 'credit' || type === 'loan';

  const changeType = (next: AccountType) => {
    setType(next);
    setColor(ACCOUNT_COLORS[next]);
  };

  const save = () => {
    if (!name.trim()) {
      setError(t('accounts.name') + ': ' + t('common.required'));
      return;
    }
    const openingMinor = opening.trim() === '' ? 0 : parseAmount(opening, currency);
    if (openingMinor === null) {
      setError(t('tx.invalidAmount'));
      return;
    }
    const limit = creditLimit.trim() ? parseAmount(creditLimit, currency) : null;
    const minPay = minPayment.trim() ? parseAmount(minPayment, currency) : null;
    const aprNum = apr.trim() === '' ? undefined : Number(apr.replace(',', '.'));
    if (limit !== null && limit < 0) {
      setError(t('tx.invalidAmount'));
      return;
    }
    if (minPay !== null && minPay < 0) {
      setError(t('tx.invalidAmount'));
      return;
    }
    if (aprNum !== undefined && (!Number.isFinite(aprNum) || aprNum < 0)) {
      setError(t('tx.invalidAmount'));
      return;
    }
    const obj: Account = {
      id: account?.id ?? newId('acc_'),
      name: name.trim(),
      type,
      currency,
      openingBalance: isLiab ? -Math.abs(openingMinor) : openingMinor,
      color,
      institution: institution.trim() || undefined,
      archived: archived || undefined,
      creditLimit: isLiab && limit !== null ? limit : undefined,
      apr: isLiab ? aprNum : undefined,
      minPayment: isLiab && minPay !== null ? minPay : undefined,
      dueDay: isLiab && dueDay.trim() ? Math.min(31, Math.max(1, parseInt(dueDay, 10) || 1)) : undefined,
      createdAt: account?.createdAt ?? nowISO(),
    };
    update((v) => {
      const accounts = account ? v.accounts.map((a) => (a.id === account.id ? obj : a)) : [...v.accounts, obj];
      let rates = v.rates;
      if (currency !== base && !v.rates.some((r) => r.currency === currency)) {
        rates = [...v.rates, { id: `${currency}:${todayISO()}`, currency, date: todayISO(), rate: 1 }];
      }
      return { ...v, accounts, rates };
    });
    toast(account ? t('accounts.updated') : t('accounts.created'));
    onClose();
  };

  const symbol = currencySymbol(currency);

  return (
    <Sheet open={open} onClose={onClose} title={account ? t('accounts.editTitle') : t('accounts.addTitle')}>
      <div className="form-grid">
        <div className="field span-2">
          <label className="label" htmlFor="ac-name">{t('accounts.name')}</label>
          <input id="ac-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('accounts.namePlaceholder')} autoFocus />
        </div>
        <div className="field">
          <label className="label" htmlFor="ac-type">{t('accounts.type')}</label>
          <select id="ac-type" className="select" value={type} onChange={(e) => changeType(e.target.value as AccountType)}>
            {TYPES.map((ty) => (
              <option key={ty} value={ty}>{t(`accounts.accountType.${ty}`)}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="ac-cur">{t('accounts.currency')}</label>
          <select id="ac-cur" className="select" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="ac-open">{isLiab ? t('debts.balance') : t('accounts.opening')}</label>
          <div className="input-wrap">
            <span className="prefix">{symbol}</span>
            <input id="ac-open" className="input num" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0.00" />
          </div>
          <div className="hint">{isLiab ? t('debts.current') : t('accounts.openingHint')}</div>
        </div>
        <div className="field">
          <label className="label" htmlFor="ac-inst">{t('accounts.institution')}</label>
          <input id="ac-inst" className="input" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder={t('accounts.institutionPlaceholder')} />
        </div>

        {isLiab && (
          <>
            <div className="field">
              <label className="label" htmlFor="ac-limit">{t('accounts.creditLimit')} <span className="opt">({type === 'credit' ? '' : t('common.optional')})</span></label>
              <div className="input-wrap">
                <span className="prefix">{symbol}</span>
                <input id="ac-limit" className="input num" inputMode="decimal" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} placeholder="0.00" />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="ac-apr">{t('accounts.apr')}</label>
              <input id="ac-apr" className="input num" inputMode="decimal" value={apr} onChange={(e) => setApr(e.target.value)} placeholder="0" />
            </div>
            <div className="field">
              <label className="label" htmlFor="ac-min">{t('accounts.minPayment')}</label>
              <div className="input-wrap">
                <span className="prefix">{symbol}</span>
                <input id="ac-min" className="input num" inputMode="decimal" value={minPayment} onChange={(e) => setMinPayment(e.target.value)} placeholder="0.00" />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="ac-due">{t('accounts.dueDay')}</label>
              <input id="ac-due" className="input num" inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value)} placeholder="1–31" />
            </div>
          </>
        )}

        <div className="field span-2">
          <span className="label">{t('accounts.color')}</span>
          <div className="color-swatches">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch ${color === c ? 'selected' : ''}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={c}
              />
            ))}
          </div>
        </div>

        {account && (
          <div className="field span-2">
            <div className="switch-row" style={{ padding: '4px 0 0' }}>
              <div>
                <div className="setting-name">{t('accounts.archive')}</div>
                <div className="setting-desc">{t('accounts.archiveNote')}</div>
              </div>
              <Switch on={archived} onChange={setArchived} label={t('accounts.archive')} />
            </div>
          </div>
        )}
      </div>

      {error && <div className="form-error mt-12">{error}</div>}
      <div className="sheet-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-primary" onClick={save}>{t('common.save')}</button>
      </div>
    </Sheet>
  );
}
