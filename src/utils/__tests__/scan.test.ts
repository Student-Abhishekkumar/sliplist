import {
  joinScanPageTexts,
  MAX_SCAN_PAGES,
  normalizeScanPageText,
  parseScannedPages,
  remainingScanPageSlots,
} from '../scan';

describe('scan helpers', () => {
  it('normalizes page line endings and trims outer whitespace', () => {
    expect(normalizeScanPageText('  Rahul:\r\n2 kg rice\r\n\r\n')).toBe('Rahul:\n2 kg rice');
    expect(normalizeScanPageText('one\rtwo')).toBe('one\ntwo');
    expect(normalizeScanPageText('   \n  ')).toBe('');
  });

  it('joins non-empty pages in order with a newline between pages', () => {
    expect(joinScanPageTexts(['  Rahul:  ', '', '   ', '2 kg rice\r\n'])).toBe(
      'Rahul:\n2 kg rice',
    );
    expect(joinScanPageTexts([])).toBe('');
    expect(joinScanPageTexts(['   ', '\n'])).toBe('');
  });

  it('parses OCR text combined from multiple pages', () => {
    const parsed = parseScannedPages([
      'Rahul:\r\n2 kg rice\r\n1 litre oil',
      '   ',
      'Priya:\r\ndozen eggs',
    ]);

    expect(parsed.unassigned).toEqual([]);
    expect(parsed.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(parsed.people[0]?.items).toMatchObject([
      { name: 'rice', qtyMilli: 2000, unit: 'kg', confidence: 'high' },
      { name: 'oil', qtyMilli: 1000, unit: 'L', confidence: 'high' },
    ]);
    expect(parsed.people[1]?.items).toMatchObject([
      { name: 'eggs', qtyMilli: 1000, unit: 'dozen', confidence: 'high' },
    ]);
  });

  it('keeps a person header at the end of one page separate from the next page', () => {
    const parsed = parseScannedPages(['Rahul:', '2 kg rice']);
    expect(parsed.people).toHaveLength(1);
    expect(parsed.people[0]?.name).toBe('Rahul');
    expect(parsed.people[0]?.items[0]).toMatchObject({ name: 'rice', qtyMilli: 2000 });
  });

  it('passes parser options through and handles empty page text', () => {
    const parsed = parseScannedPages(['2 kg rice'], { defaultPersonName: 'Me' });
    expect(parsed.people[0]?.name).toBe('Me');
    expect(parseScannedPages([])).toEqual({ people: [], unassigned: [] });
    expect(parseScannedPages(['  ', '\n'])).toEqual({ people: [], unassigned: [] });
  });

  it('caps scan sessions at ten pages and reports remaining slots', () => {
    expect(MAX_SCAN_PAGES).toBe(10);
    expect(remainingScanPageSlots(0)).toBe(10);
    expect(remainingScanPageSlots(7)).toBe(3);
    expect(remainingScanPageSlots(10)).toBe(0);
    expect(remainingScanPageSlots(14)).toBe(0);
  });
});
