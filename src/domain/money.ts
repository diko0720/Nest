import type { Lang } from './types';

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'RUB', name: 'Russian Ruble', symbol: '₽', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'KZT', name: 'Kazakhstani Tenge', symbol: '₸', decimals: 2 },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴', decimals: 2 },
  { code: 'BYN', name: 'Belarusian Ruble', symbol: 'Br', decimals: 2 },
  { code: 'GEL', name: 'Georgian Lari', symbol: '₾', decimals: 2 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', decimals: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', decimals: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'Fr', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', decimals: 2 },
  { code: 'CZK', name: 'Czech Koruna', symbol: 'Kč', decimals: 2 },
  { code: 'HUF', name: 'Hungarian Forint', symbol: 'Ft', decimals: 2 },
  { code: 'RON', name: 'Romanian Leu', symbol: 'lei', decimals: 2 },
  { code: 'BGN', name: 'Bulgarian Lev', symbol: 'лв', decimals: 2 },
  { code: 'RSD', name: 'Serbian Dinar', symbol: 'дин', decimals: 2 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', decimals: 2 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', decimals: 2 },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2 },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', decimals: 0 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', decimals: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', decimals: 2 },
  { code: 'ILS', name: 'Israeli New Shekel', symbol: '₪', decimals: 2 },
  { code: 'AMD', name: 'Armenian Dram', symbol: '֏', decimals: 2 },
  { code: 'AZN', name: 'Azerbaijani Manat', symbol: '₼', decimals: 2 },
  { code: 'UZS', name: 'Uzbekistani Som', symbol: "so'm", decimals: 2 },
  { code: 'KGS', name: 'Kyrgystani Som', symbol: 'с', decimals: 2 },
  { code: 'MDL', name: 'Moldovan Leu', symbol: 'L', decimals: 2 },
  { code: 'CLP', name: 'Chilean Peso', symbol: 'CL$', decimals: 0 },
  { code: 'ISK', name: 'Icelandic Króna', symbol: 'kr', decimals: 0 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2 },
];

const currencyMap = new Map(CURRENCIES.map((c) => [c.code, c]));

export function currencyInfo(code: string): CurrencyInfo {
  return currencyMap.get(code) ?? { code, name: code, symbol: code, decimals: 2 };
}

export function currencyDecimals(code: string): number {
  return currencyInfo(code).decimals;
}

export function currencySymbol(code: string): string {
  return currencyInfo(code).symbol;
}

const localeFor = (lang: Lang) => (lang === 'ru' ? 'ru-RU' : 'en-US');

/** Format minor units as a plain decimal string (no currency symbol). */
export function formatNumber(minor: number, currency: string, lang: Lang): string {
  const d = currencyDecimals(currency);
  return new Intl.NumberFormat(localeFor(lang), {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(minor / 10 ** d);
}

/** Format minor units as currency, e.g. "$1,234.50" / "1 234,50 ₽". */
export function formatMoney(minor: number, currency: string, lang: Lang): string {
  const d = currencyDecimals(currency);
  try {
    return new Intl.NumberFormat(localeFor(lang), {
      style: 'currency',
      currency,
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }).format(minor / 10 ** d);
  } catch {
    return `${formatNumber(minor, currency, lang)} ${currency}`;
  }
}

/** Compact formatting for chart axes: 1.2K, 3.4M (no currency symbol). */
export function formatCompact(minor: number, currency: string, lang: Lang): string {
  const d = currencyDecimals(currency);
  const value = minor / 10 ** d;
  const abs = Math.abs(value);
  let out: string;
  if (abs >= 1_000_000) out = `${trimZero(value / 1_000_000)}M`;
  else if (abs >= 10_000) out = `${trimZero(value / 1_000)}K`;
  else if (abs >= 1_000) out = new Intl.NumberFormat(localeFor(lang), { maximumFractionDigits: 1 }).format(value);
  else out = new Intl.NumberFormat(localeFor(lang), { maximumFractionDigits: abs < 10 ? 1 : 0 }).format(value);
  return out;
}

function trimZero(n: number): string {
  return n.toFixed(1).replace(/\.0$/, '');
}

/** Parse a user-typed amount into minor units. Accepts "1 234,56", "1,234.56", "12.5". */
export function parseAmount(input: string, currency: string): number | null {
  let s = input.trim().replace(/[\s\u00A0\u202F'’]/g, '');
  if (!s) return null;
  s = s.replace(/[^\d.,\-()]/g, '');
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  if (!s || !/^[\d.,]+$/.test(s)) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // Both present: the rightmost one is the decimal separator.
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const parts = s.split(',');
    // "12,500" and "1,234,567" are thousands groups; "12,5" is a decimal comma.
    const thousands = parts.length > 2 || (parts[1].length === 3 && parts[0] !== '0' && parts[0].length <= 3);
    s = thousands ? s.replace(/,/g, '') : s.replace(',', '.');
  }
  const value = Number(s);
  if (!Number.isFinite(value)) return null;
  const minor = Math.round(value * 10 ** currencyDecimals(currency));
  return negative ? -minor : minor;
}

/** Plain editable amount string for an input, using a dot decimal separator. */
export function amountToInput(minor: number, currency: string): string {
  const d = currencyDecimals(currency);
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 10 ** d);
  const frac = abs % 10 ** d;
  if (d === 0) return `${neg ? '-' : ''}${whole}`;
  return `${neg ? '-' : ''}${whole}.${String(frac).padStart(d, '0')}`;
}

/** Convert an amount between currencies given the rate (base units per 1 unit of `from`). */
export function convertMinor(amount: number, rate: number, fromCurrency: string, toCurrency: string): number {
  const fromD = currencyDecimals(fromCurrency);
  const toD = currencyDecimals(toCurrency);
  if (fromD === toD) return Math.round(amount * rate);
  return Math.round((amount / 10 ** fromD) * rate * 10 ** toD);
}

export const PALETTE = [
  '#157a5a', '#2f8f6b', '#4f9d69', '#6e8b74', '#3f8e9e', '#4a7fa5', '#5b7db1',
  '#7c6bb0', '#b07aa1', '#c98ba0', '#c77b5c', '#d98e4a', '#d4a03c', '#9c7a54',
  '#c2553f', '#a8677a', '#6b7c8c', '#8a8f98', '#9aa39c', '#7e9b4e',
];
