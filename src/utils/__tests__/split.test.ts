import {
  applyRoundOff,
  computeTripSplit,
  distributeBySubtotal,
  getRoundStepPaise,
  roundOffPaise,
  splitByQuantity,
  splitByWeights,
} from '../split';

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

describe('splitByWeights', () => {
  it('splits evenly when weights are equal', () => {
    expect(splitByWeights(900, [1, 1, 1])).toEqual([300, 300, 300]);
  });

  it('distributes remainders so shares sum exactly to the amount', () => {
    const shares = splitByWeights(100, [1, 1, 1]);
    expect(shares).toEqual([34, 33, 33]);
    expect(sum(shares)).toBe(100);
  });

  it('splits by uneven weights with largest remainder', () => {
    expect(splitByWeights(1000, [2, 1, 1])).toEqual([500, 250, 250]);
    const shares = splitByWeights(100, [2, 1, 1]);
    expect(shares).toEqual([50, 25, 25]);
    const tricky = splitByWeights(100, [1, 1, 1, 1, 1, 1]);
    expect(sum(tricky)).toBe(100);
    expect(tricky).toEqual([17, 17, 17, 17, 16, 16]);
  });

  it('returns an empty array for no entries', () => {
    expect(splitByWeights(100, [])).toEqual([]);
    expect(splitByWeights(0, [])).toEqual([]);
  });

  it('returns zeros for a zero amount', () => {
    expect(splitByWeights(0, [5, 3, 2])).toEqual([0, 0, 0]);
  });

  it('gives zero-weight entries nothing when other weights are positive', () => {
    expect(splitByWeights(1000, [1, 0, 1])).toEqual([500, 0, 500]);
    expect(splitByWeights(101, [1, 0, 1])).toEqual([51, 0, 50]);
  });

  it('falls back to an equal split when every weight is zero', () => {
    expect(splitByWeights(100, [0, 0, 0, 0])).toEqual([25, 25, 25, 25]);
    expect(splitByWeights(10, [0, 0, 0])).toEqual([4, 3, 3]);
  });

  it('is sign-symmetric for negative amounts (discounts)', () => {
    const positive = splitByWeights(100, [1, 1, 1]);
    const negative = splitByWeights(-100, [1, 1, 1]);
    expect(negative).toEqual([-34, -33, -33]);
    expect(sum(negative)).toBe(-100);
    expect(negative.map((value) => -value)).toEqual(positive);
    expect(sum(splitByWeights(-1, [1, 1, 1]))).toBe(-1);
  });

  it('keeps exact totals for large safe-integer amounts', () => {
    const amount = 9_000_000_000_000_000 - 1; // near Number.MAX_SAFE_INTEGER
    const shares = splitByWeights(amount, [1, 1, 1, 1, 1, 1, 1]);
    expect(sum(shares)).toBe(amount);
    expect(shares.every((share) => Number.isSafeInteger(share))).toBe(true);
    expect(new Set(shares).size).toBeLessThanOrEqual(2);
  });

  it('preserves invariants across a range of amounts and weights', () => {
    const weightSets = [
      [1, 1, 1],
      [3, 2, 1],
      [1, 0, 2, 0],
      [7, 11, 13, 17],
    ];
    for (const weights of weightSets) {
      for (const amount of [0, 1, 7, 99, 100, 101, 12345, -1, -99, -12345]) {
        const shares = splitByWeights(amount, weights);
        expect(shares).toHaveLength(weights.length);
        expect(sum(shares)).toBe(amount);
      }
    }
  });
});

describe('splitByQuantity and distributeBySubtotal', () => {
  it('splits a shared line by qty_milli', () => {
    // ₹100 shared: 2 kg + 3 kg -> Rahul ₹40, Priya ₹60.
    expect(splitByQuantity(10000, [2000, 3000])).toEqual([4000, 6000]);
  });

  it('splits a three-way uneven quantity exactly', () => {
    const shares = splitByQuantity(10000, [1000, 1000, 1000]);
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(sum(shares)).toBe(10000);
  });

  it('distributes charges and discounts by subtotal', () => {
    expect(distributeBySubtotal(5000, [10000, 30000])).toEqual([1250, 3750]);
    expect(distributeBySubtotal(-3000, [10000, 30000])).toEqual([-750, -2250]);
  });
});

describe('round-off', () => {
  it('maps modes to steps of 0, ₹1, and ₹5', () => {
    expect(getRoundStepPaise('none')).toBe(0);
    expect(getRoundStepPaise('1')).toBe(100);
    expect(getRoundStepPaise('5')).toBe(500);
  });

  it('does nothing in none mode', () => {
    expect(roundOffPaise(12345, 'none')).toEqual({ roundedPaise: 12345, differencePaise: 0 });
    expect(applyRoundOff(-12345, 'none')).toBe(-12345);
  });

  it('rounds to the nearest rupee with halves away from zero', () => {
    expect(roundOffPaise(12349, '1')).toEqual({ roundedPaise: 12300, differencePaise: -49 });
    expect(roundOffPaise(12350, '1')).toEqual({ roundedPaise: 12400, differencePaise: 50 });
    expect(roundOffPaise(12300, '1')).toEqual({ roundedPaise: 12300, differencePaise: 0 });
    expect(roundOffPaise(-50, '1')).toEqual({ roundedPaise: -100, differencePaise: -50 });
    expect(roundOffPaise(-49, '1')).toEqual({ roundedPaise: 0, differencePaise: 49 });
  });

  it('rounds to the nearest ₹5 with halves away from zero', () => {
    expect(roundOffPaise(2250, '5')).toEqual({ roundedPaise: 2500, differencePaise: 250 });
    expect(roundOffPaise(2249, '5')).toEqual({ roundedPaise: 2000, differencePaise: -249 });
    expect(roundOffPaise(-2250, '5')).toEqual({ roundedPaise: -2500, differencePaise: -250 });
    expect(roundOffPaise(-2249, '5')).toEqual({ roundedPaise: -2000, differencePaise: 249 });
  });
});

describe('computeTripSplit', () => {
  const people = [
    { id: 'rahul', name: 'Rahul' },
    { id: 'priya', name: 'Priya' },
  ];

  it('splits shared purchases by quantity and private purchases to their owner', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        {
          id: 'sugar',
          name: 'Sugar',
          pricePaise: 10000, // ₹100 shared 2:3
          participants: [
            { personId: 'rahul', qtyMilli: 2000 },
            { personId: 'priya', qtyMilli: 3000 },
          ],
        },
        {
          id: 'rice',
          name: 'Rice',
          pricePaise: 5000,
          participants: [{ personId: 'rahul', qtyMilli: 1000 }],
        },
      ],
      extraChargesPaise: 1500, // ₹15 delivery by subtotal (9000 / 15000)
    });

    const rahul = result.people.find((person) => person.personId === 'rahul');
    const priya = result.people.find((person) => person.personId === 'priya');
    expect(rahul).toMatchObject({
      subtotalPaise: 9000,
      extraChargesSharePaise: 900,
      totalBeforeRoundOffPaise: 9900,
      roundOffPaise: 0,
      totalPaise: 9900,
    });
    expect(priya).toMatchObject({
      subtotalPaise: 6000,
      extraChargesSharePaise: 600,
      totalBeforeRoundOffPaise: 6600,
      roundOffPaise: 0,
      totalPaise: 6600,
    });
    expect(rahul?.lines).toHaveLength(2);
    expect(priya?.lines).toHaveLength(1);
    expect(result.totalSubtotalPaise).toBe(15000);
    expect(result.extraChargesPaise).toBe(1500);
    expect(result.totalBeforeRoundOffPaise).toBe(16500);
    expect(result.grandTotalPaise).toBe(16500);
  });

  it('always sums person totals to the grand total and shares to the extras total', () => {
    const result = computeTripSplit({
      people: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
        { id: 'c', name: 'C' },
      ],
      purchases: [
        {
          id: 'p1',
          name: 'Oil',
          pricePaise: 10001,
          participants: [
            { personId: 'a', qtyMilli: 1000 },
            { personId: 'b', qtyMilli: 1000 },
            { personId: 'c', qtyMilli: 1000 },
          ],
        },
        {
          id: 'p2',
          name: 'Salt',
          pricePaise: 999,
          participants: [
            { personId: 'a', qtyMilli: 500 },
            { personId: 'b', qtyMilli: 1500 },
          ],
        },
      ],
      extraChargesPaise: 777,
      roundOffMode: '1',
    });

    expect(sum(result.people.map((person) => person.subtotalPaise))).toBe(result.totalSubtotalPaise);
    expect(result.totalSubtotalPaise).toBe(11000);
    expect(sum(result.people.map((person) => person.extraChargesSharePaise))).toBe(777);
    expect(sum(result.people.map((person) => person.totalPaise))).toBe(result.grandTotalPaise);
    expect(result.totalBeforeRoundOffPaise).toBe(11777);
    expect(result.totalBeforeRoundOffPaise + result.totalRoundOffPaise).toBe(result.grandTotalPaise);
    expect(result.grandTotalPaise % 100).toBe(0); // each person rounded to ₹1
    for (const person of result.people) {
      expect(person.totalPaise).toBe(person.totalBeforeRoundOffPaise + person.roundOffPaise);
    }
  });

  it('allows negative person totals when a discount exceeds the subtotal', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        {
          id: 'p1',
          name: 'Bread',
          pricePaise: 4000,
          participants: [
            { personId: 'rahul', qtyMilli: 1000 },
            { personId: 'priya', qtyMilli: 1000 },
          ],
        },
      ],
      extraChargesPaise: -10000, // discount larger than the ₹40 subtotal
    });

    const rahul = result.people.find((person) => person.personId === 'rahul');
    const priya = result.people.find((person) => person.personId === 'priya');
    expect(rahul?.extraChargesSharePaise).toBe(-5000);
    expect(rahul?.totalBeforeRoundOffPaise).toBe(-3000);
    expect(rahul?.totalPaise).toBe(-3000);
    expect(priya?.totalPaise).toBe(-3000);
    expect(result.totalSubtotalPaise).toBe(4000);
    expect(result.extraChargesPaise).toBe(-10000);
    expect(result.grandTotalPaise).toBe(-6000);
  });

  it('falls back to an equal extras split when every subtotal is zero', () => {
    const result = computeTripSplit({
      people,
      purchases: [],
      extraChargesPaise: 1000, // ₹10 delivery with no items
    });

    expect(result.people.map((person) => person.extraChargesSharePaise)).toEqual([500, 500]);
    expect(result.people.map((person) => person.totalPaise)).toEqual([500, 500]);
    expect(result.totalSubtotalPaise).toBe(0);
    expect(result.grandTotalPaise).toBe(1000);
  });

  it('ignores purchases with zero participants or zero quantity', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        { id: 'none', name: 'Ghost', pricePaise: 9900, participants: [] },
        {
          id: 'zero',
          name: 'Zero',
          pricePaise: 9900,
          participants: [{ personId: 'rahul', qtyMilli: 0 }],
        },
      ],
    });

    expect(result.people.every((person) => person.lines.length === 0)).toBe(true);
    expect(result.grandTotalPaise).toBe(0);
  });

  it('ignores fractional quantities that truncate to zero', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        {
          id: 'fraction',
          name: 'Fraction',
          pricePaise: 9900,
          participants: [{ personId: 'rahul', qtyMilli: 0.5 }],
        },
      ],
    });

    expect(result.people.every((person) => person.lines.length === 0)).toBe(true);
    expect(result.grandTotalPaise).toBe(0);
  });

  it('aggregates duplicate participant entries for the same person', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        {
          id: 'p',
          name: 'Milk',
          pricePaise: 6000,
          participants: [
            { personId: 'rahul', qtyMilli: 500 },
            { personId: 'rahul', qtyMilli: 500 },
            { personId: 'priya', qtyMilli: 1000 },
          ],
        },
      ],
    });

    const rahul = result.people.find((person) => person.personId === 'rahul');
    expect(rahul?.lines).toHaveLength(1);
    expect(rahul?.lines[0]?.qtyMilli).toBe(1000);
    expect(rahul?.subtotalPaise).toBe(3000);
  });

  it('automatically includes unknown participant ids', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        {
          id: 'p',
          name: 'Tea',
          pricePaise: 1000,
          participants: [
            { personId: 'rahul', qtyMilli: 1000 },
            { personId: 'ghost', qtyMilli: 1000 },
          ],
        },
      ],
    });

    expect(result.people.map((person) => person.personId)).toEqual(['rahul', 'priya', 'ghost']);
    expect(result.people[2]).toMatchObject({ personName: 'ghost', subtotalPaise: 500 });
  });

  it('applies per-person round-off and sums rounded totals', () => {
    const result = computeTripSplit({
      people,
      purchases: [
        {
          id: 'p',
          name: 'Snacks',
          pricePaise: 10000,
          participants: [
            { personId: 'rahul', qtyMilli: 1000 },
            { personId: 'priya', qtyMilli: 1000 },
          ],
        },
      ],
      extraChargesPaise: 500, // ₹5 split 250/250
      roundOffMode: '5',
    });

    // Each person: ₹50 + ₹2.50 = ₹52.50 -> rounds half away to ₹55 (+₹2.50).
    expect(result.people.map((person) => person.totalBeforeRoundOffPaise)).toEqual([5250, 5250]);
    expect(result.people.map((person) => person.roundOffPaise)).toEqual([250, 250]);
    expect(result.people.map((person) => person.totalPaise)).toEqual([5500, 5500]);
    expect(result.totalRoundOffPaise).toBe(500);
    expect(result.grandTotalPaise).toBe(11000);
    expect(result.grandTotalPaise).toBe(result.totalBeforeRoundOffPaise + result.totalRoundOffPaise);
  });

  it('handles an empty trip', () => {
    const result = computeTripSplit({ people: [], purchases: [] });
    expect(result.people).toEqual([]);
    expect(result.grandTotalPaise).toBe(0);
    expect(result.totalBeforeRoundOffPaise).toBe(0);
  });
});
