import type { RoundOffMode } from '../db/models';

/**
 * Pure splitting and round-off utilities.
 *
 * All amounts are integer paise and all weights are non-negative integers
 * (for quantities: qty_milli). Shares are allocated with the largest-remainder
 * method, so the returned shares ALWAYS sum exactly to the input amount — no
 * paisa is lost or invented, ever.
 */

/** One person's position in a sharing purchase. */
export interface SplitParticipant {
  personId: string;
  /** Quantity in thousandths (qty × 1000). */
  qtyMilli: number;
}

/** A priced shopping line plus who is sharing it. */
export interface SplitPurchase {
  id?: string;
  name: string;
  /** Price of the whole line (already priced), in paise. */
  pricePaise: number;
  unit?: string;
  participants: readonly SplitParticipant[];
}

export interface SplitPersonInput {
  id: string;
  name: string;
}

export interface SplitLine {
  purchaseId: string | null;
  name: string;
  unit?: string;
  qtyMilli: number;
  amountPaise: number;
}

export interface PersonSplit {
  personId: string;
  personName: string;
  lines: SplitLine[];
  subtotalPaise: number;
  extraChargesSharePaise: number;
  /** subtotal + extraChargesShare */
  totalBeforeRoundOffPaise: number;
  /** rounded total - totalBeforeRoundOff (signed) */
  roundOffPaise: number;
  totalPaise: number;
}

export interface TripSplitResult {
  people: PersonSplit[];
  totalSubtotalPaise: number;
  extraChargesPaise: number;
  totalBeforeRoundOffPaise: number;
  totalRoundOffPaise: number;
  grandTotalPaise: number;
}

export interface ComputeTripSplitInput {
  people: readonly SplitPersonInput[];
  purchases: readonly SplitPurchase[];
  /** Signed total: charges positive, discounts negative. */
  extraChargesPaise?: number;
  roundOffMode?: RoundOffMode;
}

/** Largest-remainder allocation by integer weights. */
function allocateByWeights(amount: bigint, weights: readonly bigint[]): bigint[] {
  const count = weights.length;
  if (count === 0) return [];

  const isNegative = amount < 0n;
  const absAmount = isNegative ? -amount : amount;

  let totalWeight = 0n;
  for (const weight of weights) {
    if (weight > 0n) totalWeight += weight;
  }

  // All-zero weights: fall back to an equal split (one unit of weight each).
  const effectiveWeights =
    totalWeight === 0n ? weights.map(() => 1n) : weights.map((weight) => (weight > 0n ? weight : 0n));
  if (totalWeight === 0n) totalWeight = BigInt(count);

  const shares: bigint[] = [];
  const remainders: Array<{ index: number; remainder: bigint }> = [];
  let allocated = 0n;

  for (let index = 0; index < count; index += 1) {
    const weight = effectiveWeights[index] ?? 0n;
    const product = absAmount * weight;
    const base = product / totalWeight;
    const remainder = product % totalWeight;
    shares.push(base);
    remainders.push({ index, remainder });
    allocated += base;
  }

  let leftover = absAmount - allocated;
  // Stable tie-break by original index keeps results deterministic.
  remainders.sort((a, b) => {
    if (a.remainder === b.remainder) return a.index - b.index;
    return a.remainder > b.remainder ? -1 : 1;
  });

  for (const entry of remainders) {
    if (leftover <= 0n) break;
    shares[entry.index] = (shares[entry.index] ?? 0n) + 1n;
    leftover -= 1n;
  }

  return shares.map((share) => (isNegative ? -share : share));
}

function normalizeWeights(weights: readonly number[]): bigint[] {
  return weights.map((weight) => {
    if (!Number.isFinite(weight) || weight <= 0) return 0n;
    return BigInt(Math.trunc(weight));
  });
}

function normalizeAmount(amountPaise: number): bigint {
  if (!Number.isFinite(amountPaise)) return 0n;
  return BigInt(Math.round(amountPaise));
}

/**
 * Split an integer amount across weighted entries using largest remainder.
 * - shares always sum exactly to amountPaise
 * - zero-weight entries receive 0 when any other weight is positive
 * - if all weights are zero (or negative), splits equally
 * - handles negative amounts (discounts) symmetrically
 */
export function splitByWeights(amountPaise: number, weights: readonly number[]): number[] {
  if (weights.length === 0) return [];
  const shares = allocateByWeights(normalizeAmount(amountPaise), normalizeWeights(weights));
  return shares.map((share) => Number(share));
}

/** Split a line total by each participant's quantity (qty_milli). */
export function splitByQuantity(amountPaise: number, quantitiesMilli: readonly number[]): number[] {
  return splitByWeights(amountPaise, quantitiesMilli);
}

/** Split signed extra charges in proportion to each person's item subtotal. */
export function distributeBySubtotal(
  extraChargesPaise: number,
  subtotalsPaise: readonly number[],
): number[] {
  return splitByWeights(extraChargesPaise, subtotalsPaise);
}

/** Round-off step in paise for a trip setting: none, ₹1, or ₹5. */
export function getRoundStepPaise(mode: RoundOffMode): number {
  if (mode === '1') return 100;
  if (mode === '5') return 500;
  return 0;
}

export interface RoundOffResult {
  roundedPaise: number;
  differencePaise: number;
}

/**
 * Round a single total to the nearest step (₹1 or ₹5), halves away from zero.
 * `differencePaise` is what was added (positive) or removed (negative).
 */
export function roundOffPaise(amountPaise: number, mode: RoundOffMode): RoundOffResult {
  const safe = Number.isFinite(amountPaise) ? Math.round(amountPaise) : 0;
  const step = getRoundStepPaise(mode);
  if (step <= 0) return { roundedPaise: safe, differencePaise: 0 };

  const value = BigInt(safe);
  const stepBig = BigInt(step);
  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const quotient = abs / stepBig;
  const remainder = abs % stepBig;
  const roundedAbs = remainder * 2n >= stepBig ? (quotient + 1n) * stepBig : quotient * stepBig;
  const rounded = isNegative ? -roundedAbs : roundedAbs;
  const roundedPaise = Number(rounded);
  return { roundedPaise, differencePaise: roundedPaise - safe };
}

/** Convenience wrapper returning only the rounded amount. */
export function applyRoundOff(amountPaise: number, mode: RoundOffMode): number {
  return roundOffPaise(amountPaise, mode).roundedPaise;
}

/**
 * Full trip split:
 * 1. Every purchase's price is split across its participants by quantity.
 * 2. Each person's subtotal is the sum of their line shares.
 * 3. Extra charges (signed) are shared by subtotal; if nobody has a positive
 *    subtotal they are split equally.
 * 4. Each person's (subtotal + extras share) is rounded individually and the
 *    grand total is the sum of the rounded person totals — so the slip always
 *    balances to the paisa.
 */
export function computeTripSplit({
  people,
  purchases,
  extraChargesPaise = 0,
  roundOffMode = 'none',
}: ComputeTripSplitInput): TripSplitResult {
  const orderedPeople: SplitPersonInput[] = people.map((person) => ({ ...person }));
  const personIndex = new Map<string, number>();
  orderedPeople.forEach((person, index) => {
    if (!personIndex.has(person.id)) personIndex.set(person.id, index);
  });

  const linesByPerson: SplitLine[][] = orderedPeople.map(() => []);
  const ensurePerson = (personId: string): number => {
    const existing = personIndex.get(personId);
    if (existing !== undefined) return existing;
    orderedPeople.push({ id: personId, name: personId });
    linesByPerson.push([]);
    personIndex.set(personId, orderedPeople.length - 1);
    return orderedPeople.length - 1;
  };

  for (const purchase of purchases) {
    // Aggregate duplicate participant entries for the same person.
    const qtyByPerson = new Map<string, number>();
    for (const participant of purchase.participants) {
      if (!Number.isFinite(participant.qtyMilli)) continue;
      const qtyMilli = Math.trunc(participant.qtyMilli);
      if (qtyMilli <= 0) continue;
      qtyByPerson.set(participant.personId, (qtyByPerson.get(participant.personId) ?? 0) + qtyMilli);
    }
    if (qtyByPerson.size === 0) continue;

    const entries = Array.from(qtyByPerson.entries());
    const pricePaise =
      Number.isFinite(purchase.pricePaise) && purchase.pricePaise > 0
        ? Math.round(purchase.pricePaise)
        : 0;
    const shares = splitByQuantity(
      pricePaise,
      entries.map(([, qty]) => qty),
    );

    entries.forEach(([personId, qtyMilli], index) => {
      const personPos = ensurePerson(personId);
      linesByPerson[personPos]?.push({
        purchaseId: purchase.id ?? null,
        name: purchase.name,
        unit: purchase.unit,
        qtyMilli,
        amountPaise: shares[index] ?? 0,
      });
    });
  }

  const subtotals = linesByPerson.map((lines) =>
    lines.reduce((sum, line) => sum + line.amountPaise, 0),
  );

  const extrasShares = distributeBySubtotal(extraChargesPaise, subtotals);
  const normalizedExtras = Number.isFinite(extraChargesPaise) ? Math.round(extraChargesPaise) : 0;

  const resultPeople: PersonSplit[] = orderedPeople.map((person, index) => {
    const lines = linesByPerson[index] ?? [];
    const subtotalPaise = subtotals[index] ?? 0;
    const extraShare = extrasShares[index] ?? 0;
    const beforeRound = subtotalPaise + extraShare;
    const { roundedPaise, differencePaise } = roundOffPaise(beforeRound, roundOffMode);
    return {
      personId: person.id,
      personName: person.name,
      lines,
      subtotalPaise,
      extraChargesSharePaise: extraShare,
      totalBeforeRoundOffPaise: beforeRound,
      roundOffPaise: differencePaise,
      totalPaise: roundedPaise,
    };
  });

  const totalSubtotalPaise = resultPeople.reduce((sum, person) => sum + person.subtotalPaise, 0);
  const totalBeforeRoundOffPaise = resultPeople.reduce(
    (sum, person) => sum + person.totalBeforeRoundOffPaise,
    0,
  );
  const totalRoundOffPaise = resultPeople.reduce((sum, person) => sum + person.roundOffPaise, 0);
  const grandTotalPaise = resultPeople.reduce((sum, person) => sum + person.totalPaise, 0);

  return {
    people: resultPeople,
    totalSubtotalPaise,
    extraChargesPaise: normalizedExtras,
    totalBeforeRoundOffPaise,
    totalRoundOffPaise,
    grandTotalPaise,
  };
}
