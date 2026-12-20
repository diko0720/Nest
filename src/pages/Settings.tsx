import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check, Copy, DatabaseBackup, Download, Eye, EyeOff, FileDown, FileUp, Globe, Info, KeyRound, Lock, Monitor, Moon, RefreshCw,
  ShieldCheck, Sun, Trash2, Upload, Wallet,
} from 'lucide-react';
import { useVault, useVaultData } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { latestRate } from '../domain/logic';
import { currencyInfo } from '../domain/money';
import { todayISO } from '../domain/dates';
import { downloadFile, txnsToCsv } from '../lib/csv';
import type { Lang, ThemePref } from '../domain/types';
import { InlineAlert, PageHeader, Segmented, Sheet } from '../components/ui';

type PassSheet = null | 'enable' | 'change' | 'disable';
type DataSheet = null | 'backup' | 'restore' | 'erase';

const APP_VERSION = '0.1.0';

export function Settings() {
  const { vault, update, lang } = useVaultData();
  const { meta, theme, setTheme, setLang, enablePasscode, changePasscode, disablePasscode, getRecoveryKey, exportBackup, restoreBackup, eraseAll } = useVault();
  const { toast } = useToast();
  const { t } = useTranslation();
  const l = lang as Lang;
  const base = vault.settings.baseCurrency;

  /* -------------------------------- passcode ------------------------------- */
  const [passSheet, setPassSheet] = useState<PassSheet>(null);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPass2, setNewPass2] = useState('');
  const [passError, setPassError] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  const [showKey, setShowKey] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState('');

  const openPassSheet = (kind: PassSheet) => {
    setCurPass('');
    setNewPass('');
    setNewPass2('');
    setPassError('');
    setPassSheet(kind);
  };

  const submitPass = async () => {
    if (!passSheet) return;
    setPassError('');
    if (passSheet !== 'disable') {
      if (newPass.length < 4) {
        setPassError(t('settings.passShort'));
        return;
      }
      if (newPass !== newPass2) {
        setPassError(t('settings.passMismatch'));
        return;
      }
    }
    setPassBusy(true);
    try {
      if (passSheet === 'enable') {
        await enablePasscode(newPass);
        toast(t('settings.passEnabled'));
      } else if (passSheet === 'change') {
        const ok = await changePasscode(curPass, newPass);
        if (!ok) {
          setPassError(t('settings.passWrong'));
          return;
        }
        toast(t('settings.passSaved'));
      } else {
        const ok = await disablePasscode(curPass);
        if (!ok) {
          setPassError(t('settings.passWrong'));
          return;
        }
        toast(t('settings.passDisabled'));
        setShowKey(false);
      }
      setPassSheet(null);
    } catch {
      setPassError(t('common.error'));
    } finally {
      setPassBusy(false);
    }
  };

  const revealKey = () => {
    if (showKey) {
      setShowKey(false);
      return;
    }
    const k = getRecoveryKey();
    setRecoveryKey(k ?? '');
    setShowKey(true);
  };

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      toast(t('settings.keyCopied'));
    } catch {
      toast(t('settings.keyCopied'));
    }
  };

  /* ---------------------------------- rates -------------------------------- */
  const foreign = useMemo(() => {
    const set = new Set<string>();
    for (const a of vault.accounts) if (a.currency !== base) set.add(a.currency);
    return [...set];
  }, [vault.accounts, base]);

  const [rateInputs, setRateInputs] = useState<Record<string, string>>({});
  const [ratesBusy, setRatesBusy] = useState(false);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const cur of foreign) {
      const r = latestRate(vault, cur);
      next[cur] = String(Number(r.toFixed(6)));
    }
    setRateInputs(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foreign.join(','), vault.rates.length]);

  const saveRate = (cur: string) => {
    const val = Number((rateInputs[cur] ?? '').replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      toast(t('common.error'), { tone: 'error' });
      return;
    }
    const date = todayISO();
    update((v) => {
      const rest = v.rates.filter((r) => !(r.currency === cur && r.date === date));
      return { ...v, rates: [...rest, { id: `${cur}:${date}`, currency: cur, date, rate: val }] };
    });
    toast(t('settings.rateSaved'));
  };

  const fetchRates = async () => {
    if (foreign.length === 0) return;
    setRatesBusy(true);
    try {
      const res = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}&to=${foreign.map(encodeURIComponent).join(',')}`);
      if (!res.ok) throw new Error('bad status');
      const json = (await res.json()) as { rates?: Record<string, number>; date?: string };
      const rates = json.rates ?? {};
      const date = json.date && /^\d{4}-\d{2}-\d{2}$/.test(json.date) ? json.date : todayISO();
      const entries = foreign
        .filter((cur) => typeof rates[cur] === 'number' && rates[cur] > 0)
        .map((cur) => ({ id: `${cur}:${date}`, currency: cur, date, rate: 1 / rates[cur] }));
      if (entries.length === 0) throw new Error('no rates');
      update((v) => {
        const existing = v.rates.filter((r) => !entries.some((e) => e.currency === r.currency && e.date === r.date));
        return { ...v, rates: [...existing, ...entries] };
      });
      toast(t('settings.ratesRefreshed', { n: entries.length }));
    } catch {
      toast(t('settings.ratesError'), { tone: 'error' });
    } finally {
      setRatesBusy(false);
    }
  };

  /* --------------------------------- backup -------------------------------- */
  const [dataSheet, setDataSheet] = useState<DataSheet>(null);
  const [backupPass, setBackupPass] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState('');

  const [restoreFile, setRestoreFile] = useState<{ name: string; text: string } | null>(null);
  const [restorePass, setRestorePass] = useState('');
  const [restoreNewPass, setRestoreNewPass] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const [eraseWord, setEraseWord] = useState('');
  const [eraseBusy, setEraseBusy] = useState(false);

  const openDataSheet = (kind: DataSheet) => {
    setBackupPass('');
    setBackupError('');
    setRestoreFile(null);
    setRestorePass('');
    setRestoreNewPass('');
    setRestoreError('');
    setEraseWord('');
    setDataSheet(kind);
  };

  const doExportBackup = async () => {
    if (backupPass.length < 8) {
      setBackupError(t('settings.backupShort'));
      return;
    }
    setBackupBusy(true);
    setBackupError('');
    try {
      const json = await exportBackup(backupPass);
      downloadFile(`nest-backup-${todayISO()}.nest`, json, 'application/json');
      toast(t('settings.backupCreated'));
      setDataSheet(null);
      setBackupPass('');
    } catch {
      setBackupError(t('common.error'));
    } finally {
      setBackupBusy(false);
    }
  };

  const pickRestoreFile = async (file: File) => {
    setRestoreError('');
    try {
      const text = await file.text();
      setRestoreFile({ name: file.name, text });
    } catch {
      setRestoreError(t('settings.restoreBadFormat'));
    }
  };

  const doRestore = async () => {
    if (!restoreFile || !restorePass) {
      setRestoreError(t('settings.restoreBadPassword'));
      return;
    }
    if (restoreNewPass.trim() && restoreNewPass.trim().length < 4) {
      setRestoreError(t('settings.passShort'));
      return;
    }
    setRestoreBusy(true);
    setRestoreError('');
    try {
      const res = await restoreBackup(restoreFile.text, restorePass, restoreNewPass.trim() || undefined);
      if (res.ok) {
        toast(t('settings.restoreOk'));
        setDataSheet(null);
      } else {
        setRestoreError(
          res.error === 'bad-format' ? t('settings.restoreBadFormat') : res.error === 'corrupt' ? t('settings.restoreCorrupt') : t('settings.restoreBadPassword'),
        );
      }
    } catch {
      setRestoreError(t('common.error'));
    } finally {
      setRestoreBusy(false);
    }
  };

  const doExportCsv = () => {
    downloadFile(`nest-transactions-${todayISO()}.csv`, '\uFEFF' + txnsToCsv(vault, vault.transactions, l), 'text/csv;charset=utf-8');
    toast(t('common.saved'));
  };

  const doErase = async () => {
    setEraseBusy(true);
    try {
      await eraseAll();
      toast(t('settings.erased'));
    } finally {
      setEraseBusy(false);
    }
  };

  const updateSettings = (patch: Partial<typeof vault.settings>) => {
    update((v) => ({ ...v, settings: { ...v.settings, ...patch } }));
  };

  const passOn = !!meta?.passcode;
  const lockOptions = [
    { v: 5, label: t('settings.minutes5') },
    { v: 15, label: t('settings.minutes15') },
    { v: 30, label: t('settings.minutes30') },
    { v: 60, label: t('settings.minutes60') },
    { v: 0, label: t('settings.never') },
  ];
  const reminderOptions = [
    { v: 0, label: t('settings.never') },
    { v: 7, label: `7 ${t('settings.days')}` },
    { v: 14, label: `14 ${t('settings.days')}` },
    { v: 30, label: `30 ${t('settings.days')}` },
  ];

  const lastBackupText = vault.settings.lastBackupAt
    ? `${vault.settings.lastBackupAt.slice(0, 10)} ${vault.settings.lastBackupAt.slice(11, 16)}`
    : t('settings.neverBackedUp');

  return (
    <>
      <PageHeader title={t('settings.title')} />

      <div className="settings-grid">
        {/* Appearance & language */}
        <section className="card">
          <div className="section-head">
            <h2 className="section-title"><Sun size={18} /> {t('settings.appearance')}</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.theme')}</div>
            </div>
            <div className="setting-control">
              <Segmented<ThemePref>
                value={theme}
                onChange={setTheme}
                options={[
                  { value: 'light', label: t('settings.light'), icon: <Sun size={14} /> },
                  { value: 'dark', label: t('settings.dark'), icon: <Moon size={14} /> },
                  { value: 'system', label: t('settings.system'), icon: <Monitor size={14} /> },
                ]}
              />
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.language')}</div>
            </div>
            <div className="setting-control">
              <Segmented<Lang>
                value={lang}
                onChange={setLang}
                options={[
                  { value: 'en', label: 'English' },
                  { value: 'ru', label: 'Русский' },
                ]}
              />
            </div>
          </div>
        </section>

        {/* Currency & region */}
        <section className="card">
          <div className="section-head">
            <h2 className="section-title"><Globe size={18} /> {t('settings.regional')}</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.baseCurrency')}</div>
              <div className="setting-desc">{t('settings.baseHint')}</div>
            </div>
            <div className="setting-control">
              <span className="badge badge-accent" style={{ fontSize: 13, padding: '6px 12px' }}>
                <Wallet size={14} /> {base} — {currencyInfo(base).name}
              </span>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.firstDay')}</div>
            </div>
            <div className="setting-control">
              <select
                className="select select-sm"
                value={vault.settings.firstDayOfWeek}
                onChange={(e) => updateSettings({ firstDayOfWeek: Number(e.target.value) === 0 ? 0 : 1 })}
                aria-label={t('settings.firstDay')}
              >
                <option value={1}>{t('settings.monday')}</option>
                <option value={0}>{t('settings.sunday')}</option>
              </select>
            </div>
          </div>
        </section>

        {/* Security */}
        <section className="card">
          <div className="section-head">
            <h2 className="section-title"><ShieldCheck size={18} /> {t('settings.security')}</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.passcode')}</div>
              <div className="setting-desc">{passOn ? t('settings.passcodeOn') : t('settings.passcodeOff')}</div>
            </div>
            <div className="setting-control">
              {passOn ? (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPassSheet('change')}>
                    <KeyRound size={14} /> {t('settings.changePasscode')}
                  </button>
                  <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => openPassSheet('disable')}>
                    {t('settings.disablePasscode')}
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => openPassSheet('enable')}>
                  <Lock size={14} /> {t('settings.enablePasscode')}
                </button>
              )}
            </div>
          </div>

          {passOn && (
            <>
              <div className="setting-row">
                <div className="setting-info">
                  <div className="setting-name">{t('settings.recoveryKey')}</div>
                  <div className="setting-desc">{t('settings.recoveryKeyHint')}</div>
                </div>
                <div className="setting-control">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={revealKey}>
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />} {showKey ? t('settings.hideKey') : t('settings.showKey')}
                  </button>
                  {showKey && recoveryKey && (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => void copyKey()}>
                      <Copy size={14} /> {t('settings.copyKey')}
                    </button>
                  )}
                </div>
              </div>
              {showKey && recoveryKey && (
                <div className="recovery-box mb-12">{recoveryKey}</div>
              )}
            </>
          )}

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.lockTimeout')}</div>
              <div className="setting-desc">{t('settings.autoLockHint')}</div>
            </div>
            <div className="setting-control">
              <select
                className="select select-sm"
                value={vault.settings.lockTimeoutMin}
                onChange={(e) => updateSettings({ lockTimeoutMin: Number(e.target.value) })}
                disabled={!passOn}
                aria-label={t('settings.lockTimeout')}
              >
                {lockOptions.map((o) => (
                  <option key={o.v} value={o.v}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.backupReminder')}</div>
              <div className="setting-desc">{t('settings.backupReminderDesc')}</div>
            </div>
            <div className="setting-control">
              <select
                className="select select-sm"
                value={vault.settings.backupReminderDays}
                onChange={(e) => updateSettings({ backupReminderDays: Number(e.target.value) })}
                aria-label={t('settings.backupReminder')}
              >
                {reminderOptions.map((o) => (
                  <option key={o.v} value={o.v}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <p className="hint mt-12">{t('settings.securityNote')}</p>
        </section>

        {/* Exchange rates */}
        <section className="card">
          <div className="section-head">
            <div>
              <h2 className="section-title"><RefreshCw size={18} /> {t('settings.rates')}</h2>
              <p className="section-sub">{t('settings.ratesHint', { base })}</p>
            </div>
            {foreign.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void fetchRates()} disabled={ratesBusy}>
                <RefreshCw size={14} /> {t('settings.refreshRates')}
              </button>
            )}
          </div>
          {foreign.length === 0 ? (
            <p className="hint">{t('settings.noForeignAccounts', { base })}</p>
          ) : (
            <div>
              {foreign.map((cur) => {
                const info = currencyInfo(cur);
                const latest = vault.rates.filter((r) => r.currency === cur).sort((a, b) => b.date.localeCompare(a.date))[0];
                return (
                  <div key={cur} className="rate-row">
                    <span className="rcode">{cur}</span>
                    <span className="rname">
                      {info.name}
                      {latest && <span className="muted"> · {latest.date}</span>}
                    </span>
                    <span className="small muted nowrap">{t('settings.rateFor', { cur })}</span>
                    <input
                      className="input input-sm num"
                      inputMode="decimal"
                      value={rateInputs[cur] ?? ''}
                      onChange={(e) => setRateInputs((s) => ({ ...s, [cur]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && saveRate(cur)}
                      aria-label={`${cur} → ${base}`}
                    />
                    <span className="small strong">{base}</span>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => saveRate(cur)}>
                      <Check size={14} /> {t('common.save')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Data & backups */}
        <section className="card">
          <div className="section-head">
            <h2 className="section-title"><DatabaseBackup size={18} /> {t('settings.data')}</h2>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.exportBackup')}</div>
              <div className="setting-desc">{t('settings.backupDesc')}</div>
              <div className="hint mt-4">{t('settings.lastBackup')}: {lastBackupText}</div>
            </div>
            <div className="setting-control">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openDataSheet('backup')}>
                <Download size={14} /> {t('settings.exportBackup')}
              </button>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.restore')}</div>
              <div className="setting-desc">{t('settings.restoreDesc')}</div>
            </div>
            <div className="setting-control">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDataSheet('restore')}>
                <Upload size={14} /> {t('settings.chooseBackup')}
              </button>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name">{t('settings.exportCsv')}</div>
              <div className="setting-desc">{t('settings.dataSummary', { accounts: vault.accounts.length, txns: vault.transactions.length })}</div>
            </div>
            <div className="setting-control">
              <button type="button" className="btn btn-secondary btn-sm" onClick={doExportCsv}>
                <FileDown size={14} /> {t('reports.exportCsv')}
              </button>
            </div>
          </div>
          <div className="setting-row">
            <div className="setting-info">
              <div className="setting-name" style={{ color: 'var(--negative)' }}>{t('settings.erase')}</div>
              <div className="setting-desc">{t('settings.eraseDesc')}</div>
            </div>
            <div className="setting-control">
              <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => openDataSheet('erase')}>
                <Trash2 size={14} /> {t('settings.erase')}
              </button>
            </div>
          </div>
        </section>

        {/* About */}
        <section className="card">
          <div className="section-head">
            <h2 className="section-title"><Info size={18} /> {t('settings.about')}</h2>
          </div>
          <p className="muted" style={{ fontSize: 14, lineHeight: 1.55 }}>{t('settings.aboutText')}</p>
          <div className="row between mt-16 wrap gap-8">
            <span className="row gap-8">
              <img src="/icons/icon.svg" alt="" width={30} height={30} style={{ borderRadius: 9 }} />
              <span className="strong">{t('common.appName')}</span>
              <span className="badge badge-accent">{t('settings.version')} {APP_VERSION}</span>
            </span>
            <span className="hint">{t('settings.localOnly')}</span>
          </div>
        </section>
      </div>

      {/* Passcode sheet */}
      <Sheet
        open={!!passSheet}
        onClose={() => !passBusy && setPassSheet(null)}
        title={passSheet === 'enable' ? t('settings.enablePasscode') : passSheet === 'change' ? t('settings.changePasscode') : t('settings.disablePasscode')}
        subtitle={passSheet === 'enable' ? t('onboarding.securityHint') : undefined}
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submitPass();
          }}
        >
          {passSheet !== 'enable' && (
            <div className="field">
              <label className="label" htmlFor="set-cur">{t('settings.currentPass')}</label>
              <input id="set-cur" className="input" type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} autoComplete="current-password" autoFocus />
            </div>
          )}
          {passSheet !== 'disable' && (
            <>
              <div className="field">
                <label className="label" htmlFor="set-new">{passSheet === 'enable' ? t('onboarding.securityPass') : t('settings.newPass')}</label>
                <input
                  id="set-new"
                  className="input"
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  autoComplete="new-password"
                  autoFocus={passSheet === 'enable'}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="set-new2">{t('settings.confirmPass')}</label>
                <input id="set-new2" className="input" type="password" value={newPass2} onChange={(e) => setNewPass2(e.target.value)} autoComplete="new-password" />
              </div>
            </>
          )}
          {passError && <div className="form-error">{passError}</div>}
          <div className="sheet-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setPassSheet(null)} disabled={passBusy}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className={`btn ${passSheet === 'disable' ? 'btn-danger-solid' : 'btn-primary'}`}
              disabled={passBusy || (passSheet !== 'enable' && !curPass) || (passSheet !== 'disable' && (!newPass || !newPass2))}
            >
              {passSheet === 'enable' ? t('settings.enablePasscode') : passSheet === 'change' ? t('common.save') : t('settings.disablePasscode')}
            </button>
          </div>
        </form>
      </Sheet>

      {/* Backup export */}
      <Sheet
        open={dataSheet === 'backup'}
        onClose={() => !backupBusy && setDataSheet(null)}
        title={t('settings.exportBackup')}
        subtitle={t('settings.backupDesc')}
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void doExportBackup();
          }}
        >
          <div className="field">
            <label className="label" htmlFor="bk-pass">{t('settings.backupPass')}</label>
            <input
              id="bk-pass"
              className="input"
              type="password"
              value={backupPass}
              onChange={(e) => setBackupPass(e.target.value)}
              placeholder={t('settings.backupPass')}
              autoComplete="new-password"
              autoFocus
            />
            <div className="hint">{t('settings.backupPassHint')}</div>
          </div>
          {backupError && <div className="form-error">{backupError}</div>}
          <div className="sheet-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDataSheet(null)} disabled={backupBusy}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={backupBusy || backupPass.length < 8}>
              <Download size={16} /> {t('settings.exportBackup')}
            </button>
          </div>
        </form>
      </Sheet>

      {/* Restore */}
      <Sheet
        open={dataSheet === 'restore'}
        onClose={() => !restoreBusy && setDataSheet(null)}
        title={t('settings.restore')}
        subtitle={t('settings.restoreDesc')}
        wide
      >
        <div className="stack">
          <InlineAlert tone="negative">{t('settings.restoreWarn')}</InlineAlert>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".nest,application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void pickRestoreFile(f);
              e.target.value = '';
            }}
          />
          <button type="button" className="dropzone" onClick={() => restoreInputRef.current?.click()}>
            <span className="dz-icon"><FileUp size={24} /></span>
            <div className="strong">{restoreFile ? restoreFile.name : t('settings.chooseBackup')}</div>
            <div className="hint mt-4">.nest</div>
          </button>
          <div className="field">
            <label className="label" htmlFor="rs-pass">{t('settings.restorePass')}</label>
            <input
              id="rs-pass"
              className="input"
              type="password"
              value={restorePass}
              onChange={(e) => setRestorePass(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="rs-newpass">{t('settings.restoreNewPass')}</label>
            <input
              id="rs-newpass"
              className="input"
              type="password"
              value={restoreNewPass}
              onChange={(e) => setRestoreNewPass(e.target.value)}
              autoComplete="new-password"
            />
            <div className="hint">{t('onboarding.securityHint')}</div>
          </div>
          {restoreError && <div className="form-error">{restoreError}</div>}
          <div className="sheet-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDataSheet(null)} disabled={restoreBusy}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-danger-solid" disabled={restoreBusy || !restoreFile || !restorePass} onClick={() => void doRestore()}>
              {t('settings.restoreBtn')}
            </button>
          </div>
        </div>
      </Sheet>

      {/* Erase */}
      <Sheet
        open={dataSheet === 'erase'}
        onClose={() => !eraseBusy && setDataSheet(null)}
        title={t('settings.eraseConfirmTitle')}
        subtitle={t('settings.eraseConfirmBody')}
      >
        <div className="stack">
          <div className="field">
            <label className="label" htmlFor="erase-word">{t('settings.eraseConfirmWord')}</label>
            <input
              id="erase-word"
              className="input"
              value={eraseWord}
              onChange={(e) => setEraseWord(e.target.value)}
              placeholder="ERASE"
              autoComplete="off"
              autoCapitalize="characters"
            />
          </div>
          <div className="sheet-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDataSheet(null)} disabled={eraseBusy}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-danger-solid" disabled={eraseBusy || eraseWord.trim().toUpperCase() !== 'ERASE'} onClick={() => void doErase()}>
              <Trash2 size={16} /> {t('settings.eraseBtn')}
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
