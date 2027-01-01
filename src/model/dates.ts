import type { Entry } from './types';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ISO = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

const pad = (n: number | string) => String(n).padStart(2, '0');

function iso(y: string, m?: number, d?: number): string | null {
  if (m !== undefined && (m < 1 || m > 12)) return null;
  if (d !== undefined && (d < 1 || d > new Date(Number(y), m!, 0).getDate())) return null;
  return [y, ...(m === undefined ? [] : [pad(m)]), ...(d === undefined ? [] : [pad(d)])].join('-');
}

/** Converts common date notations to a partial ISO date. Returns null when the text is not a date. */
export function parseDate(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  let m = ISO.exec(s);
  if (m) return iso(m[1]!, m[2] ? Number(m[2]) : undefined, m[3] ? Number(m[3]) : undefined);
  m = /^(\d{1,2})[/\s-](\d{4})$/.exec(s);
  if (m) return iso(m[2]!, Number(m[1]));
  m = /^(\d{4})[/\s](\d{1,2})$/.exec(s);
  if (m) return iso(m[1]!, Number(m[2]));
  const named = (y: string, name: string, d?: number) => {
    const n = MONTHS.indexOf(name.slice(0, 3)) + 1;
    return n ? iso(y, n, d) : null;
  };
  m = /^([a-z]{3,9}) (\d{4})$/.exec(s);
  if (m) return named(m[2]!, m[1]!);
  m = /^(\d{1,2}) ([a-z]{3,9}) (\d{4})$/.exec(s);
  if (m) return named(m[3]!, m[2]!, Number(m[1]));
  m = /^([a-z]{3,9}) (\d{1,2}) (\d{4})$/.exec(s);
  if (m) return named(m[3]!, m[1]!, Number(m[2]));
  return null;
}

const isIso = (s: string) => ISO.test(s) && parseDate(s) === s;

/** Formats a stored date. Precision the user did not enter is never invented; free text is returned as is. */
export function formatDate(value: string, format: string, lang = 'en'): string {
  if (!isIso(value)) return value;
  const [y, m, d] = value.split('-');
  if (!m) return y!;
  const date = new Date(Number(y), Number(m) - 1, d ? Number(d) : 1);
  const intl = (o: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(lang, o).format(date);
    } catch {
      return new Intl.DateTimeFormat('en', o).format(date);
    }
  };
  // Names of months cannot be separated from the year in East Asian dates.
  const eastAsian = /^(ja|zh|ko)/.test(lang) && format.includes('MMM');
  if (format === 'locale' || eastAsian)
    return intl({ year: 'numeric', month: 'short', ...(d ? { day: 'numeric' } : {}) });
  const fmt = d ? format : format.replace(/D[ ,]*/, '');
  return fmt.replace(/MMMM|MMM|MM|YYYY|D/g, (t) => {
    if (t === 'YYYY') return y!;
    if (t === 'MM') return m;
    if (t === 'D') return String(Number(d));
    return intl({ month: t === 'MMMM' ? 'long' : 'short' });
  });
}

export interface DateLabels {
  format: string;
  present: string;
  expected: string;
  lang: string;
}

export function formatRange(e: Pick<Entry, 'start' | 'end' | 'current' | 'expected'>, o: DateLabels): string {
  const start = formatDate(e.start, o.format, o.lang);
  const rawEnd = e.current ? o.present : formatDate(e.end, o.format, o.lang);
  const end = e.expected && !e.current && rawEnd ? `${o.expected} ${rawEnd}`.trim() : rawEnd;
  return start && end && start !== end ? `${start} – ${end}` : start || end;
}

/** Compares at the precision both dates share, so 2024 and 2024-05 are not treated as out of order. */
export function isReversed(start: string, end: string): boolean {
  if (!isIso(start) || !isIso(end)) return false;
  const n = Math.min(start.length, end.length);
  return start.slice(0, n) > end.slice(0, n);
}

export const isRecognisedDate = (s: string) => !s || isIso(s);
