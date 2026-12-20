import type { Category, Lang, Transaction, VaultData } from '../domain/types';
import { txnLines } from '../domain/logic';
import { amountToInput } from '../domain/money';
import { categoryLabel } from '../db/seed';

export function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

export function downloadFile(filename: string, content: string | Blob, mime = 'text/plain;charset=utf-8'): void {
  const blob = typeof content === 'string' ? new Blob([content], { type: mime }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function txnsToCsv(vault: VaultData, txns: Transaction[], lang: Lang): string {
  const dec = (n: number, cur: string) => amountToInput(n, cur);
  const accById = new Map(vault.accounts.map((a) => [a.id, a]));
  const catById = new Map(vault.categories.map((c) => [c.id, c]));
  const rows: (string | number)[][] = [
    ['Date', 'Type', 'Account', 'To account', 'Category', 'Payee', 'Note', 'Tags', 'Amount', 'Currency', 'Amount (account currency)', 'Received', 'To currency', 'Rate to base', 'Amount (base ' + vault.settings.baseCurrency + ')'],
  ];
  const sorted = [...txns].sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));
  for (const tx of sorted) {
    const acc = accById.get(tx.accountId);
    const toAcc = tx.toAccountId ? accById.get(tx.toAccountId) : undefined;
    const cur = acc?.currency ?? vault.settings.baseCurrency;
    const toCur = toAcc?.currency ?? cur;
    if (tx.type === 'transfer') {
      rows.push([
        tx.date, 'transfer', acc?.name ?? '', toAcc?.name ?? '', categoryName(tx.categoryId ? catById.get(tx.categoryId) : undefined, lang) || '',
        tx.payee ?? '', tx.note ?? '', tx.tags.join(' '), dec(tx.amount, cur), cur, dec(tx.amount, cur),
        dec(tx.toAmount ?? tx.amount, toCur), toCur, tx.rate, dec(Math.round(tx.amount * tx.rate), vault.settings.baseCurrency),
      ]);
      continue;
    }
    const lines = txnLines(vault, tx);
    for (const line of lines) {
      rows.push([
        tx.date, tx.type, acc?.name ?? '', '', categoryName(line.categoryId ? catById.get(line.categoryId) : undefined, lang) || '',
        tx.payee ?? '', tx.note ?? '', tx.tags.join(' '), dec(line.amount, cur), cur, dec(tx.amount, cur),
        '', '', tx.rate, dec(line.base, vault.settings.baseCurrency),
      ]);
    }
  }
  return toCsv(rows) + '\r\n';
}

function categoryName(cat: Category | undefined, lang: Lang): string {
  if (!cat) return '';
  return categoryLabel(cat, lang);
}

/** Detect the delimiter used in the first line of a CSV-like text. */
export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  let inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch]++;
  }
  let best = ',';
  for (const d of Object.keys(counts)) if (counts[d] > counts[best]) best = d;
  return best;
}

/** RFC-4180-style CSV parser. Handles quoted fields, escaped quotes and newlines inside quotes. */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const delim = delimiter ?? detectDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

/** Decode raw file bytes trying several encodings (utf-8, windows-1251, etc.). */
export function decodeBytes(buffer: ArrayBuffer, encoding: string): string {
  return new TextDecoder(encoding).decode(buffer);
}

export function txnsForCsv(vault: VaultData, txns: Transaction[]): string {
  return txnsToCsv(vault, txns, vault.settings.lang);
}
