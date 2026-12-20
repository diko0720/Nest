import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, Lock, ArrowLeft } from 'lucide-react';
import { useVault } from '../state/VaultContext';

export function LockScreen() {
  const { t } = useTranslation();
  const { unlock, unlockWithRecovery, lang, setLang } = useVault();
  const [mode, setMode] = useState<'pass' | 'recovery'>('pass');
  const [pass, setPass] = useState('');
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submitPass = async () => {
    if (!pass || busy) return;
    setBusy(true);
    setError('');
    const ok = await unlock(pass);
    setBusy(false);
    if (!ok) {
      setError(t('lock.wrong'));
      setPass('');
    }
  };

  const submitKey = async () => {
    if (!key.trim() || busy) return;
    setBusy(true);
    setError('');
    const ok = await unlockWithRecovery(key);
    setBusy(false);
    if (!ok) {
      setError(t('lock.recoveryWrong'));
    }
  };

  return (
    <div className="auth-bg">
      <div className="auth-card">
        <div className="row between mb-20">
          <div className="auth-brand" style={{ marginBottom: 0 }}>
            <img src="/icons/icon.svg" alt="" />
            <div className="bn">{t('common.appName')}</div>
          </div>
          <div className="segmented" role="group" aria-label="Language">
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>EN</button>
            <button type="button" className={lang === 'ru' ? 'active' : ''} onClick={() => setLang('ru')}>RU</button>
          </div>
        </div>

        <div className="lock-icon">{mode === 'pass' ? <Lock size={28} /> : <KeyRound size={28} />}</div>
        <h1 className="auth-title">{mode === 'pass' ? t('lock.title') : t('lock.recoveryTitle')}</h1>
        <p className="auth-sub">{mode === 'pass' ? t('lock.sub') : t('lock.recoverySub')}</p>

        {mode === 'pass' ? (
          <form
            className="stack mt-20"
            onSubmit={(e) => {
              e.preventDefault();
              void submitPass();
            }}
          >
            <div className="field">
              <label className="label" htmlFor="lock-pass">{t('lock.placeholder')}</label>
              <input
                id="lock-pass"
                className="input"
                type="password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoFocus
                autoComplete="current-password"
                aria-invalid={!!error}
              />
            </div>
            {error && <div className="form-error">{error}</div>}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!pass || busy}>
              {t('lock.unlock')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { setMode('recovery'); setError(''); }}>
              <KeyRound size={16} /> {t('lock.recoveryLink')}
            </button>
          </form>
        ) : (
          <form
            className="stack mt-20"
            onSubmit={(e) => {
              e.preventDefault();
              void submitKey();
            }}
          >
            <div className="field">
              <label className="label" htmlFor="lock-key">{t('lock.recoveryPlaceholder')}</label>
              <textarea id="lock-key" className="textarea" value={key} onChange={(e) => setKey(e.target.value)} autoFocus rows={3} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
            </div>
            {error && <div className="form-error">{error}</div>}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!key.trim() || busy}>
              {t('lock.recoveryBtn')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { setMode('pass'); setError(''); }}>
              <ArrowLeft size={16} /> {t('lock.backToPass')}
            </button>
          </form>
        )}

        <p className="hint mt-20" style={{ textAlign: 'center' }}>{t('lock.lockedNote')}</p>
      </div>
    </div>
  );
}
