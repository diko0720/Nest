import { useTranslation } from 'react-i18next';
import { ArrowLeftRight } from 'lucide-react';
import type { Transaction } from '../domain/types';
import { useVaultData } from '../state/VaultContext';
import { accountById, categoryById, txnBase } from '../domain/logic';
import { formatMoney } from '../domain/money';
import { catDisplay } from './catUtils';
import { CategoryIcon } from './CategoryIcon';
import { categoryLabel } from '../db/seed';

export function TransactionRow({ txn, onClick, showAccount = true }: { txn: Transaction; onClick?: () => void; showAccount?: boolean }) {
  const { vault, lang } = useVaultData();
  const { t } = useTranslation();
  const account = accountById(vault, txn.accountId);
  const toAccount = accountById(vault, txn.toAccountId);
  const category = categoryById(vault, txn.categoryId);
  const firstCatId = txn.entries?.[0]?.categoryId ?? txn.categoryId;
  const disp = catDisplay(vault, firstCatId, lang);

  const isTransfer = txn.type === 'transfer';
  const isSavings = isTransfer && category?.kind === 'savings';
  const color = isTransfer && !isSavings ? '#6b7c8c' : disp.color;
  const icon = isTransfer && !isSavings ? 'ArrowLeftRight' : disp.icon;

  const isSplit = !!txn.entries && txn.entries.length > 0;
  const categoryName = isSplit ? t('tx.splitBadge', { n: txn.entries!.length }) : disp.name || t('tx.uncategorized');

  let title: string;
  let sub: string;
  if (isTransfer) {
    title = txn.payee?.trim() || (toAccount ? t('tx.transferTo', { name: toAccount.name }) : t('tx.transferBadge'));
    sub = [account?.name, toAccount?.name].filter(Boolean).join(' → ');
    if (category) sub = `${categoryLabel(category, lang)} · ${sub}`;
  } else {
    title = txn.payee?.trim() || categoryName;
    const parts: string[] = [];
    if (txn.payee?.trim()) parts.push(categoryName);
    if (showAccount && account) parts.push(account.name);
    sub = parts.join(' · ');
  }

  const cur = account?.currency ?? vault.settings.baseCurrency;
  const amountText = formatMoney(txn.amount, cur, lang);
  const base = txnBase(vault, txn);
  const showBase = cur !== vault.settings.baseCurrency && !isTransfer;
  const baseText = formatMoney(base, vault.settings.baseCurrency, lang);

  return (
    <button type="button" className="tx-row" onClick={onClick} disabled={!onClick}>
      <span className="cat-avatar" style={{ ['--c' as string]: color }}>
        {icon === 'ArrowLeftRight' ? <ArrowLeftRight size={18} /> : <CategoryIcon name={icon} size={18} />}
      </span>
      <span className="tx-main">
        <span className="tx-title">
          <span className="ellipsis">{title}</span>
        </span>
        <span className="tx-sub">
          {sub && <span className="ellipsis" style={{ maxWidth: '100%' }}>{sub}</span>}
          {txn.tags.map((tag) => (
            <span key={tag} className="tag">#{tag}</span>
          ))}
        </span>
      </span>
      <span className={`tx-amount ${txn.type === 'income' ? 'income' : isTransfer ? 'transfer' : ''}`}>
        {isTransfer ? (isSavings ? `→ ${amountText}` : amountText) : txn.type === 'income' ? `+${amountText}` : `−${amountText}`}
        {isTransfer && txn.toAmount !== undefined && toAccount && toAccount.currency !== cur && (
          <small>→ {formatMoney(txn.toAmount, toAccount.currency, lang)}</small>
        )}
        {showBase && <small>≈ {baseText}</small>}
      </span>
    </button>
  );
}
