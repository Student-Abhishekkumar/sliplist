import type { Unit } from '../utils/quantity';

export type RoundOffMode = 'none' | '1' | '5';
export type TripStatus = 'open' | 'completed';

export const ROUND_OFF_MODES: readonly RoundOffMode[] = ['none', '1', '5'];
export const TRIP_STATUSES: readonly TripStatus[] = ['open', 'completed'];

export function isRoundOffMode(value: string): value is RoundOffMode {
  return (ROUND_OFF_MODES as readonly string[]).includes(value);
}

export function isTripStatus(value: string): value is TripStatus {
  return (TRIP_STATUSES as readonly string[]).includes(value);
}

export type PaymentMode = 'cash' | 'upi' | 'card' | 'credit' | 'other';
export const PAYMENT_MODES: readonly PaymentMode[] = ['cash', 'upi', 'card', 'credit', 'other'];

export function isPaymentMode(value: string): value is PaymentMode {
  return (PAYMENT_MODES as readonly string[]).includes(value);
}

/** Per-field receipt visibility controls. `true` means the field is hidden. */
export interface SlipHideFlags {
  time: boolean;
  shopAddress: boolean;
  shopPhone: boolean;
  buyer: boolean;
  logo: boolean;
  upiQr: boolean;
  note: boolean;
  paymentMode: boolean;
}

export interface Trip {
  id: string;
  title: string;
  /** Local calendar date in YYYY-MM-DD format. */
  date: string;
  extraChargesPaise: number;
  roundOffMode: RoundOffMode;
  status: TripStatus;
  createdAt: string;
  updatedAt: string;
}

export interface TripExtra {
  id: string;
  tripId: string;
  label: string;
  /** Signed amount: charges positive, discounts negative. */
  amountPaise: number;
  sortOrder: number;
  createdAt: string;
}

export interface Person {
  id: string;
  tripId: string;
  name: string;
  phone: string | null;
  sortOrder: number;
  createdAt: string;
}

/**
 * One purchase line in the merged shopping list. A single-person item is a
 * group with one item row; a shared item is a group with rows from 2+ people.
 * The price lives here so a shared purchase is stored exactly once.
 */
export interface PurchaseGroup {
  id: string;
  tripId: string;
  name: string;
  nameKey: string;
  unit: Unit;
  pricePaise: number;
  bought: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Item {
  id: string;
  personId: string;
  groupId: string;
  name: string;
  /** Quantity in thousandths (qty * 1000) — exact integer arithmetic. */
  qtyMilli: number;
  unit: Unit;
  note: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface Payment {
  id: string;
  personId: string;
  amountPaise: number;
  date: string;
  note: string | null;
  createdAt: string;
}

export interface ItemCatalogEntry {
  id: string;
  name: string;
  lastPricePaise: number;
  usageCount: number;
}

/** One editable receipt header per trip, persisted in `slips`. */
export interface Slip {
  id: string;
  tripId: string;
  slipNo: string;
  /** ISO timestamp shown on the receipt (can be edited per trip). */
  dateTime: string;
  tripTitle: string;
  shopName: string;
  shopAddress: string;
  shopPhone: string;
  buyerName: string;
  buyerPhone: string;
  paymentMode: PaymentMode;
  gstin: string;
  gstinVisible: boolean;
  /** Footer note printed above "Thank you". */
  note: string;
  logoUri: string | null;
  hideFlags: SlipHideFlags;
  createdAt: string;
  updatedAt: string;
}

export interface SlipCounter {
  prefix: string;
  nextNumber: number;
}

/** Reserved for Scan-to-List (v2 step 5): learned item-name corrections. */
export interface ItemCatalogAlias {
  id: string;
  alias: string;
  aliasKey: string;
  canonicalName: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}
