import type { PaymentMode, RoundOffMode, Slip, SlipHideFlags } from '../db/models';
import { formatDisplayDate, toIsoDate } from './date';
import { formatQtyMilli } from './quantity';
import { DEFAULT_SLIP_HIDE_FLAGS } from './slipProfile';
import type { PersonSplit, TripSplitResult } from './split';

/**
 * Pure slip document model and filename helpers. A slip is a store-style
 * receipt built from the same split result the app shows in Split preview, so
 * every total on a slip is guaranteed to match the per-person split.
 */

export interface SlipLine {
  name: string;
  /** Secondary text shown under the name, e.g. "6 kg · Rahul, Priya". */
  detail?: string;
  amountPaise: number;
  /** Extras/discount lines are shown with an explicit +/- sign. */
  signed?: boolean;
}

export interface SlipPersonTotal {
  name: string;
  totalPaise: number;
}

/** Per-trip editable header fields persisted in the `slips` table. */
export interface SlipHeaderFields {
  tripTitle: string;
  /** ISO timestamp shown on the receipt. */
  dateTime: string;
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  buyerName: string;
  buyerPhone: string;
  paymentMode: PaymentMode;
  gstin: string;
  gstinVisible: boolean;
  note: string;
  logoUri: string | null;
  hideFlags: SlipHideFlags;
}

/** Display-ready header for a specific slip (trip or one person). */
export interface SlipHeaderData extends SlipHeaderFields {
  slipNo: string;
  billedToName: string;
  billedToPhone: string;
  upiId: string;
}

export interface SlipDocument {
  kind: 'trip' | 'person';
  tripTitle: string;
  /** ISO date (YYYY-MM-DD). */
  tripDate: string;
  /** ISO timestamp of when the slip was generated. */
  generatedAt: string;
  /** Present for person slips only. */
  personName?: string;
  /** Receipt header: shop/buyer/slip no./date/time/toggles, all resolved. */
  header: SlipHeaderData;
  items: SlipLine[];
  /** Itemised extra charge / discount lines (trip slips only). */
  extras: SlipLine[];
  itemsSubtotalPaise: number;
  /** Trip slip: total extras; person slip: this person's extras share. */
  extraChargesPaise: number;
  roundOffMode: RoundOffMode;
  roundOffPaise: number;
  totalPaise: number;
  /** Per-person totals listed on trip slips; empty on person slips. */
  personTotals: SlipPersonTotal[];
  unpricedItemCount: number;
}

export interface SlipPurchaseInput {
  name: string;
  unit: string;
  qtyMilli: number;
  pricePaise: number;
  participantNames: readonly string[];
}

export interface SlipExtraInput {
  label: string;
  amountPaise: number;
}

export interface BuildTripSlipInput {
  tripTitle: string;
  tripDate: string;
  purchases: readonly SlipPurchaseInput[];
  extras: readonly SlipExtraInput[];
  split: TripSplitResult;
  roundOffMode: RoundOffMode;
  generatedAt?: string;
  header?: SlipHeaderData;
}

export interface BuildPersonSlipInput {
  tripTitle: string;
  tripDate: string;
  person: PersonSplit;
  roundOffMode: RoundOffMode;
  unpricedItemCount?: number;
  generatedAt?: string;
  header?: SlipHeaderData;
}

export function toSlipHeaderFields(slip: Slip): SlipHeaderFields {
  return {
    tripTitle: slip.tripTitle,
    dateTime: slip.dateTime,
    shopName: slip.shopName,
    shopAddress: slip.shopAddress,
    shopPhone: slip.shopPhone,
    buyerName: slip.buyerName,
    buyerPhone: slip.buyerPhone,
    paymentMode: slip.paymentMode,
    gstin: slip.gstin,
    gstinVisible: slip.gstinVisible,
    note: slip.note,
    logoUri: slip.logoUri,
    hideFlags: { ...slip.hideFlags },
  };
}

/**
 * Resolve the receipt header for the current mode. Person slips automatically
 * bill that person (name + phone); whole-trip slips use the buyer fields.
 */
export function buildSlipHeaderData(
  fields: SlipHeaderFields,
  options: {
    slipNo?: string;
    person?: { name: string; phone: string | null } | null;
    upiId?: string | null;
  } = {},
): SlipHeaderData {
  const person = options.person ?? null;
  return {
    ...fields,
    hideFlags: { ...fields.hideFlags },
    slipNo: options.slipNo ?? '',
    billedToName: person ? person.name : fields.buyerName,
    billedToPhone: person ? (person.phone ?? '') : fields.buyerPhone,
    upiId: (options.upiId ?? '').trim(),
  };
}

function defaultSlipHeader(
  tripTitle: string,
  tripDate: string,
  generatedAt: string,
  personName?: string,
): SlipHeaderData {
  const date = new Date(`${tripDate}T12:00:00`);
  const dateTime = Number.isNaN(date.getTime()) ? generatedAt : date.toISOString();
  return {
    slipNo: '',
    dateTime,
    tripTitle,
    shopName: '',
    shopAddress: '',
    shopPhone: '',
    buyerName: '',
    buyerPhone: '',
    billedToName: personName ?? '',
    billedToPhone: '',
    paymentMode: 'cash',
    gstin: '',
    gstinVisible: false,
    note: '',
    logoUri: null,
    upiId: '',
    hideFlags: { ...DEFAULT_SLIP_HIDE_FLAGS },
  };
}

/** "18 Dec 2026 · 09:05" (local time), or just the date when time is hidden. */
export function formatReceiptDateTime(iso: string, hideTime: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = formatDisplayDate(toIsoDate(date));
  if (hideTime) return day;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${day} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatUpiAmountPaise(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  const whole = Math.floor(safe / 100);
  const fraction = String(safe % 100).padStart(2, '0');
  return `${whole}.${fraction}`;
}

/**
 * Build a standard UPI deep link for the payment QR. The amount is formatted
 * from integer paise without floating point. Returns null without a UPI ID.
 */
export function buildUpiPaymentUri(
  header: Pick<SlipHeaderData, 'upiId' | 'shopName' | 'slipNo' | 'tripTitle'>,
  amountPaise: number,
): string | null {
  const upiId = header.upiId.trim();
  if (!upiId) return null;
  const payeeName = header.shopName.trim() || 'SlipList';
  const params = [
    `pa=${encodeURIComponent(upiId).replace(/%40/g, '@')}`,
    `pn=${encodeURIComponent(payeeName)}`,
  ];
  if (Number.isSafeInteger(amountPaise) && amountPaise > 0) {
    params.push(`am=${formatUpiAmountPaise(amountPaise)}`);
  }
  params.push('cu=INR');
  const note = header.slipNo.trim() || header.tripTitle.trim() || 'SlipList';
  params.push(`tn=${encodeURIComponent(note.slice(0, 50))}`);
  return `upi://pay?${params.join('&')}`;
}

function formatQtyDetail(qtyMilli: number, unit?: string): string {
  return unit ? `${formatQtyMilli(qtyMilli)} ${unit}` : formatQtyMilli(qtyMilli);
}

/** Whole-trip slip: priced purchase lines, itemised extras, totals and per-person totals. */
export function buildTripSlip({
  tripTitle,
  tripDate,
  purchases,
  extras,
  split,
  roundOffMode,
  generatedAt = new Date().toISOString(),
  header,
}: BuildTripSlipInput): SlipDocument {
  let unpricedItemCount = 0;
  const items: SlipLine[] = [];

  for (const purchase of purchases) {
    if (!Number.isFinite(purchase.pricePaise) || purchase.pricePaise <= 0) {
      unpricedItemCount += 1;
      continue;
    }
    const qty = formatQtyDetail(purchase.qtyMilli, purchase.unit);
    const detail =
      purchase.participantNames.length > 0
        ? `${qty} · ${purchase.participantNames.join(', ')}`
        : qty;
    items.push({
      name: purchase.name,
      detail,
      amountPaise: Math.round(purchase.pricePaise),
    });
  }

  return {
    kind: 'trip',
    tripTitle,
    tripDate,
    generatedAt,
    header: header ?? defaultSlipHeader(tripTitle, tripDate, generatedAt),
    items,
    extras: extras.map((extra) => ({
      name: extra.label,
      amountPaise: Math.round(extra.amountPaise),
      signed: true,
    })),
    itemsSubtotalPaise: split.totalSubtotalPaise,
    extraChargesPaise: split.extraChargesPaise,
    roundOffMode,
    roundOffPaise: split.totalRoundOffPaise,
    totalPaise: split.grandTotalPaise,
    personTotals: split.people.map((person) => ({
      name: person.personName,
      totalPaise: person.totalPaise,
    })),
    unpricedItemCount,
  };
}

/** One person's slip: their item lines, extras share, round-off and total. */
export function buildPersonSlip({
  tripTitle,
  tripDate,
  person,
  roundOffMode,
  unpricedItemCount = 0,
  generatedAt = new Date().toISOString(),
  header,
}: BuildPersonSlipInput): SlipDocument {
  const items: SlipLine[] = person.lines
    .filter((line) => line.amountPaise !== 0)
    .map((line) => ({
      name: line.name,
      detail: formatQtyDetail(line.qtyMilli, line.unit),
      amountPaise: line.amountPaise,
    }));

  return {
    kind: 'person',
    tripTitle,
    tripDate,
    generatedAt,
    personName: person.personName,
    header:
      header ??
      defaultSlipHeader(tripTitle, tripDate, generatedAt, person.personName),
    items,
    extras: [],
    itemsSubtotalPaise: person.subtotalPaise,
    extraChargesPaise: person.extraChargesSharePaise,
    roundOffMode,
    roundOffPaise: person.roundOffPaise,
    totalPaise: person.totalPaise,
    personTotals: [],
    unpricedItemCount: Math.max(0, Math.trunc(unpricedItemCount)),
  };
}

/** Round-off row is shown when a round-off mode is active or an adjustment exists. */
export function shouldShowRoundOff(doc: SlipDocument): boolean {
  return doc.roundOffMode !== 'none' || doc.roundOffPaise !== 0;
}

/** Deterministic local timestamp for slips: "2026-12-18 09:05". */
export function formatSlipTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${day} ${time}`;
}

const MAX_FILENAME_TITLE_CHARS = 32;
const MAX_FILENAME_SUBJECT_CHARS = 24;

/** Keep ASCII word chars, Devanagari, '-' and '_'; collapse runs and trim edges. */
function sanitizeFilenamePart(value: string, maxChars: number, fallback: string): string {
  const cleaned = value
    .replace(/[^\w\u0900-\u097F-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  if (!cleaned) return fallback;
  // Slice by code point so surrogate pairs never split, then re-trim separators.
  const sliced = Array.from(cleaned)
    .slice(0, maxChars)
    .join('')
    .replace(/^[_-]+|[_-]+$/g, '');
  return sliced || fallback;
}

/**
 * Filesystem-safe export filename, e.g.
 * "SlipList_trip_Deepavali_2026-12-18.pdf" or
 * "SlipList_Rahul_Sharma_Diwali_2026-12-18.pdf".
 * Each part is capped independently so the subject and date always survive
 * even when the trip title is very long.
 */
export function buildSlipFilename(doc: SlipDocument, extension: 'pdf' | 'png'): string {
  const subjectInput = doc.kind === 'person' ? (doc.personName ?? '') : 'trip';
  const subject = sanitizeFilenamePart(
    subjectInput,
    MAX_FILENAME_SUBJECT_CHARS,
    doc.kind === 'person' ? 'person' : 'trip',
  );
  const title = sanitizeFilenamePart(doc.tripTitle, MAX_FILENAME_TITLE_CHARS, 'slip');
  const date = sanitizeFilenamePart(doc.tripDate, 10, 'date');
  return `SlipList_${subject}_${title}_${date}.${extension}`;
}
