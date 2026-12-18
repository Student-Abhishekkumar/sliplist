/** Trim and collapse internal whitespace without touching letter case. */
export function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * Normalised key used for grouping identical items ("Sugar " == "sugar") and
 * autocomplete matching. Case-folds ASCII; non-Latin text is left intact.
 */
export function normalizeName(value: string): string {
  return cleanName(value).toLowerCase();
}

export function getInitials(name: string): string {
  const words = cleanName(name).split(' ').filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0] ?? '';
  const second = words.length > 1 ? (words[words.length - 1] ?? '') : '';
  const initials = `${first.charAt(0)}${second.charAt(0)}`;
  return initials.toUpperCase();
}

export function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
