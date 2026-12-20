import { Banknote, CreditCard, Landmark, PiggyBank, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';
import type { AccountType } from '../domain/types';

const ICONS: Record<AccountType, LucideIcon> = {
  cash: Banknote,
  checking: CreditCard,
  savings: PiggyBank,
  credit: CreditCard,
  loan: Landmark,
  investment: TrendingUp,
};

export const ACCOUNT_COLORS: Record<AccountType, string> = {
  cash: '#6e8b74',
  checking: '#4a7fa5',
  savings: '#2f8f6b',
  credit: '#c2553f',
  loan: '#a8677a',
  investment: '#d4a03c',
};

export function AccountIcon({ type, size = 20 }: { type: AccountType; size?: number }) {
  const Icon = ICONS[type] ?? Wallet;
  return <Icon size={size} strokeWidth={2} />;
}
