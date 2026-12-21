# Nest

**A private, offline-first personal budgeting PWA that keeps your financial data encrypted in your browser.**

## Why I built it

I built Nest because the budgeting apps I tried from the Play Market kept letting me down: they lost or hid my data behind accounts, had weak designs, and offered far too few categories for how I actually spend money. I wanted a budget app where my data stays on my device, the category system is deep enough to be genuinely useful, and the interface feels good on both a phone and a desktop.

## Screenshots

**Dashboard**

![Nest dashboard with monthly overview, budget progress, accounts, and recent transactions](screenshots/homepage.png)

| Transactions | Reports |
| --- | --- |
| ![Nest transactions screen with search and filters](screenshots/transactions.png) | ![Nest reports screen with summary stats, spending by group, and top categories](screenshots/report.png) |

**Onboarding — adding your first account**

<img src="screenshots/account.png" alt="Nest onboarding step for adding the first account and choosing a category set" width="380">

## Features

### Setup and onboarding
- Four-step setup: language, base currency, category set, and first account.
- Base currency is chosen once and can't be changed afterward; other currencies are converted into it using stored rates.
- Two category templates: **Detailed** (26 groups, 203 categories) and **Essential** (20 groups, 51 categories).
- Optional passcode protection during setup.

### Dashboard
- Month-by-month overview with month navigation.
- Monthly hero showing net cashflow, plus income, expenses, savings, budgeted/remaining, and safe-to-spend figures with comparison to the previous month.
- Alerts for over-budget and near-limit categories, unbudgeted spending, uncategorized transactions, and overdue backups.
- Top budgets with progress bars, a 6-month income-vs-expenses bar chart, an accounts list, and recent transactions.

### Transactions
- Add, edit, and delete transactions: **expense**, **income**, and **transfer**.
- Split expenses and incomes across multiple categories, with validation that splits add up to the total.
- Payee, note, and comma-separated tags per transaction.
- Transfers between accounts, with optional savings-purpose categories.
- Multi-currency support: each account keeps its own currency; transactions store a snapshot exchange rate to the base currency, and cross-currency transfers record the received amount.
- Category suggestion from your rules while typing the payee/note.
- "Save & new" for quick repeated entry.
- Searchable transaction list with filters for type, account, category, and month; day grouping and summary totals.

### Budgets
- Monthly budgets per category, entered in the base currency.
- Per-category rollover: unused budget carries into the next month and is shown as available funds.
- Inline target editing, progress bars, and remaining/over-budget indicators.
- Auto-fill targets from the 3-month spending average.
- Copy the previous month's budgets, clear a month, and toggle inactive categories.
- Unbudgeted spending section for categories with spending but no target, and daily pace for the current month.

### Accounts
- Account types: checking, cash, savings, investment, credit, and loan.
- Net worth summary with assets vs. liabilities; each card shows the balance in its own currency and the base-currency equivalent.
- Add, edit, archive, and delete accounts (deletion is blocked when the account still has transactions).
- Account detail page with current balance, this month's money in/out, balance history chart, and the account's transaction list.
- Credit accounts show credit limit, available credit, and utilization; credit/loan accounts can store APR, minimum payment, and due day.

### Savings goals
- Create, edit, and delete savings goals with target amount, amount already saved, currency, optional target date, and a colour.
- Log contributions quickly with amount chips; progress bars and completed state.
- Calculates the monthly amount still needed to hit the target date, and flags overdue goals.
- Foreign-currency goals are converted to base currency for the total-saved summary.

### Debts and payoff planner
- Lists liability accounts (credit and loan) with balance, APR, minimum payment, due day, and utilization where a credit limit exists.
- Payoff simulation using **avalanche** or **snowball** strategies with an optional extra monthly payment.
- Shows months to debt-free, debt-free date, total interest, total paid, payoff order, and a projected balance chart.

### Reports
- Period presets: this month, last month, last 3/6/12 months, this year, and all time.
- Summary cards for income, expenses, net, and savings rate, with percentage change vs. the previous period of equal length.
- Extra stats: transaction count, average spend per day, average spend per month, and highest spending day.
- Spending-by-group donut that can switch between expenses and income.
- Top-category bars, income-vs-expenses trend chart, 12-month net worth chart, and top payees table.
- Daily spending calendar heatmap with month navigation that follows your first-day-of-week setting.
- Export transactions in the selected period as CSV.

### Categories, groups, and rules
- Manage groups and categories by type: expense, income, and savings.
- Rename seeded groups/categories while keeping localized default names; add new ones.
- Group colours, group icons, and category icon overrides from a built-in icon set.
- Archive and restore groups or categories, with a guard that keeps at least one active category of each type.
- Rollover and "shown in budgets" toggles for expense categories.
- Auto-categorization rules based on payee or note, using contains, equals, or starts-with matching, mapped to a category.

### CSV import
- Three-step wizard: pick a file, map columns, preview and import.
- Delimiter auto-detection (comma, semicolon, tab, pipe) and encoding choices: auto (UTF-8 with Windows-1251 fallback), UTF-8, Windows-1251, and UTF-16 LE.
- Date format auto-detection plus explicit formats, including day-first and month-first styles.
- Amounts as one signed column (negative = expense, positive = income) or separate debit/credit columns.
- Column mapping for date, amount, debit, credit, payee, and note.
- Applies your categorization rules, sends unmatched rows to the fallback category, and previews types, categories, and amounts.
- Skips duplicates that already exist for the same date, account, type, and amount.
- Every import is recorded as a batch; undo removes the batch's transactions, from the confirmation toast or the import history.

### Settings
- Theme: light, dark, system, or one of three extra palettes — Sand (warm parchment), Tide (deep coastal night), and Bloom (rose-tinted paper); language: English or Russian.
- Base currency shown read-only, and first day of week (Monday or Sunday).
- Security: enable, change, or disable a passcode; reveal and copy the recovery key; auto-lock timeout (5, 15, 30, 60 minutes, or never); backup reminder interval (never, 7, 14, or 30 days).
- Exchange rates for currencies used by non-base accounts: edit manually or fetch the latest rates from the Frankfurter API.
- Export an encrypted `.nest` backup, restore a backup with its passphrase and optional new passcode, export all transactions as CSV, and erase all data after typing `ERASE`.

### Security and data storage
- The whole vault is stored as one encrypted blob in IndexedDB; every change is re-encrypted and saved.
- Encryption: AES-256-GCM with a random data encryption key (DEK). With a passcode, the DEK is wrapped by a key derived with PBKDF2-SHA256 (310,000 iterations); the passcode itself is never stored. Without a passcode, the DEK is kept locally as the device key.
- Recovery key is the raw DEK (base64url) and can unlock the vault from the lock screen.
- Encrypted backup files use a separate passphrase; restoring re-encrypts the vault under a fresh DEK with an optional new passcode.
- No accounts, servers, or analytics. The only network request is the optional exchange-rate lookup when you click refresh.

### App experience
- Installable PWA with app icons, standalone display, and a Workbox service worker that precaches the built assets for offline use.
- Responsive layout: mobile bottom navigation with a floating add button, and a desktop sidebar from 1000px wide.
- English and Russian interface, including localized seeded category names.

## Tech stack

- **React 19** + **TypeScript**
- **Vite 6** with `@vitejs/plugin-react`
- **vite-plugin-pwa** (Workbox service worker + web app manifest)
- **React Router 7** (`HashRouter`)
- **i18next** + **react-i18next**
- **Recharts** for charts and **lucide-react** for icons
- Hand-written **IndexedDB** wrapper and **Web Crypto API** helpers
- Hand-written CSV parser/serializer
- Plain CSS with custom properties and design tokens (no CSS framework)

## Run locally

Requires Node.js 18+ (developed on Node 22) and npm.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. The dev server binds to `0.0.0.0` on port 5173, so it's also reachable from a phone on the same network.

Other scripts:

```bash
npm run build      # type-check and build production files into dist/
npm run preview    # serve the production build (port 4173, also bound to 0.0.0.0)
npm run typecheck  # run TypeScript checks only
```

The production output in `dist/` is a static site and can be hosted on any static host. Installing the PWA and using the service worker require a secure context (`localhost` or HTTPS).

## Deploy to Netlify

The repository includes `netlify.toml`, so Netlify builds with `npm run build`, publishes `dist/`, sets Node 22, and adds caching and security headers automatically.

1. Push the latest `main` branch to GitHub.
2. Go to <https://app.netlify.com> and sign in with GitHub.
3. Click **Add new site → Import an existing project**, choose **GitHub**, and select `diko0720/Nest`.
4. Keep the branch as `main`. Netlify reads `netlify.toml`; confirm build command `npm run build` and publish directory `dist`, then click **Deploy site**.
5. When the deploy finishes, open **Site configuration → Change site name** and pick a permanent name (for example `nest-budget`). Your app is now at `https://<name>.netlify.app` with HTTPS enabled automatically.
6. Open that HTTPS URL on Android Chrome and choose **⋮ → Install app** (or on Windows Chrome/Edge, click the install icon in the address bar).
7. After installing, turn on airplane mode once and launch Nest from the home screen/app list to verify the offline service worker works.

Every later `git push` to `main` redeploys automatically.

**Cloudflare Pages alternative:** in the Cloudflare dashboard go to **Workers & Pages → Create → Pages → Connect to Git**, select the repository, set the build command to `npm run build`, the output directory to `dist`, and add `NODE_VERSION=22` as a build variable. Cloudflare also serves the site over HTTPS; `netlify.toml` is ignored there.
