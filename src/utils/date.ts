const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local calendar date as YYYY-MM-DD (never UTC, so "today" stays correct). */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export interface IsoDateParts {
  year: number;
  month: number; // 1-12
  day: number;
}

export function parseIsoDate(value: string): IsoDateParts | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1970 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Reject impossible dates like 2026-02-31 by round-tripping through Date.
  const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

/** Convert a JS Date to a local ISO date string (time part is dropped). */
export function dateToIso(date: Date): string {
  return toIsoDate(date);
}

/** Convert an ISO date string to a local-noon Date to avoid timezone shifts. */
export function isoToDate(value: string): Date {
  const parts = parseIsoDate(value);
  if (!parts) return new Date();
  return new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0);
}

/** Human-friendly date, deterministic across locales: "18 Dec 2026". */
export function formatDisplayDate(value: string): string {
  const parts = parseIsoDate(value);
  if (!parts) return value;
  const month = MONTHS_SHORT[parts.month - 1] ?? '';
  return `${parts.day} ${month} ${parts.year}`;
}

/**
 * Older auto-created slips stored the date as part of the default title
 * ("Market slip · 21 Dec 2026") while the date is also shown on its own.
 * Strip that suffix when it matches the slip's date so the date appears once.
 */
export function stripDuplicateDateFromTitle(title: string, isoDate: string): string {
  const suffix = ` · ${formatDisplayDate(isoDate)}`;
  if (!title.endsWith(suffix)) return title;
  const base = title.slice(0, -suffix.length).trim();
  return base.length > 0 ? base : title;
}

/** Short date for dense cards: "18 Dec". */
export function formatShortDate(value: string): string {
  const parts = parseIsoDate(value);
  if (!parts) return value;
  const month = MONTHS_SHORT[parts.month - 1] ?? '';
  return `${parts.day} ${month}`;
}

export function addDaysIso(value: string, days: number): string {
  const date = isoToDate(value);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}
