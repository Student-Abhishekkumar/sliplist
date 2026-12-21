/** Trim and collapse internal whitespace without touching letter case. */
export function cleanName(value: string): string {
  return value.trim().normalize('NFC').replace(/\s+/g, ' ');
}

/**
 * Normalised key used for grouping identical items ("Sugar " == "sugar") and
 * autocomplete matching. Unicode NFC-normalises and case-folds consistently
 * across pasted, typed, and stored names.
 */
export function normalizeName(value: string): string {
  return cleanName(value).toLowerCase();
}

export function getInitials(name: string): string {
  const words = cleanName(name).split(' ').filter(Boolean);
  if (words.length === 0) return '?';
  const first = Array.from(words[0] ?? '')[0] ?? '';
  const second = words.length > 1 ? (Array.from(words[words.length - 1] ?? '')[0] ?? '') : '';
  const initials = `${first}${second}`;
  return initials.toUpperCase();
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
