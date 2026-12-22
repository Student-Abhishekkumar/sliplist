import { COMMON_ITEM_NAMES } from './commonItems';
import { isUnit, MAX_QTY_MILLI, parseQtyToMilli, QTY_SCALE, type Unit } from './quantity';
import { cleanName, normalizeName } from './text';

/**
 * Pure paste/OCR list parser. No React Native, database, or network imports,
 * so it can be unit-tested and reused by both Paste-to-List and Scan-to-List.
 */

export type ParseConfidence = 'high' | 'low';

export type UnassignedReason = 'no-item-name' | 'unrecognized' | 'person-without-items';

export interface ParsedItem {
  name: string;
  /** Convenience decimal quantity (qtyMilli / 1000). Use qtyMilli for storage. */
  qty: number;
  /** Exact quantity in thousandths (2.5 -> 2500), matching the app's qty_milli rule. */
  qtyMilli: number;
  unit: Unit;
  /** Low when both quantity and unit were missing and defaults (1 piece) were applied. */
  confidence: ParseConfidence;
  /** The physical input line this item came from (trimmed). */
  sourceLine: string;
  /** Fuzzy match against item history/catalog; the parser never renames silently. */
  suggestion?: string;
}

export interface ParsedPerson {
  name: string;
  items: ParsedItem[];
}

export interface UnassignedEntry {
  /** The piece of text the parser could not turn into an item. */
  text: string;
  sourceLine: string;
  reason: UnassignedReason;
}

export interface ParsedPasteList {
  people: ParsedPerson[];
  unassigned: UnassignedEntry[];
}

export interface CatalogSuggestionSource {
  name: string;
  usageCount?: number;
}

export interface ParsePastedListOptions {
  /** Item catalog/history names (or { name, usageCount }) used only for suggestions. */
  catalog?: ReadonlyArray<string | CatalogSuggestionSource>;
  /** Person name for lists with no names (Format 5). Default: "Me". */
  defaultPersonName?: string;
  /** Unit used when none is supplied. Default: "piece". */
  defaultUnit?: Unit;
  /** Existing people, used for canonical spelling and standalone-name detection. */
  knownPeople?: readonly string[];
}

const DEFAULT_PERSON_NAME = 'Me';
const FALLBACK_UNIT: Unit = 'piece';
const MAX_ITEM_NAME_LENGTH = 80;
const MAX_UNSPECIFIED_ITEM_WORDS = 6;
const MAX_PERSON_NAME_LENGTH = 40;
const MAX_PERSON_NAME_WORDS = 4;

const DEVANAGARI_DIGIT_START = 0x0966;
const DEVANAGARI_DIGIT_END = 0x096f;

const UNICODE_FRACTION_MILLI: Readonly<Record<string, number>> = {
  '½': 500,
  '¼': 250,
  '¾': 750,
  '⅛': 125,
  '⅜': 375,
  '⅝': 625,
  '⅞': 875,
};

const WORD_QUANTITIES_MILLI: Readonly<Record<string, number>> = Object.fromEntries(
  (
    [
      // Fractions and common Hinglish quantity words.
      ['half', 500],
      ['aadha', 500],
      ['adha', 500],
      ['ardh', 500],
      ['आधा', 500],
      ['quarter', 250],
      ['paav', 250],
      ['pav', 250],
      ['पाव', 250],
      ['dedh', 1500],
      ['dedha', 1500],
      ['डेढ़', 1500],
      ['dhaai', 2500],
      ['dhai', 2500],
      ['ढाई', 2500],
      // Small cardinal numbers (English, Hinglish, Devanagari).
      ['one', 1000],
      ['ek', 1000],
      ['एक', 1000],
      ['two', 2000],
      ['do', 2000],
      ['दो', 2000],
      ['three', 3000],
      ['teen', 3000],
      ['तीन', 3000],
      ['four', 4000],
      ['char', 4000],
      ['chaar', 4000],
      ['चार', 4000],
      ['five', 5000],
      ['paanch', 5000],
      ['panch', 5000],
      ['पांच', 5000],
      ['पाँच', 5000],
      ['six', 6000],
      ['chhe', 6000],
      ['chhah', 6000],
      ['che', 6000],
      ['छह', 6000],
      ['छः', 6000],
      ['seven', 7000],
      ['saat', 7000],
      ['सात', 7000],
      ['eight', 8000],
      ['aath', 8000],
      ['आठ', 8000],
      ['nine', 9000],
      ['nau', 9000],
      ['नौ', 9000],
      ['ten', 10000],
      ['das', 10000],
      ['दस', 10000],
      ['eleven', 11000],
      ['gyarah', 11000],
      ['ग्यारह', 11000],
      ['twelve', 12000],
      ['barah', 12000],
      ['बारह', 12000],
    ] as ReadonlyArray<readonly [string, number]>
  ).map(([word, milli]) => [word.normalize('NFC'), milli]),
) as Readonly<Record<string, number>>;

const UNIT_ALIAS_GROUPS: ReadonlyArray<readonly [Unit, readonly string[]]> = [
  [
    'kg',
    ['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'किलो', 'किग्रा', 'किलोग्राम'],
  ],
  ['g', ['g', 'gm', 'gms', 'gram', 'grams', 'ग्राम', 'ग्राम्स']],
  ['L', ['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters', 'लीटर', 'लिटर']],
  [
    'ml',
    ['ml', 'mls', 'millilitre', 'millilitres', 'milliliter', 'milliliters', 'मिलीलीटर', 'मिली'],
  ],
  ['dozen', ['dozen', 'dozens', 'darjan', 'darzan', 'dazan', 'दर्जन', 'दर्ज़न']],
  ['packet', ['packet', 'packets', 'pkt', 'pkts', 'पैकेट', 'पैकेट्स']],
  ['piece', ['piece', 'pieces', 'pc', 'pcs', 'nos', 'nag', 'नग', 'पीस']],
];

const UNIT_ALIASES: ReadonlyMap<string, Unit> = new Map(
  UNIT_ALIAS_GROUPS.flatMap(([unit, aliases]) =>
    aliases.map((alias) => [alias.normalize('NFC'), unit] as const),
  ),
);

const REQUEST_PREFIX_RE =
  /^(?:(?:please|pls|plz|kindly|bring|get|buy|add|also|need|want|remember|le\s+aana|le\s+ana|laana|lana|mangwana|mangao|chahiye)\b[\s,:;-]*)+/iu;
const REQUEST_SUFFIX_RE =
  /(?:\s+(?:chahiye|laana|lana|le\s+aana|le\s+ana|please|pls|plz))+\s*$/iu;
const LEADING_OF_RE = /^(?:of|ka|ki|ke)\s+/iu;

const BRACKET_WHATSAPP_RE = /^\s*\[([^\]]+)\]\s*([^:]{1,60}?):\s*(.*)$/u;
const PLAIN_WHATSAPP_RE =
  /^\s*\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s*[-–—]\s*([^:]{1,60}?):\s*(.*)$/iu;
const KE_LIYE_RE = /^(.{1,60}?)\s+(?:ke\s+liye|के\s+लिए)\s*[:,–—-]?\s*(.*)$/iu;
const COLON_HEADER_RE = /^([^:]{1,60}):\s*(.*)$/u;
const DASH_HEADER_RE = /^([^:–—]{1,40}?)\s+[-–—]\s+(.+)$/u;
const STANDALONE_NAME_RE =
  /^[\p{L}\p{M}][\p{L}\p{M}.'’-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}.'’-]*){0,2}$/u;
const PLACEHOLDER_LINE_RE =
  /^(?:<[^>]+ omitted>|(?:image|audio|video|sticker|gif|document|contact card) omitted|this message was deleted|messages and calls are end-to-end encrypted\.?|missed (?:voice|video) call)$/iu;

const ITEM_SEPARATOR_AT_START_RE = /^(?:,|;|\+|&|\s+(?:and|aur)\s+|\s+और\s+)/iu;
const BRACKET_PAIRS: Readonly<Record<string, string>> = { '[': ']', '(': ')', '{': '}' };
const EDGE_TRIM_RE = /^[\s,;:+&|~*_=<>"'“”‘’!?।.-]+|[\s,;:+&|~*_=<>"'“”‘’!?।.-]+$/gu;

function foldDevanagariDigits(input: string): string {
  return input.replace(/[\u0966-\u096f]/g, (char) => {
    return String(char.charCodeAt(0) - DEVANAGARI_DIGIT_START);
  });
}

function hasOwn<T>(record: Readonly<Record<string, T>>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/** Normalise a unit word/number attachment (kilo, litre, L, किलो...) to the app enum. */
export function normalizeUnitAlias(raw: string): Unit | null {
  const key = cleanName(foldDevanagariDigits(raw))
    .normalize('NFC')
    .replace(/\.+$/u, '')
    .toLowerCase();
  if (key === '') return null;
  return UNIT_ALIASES.get(key) ?? null;
}

function parseSlashFraction(text: string): number | null {
  const match = /^(\d{1,4})\/(\d{1,4})$/u.exec(text);
  if (!match) return null;
  const numerator = Number(match[1]);
  const denominator = Number(match[2]);
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator === 0) {
    return null;
  }
  // Round half-up to the nearest thousandth without floating point.
  const milli = Math.floor((numerator * 2000 + denominator) / (2 * denominator));
  if (!Number.isSafeInteger(milli) || milli < 0 || milli > MAX_QTY_MILLI) return null;
  return milli;
}

interface QuantityToken {
  qtyMilli: number;
  /** True for number words like "aadha"/"do"; these need a unit or line start to qualify. */
  wordLike: boolean;
}

/** Parse one quantity token; digits must already be ASCII-folded. */
function parseQuantityToken(raw: string): QuantityToken | null {
  const token = raw.trim().normalize('NFC');
  if (token === '') return null;
  const lower = token.toLowerCase();
  if (hasOwn(WORD_QUANTITIES_MILLI, lower)) {
    return { qtyMilli: WORD_QUANTITIES_MILLI[lower] as number, wordLike: true };
  }

  const mixedFraction = /^(\d+)?([½¼¾⅛⅜⅝⅞])$/u.exec(token);
  if (mixedFraction) {
    const whole = mixedFraction[1] === undefined ? 0 : Number(mixedFraction[1]);
    const fraction = UNICODE_FRACTION_MILLI[mixedFraction[2] as string] ?? 0;
    const milli = whole * QTY_SCALE + fraction;
    if (!Number.isSafeInteger(milli) || milli <= 0 || milli > MAX_QTY_MILLI) return null;
    return { qtyMilli: milli, wordLike: false };
  }

  const slashFraction = parseSlashFraction(token);
  if (slashFraction !== null) {
    if (slashFraction <= 0 || slashFraction > MAX_QTY_MILLI) return null;
    return { qtyMilli: slashFraction, wordLike: false };
  }

  if (/^\d+(?:[.,]\d+)?$/u.test(token)) {
    const milli = parseQtyToMilli(token);
    if (milli === null || milli <= 0) return null;
    return { qtyMilli: milli, wordLike: false };
  }

  return null;
}

function cleanForMatch(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/^[\s"'“”‘’(\[{]+/u, '')
    .replace(/[\s"'“”‘’)\]}.,;:!?।-]+$/u, '');
}

type TokenInfo =
  | { kind: 'qtyUnit'; qtyMilli: number; unit: Unit }
  | { kind: 'multiplier'; multiplierMilli: number }
  | { kind: 'qty'; qtyMilli: number; wordLike: boolean }
  | { kind: 'unit'; unit: Unit }
  | null;

function classifyToken(raw: string): TokenInfo {
  const clean = cleanForMatch(raw);
  if (clean === '') return null;

  // x3 / 3x / X 3 / 3 ×
  const multiplierMatch = /^(?:[x×]\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*[x×])$/iu.exec(clean);
  if (multiplierMatch) {
    const quantityText = multiplierMatch[1] ?? multiplierMatch[2] ?? '';
    const parsed = parseQuantityToken(quantityText);
    if (parsed !== null) return { kind: 'multiplier', multiplierMilli: parsed.qtyMilli };
  }

  // Attached: 2kg, 2 kgs, 1.5L, ½kg, १२ (digits already folded), 2किलो.
  const attachedMatch =
    /^((?:\d+(?:[.,]\d+)?)?[½¼¾⅛⅜⅝⅞]|\d+(?:[.,]\d+)?)([\p{L}\p{M}]+)$/u.exec(clean);
  if (attachedMatch) {
    const quantity = parseQuantityToken(attachedMatch[1] as string);
    const unit = normalizeUnitAlias(attachedMatch[2] as string);
    if (quantity !== null && unit !== null) {
      return { kind: 'qtyUnit', qtyMilli: quantity.qtyMilli, unit };
    }
  }

  const quantity = parseQuantityToken(clean);
  if (quantity !== null) return { kind: 'qty', ...quantity };

  const unit = normalizeUnitAlias(clean);
  if (unit !== null) return { kind: 'unit', unit };

  return null;
}

interface RawToken {
  raw: string;
}

function tokenize(text: string): RawToken[] {
  const tokens: RawToken[] = [];
  const whitespace = /\S+/gu;
  let match: RegExpExecArray | null = whitespace.exec(text);
  while (match !== null) {
    tokens.push({ raw: match[0] });
    match = whitespace.exec(text);
  }
  return tokens;
}

function isFractionOnlyToken(raw: string): boolean {
  const clean = cleanForMatch(raw);
  return /^\d{1,4}\/\d{1,4}$/u.test(clean) || /^[½¼¾⅛⅜⅝⅞]$/u.test(clean);
}

function isIntegerToken(raw: string): boolean {
  return /^\d+$/u.test(cleanForMatch(raw));
}

/** Multiply a qty_milli value by a multiplier that is itself stored as qty_milli. */
function multiplyQtyMilli(qtyMilli: number, multiplierMilli: number): number | null {
  const scaled = (BigInt(qtyMilli) * BigInt(multiplierMilli) + 500n) / 1000n;
  if (scaled > BigInt(MAX_QTY_MILLI)) return null;
  const result = Number(scaled);
  return Number.isSafeInteger(result) && result > 0 ? result : null;
}

interface ItemParseOk {
  ok: true;
  name: string;
  qtyMilli: number;
  unit: Unit;
  confidence: ParseConfidence;
  suggestion?: string;
}

interface ItemParseFailure {
  ok: false;
  reason: UnassignedReason;
}

type ItemParseResult = ItemParseOk | ItemParseFailure;

function parseItemSegment(
  segmentInput: string,
  defaultUnit: Unit,
  catalog: CatalogIndex | null,
): ItemParseResult {
  let segment = cleanName(segmentInput.normalize('NFC'));
  if (PLACEHOLDER_LINE_RE.test(segment)) return { ok: false, reason: 'unrecognized' };
  segment = segment.replace(REQUEST_PREFIX_RE, '');
  segment = segment.replace(REQUEST_SUFFIX_RE, '');
  // "Rice-2kg" / "Milk-500ml": split a compact item-quantity dash so the
  // quantity is detected and the dash does not stick to the item name.
  segment = segment.replace(/([\p{L}\p{M}])[-–—](?=\d)/gu, '$1 - ');
  segment = cleanName(segment);
  if (segment === '') return { ok: false, reason: 'no-item-name' };

  const tokens = tokenize(segment);
  if (tokens.length === 0) return { ok: false, reason: 'no-item-name' };

  const consumed = new Set<number>();
  let qtyMilli: number | null = null;
  let unit: Unit | null = null;
  let qtyExplicit = false;
  let unitExplicit = false;
  let multiplyFailed = false;
  let index = 0;

  const nextUnconsumed = (from: number): number | null => {
    for (let cursor = from; cursor < tokens.length; cursor += 1) {
      if (!consumed.has(cursor)) return cursor;
    }
    return null;
  };

  const applyMultiplier = (multiplierMilli: number): void => {
    if (qtyMilli === null) {
      qtyMilli = multiplierMilli;
      qtyExplicit = true;
      return;
    }
    const multiplied = multiplyQtyMilli(qtyMilli, multiplierMilli);
    if (multiplied === null) {
      multiplyFailed = true;
      return;
    }
    qtyMilli = multiplied;
    qtyExplicit = true;
  };

  while (index < tokens.length) {
    if (consumed.has(index)) {
      index += 1;
      continue;
    }
    const token = tokens[index] as RawToken;
    const clean = cleanForMatch(token.raw);

    // "3 x soap" / "soap x 3": a standalone x between tokens.
    if (clean === 'x' || clean === '×') {
      const following = nextUnconsumed(index + 1);
      if (following !== null) {
        const followingInfo = classifyToken(tokens[following]!.raw);
        if (followingInfo?.kind === 'qty') {
          consumed.add(index);
          consumed.add(following);
          applyMultiplier(followingInfo.qtyMilli);
          index += 1;
          continue;
        }
      }
      index += 1;
      continue;
    }

    const info = classifyToken(token.raw);

    if (info?.kind === 'qtyUnit') {
      if (qtyMilli === null) {
        qtyMilli = info.qtyMilli;
        unit = info.unit;
        qtyExplicit = true;
        unitExplicit = true;
        consumed.add(index);
      }
      index += 1;
      continue;
    }

    if (info?.kind === 'multiplier') {
      consumed.add(index);
      applyMultiplier(info.multiplierMilli);
      // "x3 packet rice" — allow a unit right after a leading multiplier.
      const following = nextUnconsumed(index + 1);
      if (following !== null && unit === null) {
        const followingInfo = classifyToken(tokens[following]!.raw);
        if (followingInfo?.kind === 'unit') {
          unit = followingInfo.unit;
          unitExplicit = true;
          consumed.add(following);
        }
      }
      index += 1;
      continue;
    }

    if (info?.kind === 'qty') {
      if (qtyMilli !== null) {
        index += 1;
        continue;
      }
      const followingIndex = nextUnconsumed(index + 1);
      const followingInfo =
        followingIndex === null ? null : classifyToken(tokens[followingIndex]!.raw);
      // A word quantity ("aadha", "dedh", "do") must be followed by a unit so
      // names like "one plus cover" are not mistaken for quantities.
      const qualifiesWord = !info.wordLike || followingInfo?.kind === 'unit';
      if (!qualifiesWord) {
        index += 1;
        continue;
      }

      consumed.add(index);
      qtyMilli = info.qtyMilli;
      qtyExplicit = true;

      let after = nextUnconsumed(index + 1);
      // Mixed fraction written with a space: "1 1/2 kg", "1 ½ kg".
      if (after !== null && isIntegerToken(token.raw) && isFractionOnlyToken(tokens[after]!.raw)) {
        const fractionInfo = classifyToken(tokens[after]!.raw);
        if (fractionInfo?.kind === 'qty') {
          const combined = qtyMilli + fractionInfo.qtyMilli;
          if (combined <= MAX_QTY_MILLI) {
            qtyMilli = combined;
            consumed.add(after);
            after = nextUnconsumed(after + 1);
          }
        }
      }

      if (after !== null) {
        const afterClean = cleanForMatch(tokens[after]!.raw);
        if (afterClean === 'x' || afterClean === '×') {
          consumed.add(after);
        } else {
          const afterInfo = classifyToken(tokens[after]!.raw);
          if (afterInfo?.kind === 'unit') {
            unit = afterInfo.unit;
            unitExplicit = true;
            consumed.add(after);
          }
        }
      }
      index += 1;
      continue;
    }

    if (info?.kind === 'unit' && unit === null) {
      unit = info.unit;
      unitExplicit = true;
      consumed.add(index);
      index += 1;
      continue;
    }

    index += 1;
  }

  if (multiplyFailed) return { ok: false, reason: 'unrecognized' };

  let rawName = tokens
    .filter((_, tokenIndex) => !consumed.has(tokenIndex))
    .map((item) => item.raw)
    .join(' ');
  rawName = rawName.replace(EDGE_TRIM_RE, '');
  rawName = cleanName(rawName);
  rawName = rawName.replace(LEADING_OF_RE, '');
  rawName = cleanName(rawName);
  rawName = normalizeBracketSpacing(rawName);

  if (rawName === '') return { ok: false, reason: 'no-item-name' };
  if (rawName.length > MAX_ITEM_NAME_LENGTH) return { ok: false, reason: 'unrecognized' };
  if (!/\p{L}/u.test(rawName)) return { ok: false, reason: 'no-item-name' };

  const resolvedQtyMilli = qtyMilli ?? QTY_SCALE;
  const resolvedUnit = unit ?? defaultUnit;
  const confidence: ParseConfidence = qtyExplicit || unitExplicit ? 'high' : 'low';

  if (
    confidence === 'low' &&
    !qtyExplicit &&
    !unitExplicit &&
    rawName.split(' ').filter(Boolean).length > MAX_UNSPECIFIED_ITEM_WORDS
  ) {
    return { ok: false, reason: 'unrecognized' };
  }

  const suggestion = catalog?.suggest(rawName);
  return {
    ok: true,
    name: rawName,
    qtyMilli: resolvedQtyMilli,
    unit: resolvedUnit,
    confidence,
    ...(suggestion === undefined ? {} : { suggestion }),
  };
}

/**
 * Tidy spaces just inside brackets so "[ khane ka ]" reads as "[khane ka]".
 * Only whitespace inside brackets changes; words are never altered.
 */
function normalizeBracketSpacing(value: string): string {
  return value
    .replace(/\[\s+/gu, '[')
    .replace(/\s+\]/gu, ']')
    .replace(/\(\s+/gu, '(')
    .replace(/\s+\)/gu, ')')
    .replace(/\{\s+/gu, '{')
    .replace(/\s+\}/gu, '}');
}

/**
 * Split an item line on ",", ";", "+", "&", "and"/"aur" but keep anything
 * inside [..], (..) or {..} together, so notes such as
 * "Kapada [Formal, Informal]" stay one item instead of being cut in half.
 */
function splitItemSegments(text: string): string[] {
  const segments: string[] = [];
  const closers: string[] = [];
  let current = '';

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    const closer = BRACKET_PAIRS[char];
    if (closer !== undefined) {
      closers.push(closer);
      current += char;
      continue;
    }
    if (closers.length > 0 && char === closers[closers.length - 1]) {
      closers.pop();
      current += char;
      continue;
    }
    if (closers.length === 0) {
      const separator = ITEM_SEPARATOR_AT_START_RE.exec(text.slice(index));
      if (separator !== null) {
        segments.push(current);
        current = '';
        index += separator[0].length - 1;
        continue;
      }
    }
    current += char;
  }

  segments.push(current);
  return segments.map((part) => part.trim()).filter((part) => part !== '');
}

/* -------------------------------------------------------------------------- */
/* Catalog fuzzy suggestions                                                  */
/* -------------------------------------------------------------------------- */

interface CatalogCandidate {
  name: string;
  key: string;
  codepoints: string[];
  usageCount: number;
}

function optimalStringAlignmentDistance(a: readonly string[], b: readonly string[]): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) table[i]![0] = i;
  for (let j = 0; j < cols; j += 1) table[0]![j] = j;

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        (table[i - 1]![j] ?? 0) + 1,
        (table[i]![j - 1] ?? 0) + 1,
        (table[i - 1]![j - 1] ?? 0) + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        value = Math.min(value, (table[i - 2]![j - 2] ?? 0) + 1);
      }
      table[i]![j] = value;
    }
  }
  return table[a.length]![b.length] ?? 0;
}

function buildCatalogIndex(
  catalog: ReadonlyArray<string | CatalogSuggestionSource> | undefined,
): CatalogIndex | null {
  if (!catalog || catalog.length === 0) return null;
  const byKey = new Map<string, CatalogCandidate>();
  for (const entry of catalog) {
    const rawName = typeof entry === 'string' ? entry : entry?.name;
    if (typeof rawName !== 'string') continue;
    const name = cleanName(rawName);
    const key = normalizeName(name);
    if (name === '' || key === '') continue;
    const usageCount =
      typeof entry === 'string' || !Number.isFinite(entry?.usageCount)
        ? 0
        : Math.max(0, entry.usageCount ?? 0);
    const existing = byKey.get(key);
    if (!existing || usageCount > existing.usageCount) {
      byKey.set(key, {
        name,
        key,
        codepoints: Array.from(key),
        usageCount,
      });
    }
  }
  if (byKey.size === 0) return null;
  return new CatalogIndex(Array.from(byKey.values()));
}

function isPluralPair(a: string, b: string): boolean {
  const pluralOf = (base: string, other: string): boolean =>
    other === `${base}s` || other === `${base}es`;
  return pluralOf(a, b) || pluralOf(b, a);
}

class CatalogIndex {
  private readonly candidates: readonly CatalogCandidate[];

  constructor(candidates: readonly CatalogCandidate[]) {
    this.candidates = candidates;
  }

  hasExact(rawName: string): boolean {
    const key = normalizeName(rawName);
    if (key === '') return false;
    return this.candidates.some((candidate) => candidate.key === key);
  }

  suggest(rawName: string): string | undefined {
    const key = normalizeName(rawName);
    if (key === '') return undefined;
    const input = Array.from(key);
    const inputFirst = input[0] ?? '';
    const inputLength = input.length;
    if (inputLength < 4) return undefined; // Too short for safe typo suggestions.

    let best: CatalogCandidate | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const candidate of this.candidates) {
      if (candidate.key === key) return undefined; // Already canonical.
      if ((candidate.codepoints[0] ?? '') !== inputFirst) continue;
      // "Chargers" vs "Charger" (or "Shoe" vs "Shoes") is not a typo worth flagging.
      if (isPluralPair(key, candidate.key)) continue;

      const longest = Math.max(inputLength, candidate.codepoints.length);
      if (longest < 4) continue; // Too short for safe typo suggestions.
      // When the first two letters agree, allow one extra edit so short words
      // like "Sope" still find "Soap"; otherwise keep the tighter budget.
      const sharedStart =
        inputLength >= 2 &&
        candidate.codepoints.length >= 2 &&
        input[0] === candidate.codepoints[0] &&
        input[1] === candidate.codepoints[1];
      const maxDistance = Math.max(sharedStart ? 2 : 1, Math.floor(longest * 0.34));
      // Cheap lower-bound check before running the full distance table.
      if (Math.abs(inputLength - candidate.codepoints.length) > maxDistance) continue;

      const distance = optimalStringAlignmentDistance(input, candidate.codepoints);
      if (distance > maxDistance) continue;

      if (best === null || distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
        continue;
      }
      if (distance === bestDistance) {
        if (candidate.usageCount > best.usageCount) {
          best = candidate;
        } else if (candidate.usageCount === best.usageCount && candidate.name.length < best.name.length) {
          best = candidate;
        }
      }
    }

    return best?.name;
  }
}

/** Suggest the closest catalog name for a typed item; exact matches return undefined. */
export function suggestCatalogName(
  name: string,
  catalog: ReadonlyArray<string | CatalogSuggestionSource> | undefined,
): string | undefined {
  const index = buildCatalogIndex(catalog);
  if (!index) return undefined;
  return index.suggest(name);
}

/* -------------------------------------------------------------------------- */
/* Header detection and main parser                                           */
/* -------------------------------------------------------------------------- */

function validatePersonName(raw: string): string | null {
  let name = raw.normalize('NFC').replace(EDGE_TRIM_RE, '');
  name = cleanName(name);
  if (name === '' || name.length > MAX_PERSON_NAME_LENGTH) return null;
  if (!/\p{L}/u.test(name)) return null;
  if (!/^[\p{L}\p{M} .'’\-&()]+$/u.test(name)) return null;
  const words = name.split(' ').filter(Boolean);
  if (words.length === 0 || words.length > MAX_PERSON_NAME_WORDS) return null;
  // Reject sentence-like candidates made only of lowercase words unless short (e.g. "rahul").
  return name;
}

function validateWhatsAppSender(raw: string): string | null {
  const name = cleanName(raw.normalize('NFC').replace(EDGE_TRIM_RE, ''));
  if (name === '' || name.length > 60) return null;
  if (!/[\p{L}\p{N}]/u.test(name)) return null;
  return name;
}

function textHasParsableItem(
  text: string,
  defaultUnit: Unit,
  catalog: CatalogIndex | null,
): boolean {
  const segments = splitItemSegments(text);
  if (segments.length === 0) return false;
  return segments.some((segment) => parseItemSegment(segment, defaultUnit, catalog).ok);
}

function isTitleCaseStandaloneName(line: string): boolean {
  if (!STANDALONE_NAME_RE.test(line)) return false;
  if (/\d/u.test(line)) return false;
  const words = line.split(/\s+/u).filter(Boolean);
  for (const word of words) {
    const first = Array.from(word)[0];
    if (first === undefined) return false;
    if (/\p{Lu}/u.test(first)) continue;
    // Caseless scripts (Devanagari etc.) are allowed; lowercase Latin is not.
    if (!/\p{Ll}/u.test(first) && /\p{L}/u.test(first)) continue;
    return false;
  }
  return true;
}

function stripLineBullet(line: string): string {
  return line.replace(/^\s*(?:[-*•·–—]\s+|\d+[.)]\s+)/u, '').trim();
}

function finalizePendingHeader(
  pending: PendingHeader | null,
  unassigned: UnassignedEntry[],
): void {
  if (!pending) return;
  if (pending.person.items.length === pending.itemCountAtHeader) {
    unassigned.push({
      text: pending.line,
      sourceLine: pending.line,
      reason: 'person-without-items',
    });
  }
}

interface PersonAccumulator {
  name: string;
  items: ParsedItem[];
}

interface PendingHeader {
  person: PersonAccumulator;
  line: string;
  itemCountAtHeader: number;
}

interface HeaderMatch {
  name: string;
  /** Inline text after the header separator (empty for multi-line sections). */
  remainder: string;
  /** Whole trimmed header line, used when a header has no items. */
  headerLine: string;
}

function detectHeader(
  line: string,
  originalLine: string,
  nextLine: string | null,
  defaultUnit: Unit,
  catalog: CatalogIndex | null,
  knownPeople: ReadonlyMap<string, string>,
  allowStandaloneHeader: boolean,
): HeaderMatch | null {
  const bracket = BRACKET_WHATSAPP_RE.exec(line);
  if (bracket) {
    const sender = validateWhatsAppSender(bracket[2] as string);
    if (sender !== null) {
      return {
        name: sender,
        remainder: (bracket[3] ?? '').trim(),
        headerLine: originalLine,
      };
    }
  }

  const plainWhatsApp = PLAIN_WHATSAPP_RE.exec(line);
  if (plainWhatsApp) {
    const sender = validateWhatsAppSender(plainWhatsApp[1] as string);
    if (sender !== null) {
      return {
        name: sender,
        remainder: (plainWhatsApp[2] ?? '').trim(),
        headerLine: originalLine,
      };
    }
  }

  const keLiye = KE_LIYE_RE.exec(line);
  if (keLiye) {
    const name = validatePersonName(keLiye[1] as string);
    if (name !== null) {
      return {
        name,
        remainder: (keLiye[2] ?? '').trim(),
        headerLine: originalLine,
      };
    }
  }

  const colon = COLON_HEADER_RE.exec(line);
  if (colon) {
    const name = validatePersonName(colon[1] as string);
    if (name !== null) {
      return {
        name,
        remainder: (colon[2] ?? '').trim(),
        headerLine: originalLine,
      };
    }
  }

  const dash = DASH_HEADER_RE.exec(line);
  if (dash) {
    const candidate = dash[1] as string;
    const name = validatePersonName(candidate);
    const inKnownPeople = knownPeople.has(normalizeName(candidate));
    const inCatalog = catalog !== null && catalog.hasExact(candidate);
    const remainder = (dash[2] ?? '').trim();
    // Product lines like "Rice - 2 kg" use the same shape as "Priya - 2 kg
    // rice". Only treat a dash as a person header when the remainder contains
    // an actual item (or the name is already a known person), so a product is
    // never turned into a person/category name and its quantity is kept.
    const remainderHasItems = textHasParsableItem(remainder, defaultUnit, catalog);
    if (name !== null && (!inCatalog || inKnownPeople) && (inKnownPeople || remainderHasItems)) {
      return {
        name,
        remainder,
        headerLine: originalLine,
      };
    }
  }

  if (
    nextLine !== null &&
    isTitleCaseStandaloneName(line) &&
    (allowStandaloneHeader || knownPeople.has(normalizeName(line)))
  ) {
    const known = knownPeople.has(normalizeName(line));
    const inCatalog = catalog !== null && catalog.hasExact(line);
    const nextClean = stripLineBullet(foldDevanagariDigits(nextLine));
    if (
      (!inCatalog || known) &&
      nextClean !== '' &&
      !nextClean.endsWith(':') &&
      !KE_LIYE_RE.test(nextClean) &&
      !BRACKET_WHATSAPP_RE.test(nextClean) &&
      !PLAIN_WHATSAPP_RE.test(nextClean)
    ) {
      const nextItem = parseItemSegment(nextClean, defaultUnit, catalog);
      // Only a known person or a following item with an explicit quantity/unit
      // makes a bare title-case line a header. Otherwise product lists without
      // quantities (Rice / Milk / Oil) would turn products into people.
      if (known || (nextItem.ok && nextItem.confidence === 'high')) {
        const name = validatePersonName(line);
        if (name !== null) {
          return { name, remainder: '', headerLine: originalLine };
        }
      }
    }
  }

  return null;
}

/**
 * Parse pasted/OCR text into people, items, and unassigned lines.
 *
 * Supports name-header lists, inline "Name - items", "Name:" lines, Hinglish
 * "Name ke liye ...", WhatsApp exports, unnamed lists (default "Me"), and
 * mixtures of them. Pure and deterministic; never throws on arbitrary text.
 */
export function parsePastedList(
  text: string,
  options: ParsePastedListOptions = {},
): ParsedPasteList {
  const safeText = typeof text === 'string' ? text.normalize('NFC') : '';
  if (safeText.trim() === '') return { people: [], unassigned: [] };

  const defaultPersonName = cleanName(options.defaultPersonName ?? DEFAULT_PERSON_NAME) || DEFAULT_PERSON_NAME;
  const defaultUnit: Unit =
    options.defaultUnit && isUnit(options.defaultUnit) ? options.defaultUnit : FALLBACK_UNIT;
  const catalog = buildCatalogIndex([
    ...(options.catalog ?? []),
    ...COMMON_ITEM_NAMES,
  ]);

  const knownPeople = new Map<string, string>();
  for (const person of options.knownPeople ?? []) {
    if (typeof person !== 'string') continue;
    const cleaned = cleanName(person);
    const key = normalizeName(cleaned);
    if (cleaned !== '' && key !== '' && !knownPeople.has(key)) knownPeople.set(key, cleaned);
  }

  const peopleByKey = new Map<string, PersonAccumulator>();
  const people: PersonAccumulator[] = [];
  const unassigned: UnassignedEntry[] = [];

  const getPerson = (rawName: string): PersonAccumulator => {
    const cleaned = cleanName(rawName);
    const key = normalizeName(cleaned);
    const existing = peopleByKey.get(key);
    if (existing) return existing;
    const canonical = knownPeople.get(key) ?? cleaned;
    const person: PersonAccumulator = { name: canonical, items: [] };
    peopleByKey.set(key, person);
    people.push(person);
    return person;
  };

  const physicalLines = safeText
    .replace(/^\uFEFF/u, '')
    .replace(/[\u200B-\u200D\u2060]/gu, '')
    .replace(/\r\n?/gu, '\n')
    .split('\n');

  // Non-empty physical lines with their original trimmed text and parsed copy.
  interface InputLine {
    original: string;
    parsed: string;
  }
  const lines: InputLine[] = [];
  for (const rawLine of physicalLines) {
    const original = rawLine.trim();
    if (original === '') continue;
    const folded = stripLineBullet(foldDevanagariDigits(original));
    if (folded === '') continue;
    lines.push({ original, parsed: folded });
  }

  // Standalone title-case lines are only treated as person headers when the
  // paste starts with a standalone name followed by an explicit-quantity item
  // (or the line is a known person). Otherwise a list of bare products
  // ("Rice / Milk / Oil") would turn product names into people.
  const firstParsedLine = lines[0]?.parsed ?? '';
  const secondParsedLine = lines[1]?.parsed ?? null;
  const firstIsKnownPerson =
    firstParsedLine !== '' && knownPeople.has(normalizeName(firstParsedLine));
  const secondParsesExplicitItem =
    secondParsedLine !== null &&
    (() => {
      const parsed = parseItemSegment(secondParsedLine, defaultUnit, catalog);
      return parsed.ok && parsed.confidence === 'high';
    })();
  const allowStandaloneHeader =
    firstParsedLine !== '' &&
    isTitleCaseStandaloneName(firstParsedLine) &&
    (firstIsKnownPerson || secondParsesExplicitItem);

  let currentPerson: PersonAccumulator | null = null;
  let pendingHeader: PendingHeader | null = null;

  const assignItems = (
    person: PersonAccumulator,
    itemText: string,
    sourceLine: string,
  ): number => {
    let added = 0;
    for (const segment of splitItemSegments(itemText)) {
      const parsed = parseItemSegment(segment, defaultUnit, catalog);
      if (!parsed.ok) {
        unassigned.push({ text: segment, sourceLine, reason: parsed.reason });
        continue;
      }
      const item: ParsedItem = {
        name: parsed.name,
        qty: parsed.qtyMilli / QTY_SCALE,
        qtyMilli: parsed.qtyMilli,
        unit: parsed.unit,
        confidence: parsed.confidence,
        sourceLine,
        ...(parsed.suggestion === undefined ? {} : { suggestion: parsed.suggestion }),
      };
      person.items.push(item);
      added += 1;
    }
    return added;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const entry = lines[index] as InputLine;
    const { original, parsed: parsedLine } = entry;

    // WhatsApp placeholders/system notices are never items, even inside a sender section.
    if (PLACEHOLDER_LINE_RE.test(parsedLine)) {
      unassigned.push({ text: original, sourceLine: original, reason: 'unrecognized' });
      continue;
    }

    const nextLine = index + 1 < lines.length ? (lines[index + 1] as InputLine).parsed : null;

    const header = detectHeader(
      parsedLine,
      original,
      nextLine,
      defaultUnit,
      catalog,
      knownPeople,
      allowStandaloneHeader,
    );

    if (header) {
      finalizePendingHeader(pendingHeader, unassigned);
      pendingHeader = null;

      const person = getPerson(header.name);
      currentPerson = person;

      if (header.remainder !== '') {
        // A person header with inline items (or inline garbage already listed as unassigned).
        assignItems(person, header.remainder, original);
      } else {
        pendingHeader = {
          person,
          line: header.headerLine,
          itemCountAtHeader: person.items.length,
        };
      }
      continue;
    }

    if (currentPerson === null) {
      currentPerson = getPerson(defaultPersonName);
    }
    assignItems(currentPerson, parsedLine, original);
  }

  finalizePendingHeader(pendingHeader, unassigned);

  return {
    people: people
      .filter((person) => person.items.length > 0)
      .map((person) => ({ name: person.name, items: person.items })),
    unassigned,
  };
}
