// Parsing and formatting of numbers and dates, Dutch style.

const nl0 = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 });
const nl1 = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });

/** Rounds to whole numbers with a Dutch thousands separator: 1.850 */
export function fmt0(n: number): string {
  return nl0.format(Math.round(n));
}

/** At most one decimal, Dutch decimal comma: 1,6 */
export function fmt1(n: number): string {
  return nl1.format(n);
}

/** A number for an input field: no thousands separator, decimal comma, at most one decimal. */
export function fmtInput(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/**
 * Reads a number typed on a Dutch keyboard ("72,5" or "72.5").
 * Returns null for an empty or invalid field.
 */
export function parseNumber(text: string): number | null {
  const cleaned = text.trim().replace(/\s/g, '').replace(',', '.');
  if (cleaned === '' || !/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** "kip, noten ,  " -> ["kip", "noten"] */
export function parseList(text: string): string[] {
  return text
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Today's date in local time as YYYY-MM-DD. */
export function localDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const dateFormat = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
const weekdayFormat = new Intl.DateTimeFormat('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });

export function fmtDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

export function fmtWeekday(d: Date = new Date()): string {
  const s = weekdayFormat.format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
