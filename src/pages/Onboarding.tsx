import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Check, ListTree, Layers, ShieldCheck } from 'lucide-react';
import { useVault, type OnboardingInput } from '../state/VaultContext';
import { useToast } from '../state/ToastContext';
import { CURRENCIES, currencySymbol, parseAmount } from '../domain/money';
import type { AccountType, Lang } from '../domain/types';
import type { Template } from '../db/seed';
import { Segmented } from '../components/ui';

const ACCOUNT_TYPES: AccountType[] = ['checking', 'cash', 'savings', 'credit', 'loan', 'investment'];

export function Onboarding() {
  const { t } = useTranslation();
  const { lang, setLang, completeOnboarding } = useVault();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [base, setBase] = useState('USD');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('checking');
  const [accCurrency, setAccCurrency] = useState('USD');
  const [opening, setOpening] = useState('');
  const [template, setTemplate] = useState<Template>('full');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const symbol = useMemo(() => currencySymbol(accCurrency), [accCurrency]);

  const chooseBase = (code: string) => {
    setBase(code);
    setAccCurrency(code);
  };

  const next = () => {
    setError('');
    if (step === 2) {
      if (opening.trim() !== '' && parseAmount(opening, accCurrency) === null) {
        setError(t('tx.invalidAmount'));
        return;
      }
    }
    if (step === 3) {
      void finish(pass.trim() ? pass : undefined);
      return;
    }
    setStep((s) => Math.min(3, s + 1));
  };

  const finish = async (passcode?: string) => {
    if (passcode) {
      if (passcode.length < 4) {
        setError(t('onboarding.errorPassShort'));
        return;
      }
      if (passcode !== pass2) {
        setError(t('onboarding.errorPass'));
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      const input: OnboardingInput = {
        lang,
        baseCurrency: base,
        template,
        account: {
          name: accName.trim() || (accType === 'cash' ? t('accounts.accountType.cash') : t('accounts.accountType.checking')),
          type: accType,
          currency: accCurrency,
          openingBalance: (() => {
            const v = opening.trim() ? parseAmount(opening, accCurrency) ?? 0 : 0;
            return accType === 'credit' || accType === 'loan' ? -Math.abs(v) : v;
          })(),
        },
        passcode,
      };
      await completeOnboarding(input);
      toast(t('common.saved'));
      navigate('/', { replace: true });
    } catch (e) {
      console.error(e);
      setError(t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const langChoices: { code: Lang; label: string; short: string }[] = [
    { code: 'en', label: 'English', short: 'EN' },
    { code: 'ru', label: 'Русский', short: 'RU' },
  ];

  return (
    <div className="auth-bg">
      <div className="auth-card wide">
        <div className="auth-brand">
          <img src="/icons/icon.svg" alt="" />
          <div>
            <div className="bn">{t('common.appName')}</div>
            <div className="hint">{t('common.tagline')}</div>
          </div>
        </div>

        {step > 0 && (
          <div className="auth-steps" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={i <= step ? 'on' : ''} />
            ))}
          </div>
        )}

        {step === 0 && (
          <>
            <h1 className="auth-title">{t('onboarding.welcomeTitle')}</h1>
            <p className="auth-sub">{t('onboarding.welcomeSub')}</p>
            <div className="auth-points">
              <div className="auth-point"><span className="ap-ic"><ListTree size={15} /></span>{t('onboarding.point1')}</div>
              <div className="auth-point"><span className="ap-ic"><Layers size={15} /></span>{t('onboarding.point2')}</div>
              <div className="auth-point"><span className="ap-ic"><ShieldCheck size={15} /></span>{t('onboarding.point3')}</div>
            </div>
            <div className="mt-20">
              <div className="label mb-8">{t('onboarding.langLabel')}</div>
              <div className="lang-choices">
                {langChoices.map((l) => (
                  <button key={l.code} type="button" className={`lang-choice ${lang === l.code ? 'selected' : ''}`} onClick={() => setLang(l.code)}>
                    <span className="lang-flag">{l.short}</span>
                    {l.label}
                    {lang === l.code && <Check size={17} style={{ marginLeft: 'auto', color: 'var(--accent)' }} />}
                  </button>
                ))}
              </div>
            </div>
            <div className="auth-foot">
              <button type="button" className="btn btn-primary btn-lg" onClick={next}>
                {t('onboarding.finish') === 'Start budgeting' ? 'Get started' : 'Начать'} <ArrowRight size={18} />
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="hint mb-8">{t('onboarding.stepOf', { n: 2 })}</div>
            <h1 className="auth-title">{t('onboarding.baseTitle')}</h1>
            <p className="auth-sub">{t('onboarding.baseSub')}</p>
            <div className="field mt-20">
              <label className="label" htmlFor="ob-base">{t('onboarding.baseLabel')}</label>
              <select id="ob-base" className="select" value={base} onChange={(e) => chooseBase(e.target.value)}>
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name} ({c.symbol})</option>
                ))}
              </select>
            </div>
            <div className="auth-foot">
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setStep(0)}><ArrowLeft size={18} /></button>
              <button type="button" className="btn btn-primary btn-lg" onClick={next}>{t('common.continue')} <ArrowRight size={18} /></button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="hint mb-8">{t('onboarding.stepOf', { n: 3 })}</div>
            <h1 className="auth-title">{t('onboarding.accountTitle')}</h1>
            <p className="auth-sub">{t('onboarding.accountSub')}</p>
            <div className="form-grid mt-20">
              <div className="field span-2">
                <label className="label" htmlFor="ob-name">{t('onboarding.accountName')}</label>
                <input id="ob-name" className="input" value={accName} onChange={(e) => setAccName(e.target.value)} placeholder={t('onboarding.accountNamePlaceholder')} autoFocus />
              </div>
              <div className="field">
                <label className="label" htmlFor="ob-type">{t('onboarding.accountType')}</label>
                <select id="ob-type" className="select" value={accType} onChange={(e) => setAccType(e.target.value as AccountType)}>
                  {ACCOUNT_TYPES.map((ty) => <option key={ty} value={ty}>{t(`accounts.accountType.${ty}`)}</option>)}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="ob-cur">{t('onboarding.accountCurrency')}</label>
                <select id="ob-cur" className="select" value={accCurrency} onChange={(e) => setAccCurrency(e.target.value)}>
                  {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                </select>
              </div>
              <div className="field span-2">
                <label className="label" htmlFor="ob-open">{t('onboarding.accountOpening')}</label>
                <div className="input-wrap">
                  <span className="prefix">{symbol}</span>
                  <input id="ob-open" className="input num" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0.00" />
                </div>
                <div className="hint">{t('onboarding.accountOpeningHint')}</div>
              </div>
              <div className="field span-2">
                <div className="label">{t('onboarding.templateLabel')}</div>
                <Segmented<Template>
                  block
                  value={template}
                  onChange={setTemplate}
                  options={[
                    { value: 'full', label: t('onboarding.templateFull') },
                    { value: 'minimal', label: t('onboarding.templateMinimal') },
                  ]}
                />
                <div className="hint">{template === 'full' ? t('onboarding.templateFullDesc') : t('onboarding.templateMinimalDesc')}</div>
              </div>
            </div>
            {error && <div className="form-error mt-12">{error}</div>}
            <div className="auth-foot">
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setStep(1)}><ArrowLeft size={18} /></button>
              <button type="button" className="btn btn-primary btn-lg" onClick={next}>{t('common.continue')} <ArrowRight size={18} /></button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="hint mb-8">{t('onboarding.stepOf', { n: 4 })}</div>
            <h1 className="auth-title">{t('onboarding.securityTitle')}</h1>
            <p className="auth-sub">{t('onboarding.securitySub')}</p>
            <div className="stack mt-20">
              <div className="field">
                <label className="label" htmlFor="ob-pass">{t('onboarding.securityPass')} <span className="opt">({t('common.optional')})</span></label>
                <input id="ob-pass" className="input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
              </div>
              <div className="field">
                <label className="label" htmlFor="ob-pass2">{t('onboarding.securityPass2')}</label>
                <input id="ob-pass2" className="input" type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" onKeyDown={(e) => e.key === 'Enter' && next()} />
              </div>
              <div className="hint">{t('onboarding.securityHint')}</div>
            </div>
            {error && <div className="form-error mt-12">{error}</div>}
            <div className="auth-foot">
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => setStep(2)} disabled={busy}><ArrowLeft size={18} /></button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => { setPass(''); setPass2(''); void finish(undefined); }} disabled={busy}>
                {t('onboarding.securitySkip')}
              </button>
              <button type="button" className="btn btn-primary btn-lg" onClick={next} disabled={busy}>
                {busy ? t('onboarding.creating') : t('onboarding.finish')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
