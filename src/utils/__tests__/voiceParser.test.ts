import { parsePastedList } from '../pasteParser';
import { normalizeSpokenList } from '../voiceParser';

describe('normalizeSpokenList', () => {
  it('turns spoken separators into commas and new lines', () => {
    expect(normalizeSpokenList('sugar 2 kg comma milk 1 litre comma bread')).toBe(
      'sugar 2 kg, milk 1 litre, bread',
    );
    expect(normalizeSpokenList('Rahul new line 2 kg rice next item 1 litre oil')).toBe(
      'Rahul\n2 kg rice\n1 litre oil',
    );
    expect(normalizeSpokenList('2 kg atta full stop 1 L oil period salt')).toBe(
      '2 kg atta, 1 L oil, salt',
    );
  });

  it('splits literal sentence punctuation but keeps decimals intact', () => {
    expect(normalizeSpokenList('2 kg atta. 1 litre oil.')).toBe('2 kg atta, 1 litre oil');
    expect(normalizeSpokenList('2.5 kg atta! 1.5 L oil?')).toBe('2.5 kg atta, 1.5 L oil');
  });

  it('normalises spacing around separators and collapses runs', () => {
    expect(normalizeSpokenList('  sugar 2 kg ,, milk 1 litre new item  new item  bread  ')).toBe(
      'sugar 2 kg, milk 1 litre\nbread',
    );
    expect(normalizeSpokenList('a Next Item next item b')).toBe('a\nb');
  });

  it('leaves words that merely contain a separator alone', () => {
    expect(normalizeSpokenList('commafruit next itemized')).toBe('commafruit next itemized');
  });

  it('returns an empty string for blank or non-string input', () => {
    expect(normalizeSpokenList('   ')).toBe('');
    expect(normalizeSpokenList(undefined as unknown as string)).toBe('');
  });

  it('feeds the existing paste parser directly', () => {
    const text = normalizeSpokenList('sugar 2 kg comma milk 1 litre next item bread');
    const parsed = parsePastedList(text);

    expect(parsed.unassigned).toEqual([]);
    expect(parsed.people.map((person) => person.name)).toEqual(['Me']);
    expect(
      parsed.people[0]?.items.map((item) => [item.name, item.qtyMilli, item.unit]),
    ).toEqual([
      ['sugar', 2000, 'kg'],
      ['milk', 1000, 'L'],
      ['bread', 1000, 'piece'],
    ]);
  });
});
