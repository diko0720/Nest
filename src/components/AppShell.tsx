import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftRight, ChartPie, CreditCard, FileUp, LayoutDashboard, Lock, Plus, Settings, Tags, Target, Wallet, type LucideIcon,
} from 'lucide-react';
import { useVault } from '../state/VaultContext';
import { Sheet } from './ui';

interface NavItem {
  to: string;
  key: string;
  icon: LucideIcon;
  end?: boolean;
}

const PLANNING: NavItem[] = [
  { to: '/', key: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', key: 'nav.transactions', icon: ArrowLeftRight },
  { to: '/budgets', key: 'nav.budgets', icon: Wallet },
  { to: '/reports', key: 'nav.reports', icon: ChartPie },
];
const MONEY: NavItem[] = [
  { to: '/accounts', key: 'nav.accounts', icon: Wallet },
  { to: '/goals', key: 'nav.goals', icon: Target },
  { to: '/debts', key: 'nav.debts', icon: CreditCard },
];
const ORGANISE: NavItem[] = [
  { to: '/categories', key: 'nav.categories', icon: Tags },
  { to: '/import', key: 'nav.import', icon: FileUp },
  { to: '/settings', key: 'nav.settings', icon: Settings },
];

const BOTTOM: NavItem[] = [
  { to: '/', key: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', key: 'nav.transactions', icon: ArrowLeftRight },
  { to: '/budgets', key: 'nav.budgets', icon: Wallet },
  { to: '/reports', key: 'nav.reports', icon: ChartPie },
];

function Brand() {
  const { t } = useTranslation();
  return (
    <div className="brand">
      <img className="brand-mark" src="/icons/icon.svg" alt="" />
      <div>
        <div className="brand-name">{t('common.appName')}</div>
        <div className="brand-sub">{t('nav.dashboard') === 'Home' ? 'Personal budget' : 'Личный бюджет'}</div>
      </div>
    </div>
  );
}

export function AppShell() {
  const { t } = useTranslation();
  const { meta, lock } = useVault();
  const location = useLocation();
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const isForm = location.pathname.startsWith('/add') || location.pathname.startsWith('/tx/');
  const canLock = !!meta?.passcode;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="side-nav" aria-label="Main">
          {PLANNING.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              <item.icon size={18} />
              {t(item.key)}
            </NavLink>
          ))}
          <div className="side-group-label">{t('nav.accounts')} · {t('nav.goals')}</div>
          {MONEY.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              <item.icon size={18} />
              {t(item.key)}
            </NavLink>
          ))}
          <div className="side-group-label">{t('nav.categories')}</div>
          {ORGANISE.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              <item.icon size={18} />
              {t(item.key)}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          {canLock && (
            <button type="button" className="btn btn-secondary btn-sm btn-block" onClick={lock}>
              <Lock size={15} /> {t('nav.lock')}
            </button>
          )}
          <div className="sidebar-note">
            <Lock size={13} style={{ marginTop: 2, flex: 'none' }} />
            <span>{t('settings.localOnly')}</span>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar mobile-only" style={{ display: 'flex' }}>
          <div className="topbar-title">
            <img src="/icons/icon.svg" alt="" width={26} height={26} style={{ borderRadius: 8 }} />
            {t('common.appName')}
          </div>
          <div className="row gap-4">
            {canLock && (
              <button type="button" className="icon-btn-plain" onClick={lock} aria-label={t('nav.lock')}>
                <Lock size={18} />
              </button>
            )}
          </div>
        </header>

        <main className="page" key={location.pathname}>
          <Outlet />
        </main>
      </div>

      {!isForm && (
        <button type="button" className="fab" onClick={() => navigate('/add')} aria-label={t('nav.add')}>
          <Plus size={26} strokeWidth={2.4} />
        </button>
      )}

      <nav className="bottom-nav" aria-label="Main">
        {BOTTOM.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <item.icon size={21} />
            {t(item.key)}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMoreOpen(true)} aria-label={t('nav.more')}>
          <span className="row gap-4" style={{ gap: 3 }}>
            <span style={{ width: 4, height: 4, borderRadius: 9, background: 'currentColor' }} />
            <span style={{ width: 4, height: 4, borderRadius: 9, background: 'currentColor' }} />
            <span style={{ width: 4, height: 4, borderRadius: 9, background: 'currentColor' }} />
          </span>
          {t('nav.more')}
        </button>
      </nav>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('nav.more')}>
        <div className="more-grid">
          {[...MONEY, ...ORGANISE].map((item) => (
            <button
              key={item.to}
              type="button"
              className="more-item"
              onClick={() => {
                setMoreOpen(false);
                navigate(item.to);
              }}
            >
              <item.icon size={19} />
              {t(item.key)}
            </button>
          ))}
        </div>
        {canLock && (
          <button
            type="button"
            className="btn btn-secondary btn-block mt-16"
            onClick={() => {
              setMoreOpen(false);
              lock();
            }}
          >
            <Lock size={16} /> {t('nav.lock')}
          </button>
        )}
        <div className="row mt-16" style={{ justifyContent: 'center' }}>
          <span className="hint">{t('settings.localOnly')}</span>
        </div>
      </Sheet>
    </div>
  );
}
