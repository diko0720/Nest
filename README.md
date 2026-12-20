# Nest — Private Personal Budget

Nest is a private, offline-first personal budgeting PWA for **Android** and **Windows 11** browsers.
All data is stored locally in your browser (IndexedDB), encrypted on disk, and never sent to a server.
Optional online lookups are limited to fetching public exchange rates when you explicitly ask for them.

## Features

- **Monthly budgets** per category, with optional per-category rollover, auto-fill from a 3‑month average, copy from previous month, and "unbudgeted" tracking.
- **Transactions**: quick add, edit/delete, split transactions, tags, notes, payees, and auto-categorization rules.
- **Accounts**: multiple accounts (cash, checking, savings, credit, loan, investment, etc.), archived accounts, account history chart and monthly in/out breakdown.
- **Multi-currency**: one fixed base currency chosen at onboarding; foreign-currency accounts keep their own currency, with snapshot rates to base on every transaction. Manual rates or one-click fetch of latest rates.
- **Savings goals**: targets, deadlines, contributions, currency-aware quick chips, and required monthly contribution.
- **Debts & payoff planner**: liability accounts (negative balances), credit utilization, avalanche/snowball payoff simulation with extra payment and interest estimates.
- **Reports**: period presets, income/expense/net/savings-rate stats with previous-period comparison, group donut (expense/income), category bars, income vs expense trend, net worth chart, top payees, daily spending heatmap, CSV export.
- **Categories & rules**: manage groups and categories (expense/income/savings), custom names, icons, colors, archive/restore, rollover/budgetable toggles, and payee/note-based rules.
- **CSV import**: 3-step wizard with encoding detection (UTF-8 / Windows-1251 / UTF-16LE), delimiter detection, date-format options, single signed amount or debit/credit columns, duplicate detection, rule application, undo, and import history.
- **Security**: optional passcode lock with AES‑256‑GCM vault encryption and PBKDF2‑SHA256 key derivation, auto-lock timer, recovery key, and passcode re-entry.
- **Encrypted backup & restore**: export a passphrase-protected `.nest` backup, restore on any device with the backup passphrase and optional new passcode.
- **Languages**: English and Russian, switchable at any time (including seeded category names).
- **PWA**: installable, offline-capable, light/dark/system theme, responsive mobile bottom nav + FAB and desktop sidebar.

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev        # http://localhost:5173 (also exposed on your LAN)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm run typecheck  # tsc --noEmit
```

### Install as an app

- **Windows 11 (Chrome/Edge)**: open the app (dev/preview or any HTTPS/`localhost` host), then use the install icon in the address bar or menu → *Install Nest*.
- **Android (Chrome)**: open the app over HTTPS (or `localhost` via port forwarding) → menu → *Add to Home screen / Install app*.

> Service workers require a secure context: `localhost` works for local development; for a phone on your LAN use HTTPS or host the `dist/` folder on any static HTTPS host (e.g. GitHub Pages, Netlify, Cloudflare Pages). Because the app is a pure static SPA with `HashRouter`, no server rewrites are needed.

## Data & security model

- The vault is a single JSON document stored in IndexedDB as one encrypted blob. Every mutation re-encrypts and persists it.
- Encryption: AES‑256‑GCM with a random data encryption key (DEK).
  - Without a passcode, the DEK is stored locally as `deviceKey` (data is still encrypted at rest, but anyone with access to the browser profile can open the app).
  - With a passcode, the DEK is wrapped by a PBKDF2‑SHA256 (310,000 iterations) key derived from the passcode. The passcode itself is never stored.
  - The **recovery key** is the raw DEK (base64url). Anyone with it can decrypt the vault — keep it offline and private.
- Backups are encrypted with a separate passphrase. Restoring re-encrypts the vault under a fresh DEK and optional new passcode.
- Forgetting the passcode without the recovery key or a backup means the data cannot be recovered.
- Clearing browser site data removes the local vault — keep regular backups (`Settings → Data`).

## CSV import notes

- Supported files: `.csv`, `.txt`, `.tsv`.
- Delimiters `,`, `;`, tab, and `|` are auto-detected.
- Encodings: auto (UTF‑8, falling back to Windows‑1251), UTF‑8, Windows‑1251, UTF‑16 LE.
- Amounts may use spaces/commas/dots, parentheses or a leading minus for negatives, and a trailing minus (e.g. `1 234,56-`).
- Negative amounts become expenses, positive amounts become income.
- Duplicate detection skips rows matching an existing transaction on date + account + type + amount.
- Rules are applied automatically to payee/note; unmatched rows go to *Uncategorized* / *Other income* and can be re-categorized later. Each import can be undone from the confirmation toast or the import history.

## Tech stack

- React 19 + TypeScript + Vite 6
- `vite-plugin-pwa` (Workbox) for the manifest and service worker
- React Router (HashRouter), i18next / react-i18next
- Recharts for charts, lucide-react for icons
- Hand-written IndexedDB + WebCrypto helpers (no Dexie, no zod)
- Custom CSS with design tokens (no Tailwind)

## Project structure

```
src/
  components/   shared UI, shell, pickers, icons
  db/           seed category tree and vault factory
  domain/       types, money, dates, selectors/calculations (budgets, payoff, reports)
  i18n/         English and Russian dictionaries
  lib/          crypto, IndexedDB, CSV
  pages/        Onboarding, Lock, Dashboard, Transactions, Form, Budgets, Accounts,
                AccountDetail, Goals, Debts, Reports, Categories, Import, Settings
  state/        VaultContext (auth/persistence), ToastContext
  styles/       tokens + app CSS
```

## Scope

- Targeted at Android and Windows 11 browsers (no iOS-specific work).
- Deferred for later versions: recurring bills/subscriptions, receipt photos, and self-hosted sync.
