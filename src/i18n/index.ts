import { en, type TranslationKey } from './en';
import { hi } from './hi';

export type Language = 'en' | 'hi';
export type { TranslationKey };

export const DEFAULT_LANGUAGE: Language = 'en';
export const SUPPORTED_LANGUAGES: readonly Language[] = ['en', 'hi'];

const dictionaries: Record<Language, Partial<Record<TranslationKey, string>>> = {
  en,
  hi,
};

let activeLanguage: Language = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

export function getLanguage(): Language {
  return activeLanguage;
}

export function setLanguage(language: Language): void {
  if (language === activeLanguage) return;
  activeLanguage = language;
  listeners.forEach((listener) => listener());
}

export function subscribeToLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Translate a key and optionally interpolate `{placeholders}`.
 * Falls back to English if the active language has no entry yet.
 */
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const template = dictionaries[activeLanguage][key] ?? en[key];
  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (match, token: string) => {
    const value = params[token];
    return value === undefined ? match : String(value);
  });
}

/**
 * Tiny hook-friendly helper for plural-style keys such as `trips.itemCount_one`.
 */
export function tCount(
  base:
    | 'trips.peopleCount'
    | 'trips.itemCount'
    | 'tripDetail.stats'
    | 'personCard.itemsCount'
    | 'shopping.sharedCount'
    | 'shopping.pasteAdded'
    | 'shopping.voiceAdded'
    | 'voice.addItems'
    | 'slip.unpricedNote'
    | 'paste.peopleCount'
    | 'paste.itemsCount'
    | 'paste.unassignedCount'
    | 'paste.unassignedLeftOut'
    | 'paste.lowConfidenceReview'
    | 'scan.pageCount'
    | 'scan.maxPages',
  count: number,
  params: Record<string, string | number> = {},
): string {
  const suffix = count === 1 ? '_one' : '_other';
  return t((base + suffix) as TranslationKey, { count, ...params });
}

export type TFunction = typeof t;
