export const UNITS = ['kg', 'g', 'L', 'ml', 'dozen', 'packet', 'piece'] as const;

export type Unit = (typeof UNITS)[number];

export const DEFAULT_UNIT: Unit = 'kg';

/** Quantity precision: stored as thousandths (qty * 1000), so 0.001 is the smallest step. */
export const QTY_SCALE = 1000;
export const MAX_QTY_DECIMALS = 3;
export const MAX_QTY_MILLI = 999_999_999; // 999,999.999

export function isUnit(value: string): value is Unit {
  return (UNITS as readonly string[]).includes(value);
}

/**
 * Parse a decimal quantity string into an integer number of thousandths
 * WITHOUT floating point arithmetic (e.g. "2.5" -> 2500).
 * Accepts "2", "2.5", ".5", "2," (comma treated as decimal separator) and
 * up to 3 decimal places. Returns null for anything else.
 */
export function parseQtyToMilli(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') return null;
  if (normalized.includes('-') || normalized.includes('+')) return null;

  const match = /^(?:(\d{1,6})(?:\.(\d{0,3}))?|\.(\d{1,3}))$/.exec(normalized);
  if (!match) return null;

  const wholeText = match[1] ?? '0';
  const fractionText = (match[2] ?? match[3] ?? '').padEnd(MAX_QTY_DECIMALS, '0');

  const whole = Number(wholeText);
  const fraction = Number(fractionText);
  if (!Number.isFinite(whole) || !Number.isFinite(fraction)) return null;

  const milli = whole * QTY_SCALE + fraction;
  if (!Number.isSafeInteger(milli) || milli < 0 || milli > MAX_QTY_MILLI) return null;
  return milli;
}

/** Format thousandths as a compact decimal string: 2500 -> "2.5", 1000 -> "1". */
export function formatQtyMilli(qtyMilli: number): string {
  if (!Number.isFinite(qtyMilli)) return '0';
  const safe = Math.max(0, Math.round(qtyMilli));
  const whole = Math.floor(safe / QTY_SCALE);
  const fraction = safe % QTY_SCALE;
  if (fraction === 0) return String(whole);
  const fractionText = String(fraction).padStart(MAX_QTY_DECIMALS, '0').replace(/0+$/, '');
  return `${whole}.${fractionText}`;
}

export function formatQtyWithUnit(qtyMilli: number, unit: Unit): string {
  return `${formatQtyMilli(qtyMilli)} ${unit}`;
}
