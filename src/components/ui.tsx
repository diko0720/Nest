import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { addMonths, currentMonth, monthLabel } from '../domain/dates';
import type { Lang } from '../domain/types';

/* -------------------------------------------------------------------------- */
/* Sheet / dialog                                                             */
/* -------------------------------------------------------------------------- */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`sheet ${wide ? 'sheet-wide' : ''}`} role="dialog" aria-modal="true">
        <div className="sheet-head">
          <div>
            <div className="sheet-title">{title}</div>
            {subtitle && <div className="sheet-sub">{subtitle}</div>}
          </div>
          <button type="button" className="icon-btn-plain" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel,
  cancelLabel,
  danger = true,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={body}>
      <div className="sheet-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          {cancelLabel ?? t('common.cancel')}
        </button>
        <button type="button" className={`btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
          {confirmLabel ?? t('common.confirm')}
        </button>
      </div>
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress                                                                   */
/* -------------------------------------------------------------------------- */
export function Progress({ pct, size, warnAt = 0.85 }: { pct: number; size?: 'thin' | 'lg'; warnAt?: number }) {
  const cls = pct >= 1 ? 'over' : pct >= warnAt ? 'warn' : '';
  return (
    <div className={`progress ${size ?? ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, Math.max(0, pct)) * 100)}>
      <span className={cls} style={{ width: `${Math.min(100, Math.max(0, pct * 100))}%` }} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Segmented                                                                  */
/* -------------------------------------------------------------------------- */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  block,
  large,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  block?: boolean;
  large?: boolean;
}) {
  return (
    <div className={`segmented ${block ? 'segmented-block' : ''} ${large ? 'segmented-lg' : ''}`} role="group">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={value === o.value ? 'active' : ''}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Switch                                                                     */
/* -------------------------------------------------------------------------- */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

/* -------------------------------------------------------------------------- */
/* Month navigation                                                           */
/* -------------------------------------------------------------------------- */
export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === 'ru' ? 'ru' : 'en') as Lang;
  const now = currentMonth();
  return (
    <div className="month-nav">
      <button type="button" onClick={() => onChange(addMonths(month, -1))} aria-label={t('common.back')}>
        <ChevronLeft size={18} />
      </button>
      <span className="mn-label">{monthLabel(month, lang)}</span>
      <button type="button" onClick={() => onChange(addMonths(month, 1))} aria-label={t('common.next')}>
        <ChevronRight size={18} />
      </button>
      {month !== now && (
        <button type="button" className="mn-today" onClick={() => onChange(now)}>
          {t('common.today')}
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty state                                                                */
/* -------------------------------------------------------------------------- */
export function EmptyState({
  icon,
  title,
  sub,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <div className="empty-title">{title}</div>
      {sub && <div className="empty-sub">{sub}</div>}
      {action}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page header                                                                */
/* -------------------------------------------------------------------------- */
export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Alert banner                                                               */
/* -------------------------------------------------------------------------- */
export function InlineAlert({ tone = 'warning', children }: { tone?: 'warning' | 'negative' | 'ok'; children: React.ReactNode }) {
  return (
    <div className={`alert ${tone === 'negative' ? 'negative' : tone === 'ok' ? 'ok' : ''}`}>
      <AlertTriangle size={17} />
      <div>{children}</div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="splash">
      <img src="/icons/icon.svg" alt="" />
      <div>{label ?? '…'}</div>
    </div>
  );
}
