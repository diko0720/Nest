import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, FileSpreadsheet, FileUp, Trash2, X } from 'lucide-react';
import { useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { applyRules, duplicateKey, rateForDate } from '../domain/logic';
import { isValidISODate, nowISO, pad2 } from '../domain/dates';
import { formatMoney, parseAmount } from '../domain/money';
import { categoryLabel } from '../db/seed';
import { decodeBytes, parseCsv } from '../lib/csv';
import { newId } from '../lib/idb';
import type { ImportBatch, Lang, Transaction } from '../domain/types';
import { ConfirmDialog, EmptyState, PageHeader } from '../components/ui';

type DateFormat = 'auto' | 'YYYY-MM-DD' | 'DD.MM.YYYY' | 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY/MM/DD' | 'DD-MM-YYYY' | 'MM-DD-YYYY';
type EncodingChoice = 'auto' | 'utf-8' | 'windows-1251' | 'utf-16le';

const DATE_FORMATS: DateFormat[] = ['auto', 'YYYY-MM-DD', 'DD.MM.YYYY', 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY/MM/DD', 'DD-MM-YYYY', 'MM-DD-YYYY'];
const ENCODINGS: { value: EncodingChoice; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'utf-8', label: 'UTF-8' },
  { value: 'windows-1251', label: 'Windows-1251' },
  { value: 'utf-16le', label: 'UTF-16 LE' },
];

interface Mapping {
  date: number;
  amount: number;
  debit: number;
  credit: number;
  payee: number;
  note: number;
}

function decodeAuto(buffer: ArrayBuffer, choice: EncodingChoice): string {
  if (choice !== 'auto') {
    try {
      return decodeBytes(buffer, choice);
    } catch {
      return decodeBytes(buffer, 'utf-8');
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      return decodeBytes(buffer, 'windows-1251');
    } catch {
      return decodeBytes(buffer, 'utf-8');
    }
  }
}

function parseDateCell(raw: string, format: DateFormat): string | null {
  let s = (raw ?? '').trim();
  if (!s) return null;
  s = s.replace(/[T ].*$/, '').trim();
  const nums = s.match(/\d+/g);
  if (!nums || nums.length < 3) return null;
  let a = Number(nums[0]);
  let b = Number(nums[1]);
  let c = Number(nums[2]);
  if (nums[0].length === 4) {
    // YYYY-MM-DD regardless of explicit format
    return makeDate(a, b, c);
  }
  const sep = s.includes('.') ? '.' : s.includes('/') ? '/' : '-';
  let y: number;
  let m: number;
  let d: number;
  const mode = format === 'auto' ? (sep === '.' ? 'DMY' : sep === '-' ? 'DMY' : 'MDY') : format.startsWith('DD') ? 'DMY' : 'MDY';
  if (mode === 'DMY') {
    d = a;
    m = b;
    y = c;
  } else {
    m = a;
    d = b;
    y = c;
  }
  // Resolve ambiguity in auto mode: if the "month" is > 12, swap.
  if (format === 'auto') {
    if (m > 12 && d <= 12) {
      const tmp = m;
      m = d;
      d = tmp;
    } else if (mode === 'DMY' && sep !== '.') {
      // looks like MM/DD or ambiguous — keep as is
    }
  }
  if (y < 100) y += 2000;
  return makeDate(y, m, d);
}

function makeDate(y: number, m: number, d: number): string | null {
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${pad2(m)}-${pad2(d)}`;
  return isValidISODate(iso) ? iso : null;
}

function parseNumCell(raw: string, currency: string): number | null {
  let s = (raw ?? '').trim();
  if (!s) return null;
  s = s.replace(/\u00A0/g, ' ');
  // trailing minus (common in bank exports): "1 234,56-"
  if (/^[\d\s.,]+-$/.test(s)) s = '-' + s.slice(0, -1);
  const cleaned = s.replace(/[^\d.,\-()+]/g, '');
  if (!cleaned) return null;
  return parseAmount(cleaned, currency);
}

function looksLikeDate(raw: string): boolean {
  return parseDateCell(raw, 'auto') !== null;
}

function guessHeader(rows: string[][]): boolean {
  if (rows.length === 0) return false;
  const first = rows[0];
  const hasWord = first.some((c) => /[a-zA-Zа-яА-ЯёЁ]{2,}/.test(c) && !looksLikeDate(c));
  if (!hasWord) return false;
  if (looksLikeDate(first[0] ?? '')) return false;
  return true;
}

function guessMapping(header: string[], rows: string[][], hasHeader: boolean, cols: number): Mapping {
  const lower = header.map((h) => h.toLowerCase());
  const find = (res: RegExp, fallback = -1): number => {
    const i = lower.findIndex((h) => res.test(h));
    return i;
  };
  let date = find(/date|дата|posted|booking|дата операции/);
  let amount = find(/amount|сумма|value|итог/);
  const debit = find(/debit|расход|списан|debit amount|withdraw|outflow/);
  const credit = find(/credit|приход|зачисл|поступ|deposit|inflow/);
  const payee = find(/payee|merchant|description|описан|получател|контрагент|наименован|name|counterparty|детали/);
  const note = find(/note|comment|коммент|примечан|назначен|memo/);
  if (date < 0 || amount < 0) {
    // inspect first data row by content
    const sample = (hasHeader ? rows[1] : rows[0]) ?? [];
    for (let i = 0; i < cols; i++) {
      if (date < 0 && looksLikeDate(sample[i] ?? '')) date = i;
    }
    if (amount < 0 && debit < 0 && credit < 0) {
      for (let i = 0; i < cols; i++) {
        if (i === date) continue;
        const v = (sample[i] ?? '').trim();
        if (v && /\d/.test(v) && /^[-+(]?[\d\s.,]+\)?$/.test(v)) {
          amount = i;
          break;
        }
      }
    }
  }
  if (credit >= 0 && debit >= 0) amount = -1;
  let payeeCol = payee;
  if (payeeCol < 0) {
    const sample = (hasHeader ? rows[1] : rows[0]) ?? [];
    for (let i = 0; i < cols; i++) {
      if (i === date || i === amount || i === debit || i === credit || i === note) continue;
      const v = (sample[i] ?? '').trim();
      if (/[a-zA-Zа-яА-Я]{3,}/.test(v)) {
        payeeCol = i;
        break;
      }
    }
  }
  return { date, amount, debit, credit, payee: payeeCol, note };
}

interface PreviewRow {
  index: number;
  date: string;
  type: 'expense' | 'income';
  amount: number;
  payee: string;
  note: string;
  categoryId: string;
  byRule: boolean;
  duplicate: boolean;
}

export function ImportPage() {
  const { vault, update, lang } = useVaultData();
  const { toast } = useToast();
  const { t } = useTranslation();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;
  const accounts = useMemo(() => vault.accounts.filter((a) => !a.archived), [vault.accounts]);

  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState('');
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null);
  const [encoding, setEncoding] = useState<EncodingChoice>('auto');
  const [dateFormat, setDateFormat] = useState<DateFormat>('auto');
  const [amountMode, setAmountMode] = useState<'single' | 'debitCredit'>('single');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [mapping, setMapping] = useState<Mapping>({ date: -1, amount: -1, debit: -1, credit: -1, payee: -1, note: -1 });
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const [undoBatch, setUndoBatch] = useState<ImportBatch | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!accounts.some((a) => a.id === accountId)) setAccountId(accounts[0]?.id ?? '');
  }, [accounts, accountId]);

  const text = useMemo(() => (buffer ? decodeAuto(buffer, encoding) : ''), [buffer, encoding]);
  const rows = useMemo(() => (text ? parseCsv(text) : []), [text]);
  const cols = useMemo(() => rows.reduce((m, r) => Math.max(m, r.length), 0), [rows]);
  const hasHeader = useMemo(() => guessHeader(rows), [rows]);
  const headerRow = useMemo(() => {
    if (rows.length === 0) return [];
    return hasHeader ? rows[0] : Array.from({ length: cols }, (_, i) => `#${i + 1}`);
  }, [rows, hasHeader, cols]);
  const dataRows = useMemo(() => (hasHeader ? rows.slice(1) : rows), [rows, hasHeader]);

  const loadFile = useCallback(
    async (file: File) => {
      setError('');
      if (!/\.(csv|txt|tsv)$/i.test(file.name) && file.type && !/csv|text|tab/.test(file.type)) {
        setError(t('import.failed'));
        return;
      }
      try {
        const buf = await file.arrayBuffer();
        if (buf.byteLength === 0) {
          setError(t('import.failed'));
          return;
        }
        setFileName(file.name);
        setBuffer(buf);
        setEncoding('auto');
        setStep(0);
      } catch {
        setError(t('import.failed'));
      }
    },
    [t],
  );

  // When the file / encoding / date format changes, reset the mapping guess.
  useEffect(() => {
    if (!buffer) return;
    const parsed = parseCsv(decodeAuto(buffer, encoding));
    if (parsed.length === 0) return;
    const hdr = guessHeader(parsed);
    const colCount = parsed.reduce((m, r) => Math.max(m, r.length), 0);
    const h = hdr ? parsed[0] : Array.from({ length: colCount }, (_, i) => `#${i + 1}`);
    const guess = guessMapping(h, parsed, hdr, colCount);
    setMapping(guess);
    setAmountMode(guess.amount < 0 && (guess.debit >= 0 || guess.credit >= 0) ? 'debitCredit' : 'single');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buffer, encoding]);

  const account = accounts.find((a) => a.id === accountId);
  const cur = account?.currency ?? base;

  const existingKeys = useMemo(() => {
    const s = new Set<string>();
    for (const tx of vault.transactions) s.add(duplicateKey(tx));
    return s;
  }, [vault.transactions]);

  const parsed = useMemo(() => {
    const skipped: { index: number; reason: string }[] = [];
    const out: PreviewRow[] = [];
    let duplicates = 0;
    let byRule = 0;
    if (!accountId || rows.length === 0) return { rows: out, skipped, duplicates, byRule, total: 0 };
    if (mapping.date < 0) return { rows: out, skipped, duplicates, byRule, total: dataRows.length };
    const hasAmount = amountMode === 'single' ? mapping.amount >= 0 : mapping.debit >= 0 || mapping.credit >= 0;
    if (!hasAmount) return { rows: out, skipped, duplicates, byRule, total: dataRows.length };

    const seen = new Set(existingKeys);
    dataRows.forEach((r, i) => {
      if (r.every((c) => c.trim() === '')) return;
      const date = parseDateCell(r[mapping.date] ?? '', dateFormat);
      if (!date) {
        skipped.push({ index: i, reason: 'date' });
        return;
      }
      let signed: number | null = null;
      if (amountMode === 'single') {
        signed = parseNumCell(r[mapping.amount] ?? '', cur);
      } else {
        const d = mapping.debit >= 0 ? parseNumCell(r[mapping.debit] ?? '', cur) : null;
        const c = mapping.credit >= 0 ? parseNumCell(r[mapping.credit] ?? '', cur) : null;
        if (d === null && c === null) signed = null;
        else signed = Math.abs(c ?? 0) - Math.abs(d ?? 0);
      }
      if (signed === null || signed === 0) {
        skipped.push({ index: i, reason: 'amount' });
        return;
      }
      const type: 'expense' | 'income' = signed < 0 ? 'expense' : 'income';
      const amount = Math.abs(signed);
      const payee = mapping.payee >= 0 ? (r[mapping.payee] ?? '').trim() : '';
      const note = mapping.note >= 0 ? (r[mapping.note] ?? '').trim() : '';
      const ruleCat = applyRules(vault, payee, note, type);
      const categoryId = ruleCat ?? (type === 'expense' ? 'misc.uncategorized' : 'otherIncome.other');
      if (ruleCat) byRule++;
      const key = duplicateKey({ date, accountId, type, amount });
      const duplicate = seen.has(key);
      if (duplicate) {
        duplicates++;
        return;
      }
      seen.add(key);
      out.push({ index: i, date, type, amount, payee, note, categoryId, byRule: !!ruleCat, duplicate });
    });
    return { rows: out, skipped, duplicates, byRule, total: dataRows.length };
  }, [rows, dataRows, mapping, dateFormat, amountMode, accountId, cur, vault, existingKeys]);

  const mappingValid = mapping.date >= 0 && (amountMode === 'single' ? mapping.amount >= 0 : mapping.debit >= 0 || mapping.credit >= 0);

  const runImport = () => {
    if (!account || parsed.rows.length === 0) return;
    const batchId = newId('imp_');
    const createdAt = nowISO();
    const txns: Transaction[] = parsed.rows.map((r) => ({
      id: newId('txn_'),
      date: r.date,
      type: r.type,
      accountId: account.id,
      amount: r.amount,
      rate: rateForDate(vault, account.currency, r.date),
      categoryId: r.categoryId,
      payee: r.payee || undefined,
      note: r.note || undefined,
      tags: [],
      importBatchId: batchId,
      createdAt,
    }));
    const batch: ImportBatch = {
      id: batchId,
      fileName: fileName || 'import.csv',
      accountId: account.id,
      createdAt,
      count: txns.length,
      txnIds: txns.map((x) => x.id),
    };
    update((v) => ({ ...v, transactions: [...v.transactions, ...txns], importBatches: [...v.importBatches, batch] }));
    toast(t('import.imported', { n: txns.length }), {
      actionLabel: t('common.undo'),
      onAction: () => undoImport(batch),
    });
    setStep(0);
    setBuffer(null);
    setFileName('');
    setError('');
  };

  const undoImport = (batch: ImportBatch) => {
    const ids = new Set(batch.txnIds);
    update((v) => ({
      ...v,
      transactions: v.transactions.filter((tx) => !ids.has(tx.id)),
      importBatches: v.importBatches.filter((b) => b.id !== batch.id),
    }));
    setUndoBatch(null);
    toast(t('import.undone'));
  };

  const colSelect = (label: string, value: number, onChange: (n: number) => void, allowNone = true) => (
    <div className="field">
      <label className="label">{label}</label>
      <select className="select select-sm" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {allowNone && <option value={-1}>{t('import.ignore')}</option>}
        {Array.from({ length: cols }, (_, i) => (
          <option key={i} value={i}>
            {headerRow[i]?.trim() || `#${i + 1}`}
            {dataRows[0]?.[i] ? ` — ${dataRows[0][i].slice(0, 26)}` : ''}
          </option>
        ))}
      </select>
    </div>
  );

  const history = [...vault.importBatches].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  if (accounts.length === 0) {
    return (
      <>
        <PageHeader title={t('import.title')} sub={t('import.sub')} />
        <div className="card">
          <EmptyState icon={<FileUp size={24} />} title={t('import.noAccount')} />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={t('import.title')} sub={t('import.sub')} />

      <div className="card" style={{ maxWidth: 920 }}>
        <div className="steps" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i <= step ? 'done' : ''} />
          ))}
        </div>
        <div className="row between mb-16">
          <span className="badge badge-accent">{t('import.step', { n: step + 1 })}</span>
          {step > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStep(0); setError(''); }}>
              <X size={15} /> {t('import.recheck')}
            </button>
          )}
        </div>

        {/* ------------------------------ Step 1 ------------------------------ */}
        {step === 0 && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.tsv,text/csv,text/plain"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className={`dropzone ${dragOver ? 'drag' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void loadFile(f);
              }}
            >
              <span className="dz-icon"><FileSpreadsheet size={24} /></span>
              <div className="strong">{fileName || t('import.chooseFile')}</div>
              <div className="hint mt-4">{buffer ? `${(buffer.byteLength / 1024).toFixed(1)} KB · ${t('import.rowsFound')}: ${dataRows.length}` : t('import.dropHint')}</div>
            </button>

            {error && (
              <div className="alert negative mt-16">
                <AlertTriangle size={17} />
                <div>{error}</div>
              </div>
            )}

            {buffer && rows.length > 0 && (
              <div className="form-grid mt-20">
                <div className="field">
                  <label className="label" htmlFor="imp-account">{t('import.account')}</label>
                  <select id="imp-account" className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="imp-encoding">{t('import.encoding')}</label>
                  <select id="imp-encoding" className="select" value={encoding} onChange={(e) => setEncoding(e.target.value as EncodingChoice)}>
                    {ENCODINGS.map((enc) => (
                      <option key={enc.value} value={enc.value}>{enc.value === 'auto' ? t('import.encodingAuto') : enc.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="imp-datefmt">{t('import.dateFormat')}</label>
                  <select id="imp-datefmt" className="select" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateFormat)}>
                    {DATE_FORMATS.map((f) => (
                      <option key={f} value={f}>{f === 'auto' ? t('import.dateAuto') : f}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <span className="label">{t('import.amountMode')}</span>
                  <div className="segmented segmented-block" role="group">
                    <button type="button" className={amountMode === 'single' ? 'active' : ''} onClick={() => setAmountMode('single')}>
                      {t('import.amount')}
                    </button>
                    <button type="button" className={amountMode === 'debitCredit' ? 'active' : ''} onClick={() => setAmountMode('debitCredit')}>
                      {t('import.debit')} / {t('import.credit')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {buffer && rows.length === 0 && (
              <div className="alert negative mt-16">
                <AlertTriangle size={17} />
                <div>{t('import.noRows')}</div>
              </div>
            )}

            {buffer && rows.length > 0 && (
              <div className="mt-16">
                <div className="label mb-8">{t('import.firstRows', { n: Math.min(4, rows.length) })}</div>
                <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
                  <table className="table preview-table" style={{ fontSize: 12 }}>
                    <tbody>
                      {rows.slice(0, 4).map((r, i) => (
                        <tr key={i} style={hasHeader && i === 0 ? { background: 'var(--surface-2)', fontWeight: 650 } : undefined}>
                          {Array.from({ length: Math.min(cols, 8) }, (_, j) => (
                            <td key={j}>{r[j] ?? ''}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="hint mt-8">
                  {t('import.negativeExpense')} · {hasHeader ? `Header: ${rows[0].slice(0, 4).join(' | ')}` : 'No header'}
                </div>
              </div>
            )}

            <div className="sheet-actions">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={!buffer || rows.length === 0 || !accountId}
                onClick={() => {
                  setError('');
                  setStep(1);
                }}
              >
                {t('import.next')} <ArrowRight size={17} />
              </button>
            </div>
          </>
        )}

        {/* ------------------------------ Step 2 ------------------------------ */}
        {step === 1 && (
          <>
            <p className="hint mb-16">{t('import.mappingHint')}</p>
            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              {colSelect(t('import.dateCol'), mapping.date, (n) => setMapping((m) => ({ ...m, date: n })), false)}
              {amountMode === 'single'
                ? colSelect(t('import.amountCol'), mapping.amount, (n) => setMapping((m) => ({ ...m, amount: n })), false)
                : (
                  <>
                    {colSelect(t('import.debit'), mapping.debit, (n) => setMapping((m) => ({ ...m, debit: n })))}
                    {colSelect(t('import.credit'), mapping.credit, (n) => setMapping((m) => ({ ...m, credit: n })))}
                  </>
                )}
              {colSelect(t('import.payee'), mapping.payee, (n) => setMapping((m) => ({ ...m, payee: n })))}
              {colSelect(t('import.note'), mapping.note, (n) => setMapping((m) => ({ ...m, note: n })))}
            </div>
            <div className="hint mt-12">
              {t('import.negativeExpense')}
              {amountMode === 'debitCredit' ? '' : ''}
            </div>

            {/* mini sample of mapped result */}
            {mappingValid && (
              <div className="mt-16">
                <div className="label mb-8">{t('import.preview')} · {t('import.firstRows', { n: Math.min(3, parsed.rows.length) })}</div>
                <div className="stack-sm">
                  {parsed.rows.slice(0, 3).map((r) => (
                    <div key={r.index} className="row between" style={{ background: 'var(--surface-2)', borderRadius: 10, padding: '8px 11px' }}>
                      <span className="small num">{r.date}</span>
                      <span className="small grow ellipsis">{r.payee || r.note || '—'}</span>
                      <span className={`small strong num ${r.type === 'income' ? 'positive' : ''}`}>
                        {r.type === 'income' ? '+' : '−'}{formatMoney(r.amount, cur, l)}
                      </span>
                    </div>
                  ))}
                  {parsed.rows.length === 0 && <div className="hint">{t('import.noRows')}</div>}
                </div>
              </div>
            )}

            {!mappingValid && (
              <div className="alert mt-16">
                <AlertTriangle size={17} />
                <div>{t('import.needDateAmount')}</div>
              </div>
            )}

            <div className="sheet-actions">
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setStep(0)}>
                <ArrowLeft size={17} /> {t('import.back')}
              </button>
              <button type="button" className="btn btn-primary btn-lg" disabled={!mappingValid} onClick={() => setStep(2)}>
                {t('import.confirm')} <ArrowRight size={17} />
              </button>
            </div>
          </>
        )}

        {/* ------------------------------ Step 3 ------------------------------ */}
        {step === 2 && (
          <>
            <div className="import-summary">
              <div className="is-cell">
                <div className="k">{t('import.rowsFound')}</div>
                <div className="v">{parsed.total}</div>
              </div>
              <div className="is-cell">
                <div className="k">{t('import.toImport')}</div>
                <div className="v" style={{ color: 'var(--accent)' }}>{parsed.rows.length}</div>
              </div>
              <div className="is-cell">
                <div className="k">{t('import.duplicates')}</div>
                <div className="v">{parsed.duplicates}</div>
              </div>
              <div className="is-cell">
                <div className="k">{t('import.rulesApplied')}</div>
                <div className="v">{parsed.byRule}</div>
              </div>
              <div className="is-cell">
                <div className="k">{t('import.uncategorizedCount')}</div>
                <div className="v">{parsed.rows.filter((r) => !r.byRule).length}</div>
              </div>
              <div className="is-cell">
                <div className="k">{t('import.skippedCount')}</div>
                <div className="v">{parsed.skipped.length}</div>
              </div>
            </div>

            <div className="mt-16">
              <div className="label mb-8">{t('import.preview')} · {t('import.firstRows', { n: Math.min(12, parsed.rows.length) })}</div>
              {parsed.rows.length === 0 ? (
                <div className="alert">
                  <AlertTriangle size={17} />
                  <div>{t('import.noRows')}</div>
                </div>
              ) : (
                <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
                  <table className="table preview-table">
                    <thead>
                      <tr>
                        <th>{t('import.date')}</th>
                        <th>{t('tx.type')}</th>
                        <th>{t('import.payee')}</th>
                        <th>{t('common.category')}</th>
                        <th className="num">{t('import.amount')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.rows.slice(0, 12).map((r) => {
                        const cat = vault.categories.find((c) => c.id === r.categoryId);
                        return (
                          <tr key={r.index}>
                            <td className="num">{r.date}</td>
                            <td>
                              <span className={`badge ${r.type === 'income' ? 'badge-positive' : ''}`}>
                                {r.type === 'income' ? t('tx.income') : t('tx.expense')}
                              </span>
                            </td>
                            <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.payee || '—'}</td>
                            <td>
                              {cat ? categoryLabel(cat, l) : r.categoryId}
                              {!r.byRule && <span className="badge badge-warning" style={{ marginLeft: 6 }}>{t('import.uncategorizedCount')}</span>}
                            </td>
                            <td className={`num strong ${r.type === 'income' ? 'positive' : ''}`}>
                              {r.type === 'income' ? '+' : '−'}{formatMoney(r.amount, cur, l)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {parsed.rows.length > 12 && <div className="hint mt-8">+{parsed.rows.length - 12}…</div>}
            </div>

            <div className="sheet-actions">
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setStep(1)}>
                <ArrowLeft size={17} /> {t('import.back')}
              </button>
              <button type="button" className="btn btn-primary btn-lg" disabled={parsed.rows.length === 0} onClick={runImport}>
                <CheckCircle2 size={17} /> {t('import.importBtn', { n: parsed.rows.length })}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Import history */}
      <section className="section" style={{ maxWidth: 920 }}>
        <div className="section-head">
          <h2 className="section-title"><ClipboardList size={18} /> {t('import.history')}</h2>
        </div>
        <div className="card">
          {history.length === 0 ? (
            <p className="hint">{t('import.noHistory')}</p>
          ) : (
            <div>
              {history.map((b) => {
                const acc = vault.accounts.find((a) => a.id === b.accountId);
                const exists = vault.transactions.some((tx) => tx.importBatchId === b.id);
                return (
                  <div key={b.id} className="setting-row">
                    <div className="setting-info">
                      <div className="setting-name">{b.fileName}</div>
                      <div className="setting-desc">
                        {t('import.postedOn', { date: `${b.createdAt.slice(0, 10)} ${b.createdAt.slice(11, 16)}` })} · {acc?.name ?? ''} · {b.count}

                      </div>
                    </div>
                    <div className="setting-control">
                      <span className="badge badge-accent">{b.count}</span>
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-sm"
                        disabled={!exists}
                        onClick={() => setUndoBatch(b)}
                      >
                        <Trash2 size={14} /> {t('import.undo')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={!!undoBatch}
        onClose={() => setUndoBatch(null)}
        onConfirm={() => undoBatch && undoImport(undoBatch)}
        title={t('import.undo')}
        body={undoBatch ? `${undoBatch.fileName} — ${t('import.undoNote')} (${undoBatch.count})` : ''}
        confirmLabel={t('import.undo')}
      />
    </>
  );
}
