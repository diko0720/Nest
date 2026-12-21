import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Account, AccountType, BackupFile, Lang, ThemePref, VaultData, VaultMeta } from '../domain/types';
import { createEmptyVault, type Template } from '../db/seed';
import { idbDel, idbGet, idbSet, newId } from '../lib/idb';
import {
  KDF_ITERATIONS,
  decryptText,
  deriveKEK,
  encryptText,
  fromB64Url,
  generateDEK,
  importDEK,
  newSalt,
  toB64Url,
  unwrapKey,
  wrapKey,
} from '../lib/crypto';
import { nowISO, todayISO } from '../domain/dates';
import i18n from '../i18n';

export type VaultStatus = 'loading' | 'fresh' | 'locked' | 'unlocked';

export interface OnboardingInput {
  lang: Lang;
  baseCurrency: string;
  template: Template;
  account: { name: string; type: AccountType; currency: string; openingBalance: number };
  passcode?: string;
}

interface VaultContextValue {
  status: VaultStatus;
  vault: VaultData | null;
  meta: VaultMeta | null;
  lang: Lang;
  theme: ThemePref;
  setLang: (lang: Lang) => void;
  setTheme: (theme: ThemePref) => void;
  completeOnboarding: (input: OnboardingInput) => Promise<void>;
  unlock: (passphrase: string) => Promise<boolean>;
  unlockWithRecovery: (key: string) => Promise<boolean>;
  lock: () => void;
  enablePasscode: (passphrase: string) => Promise<void>;
  changePasscode: (current: string, next: string) => Promise<boolean>;
  disablePasscode: (current: string) => Promise<boolean>;
  getRecoveryKey: () => string | null;
  update: (fn: (v: VaultData) => VaultData) => void;
  exportBackup: (backupPassphrase: string) => Promise<string>;
  restoreBackup: (fileText: string, backupPassphrase: string, newPasscode?: string) => Promise<{ ok: boolean; error?: 'bad-format' | 'bad-password' | 'corrupt' }>;
  eraseAll: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

const LS_LANG = 'nest.lang';
const LS_THEME = 'nest.theme';
const THEME_VALUES: ThemePref[] = ['light', 'dark', 'system', 'sand', 'tide', 'bloom'];
const THEME_COLORS: Record<Exclude<ThemePref, 'system'>, string> = {
  light: '#157a5a',
  dark: '#0c1210',
  sand: '#a34b2b',
  tide: '#08131a',
  bloom: '#9d3f5e',
};

function initialLang(): Lang {
  const saved = localStorage.getItem(LS_LANG);
  if (saved === 'en' || saved === 'ru') return saved;
  return navigator.language?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}
function initialTheme(): ThemePref {
  const saved = localStorage.getItem(LS_THEME) as ThemePref | null;
  if (saved && THEME_VALUES.includes(saved)) return saved;
  return 'system';
}

function cleanKey(input: string): string {
  return input.trim().replace(/\s+/g, '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function wrapWithPasscode(dekRaw: string, passphrase: string): Promise<{ salt: string; iterations: number; wrappedKey: { iv: string; ct: string } }> {
  const salt = newSalt();
  return deriveKEK(passphrase, salt, KDF_ITERATIONS).then(async (kek) => ({
    salt,
    iterations: KDF_ITERATIONS,
    wrappedKey: await wrapKey(dekRaw, kek),
  }));
}

function isValidVault(x: unknown): x is VaultData {
  if (!x || typeof x !== 'object') return false;
  const v = x as Partial<VaultData>;
  return (
    v.version === 1 &&
    !!v.settings &&
    typeof v.settings.baseCurrency === 'string' &&
    Array.isArray(v.accounts) &&
    Array.isArray(v.categories) &&
    Array.isArray(v.groups) &&
    Array.isArray(v.transactions) &&
    Array.isArray(v.budgets) &&
    Array.isArray(v.goals) &&
    Array.isArray(v.rules) &&
    Array.isArray(v.rates)
  );
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [vault, setVault] = useState<VaultData | null>(null);
  const [meta, setMeta] = useState<VaultMeta | null>(null);
  const [lang, setLangState] = useState<Lang>(initialLang);
  const [theme, setThemeState] = useState<ThemePref>(initialTheme);
  const langRef = useRef<Lang>(lang);

  const dekRef = useRef<string | null>(null);
  const vaultRef = useRef<VaultData | null>(null);
  const metaRef = useRef<VaultMeta | null>(null);
  const persistQueue = useRef<Promise<void>>(Promise.resolve());
  const lastActivity = useRef<number>(Date.now());

  // --- theme ---------------------------------------------------------------
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved]);
    };
    apply();
    if (theme === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  const setTheme = useCallback((t: ThemePref) => {
    localStorage.setItem(LS_THEME, t);
    setThemeState(t);
  }, []);

  const applyLang = useCallback((l: Lang) => {
    langRef.current = l;
    setLangState(l);
    localStorage.setItem(LS_LANG, l);
    if (i18n.language !== l) void i18n.changeLanguage(l);
  }, []);

  // --- persistence -----------------------------------------------------------
  const persist = useCallback((data: VaultData) => {
    const dek = dekRef.current;
    if (!dek) return;
    const json = JSON.stringify(data);
    persistQueue.current = persistQueue.current
      .then(async () => {
        const key = await importDEK(dek);
        const enc = await encryptText(key, json);
        await idbSet('vault', enc);
        const m = metaRef.current;
        if (m) {
          const nm: VaultMeta = { ...m, updatedAt: nowISO() };
          metaRef.current = nm;
          await idbSet('meta', nm);
        }
      })
      .catch((e) => console.error('Failed to persist vault', e));
  }, []);

  const update = useCallback(
    (fn: (v: VaultData) => VaultData) => {
      const cur = vaultRef.current;
      if (!cur) return;
      const next = fn(cur);
      vaultRef.current = next;
      setVault(next);
      persist(next);
    },
    [persist],
  );

  const openWithRawKey = useCallback(
    async (raw: string, m: VaultMeta): Promise<boolean> => {
      const enc = await idbGet<{ iv: string; ct: string }>('vault');
      if (!enc) return false;
      try {
        const key = await importDEK(cleanKey(raw));
        const json = await decryptText(key, enc);
        const parsed: unknown = JSON.parse(json);
        if (!isValidVault(parsed)) return false;
        dekRef.current = toB64Url(fromB64Url(cleanKey(raw)));
        vaultRef.current = parsed;
        metaRef.current = m;
        setVault(parsed);
        setMeta(m);
        applyLang(parsed.settings.lang);
        lastActivity.current = Date.now();
        setStatus('unlocked');
        return true;
      } catch {
        return false;
      }
    },
    [applyLang],
  );

  // --- boot -------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [m, enc] = await Promise.all([idbGet<VaultMeta>('meta'), idbGet<{ iv: string; ct: string }>('vault')]);
        if (cancelled) return;
        if (!m || !enc) {
          setStatus('fresh');
          return;
        }
        metaRef.current = m;
        setMeta(m);
        if (m.deviceKey) {
          const ok = await openWithRawKey(m.deviceKey, m);
          if (!ok && !cancelled) setStatus('locked');
        } else {
          setStatus('locked');
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) setStatus('fresh');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openWithRawKey]);

  // --- onboarding ---------------------------------------------------------------
  const completeOnboarding = useCallback(
    async (input: OnboardingInput) => {
      const base = createEmptyVault(input.lang, input.baseCurrency, input.template);
      const account: Account = {
        id: newId('acc_'),
        name: input.account.name.trim() || 'Wallet',
        type: input.account.type,
        currency: input.account.currency,
        openingBalance: input.account.openingBalance,
        color: '#157a5a',
        createdAt: nowISO(),
      };
      base.accounts = [account];
      if (account.currency !== input.baseCurrency) {
        base.rates = [
          { id: `${account.currency}:${todayISO()}`, currency: account.currency, date: todayISO(), rate: 1 },
        ];
      }
      base.settings.lang = input.lang;

      const dek = await generateDEK();
      const enc = await encryptText(dek.key, JSON.stringify(base));
      let m: VaultMeta;
      if (input.passcode && input.passcode.trim()) {
        const wrapped = await wrapWithPasscode(dek.raw, input.passcode);
        m = { version: 1, createdAt: nowISO(), updatedAt: nowISO(), passcode: true, ...wrapped };
      } else {
        m = { version: 1, createdAt: nowISO(), updatedAt: nowISO(), passcode: false, deviceKey: dek.raw };
      }
      await idbSet('vault', enc);
      await idbSet('meta', m);
      dekRef.current = dek.raw;
      vaultRef.current = base;
      metaRef.current = m;
      setVault(base);
      setMeta(m);
      applyLang(input.lang);
      lastActivity.current = Date.now();
      setStatus('unlocked');
    },
    [applyLang],
  );

  // --- lock / unlock ---------------------------------------------------------------
  const lock = useCallback(() => {
    if (!metaRef.current?.passcode) return;
    dekRef.current = null;
    vaultRef.current = null;
    setVault(null);
    setStatus('locked');
  }, []);

  const unlock = useCallback(
    async (passphrase: string) => {
      const m = metaRef.current;
      if (!m?.wrappedKey || !m.salt) return false;
      try {
        const kek = await deriveKEK(passphrase, m.salt, m.iterations ?? KDF_ITERATIONS);
        const raw = await unwrapKey(kek, m.wrappedKey);
        return await openWithRawKey(raw, m);
      } catch {
        return false;
      }
    },
    [openWithRawKey],
  );

  const unlockWithRecovery = useCallback(
    async (key: string) => {
      const m = metaRef.current;
      if (!m) return false;
      const cleaned = cleanKey(key);
      if (cleaned.length < 40) return false;
      return openWithRawKey(cleaned, m);
    },
    [openWithRawKey],
  );

  const enablePasscode = useCallback(async (passphrase: string) => {
    const raw = dekRef.current;
    const m = metaRef.current;
    if (!raw || !m) return;
    const wrapped = await wrapWithPasscode(raw, passphrase);
    const nm: VaultMeta = { version: 1, createdAt: m.createdAt, updatedAt: nowISO(), passcode: true, ...wrapped };
    metaRef.current = nm;
    setMeta(nm);
    await idbSet('meta', nm);
  }, []);

  const changePasscode = useCallback(async (current: string, next: string) => {
    const raw = dekRef.current;
    const m = metaRef.current;
    if (!raw || !m?.wrappedKey || !m.salt) return false;
    try {
      const oldKek = await deriveKEK(current, m.salt, m.iterations ?? KDF_ITERATIONS);
      const unwrapped = await unwrapKey(oldKek, m.wrappedKey);
      if (unwrapped !== raw) return false;
      const wrapped = await wrapWithPasscode(raw, next);
      const nm: VaultMeta = { version: 1, createdAt: m.createdAt, updatedAt: nowISO(), passcode: true, ...wrapped };
      metaRef.current = nm;
      setMeta(nm);
      await idbSet('meta', nm);
      return true;
    } catch {
      return false;
    }
  }, []);

  const disablePasscode = useCallback(async (current: string) => {
    const raw = dekRef.current;
    const m = metaRef.current;
    if (!raw || !m?.wrappedKey || !m.salt) return false;
    try {
      const kek = await deriveKEK(current, m.salt, m.iterations ?? KDF_ITERATIONS);
      const unwrapped = await unwrapKey(kek, m.wrappedKey);
      if (unwrapped !== raw) return false;
      const nm: VaultMeta = { version: 1, createdAt: m.createdAt, updatedAt: nowISO(), passcode: false, deviceKey: raw };
      metaRef.current = nm;
      setMeta(nm);
      await idbSet('meta', nm);
      return true;
    } catch {
      return false;
    }
  }, []);

  const getRecoveryKey = useCallback(() => dekRef.current, []);

  // --- backup / restore / erase -------------------------------------------------------
  const exportBackup = useCallback(
    async (backupPassphrase: string): Promise<string> => {
      const cur = vaultRef.current;
      const raw = dekRef.current;
      if (!cur || !raw) throw new Error('Vault is locked');
      const data: VaultData = { ...cur, settings: { ...cur.settings, lastBackupAt: nowISO() } };
      update(() => data);
      const dekKey = await importDEK(raw);
      const salt = newSalt();
      const kek = await deriveKEK(backupPassphrase, salt, KDF_ITERATIONS);
      const file: BackupFile = {
        app: 'nest-budget',
        format: 1,
        createdAt: nowISO(),
        kdf: { salt, iterations: KDF_ITERATIONS },
        wrappedDEK: await wrapKey(raw, kek),
        vault: await encryptText(dekKey, JSON.stringify(data)),
      };
      return JSON.stringify(file);
    },
    [update],
  );

  const restoreBackup = useCallback(
    async (fileText: string, backupPassphrase: string, newPasscode?: string): Promise<{ ok: boolean; error?: 'bad-format' | 'bad-password' | 'corrupt' }> => {
      let file: BackupFile;
      try {
        const parsed = JSON.parse(fileText) as BackupFile;
        if (!parsed || parsed.app !== 'nest-budget' || parsed.format !== 1 || !parsed.vault || !parsed.wrappedDEK || !parsed.kdf) {
          return { ok: false, error: 'bad-format' };
        }
        file = parsed;
      } catch {
        return { ok: false, error: 'bad-format' };
      }
      let restored: VaultData;
      try {
        const kek = await deriveKEK(backupPassphrase, file.kdf.salt, file.kdf.iterations ?? KDF_ITERATIONS);
        const raw = await unwrapKey(kek, file.wrappedDEK);
        const key = await importDEK(raw);
        const json = await decryptText(key, file.vault);
        const parsed: unknown = JSON.parse(json);
        if (!isValidVault(parsed)) return { ok: false, error: 'corrupt' };
        restored = parsed;
      } catch {
        return { ok: false, error: 'bad-password' };
      }
      // Re-encrypt under a fresh data key and the chosen device protection.
      const dek = await generateDEK();
      const enc = await encryptText(dek.key, JSON.stringify(restored));
      let m: VaultMeta;
      if (newPasscode && newPasscode.trim()) {
        const wrapped = await wrapWithPasscode(dek.raw, newPasscode);
        m = { version: 1, createdAt: nowISO(), updatedAt: nowISO(), passcode: true, ...wrapped };
      } else {
        m = { version: 1, createdAt: nowISO(), updatedAt: nowISO(), passcode: false, deviceKey: dek.raw };
      }
      await idbSet('vault', enc);
      await idbSet('meta', m);
      dekRef.current = dek.raw;
      vaultRef.current = restored;
      metaRef.current = m;
      setVault(restored);
      setMeta(m);
      applyLang(restored.settings.lang);
      lastActivity.current = Date.now();
      setStatus('unlocked');
      return { ok: true };
    },
    [applyLang],
  );

  const eraseAll = useCallback(async () => {
    await idbDel('vault');
    await idbDel('meta');
    localStorage.removeItem(LS_LANG);
    localStorage.removeItem(LS_THEME);
    dekRef.current = null;
    vaultRef.current = null;
    metaRef.current = null;
    persistQueue.current = Promise.resolve();
    setVault(null);
    setMeta(null);
    setStatus('fresh');
  }, []);

  // --- auto-lock ---------------------------------------------------------------------
  useEffect(() => {
    if (status !== 'unlocked' || !meta?.passcode) return;
    const mark = () => {
      lastActivity.current = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    const check = () => {
      const timeout = vaultRef.current?.settings.lockTimeoutMin ?? 15;
      if (timeout > 0 && Date.now() - lastActivity.current > timeout * 60_000) lock();
    };
    const timer = window.setInterval(check, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark));
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [status, meta?.passcode, lock]);

  const setLang = useCallback(
    (l: Lang) => {
      applyLang(l);
      const cur = vaultRef.current;
      if (cur) update((v) => ({ ...v, settings: { ...v.settings, lang: l } }));
    },
    [applyLang, update],
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      status,
      vault,
      meta,
      lang,
      theme,
      setLang,
      setTheme,
      completeOnboarding,
      unlock,
      unlockWithRecovery,
      lock,
      enablePasscode,
      changePasscode,
      disablePasscode,
      getRecoveryKey,
      update,
      exportBackup,
      restoreBackup,
      eraseAll,
    }),
    [
      status, vault, meta, lang, theme, setLang, setTheme, completeOnboarding, unlock, unlockWithRecovery,
      lock, enablePasscode, changePasscode, disablePasscode, getRecoveryKey, update, exportBackup, restoreBackup, eraseAll,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used inside VaultProvider');
  return ctx;
}

/** For screens rendered inside the unlocked shell, where vault is guaranteed to exist. */
export function useVaultData(): { vault: VaultData; update: (fn: (v: VaultData) => VaultData) => void; lang: Lang } {
  const ctx = useVault();
  if (!ctx.vault) throw new Error('Vault is locked');
  return { vault: ctx.vault, update: ctx.update, lang: ctx.lang };
}
