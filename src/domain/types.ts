export type Lang = 'en' | 'ru';

export type AccountType = 'cash' | 'checking' | 'savings' | 'credit' | 'loan' | 'investment';
export type CategoryKind = 'expense' | 'income' | 'savings';
export type TxnType = 'expense' | 'income' | 'transfer';
export type ThemePref = 'light' | 'dark' | 'system' | 'sand' | 'tide' | 'bloom';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  /** Opening balance in minor units. Liabilities (credit, loan) are stored negative. */
  openingBalance: number;
  color: string;
  institution?: string;
  archived?: boolean;
  /** Credit limit in minor units (credit accounts). */
  creditLimit?: number;
  /** Annual interest rate, percent (credit / loan). */
  apr?: number;
  /** Minimum monthly payment in minor units (credit / loan). */
  minPayment?: number;
  /** Due day of month 1..31 (credit / loan). */
  dueDay?: number;
  createdAt: string;
}

export interface CategoryGroup {
  id: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  /** Custom name; seeded groups resolve their names from the seed dictionary. */
  name?: string;
  sort: number;
  archived?: boolean;
}

export interface Category {
  id: string;
  groupId: string;
  kind: CategoryKind;
  /** Custom icon override. */
  icon?: string;
  /** Custom name; seeded categories resolve their names from the seed dictionary. */
  name?: string;
  sort: number;
  budgetable: boolean;
  rollover: boolean;
  archived?: boolean;
}

export interface TxnEntry {
  categoryId: string;
  /** Amount in the transaction's account currency, minor units, positive. */
  amount: number;
}

export interface Transaction {
  id: string;
  /** ISO date YYYY-MM-DD (local). */
  date: string;
  type: TxnType;
  accountId: string;
  /** Positive amount in the account's currency, minor units. */
  amount: number;
  /** Snapshot of the rate to base currency at the time of entry (1 unit = rate base units). */
  rate: number;
  categoryId?: string;
  /** When set, the transaction is split across categories and the amounts sum to `amount`. */
  entries?: TxnEntry[];
  toAccountId?: string;
  /** Amount received in the destination account currency (transfers). Defaults to `amount`. */
  toAmount?: number;
  /** Optional category for transfers (e.g. savings purpose). */
  payee?: string;
  note?: string;
  tags: string[];
  importBatchId?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  /** YYYY-MM */
  month: string;
  categoryId: string;
  /** Target in base currency minor units. */
  target: number;
}

export interface Goal {
  id: string;
  name: string;
  /** Target amount in the goal's currency, minor units. */
  target: number;
  currency: string;
  saved: number;
  targetDate?: string;
  note?: string;
  color: string;
  createdAt: string;
}

export interface Rule {
  id: string;
  field: 'payee' | 'note';
  op: 'contains' | 'equals' | 'startsWith';
  value: string;
  categoryId: string;
  createdAt: string;
}

export interface FxRate {
  /** `${currency}:${date}` */
  id: string;
  currency: string;
  date: string;
  /** Base units per 1 unit of `currency`. */
  rate: number;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  accountId: string;
  createdAt: string;
  count: number;
  txnIds: string[];
}

export interface VaultSettings {
  lang: Lang;
  baseCurrency: string;
  firstDayOfWeek: 0 | 1;
  lockTimeoutMin: number;
  backupReminderDays: number;
  lastBackupAt?: string;
  createdAt: string;
}

export interface VaultData {
  version: 1;
  settings: VaultSettings;
  accounts: Account[];
  groups: CategoryGroup[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  rules: Rule[];
  rates: FxRate[];
  importBatches: ImportBatch[];
}

export interface Cipher {
  iv: string;
  ct: string;
}

export interface VaultMeta {
  version: 1;
  createdAt: string;
  updatedAt: string;
  passcode: boolean;
  salt?: string;
  iterations?: number;
  wrappedKey?: Cipher;
  /** Raw data-encryption key, stored only when no passcode is set. */
  deviceKey?: string;
}

export interface BackupFile {
  app: 'nest-budget';
  format: 1;
  createdAt: string;
  kdf: { salt: string; iterations: number };
  wrappedDEK: Cipher;
  vault: Cipher;
}
