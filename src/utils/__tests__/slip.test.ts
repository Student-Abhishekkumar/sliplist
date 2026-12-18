import { formatDisplayDate } from '../date';
import { formatPaise, formatSignedPaise } from '../money';
import {
  buildPersonSlip,
  buildSlipFilename,
  buildTripSlip,
  formatSlipTimestamp,
  shouldShowRoundOff,
  type SlipDocument,
} from '../slip';
import { escapeHtml, renderSlipHtml } from '../slipHtml';
import { computeTripSplit, type PersonSplit, type TripSplitResult } from '../split';

const PEOPLE = [
  { id: 'rahul', name: 'Rahul' },
  { id: 'priya', name: 'Priya' },
];

function makeSplit(roundOffMode: 'none' | '1' | '5' = 'none'): TripSplitResult {
  return computeTripSplit({
    people: PEOPLE,
    purchases: [
      {
        id: 'sugar',
        name: 'Sugar',
        unit: 'kg',
        pricePaise: 10000,
        participants: [
          { personId: 'rahul', qtyMilli: 2000 },
          { personId: 'priya', qtyMilli: 3000 },
        ],
      },
      {
        id: 'rice',
        name: 'Rice',
        unit: 'kg',
        pricePaise: 5000,
        participants: [{ personId: 'rahul', qtyMilli: 1000 }],
      },
    ],
    extraChargesPaise: 1000,
    roundOffMode,
  });
}

function makeTripDoc(overrides: Partial<SlipDocument> = {}): SlipDocument {
  const split = makeSplit();
  return {
    ...buildTripSlip({
      tripTitle: 'Diwali',
      tripDate: '2026-12-18',
      purchases: [
        {
          name: 'Sugar',
          unit: 'kg',
          qtyMilli: 5000,
          pricePaise: 10000,
          participantNames: ['Rahul', 'Priya'],
        },
      ],
      extras: [{ label: 'Delivery', amountPaise: 1000 }],
      split,
      roundOffMode: 'none',
      generatedAt: '2026-12-18T09:05:00.000Z',
    }),
    ...overrides,
  };
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

describe('buildTripSlip', () => {
  it('includes priced purchases with quantities and participants, and itemised extras', () => {
    const split = computeTripSplit({
      people: PEOPLE,
      purchases: [
        {
          id: 'sugar',
          name: 'Sugar',
          unit: 'kg',
          pricePaise: 10000,
          participants: [
            { personId: 'rahul', qtyMilli: 2000 },
            { personId: 'priya', qtyMilli: 3000 },
          ],
        },
        {
          id: 'rice',
          name: 'Rice',
          unit: 'kg',
          pricePaise: 5000,
          participants: [{ personId: 'rahul', qtyMilli: 1000 }],
        },
        {
          id: 'dal',
          name: 'Dal',
          unit: 'kg',
          pricePaise: 0,
          participants: [{ personId: 'priya', qtyMilli: 1000 }],
        },
      ],
      extraChargesPaise: 1000,
      roundOffMode: 'none',
    });

    const doc = buildTripSlip({
      tripTitle: 'Diwali',
      tripDate: '2026-12-18',
      purchases: [
        {
          name: 'Sugar',
          unit: 'kg',
          qtyMilli: 5000,
          pricePaise: 10000,
          participantNames: ['Rahul', 'Priya'],
        },
        {
          name: 'Rice',
          unit: 'kg',
          qtyMilli: 1000,
          pricePaise: 5000,
          participantNames: ['Rahul'],
        },
        {
          name: 'Dal',
          unit: 'kg',
          qtyMilli: 1000,
          pricePaise: 0,
          participantNames: ['Priya'],
        },
      ],
      extras: [
        { label: 'Delivery', amountPaise: 1500 },
        { label: 'Discount', amountPaise: -500 },
      ],
      split,
      roundOffMode: 'none',
      generatedAt: '2026-12-18T09:05:00.000Z',
    });

    expect(doc.kind).toBe('trip');
    expect(doc.tripTitle).toBe('Diwali');
    expect(doc.tripDate).toBe('2026-12-18');
    expect(doc.generatedAt).toBe('2026-12-18T09:05:00.000Z');
    expect(doc.items).toEqual([
      { name: 'Sugar', detail: '5 kg · Rahul, Priya', amountPaise: 10000 },
      { name: 'Rice', detail: '1 kg · Rahul', amountPaise: 5000 },
    ]);
    expect(doc.extras).toEqual([
      { name: 'Delivery', amountPaise: 1500, signed: true },
      { name: 'Discount', amountPaise: -500, signed: true },
    ]);
    expect(doc.unpricedItemCount).toBe(1);
    expect(doc.itemsSubtotalPaise).toBe(split.totalSubtotalPaise);
    expect(doc.extraChargesPaise).toBe(split.extraChargesPaise);
    expect(doc.roundOffPaise).toBe(split.totalRoundOffPaise);
    expect(doc.totalPaise).toBe(split.grandTotalPaise);
    expect(doc.personTotals.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(doc.personTotals.map((person) => person.totalPaise)).toEqual(
      split.people.map((person) => person.totalPaise),
    );
    // Slip totals always match the split: person totals sum to the grand total.
    expect(sum(doc.personTotals.map((person) => person.totalPaise))).toBe(doc.totalPaise);
    expect(doc.totalPaise).toBe(16000);
    expect(shouldShowRoundOff(doc)).toBe(false);
  });

  it('keeps the generation timestamp injectable', () => {
    const doc = makeTripDoc({ generatedAt: '2026-01-02T03:04:05.000Z' });
    expect(doc.generatedAt).toBe('2026-01-02T03:04:05.000Z');
  });
});

describe('buildPersonSlip', () => {
  const person: PersonSplit = {
    personId: 'rahul',
    personName: 'Rahul',
    lines: [
      { purchaseId: 'p1', name: 'Sugar', unit: 'kg', qtyMilli: 2000, amountPaise: 4000 },
      { purchaseId: 'p2', name: 'Unpriced', unit: 'kg', qtyMilli: 1000, amountPaise: 0 },
    ],
    subtotalPaise: 4000,
    extraChargesSharePaise: 1250,
    totalBeforeRoundOffPaise: 5250,
    roundOffPaise: 250,
    totalPaise: 5500,
  };

  it('builds the person slip from their split lines, extras share and round-off', () => {
    const doc = buildPersonSlip({
      tripTitle: 'Diwali',
      tripDate: '2026-12-18',
      person,
      roundOffMode: '5',
      unpricedItemCount: 2,
      generatedAt: '2026-12-18T09:05:00.000Z',
    });

    expect(doc.kind).toBe('person');
    expect(doc.personName).toBe('Rahul');
    expect(doc.items).toEqual([{ name: 'Sugar', detail: '2 kg', amountPaise: 4000 }]);
    expect(doc.extras).toEqual([]);
    expect(doc.itemsSubtotalPaise).toBe(4000);
    expect(doc.extraChargesPaise).toBe(1250);
    expect(doc.roundOffMode).toBe('5');
    expect(doc.roundOffPaise).toBe(250);
    expect(doc.totalPaise).toBe(5500);
    expect(doc.personTotals).toEqual([]);
    expect(doc.unpricedItemCount).toBe(2);
    expect(shouldShowRoundOff(doc)).toBe(true);
  });

  it('handles negative totals and missing unit strings', () => {
    const negativePerson: PersonSplit = {
      personId: 'priya',
      personName: 'Priya',
      lines: [
        { purchaseId: 'p1', name: 'Tea', qtyMilli: 500, amountPaise: 2000 },
        { purchaseId: 'p2', name: 'Coupon', unit: 'pc', qtyMilli: 1000, amountPaise: -5000 },
      ],
      subtotalPaise: -3000,
      extraChargesSharePaise: 0,
      totalBeforeRoundOffPaise: -3000,
      roundOffPaise: 0,
      totalPaise: -3000,
    };

    const doc = buildPersonSlip({
      tripTitle: 'Diwali',
      tripDate: '2026-12-18',
      person: negativePerson,
      roundOffMode: 'none',
    });

    expect(doc.items).toEqual([
      { name: 'Tea', detail: '0.5', amountPaise: 2000 },
      { name: 'Coupon', detail: '1 pc', amountPaise: -5000 },
    ]);
    expect(doc.totalPaise).toBe(-3000);
  });
});

describe('shouldShowRoundOff', () => {
  it('shows the row for active modes or any adjustment', () => {
    const base = makeTripDoc();
    expect(shouldShowRoundOff({ ...base, roundOffMode: 'none', roundOffPaise: 0 })).toBe(false);
    expect(shouldShowRoundOff({ ...base, roundOffMode: 'none', roundOffPaise: 50 })).toBe(true);
    expect(shouldShowRoundOff({ ...base, roundOffMode: '1', roundOffPaise: 0 })).toBe(true);
    expect(shouldShowRoundOff({ ...base, roundOffMode: '5', roundOffPaise: -250 })).toBe(true);
  });
});

describe('formatSlipTimestamp', () => {
  it('formats local dates deterministically and tolerates bad input', () => {
    const local = new Date(2026, 11, 18, 9, 5, 0, 0);
    expect(formatSlipTimestamp(local.toISOString())).toBe('2026-12-18 09:05');
    expect(formatSlipTimestamp('not-a-date')).toBe('');
  });
});

describe('buildSlipFilename', () => {
  it('produces filesystem-safe names for trip and person slips', () => {
    const tripDoc = makeTripDoc({ tripTitle: 'Deepavali / Diwali: 2026?' });
    expect(buildSlipFilename(tripDoc, 'pdf')).toBe(
      'SlipList_trip_Deepavali_Diwali_2026_2026-12-18.pdf',
    );
    expect(buildSlipFilename({ ...tripDoc, personName: 'Rahul Sharma' }, 'png')).toBe(
      'SlipList_trip_Deepavali_Diwali_2026_2026-12-18.png',
    );

    const personDoc: SlipDocument = {
      ...tripDoc,
      kind: 'person',
      tripTitle: 'Diwali',
      personName: 'Rahul Sharma',
    };
    expect(buildSlipFilename(personDoc, 'pdf')).toBe('SlipList_Rahul_Sharma_Diwali_2026-12-18.pdf');
  });

  it('keeps Devanagari names and caps long titles', () => {
    const doc = makeTripDoc({
      tripTitle: 'दिवाली'.repeat(30),
      kind: 'person',
      personName: 'राहुल',
    });
    const filename = buildSlipFilename(doc, 'png');
    expect(filename.endsWith('.png')).toBe(true);
    expect(filename).toContain('दिवाली');
    expect(filename).toContain('राहुल');
    expect(filename.length).toBeLessThanOrEqual(80 + '.png'.length);
  });
});

describe('renderSlipHtml', () => {
  it('renders a complete trip slip with totals, extras, per-person rows and footer', () => {
    const doc = makeTripDoc();
    const html = renderSlipHtml(doc);

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain(formatDisplayDate('2026-12-18'));
    expect(html).toContain('Whole trip slip');
    expect(html).toContain('Sugar');
    expect(html).toContain('5 kg · Rahul, Priya');
    expect(html).toContain('Delivery');
    expect(html).toContain('+₹10.00');
    expect(html).toContain(formatPaise(15000));
    expect(html).toContain(formatPaise(16000));
    expect(html).toContain('Per person');
    expect(html).toContain('Rahul');
    expect(html).toContain('Priya');
    expect(html).toContain('Generated');
    expect(html).not.toContain('Round-off');
    expect(html).not.toContain('Excludes');
  });

  it('renders round-off and unpriced notes when applicable', () => {
    const split = computeTripSplit({
      people: PEOPLE,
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
      extraChargesPaise: 500,
      roundOffMode: '5',
    });
    const doc = buildTripSlip({
      tripTitle: 'Snack run',
      tripDate: '2026-12-18',
      purchases: [
        {
          name: 'Snacks',
          unit: 'packet',
          qtyMilli: 2000,
          pricePaise: 10000,
          participantNames: ['Rahul', 'Priya'],
        },
        {
          name: 'Unpriced',
          unit: 'packet',
          qtyMilli: 1000,
          pricePaise: 0,
          participantNames: ['Rahul'],
        },
      ],
      extras: [{ label: 'Bag', amountPaise: 500 }],
      split,
      roundOffMode: '5',
      generatedAt: '2026-12-18T09:05:00.000Z',
    });

    const html = renderSlipHtml(doc);
    expect(html).toContain('Round-off');
    // Two people each round up by ₹2.50 from ₹52.50 to ₹55.00 → trip round-off +₹5.00.
    expect(doc.roundOffPaise).toBe(500);
    expect(html).toContain(formatSignedPaise(doc.roundOffPaise));
    expect(html).toContain('+₹5.00');
    expect(html).toContain('Excludes 1 unpriced item.');
    expect(html).toContain(formatPaise(doc.totalPaise));
  });

  it('renders a person slip without the per-person section', () => {
    const person: PersonSplit = {
      personId: 'rahul',
      personName: 'Rahul',
      lines: [{ purchaseId: 'p1', name: 'Sugar', qtyMilli: 1000, amountPaise: 4000 }],
      subtotalPaise: 4000,
      extraChargesSharePaise: -500,
      totalBeforeRoundOffPaise: 3500,
      roundOffPaise: 0,
      totalPaise: 3500,
    };
    const split = makeSplit();
    const trip = buildTripSlip({
      tripTitle: 'Diwali',
      tripDate: '2026-12-18',
      purchases: [
        {
          name: 'Sugar',
          unit: 'kg',
          qtyMilli: 2000,
          pricePaise: 4000,
          participantNames: ['Rahul'],
        },
      ],
      extras: [],
      split,
      roundOffMode: 'none',
      generatedAt: '2026-12-18T09:05:00.000Z',
    });
    const doc = buildPersonSlip({
      tripTitle: trip.tripTitle,
      tripDate: trip.tripDate,
      person,
      roundOffMode: 'none',
      generatedAt: trip.generatedAt,
    });

    const html = renderSlipHtml(doc);
    expect(html).toContain('Slip for Rahul');
    expect(html).toContain('Extras share');
    expect(html).toContain('-₹5.00');
    expect(html).not.toContain('Per person');
    expect(html).not.toContain('Round-off');
    expect(html).not.toContain('Extra charges');
  });

  it('escapes every user-controlled string in the HTML', () => {
    const person: PersonSplit = {
      personId: 'x',
      personName: '<img src=x onerror=alert(1)>',
      lines: [
        { purchaseId: 'p', name: '<script>alert(1)</script>', qtyMilli: 1000, amountPaise: 1234 },
      ],
      subtotalPaise: 1234,
      extraChargesSharePaise: 0,
      totalBeforeRoundOffPaise: 1234,
      roundOffPaise: 0,
      totalPaise: 1234,
    };
    const split = makeSplit();
    const trip = buildTripSlip({
      tripTitle: '<b>Trip & "Co"</b>',
      tripDate: '2026-12-18',
      purchases: [
        {
          name: '<script>alert(1)</script>',
          unit: '</span>',
          qtyMilli: 1000,
          pricePaise: 5000,
          participantNames: ['<i>Rahul</i>'],
        },
      ],
      extras: [{ label: 'Discount > 50% & "more"', amountPaise: -100 }],
      split,
      roundOffMode: 'none',
      generatedAt: '2026-12-18T09:05:00.000Z',
    });

    const tripHtml = renderSlipHtml(trip);
    expect(tripHtml).not.toContain('<script>');
    expect(tripHtml).not.toContain('<b>Trip');
    expect(tripHtml).not.toContain('<i>Rahul</i>');
    expect(tripHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(tripHtml).toContain('&lt;b&gt;Trip &amp; &quot;Co&quot;&lt;/b&gt;');
    expect(tripHtml).toContain('Discount &gt; 50% &amp; &quot;more&quot;');
    expect(tripHtml).toContain('&lt;/span&gt;');

    const personHtml = renderSlipHtml(
      buildPersonSlip({
        tripTitle: '<b>Trip</b>',
        tripDate: '2026-12-18',
        person,
        roundOffMode: 'none',
      }),
    );
    expect(personHtml).not.toContain('<script>');
    expect(personHtml).not.toContain('<img');
    expect(personHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(personHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('escapeHtml covers all five special characters', () => {
    expect(escapeHtml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&#39;');
  });
});
