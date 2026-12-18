/** Trim a phone number for storage; empty becomes null. */
export function normalizePhone(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Accepts a leading +, digits, spaces, hyphens, and parentheses, with
 * 7–15 digits total (enough for Indian mobiles and international numbers).
 */
export function isValidPhone(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return true; // phone is optional
  if (!/^[+]?[\d\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}
