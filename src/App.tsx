import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useVault } from './state/VaultContext';
import { AppShell } from './components/AppShell';
import { Spinner } from './components/ui';
import { Onboarding } from './pages/Onboarding';
import { LockScreen } from './pages/LockScreen';
import { Dashboard } from './pages/Dashboard';
import { Transactions } from './pages/Transactions';
import { TransactionForm } from './pages/TransactionForm';
import { Budgets } from './pages/Budgets';
import { Accounts } from './pages/Accounts';
import { AccountDetail } from './pages/AccountDetail';
import { Goals } from './pages/Goals';
import { Debts } from './pages/Debts';
import { Reports } from './pages/Reports';
import { Categories } from './pages/Categories';
import { ImportPage } from './pages/Import';
import { Settings } from './pages/Settings';

function Gate() {
  const { status, vault, lang } = useVault();
  const { t } = useTranslation();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.title = `${t('common.appName')} — ${t('common.tagline')}`;
  }, [t]);

  if (status === 'loading') {
    return <Spinner label={t('common.loading')} />;
  }
  if (status === 'fresh') {
    return <Onboarding />;
  }
  if (status === 'locked' || !vault) {
    return <LockScreen />;
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="transactions" element={<Transactions />} />
        <Route path="budgets" element={<Budgets />} />
        <Route path="reports" element={<Reports />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="accounts/:id" element={<AccountDetail />} />
        <Route path="goals" element={<Goals />} />
        <Route path="debts" element={<Debts />} />
        <Route path="categories" element={<Categories />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="add" element={<TransactionForm />} />
        <Route path="tx/:id" element={<TransactionForm />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Gate />
    </HashRouter>
  );
}
