/**
 * Money helpers. Every amount in the app is an integer number of paise
 * (₹1 = 100 paise); these functions never use floating point arithmetic for
 * parsing, formatting, or percentage math.
 */

/** Maximum accepted monetary value: 6 whole rupees digits + 2 decimals = 999,999.99. */
export const MAX_PRICE_INTEGER_DIGITS = 6;
export const MAX_PRICE_DECIMALS = 2;
export const MAX_PRICE_PAISE = 99_999_999;

/** Group Indian digits: 1234567 -> "12,34,567". */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${grouped},${lastThree}`;
}

/** Format paise as rupees with Indian grouping: 123456 -> "₹1,234.56". */
export function formatPaise(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const fraction = String(abs % 100).padStart(2, '0');
  const formatted = `₹${groupIndian(String(whole))}.${fraction}`;
  return negative && abs !== 0 ? `-${formatted}` : formatted;
}

/** Format paise with an explicit sign for positive values: +₹20.00 / -₹5.00. */
export function formatSignedPaise(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  if (safe > 0) return `+${formatPaise(safe)}`;
  return formatPaise(safe);
}

const PLAIN_WHOLE_RE = /^\d{1,6}$/;
const GROUPED_WHOLE_RE = /^\d{1,2}(?:,\d{2})*,\d{3}$/;
const WESTERN_WHOLE_RE = /^\d{1,3}(?:,\d{3})+$/;

/**
 * Parse a rupee string into integer paise without floating point. Accepts
 * "2", "2.5", "2.50", ".5", "2." and up to 2 decimals, with optional valid
 * Indian digit grouping ("1,234.56", "1,23,456.78"); returns null otherwise.
 */
export function parseRupeesToPaise(raw: string): number | null {
  const normalized = raw.trim();
  if (normalized === '') return null;
  if (normalized.includes('-') || normalized.includes('+')) return null;

  const match = /^(?:([\d,]+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/.exec(normalized);
  if (!match) return null;

  const wholeRaw = match[1] ?? '';
  if (wholeRaw !== '') {
    if (
      !PLAIN_WHOLE_RE.test(wholeRaw) &&
      !GROUPED_WHOLE_RE.test(wholeRaw) &&
      !WESTERN_WHOLE_RE.test(wholeRaw)
    ) {
      return null;
    }
    if (wholeRaw.replace(/,/g, '').length > MAX_PRICE_INTEGER_DIGITS) return null;
  }
  const wholeText = wholeRaw.replace(/,/g, '') || '0';
  const fractionText = (match[2] ?? match[3] ?? '').padEnd(MAX_PRICE_DECIMALS, '0');

  const whole = Number(wholeText);
  const fraction = Number(fractionText);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(fraction)) return null;

  const paise = whole * 100 + fraction;
  if (!Number.isSafeInteger(paise) || paise < 0 || paise > MAX_PRICE_PAISE) return null;
  return paise;
}

/** Convert stored paise back to a clean keypad input string: 123456 -> "1234.56". */
export function paiseToInput(paise: number): string {
  if (!Number.isFinite(paise) || paise <= 0) return '';
  const safe = Math.round(paise);
  const whole = Math.floor(safe / 100);
  const fraction = safe % 100;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(2, '0').replace(/0$/, '')}`;
}

function assertNonNegativeInt(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
}

/**
 * Per-unit rate × quantity (thousandths) -> total paise, rounded half-up to
 * the nearest paisa. Example: ₹40.00/kg × 2.5 kg = 10000 paise (₹100.00).
 */
export function rateToTotalPaise(ratePaise: number, qtyMilli: number): number {
  assertNonNegativeInt(ratePaise, 'Rate');
  assertNonNegativeInt(qtyMilli, 'Quantity');
  // total paise = ratePaise * (qtyMilli / 1000) = ratePaise * qtyMilli / 1000
  const numerator = BigInt(ratePaise) * BigInt(qtyMilli);
  const rounded = (numerator + 500n) / 1000n;
  return Number(rounded);
}

/** Total paise -> per-unit rate paise (half-up), inverse of rateToTotalPaise. */
export function totalToRatePaise(totalPaise: number, qtyMilli: number): number {
  assertNonNegativeInt(totalPaise, 'Total');
  if (!Number.isSafeInteger(qtyMilli) || qtyMilli <= 0) {
    throw new Error('Quantity must be a positive integer.');
  }
  const numerator = BigInt(totalPaise) * 1000n;
  const denominator = BigInt(qtyMilli);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return Number(rounded);
}
