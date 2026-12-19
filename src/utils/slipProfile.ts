import type { TranslationKey } from '../i18n/en';
import type { PaymentMode, SlipHideFlags } from '../db/models';
import { isPaymentMode } from '../db/models';

/**
 * Reusable slip profile (stored in the settings key-value store) and pure helpers for slip
 * headers. Per-slip overrides live in SQLite (`slips`), seeded from this
 * profile the first time a slip is opened.
 */

export const DEFAULT_SLIP_HIDE_FLAGS: SlipHideFlags = {
  time: false,
  shopAddress: false,
  shopPhone: false,
  buyer: false,
  logo: false,
  upiQr: false,
  note: false,
  paymentMode: false,
};

export interface SlipProfile {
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
  upiId: string;
  slipPrefix: string;
  hideFlags: SlipHideFlags;
}

export const DEFAULT_SLIP_PROFILE: SlipProfile = {
  shopName: '',
  shopAddress: '',
  shopPhone: '',
  buyerName: '',
  buyerPhone: '',
  paymentMode: 'cash',
  gstin: '',
  gstinVisible: false,
  note: '',
  logoUri: null,
  upiId: '',
  slipPrefix: 'SL',
  hideFlags: { ...DEFAULT_SLIP_HIDE_FLAGS },
};

export const PAYMENT_MODE_KEYS: Record<PaymentMode, TranslationKey> = {
  cash: 'slip.paymentCash',
  upi: 'slip.paymentUpi',
  card: 'slip.paymentCard',
  credit: 'slip.paymentCredit',
  other: 'slip.paymentOther',
};

function cappedString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

/** Read known hide-flag keys from untrusted JSON, falling back to visible. */
export function normalizeHideFlags(value: unknown): SlipHideFlags {
  const source =
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const result = { ...DEFAULT_SLIP_HIDE_FLAGS };
  for (const key of Object.keys(DEFAULT_SLIP_HIDE_FLAGS) as Array<keyof SlipHideFlags>) {
    result[key] = source[key] === true;
  }
  return result;
}

/** Slip prefixes are short, uppercase ASCII tokens safe inside a slip number. */
export function normalizeSlipPrefix(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return DEFAULT_SLIP_PROFILE.slipPrefix;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
  return cleaned.length > 0 ? cleaned : DEFAULT_SLIP_PROFILE.slipPrefix;
}

/** Auto-generated slip number, e.g. prefix "SL" and number 7 -> "SL-0007". */
export function formatSlipNo(prefix: string, nextNumber: number): string {
  const safeNumber = Number.isSafeInteger(nextNumber) && nextNumber > 0 ? nextNumber : 1;
  return `${normalizeSlipPrefix(prefix)}-${String(safeNumber).padStart(4, '0')}`;
}

/** Validate + normalise untrusted profile data (settings JSON or a draft object). */
export function normalizeSlipProfile(value: unknown): SlipProfile {
  const source =
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const paymentMode =
    typeof source.paymentMode === 'string' && isPaymentMode(source.paymentMode)
      ? source.paymentMode
      : DEFAULT_SLIP_PROFILE.paymentMode;
  const logoUri =
    typeof source.logoUri === 'string' && source.logoUri.trim().length > 0
      ? source.logoUri.trim()
      : null;
  return {
    shopName: cappedString(source.shopName, 120),
    shopAddress: cappedString(source.shopAddress, 240),
    shopPhone: cappedString(source.shopPhone, 40),
    buyerName: cappedString(source.buyerName, 120),
    buyerPhone: cappedString(source.buyerPhone, 40),
    paymentMode,
    gstin: cappedString(source.gstin, 20).toUpperCase(),
    gstinVisible: source.gstinVisible === true,
    note: cappedString(source.note, 300),
    logoUri,
    upiId: cappedString(source.upiId, 120),
    slipPrefix: normalizeSlipPrefix(
      typeof source.slipPrefix === 'string' ? source.slipPrefix : DEFAULT_SLIP_PROFILE.slipPrefix,
    ),
    hideFlags: normalizeHideFlags(source.hideFlags),
  };
}

export function parseSlipProfile(raw: string | null | undefined): SlipProfile {
  if (!raw) return { ...DEFAULT_SLIP_PROFILE, hideFlags: { ...DEFAULT_SLIP_HIDE_FLAGS } };
  try {
    return normalizeSlipProfile(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SLIP_PROFILE, hideFlags: { ...DEFAULT_SLIP_HIDE_FLAGS } };
  }
}

export function serializeSlipProfile(profile: SlipProfile): string {
  return JSON.stringify(normalizeSlipProfile(profile));
}
