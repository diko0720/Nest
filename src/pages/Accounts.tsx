import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Wallet } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { accountBaseBalance, computeBalances, isLiability, netWorth } from '../domain/logic';
import { formatMoney } from '../domain/money';
import type { Account, Lang } from '../domain/types';
import { EmptyState, PageHeader } from '../components/ui';
import { AccountIcon, ACCOUNT_COLORS } from '../components/AccountIcon';
import { AccountForm } from '../components/AccountForm';

export function Accounts() {
  const { vault, lang } = useVaultData();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;
  const [formOpen, setFormOpen] = useState(false);

  const { assets, liabilities, balances, assetTotal, liabilityTotal, nw } = useMemo(() => {
    const b = computeBalances(vault);
    const active = vault.accounts.filter((a) => !a.archived);
    const assets = active.filter((a) => !isLiability(a)).sort((x, y) => accountBaseBalance(vault, y, b) - accountBaseBalance(vault, x, b));
    const liabilities = active.filter((a) => isLiability(a)).sort((x, y) => accountBaseBalance(vault, x, b) - accountBaseBalance(vault, y, b));
    const assetTotal = assets.reduce((s, a) => s + accountBaseBalance(vault, a, b), 0);
    const liabilityTotal = liabilities.reduce((s, a) => s + -accountBaseBalance(vault, a, b), 0);
    const archived = vault.accounts.filter((a) => a.archived);
    return { assets: [...assets, ...archived.filter((a) => !isLiability(a))], liabilities: [...liabilities, ...archived.filter((a) => isLiability(a))], balances: b, assetTotal, liabilityTotal, nw: netWorth(vault) };
  }, [vault]);

  const renderCard = (a: Account) => {
    const bal = balances[a.id] ?? 0;
    const baseBal = accountBaseBalance(vault, a, balances);
    return (
      <button key={a.id} type="button" className="acct-card" onClick={() => navigate(`/accounts/${a.id}`)} style={a.archived ? { opacity: 0.6 } : undefined}>
        <span className="acct-icon" style={{ ['--c' as string]: a.color || ACCOUNT_COLORS[a.type] }}>
          <AccountIcon type={a.type} size={20} />
        </span>
        <span className="grow">
          <span className="acct-name" style={{ display: 'block' }}>
            {a.name} {a.archived && <span className="badge badge-outline" style={{ marginLeft: 4 }}>{t('accounts.archived')}</span>}
          </span>
          <span className="acct-sub" style={{ display: 'block' }}>
            {t(`accounts.accountType.${a.type}`)} · {a.currency}{a.institution ? ` · ${a.institution}` : ''}
          </span>
        </span>
        <span className="acct-bal">
          <span className={`b num ${bal < 0 ? 'neg' : ''}`} style={{ display: 'block' }}>{formatMoney(bal, a.currency, l)}</span>
          {a.currency !== base && <span className="s num" style={{ display: 'block' }}>≈ {formatMoney(baseBal, base, l)}</span>}
        </span>
      </button>
    );
  };

  return (
    <>
      <PageHeader
        title={t('accounts.title')}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
            <Plus size={17} /> {t('accounts.addTitle')}
          </button>
        }
      />

      <div className="card networth-card mb-16">
        <div>
          <div className="stat-label">{t('accounts.netWorth')} · {t('accounts.totalInBase', { currency: base })}</div>
          <div className={`nw-figure num ${nw < 0 ? 'negative' : ''}`} style={{ marginTop: 6 }}>{formatMoney(nw, base, l)}</div>
        </div>
        <div className="nw-split">
          <div>
            <div className="k">{t('accounts.assets')}</div>
            <div className="v num positive">{formatMoney(assetTotal, base, l)}</div>
          </div>
          <div>
            <div className="k">{t('accounts.liabilities')}</div>
            <div className="v num negative">{formatMoney(liabilityTotal, base, l)}</div>
          </div>
        </div>
      </div>

      {vault.accounts.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Wallet size={24} />}
            title={t('accounts.title')}
            sub={t('onboarding.accountSub')}
            action={<button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}><Plus size={17} /> {t('accounts.addTitle')}</button>}
          />
        </div>
      ) : (
        <div className="stack gap-16">
          {assets.length > 0 && (
            <section>
              <div className="section-head">
                <h2 className="section-title">{t('accounts.assets')}</h2>
                <span className="muted small num">{formatMoney(assetTotal, base, l)}</span>
              </div>
              <div className="stack-sm gap-8">{assets.map(renderCard)}</div>
            </section>
          )}
          {liabilities.length > 0 && (
            <section>
              <div className="section-head">
                <h2 className="section-title">{t('accounts.liabilities')}</h2>
                <span className="muted small num">{formatMoney(liabilityTotal, base, l)}</span>
              </div>
              <div className="stack-sm gap-8">{liabilities.map(renderCard)}</div>
            </section>
          )}
          {assets.length + liabilities.length === 0 && <div className="card"><EmptyState icon={<Wallet size={24} />} title={t('accounts.title')} sub={t('onboarding.accountSub')} /></div>}
        </div>
      )}

      <AccountForm open={formOpen} onClose={() => setFormOpen(false)} />
    </>
  );
}
