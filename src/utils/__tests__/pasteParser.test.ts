import {
  normalizeUnitAlias,
  parsePastedList,
  suggestCatalogName,
  type ParsedItem,
  type ParsedPasteList,
} from '../pasteParser';

function item(
  name: string,
  qtyMilli: number,
  unit: string,
  confidence: 'high' | 'low' = 'high',
): Record<string, unknown> {
  return {
    name,
    qty: qtyMilli / 1000,
    qtyMilli,
    unit,
    confidence,
  };
}

function itemsOf(result: ParsedPasteList, personName: string): ParsedItem[] {
  const person = result.people.find((entry) => entry.name === personName);
  if (!person) throw new Error(`Missing person ${personName}`);
  return person.items;
}

describe('parsePastedList — supported formats', () => {
  it('Format 1: name headers with items on following lines', () => {
    const result = parsePastedList(
      ['Rahul:', '2 kg rice', '1 litre oil', 'Priya:', 'dozen eggs'].join('\n'),
    );

    expect(result.unassigned).toEqual([]);
    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(itemsOf(result, 'Rahul')).toEqual([
      { ...item('rice', 2000, 'kg'), sourceLine: '2 kg rice' },
      { ...item('oil', 1000, 'L'), sourceLine: '1 litre oil' },
    ]);
    expect(itemsOf(result, 'Priya')).toEqual([
      { ...item('eggs', 1000, 'dozen'), sourceLine: 'dozen eggs' },
    ]);
  });

  it('Format 2: inline "Name - items" with commas', () => {
    const result = parsePastedList(
      ['Rahul - 2kg rice, 1L oil', 'Priya - 12 eggs, 1 packet bread'].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(itemsOf(result, 'Rahul')).toEqual([
      { ...item('rice', 2000, 'kg'), sourceLine: 'Rahul - 2kg rice, 1L oil' },
      { ...item('oil', 1000, 'L'), sourceLine: 'Rahul - 2kg rice, 1L oil' },
    ]);
    expect(itemsOf(result, 'Priya')).toEqual([
      { ...item('eggs', 12000, 'piece'), sourceLine: 'Priya - 12 eggs, 1 packet bread' },
      { ...item('bread', 1000, 'packet'), sourceLine: 'Priya - 12 eggs, 1 packet bread' },
    ]);
  });

  it('Format 3: Hinglish "ke liye", "aur", and Indian quantity words', () => {
    const result = parsePastedList(
      [
        'Rahul ke liye 2 kilo chawal aur 1 litre tel',
        'Priya: aadha kilo cheeni, 1 dozen ande',
      ].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(itemsOf(result, 'Rahul')).toEqual([
      { ...item('chawal', 2000, 'kg'), sourceLine: 'Rahul ke liye 2 kilo chawal aur 1 litre tel' },
      { ...item('tel', 1000, 'L'), sourceLine: 'Rahul ke liye 2 kilo chawal aur 1 litre tel' },
    ]);
    expect(itemsOf(result, 'Priya')).toEqual([
      { ...item('cheeni', 500, 'kg'), sourceLine: 'Priya: aadha kilo cheeni, 1 dozen ande' },
      { ...item('ande', 1000, 'dozen'), sourceLine: 'Priya: aadha kilo cheeni, 1 dozen ande' },
    ]);
  });

  it('Format 4: WhatsApp export with bracketed timestamp and sender', () => {
    const line = '[12/03, 9:14 am] Rahul: 2 kg rice, 1 litre oil';
    const result = parsePastedList(line);

    expect(result.unassigned).toEqual([]);
    expect(result.people.map((person) => person.name)).toEqual(['Rahul']);
    expect(itemsOf(result, 'Rahul')).toEqual([
      { ...item('rice', 2000, 'kg'), sourceLine: line },
      { ...item('oil', 1000, 'L'), sourceLine: line },
    ]);
  });

  it('Format 4: plain-timestamp WhatsApp export and multi-line sender sections', () => {
    const line = '12/03/26, 9:14 am - Rahul: 2kg rice, 1L oil';
    const result = parsePastedList([line, '1 packet bread'].join('\n'));

    expect(result.people.map((person) => person.name)).toEqual(['Rahul']);
    expect(itemsOf(result, 'Rahul')).toEqual([
      { ...item('rice', 2000, 'kg'), sourceLine: line },
      { ...item('oil', 1000, 'L'), sourceLine: line },
      { ...item('bread', 1000, 'packet'), sourceLine: '1 packet bread' },
    ]);
  });

  it('Format 4: messages with different senders stay separate', () => {
    const result = parsePastedList(
      [
        '[12/03, 9:14 am] Rahul: 2 kg rice',
        '[12/03, 9:15 am] Priya: 1 L oil',
        '[12/03, 9:16 am] Rahul: 1 packet bread',
      ].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(itemsOf(result, 'Rahul').map((entry) => entry.name)).toEqual(['rice', 'bread']);
    expect(itemsOf(result, 'Priya').map((entry) => entry.name)).toEqual(['oil']);
  });

  it('Format 5: no names creates a "Me" person and supports a custom default name', () => {
    const text = ['2 kg rice', '1 litre oil', 'bread'].join('\n');
    const result = parsePastedList(text);

    expect(result.people).toHaveLength(1);
    expect(result.people[0]?.name).toBe('Me');
    expect(result.people[0]?.items).toEqual([
      { ...item('rice', 2000, 'kg'), sourceLine: '2 kg rice' },
      { ...item('oil', 1000, 'L'), sourceLine: '1 litre oil' },
      { ...item('bread', 1000, 'piece', 'low'), sourceLine: 'bread' },
    ]);
    expect(result.unassigned).toEqual([]);

    const custom = parsePastedList('2 kg rice', { defaultPersonName: 'Self' });
    expect(custom.people.map((person) => person.name)).toEqual(['Self']);
  });

  it('supports mixtures of formats in one paste', () => {
    const result = parsePastedList(
      [
        'Rahul:',
        '2 kg rice',
        '',
        'Priya - 1 L oil',
        'Amit ke liye 1 packet bread',
        '[12/03, 9:14 am] Rahul: 1 dozen eggs',
      ].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya', 'Amit']);
    expect(itemsOf(result, 'Rahul').map((entry) => entry.name)).toEqual(['rice', 'eggs']);
    expect(itemsOf(result, 'Priya').map((entry) => entry.name)).toEqual(['oil']);
    expect(itemsOf(result, 'Amit').map((entry) => entry.name)).toEqual(['bread']);
    expect(result.unassigned).toEqual([]);
  });

  it('standalone capitalised lines act as person headers when items follow', () => {
    const result = parsePastedList(
      ['Rahul', '2 kg rice', '1 L oil', 'Priya', '12 eggs'].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(itemsOf(result, 'Rahul').map((entry) => entry.name)).toEqual(['rice', 'oil']);
    expect(itemsOf(result, 'Priya').map((entry) => entry.name)).toEqual(['eggs']);
    expect(result.unassigned).toEqual([]);
  });
});

describe('parsePastedList — quantities, units, and item splitting', () => {
  it('splits items on new lines, comma, and, aur, &, +, and semicolon', () => {
    const result = parsePastedList(
      'Rahul: 2 kg rice, 1 L oil and 1 packet bread & 3 eggs + 2 dozen bananas; 1 kg sugar aur 1 kg salt',
    );

    expect(itemsOf(result, 'Rahul').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['rice', 2000, 'kg'],
      ['oil', 1000, 'L'],
      ['bread', 1000, 'packet'],
      ['eggs', 3000, 'piece'],
      ['bananas', 2000, 'dozen'],
      ['sugar', 1000, 'kg'],
      ['salt', 1000, 'kg'],
    ]);
    expect(result.unassigned).toEqual([]);
  });

  it('parses attached, spaced, fractional, and Indian quantity words', () => {
    const result = parsePastedList(
      [
        'Rahul:',
        '2kg rice',
        '2 kg atta',
        '2 kilo dal',
        '1.5L milk',
        '½ kg namak',
        'aadha kilo cheeni',
        'dedh kilo besan',
        '1 1/2 kg paneer',
        '1½ kg ghee',
        '3/4 kg mirchi',
        'do kilo pyaz',
      ].join('\n'),
    );

    expect(itemsOf(result, 'Rahul').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['rice', 2000, 'kg'],
      ['atta', 2000, 'kg'],
      ['dal', 2000, 'kg'],
      ['milk', 1500, 'L'],
      ['namak', 500, 'kg'],
      ['cheeni', 500, 'kg'],
      ['besan', 1500, 'kg'],
      ['paneer', 1500, 'kg'],
      ['ghee', 1500, 'kg'],
      ['mirchi', 750, 'kg'],
      ['pyaz', 2000, 'kg'],
    ]);
  });

  it('parses x3 and 3x forms as the item quantity', () => {
    const result = parsePastedList('Rahul: soap x3, 3x shampoo, 4 x toothpaste, face wash x 2');

    expect(itemsOf(result, 'Rahul').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['soap', 3000, 'piece'],
      ['shampoo', 3000, 'piece'],
      ['toothpaste', 4000, 'piece'],
      ['face wash', 2000, 'piece'],
    ]);
  });

  it('multiplies an explicit quantity when a trailing multiplier is supplied', () => {
    const result = parsePastedList('Rahul: 2 kg rice x 3');
    expect(itemsOf(result, 'Rahul')[0]).toMatchObject({ name: 'rice', qtyMilli: 6000, unit: 'kg' });
  });

  it('normalises unit aliases to the app unit enum', () => {
    expect(normalizeUnitAlias('kilo')).toBe('kg');
    expect(normalizeUnitAlias('kilograms')).toBe('kg');
    expect(normalizeUnitAlias('KG')).toBe('kg');
    expect(normalizeUnitAlias('ltr')).toBe('L');
    expect(normalizeUnitAlias('litre')).toBe('L');
    expect(normalizeUnitAlias('L')).toBe('L');
    expect(normalizeUnitAlias('l')).toBe('L');
    expect(normalizeUnitAlias('darjan')).toBe('dozen');
    expect(normalizeUnitAlias('pkt')).toBe('packet');
    expect(normalizeUnitAlias('pcs')).toBe('piece');
    expect(normalizeUnitAlias('किलो')).toBe('kg');
    expect(normalizeUnitAlias('लीटर')).toBe('L');
    expect(normalizeUnitAlias('दर्जन')).toBe('dozen');
    expect(normalizeUnitAlias('पैकेट')).toBe('packet');
    expect(normalizeUnitAlias('box')).toBeNull();
  });

  it('parses Devanagari numerals and units, including attached forms', () => {
    const result = parsePastedList(
      [
        'राहुल:',
        '२ किलो चावल',
        '१.५ लीटर तेल',
        '१२ अंडे',
        'प्रिया: १ दर्जन केले, ३ पैकेट दूध, २किलो आटा',
        'राहुल: दो किलो प्याज',
      ].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['राहुल', 'प्रिया']);
    expect(itemsOf(result, 'राहुल').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['चावल', 2000, 'kg'],
      ['तेल', 1500, 'L'],
      ['अंडे', 12000, 'piece'],
      ['प्याज', 2000, 'kg'],
    ]);
    expect(itemsOf(result, 'प्रिया').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['केले', 1000, 'dozen'],
      ['दूध', 3000, 'packet'],
      ['आटा', 2000, 'kg'],
    ]);
    expect(result.unassigned).toEqual([]);
  });

  it('defaults missing quantity and unit to 1 piece and flags low confidence', () => {
    const result = parsePastedList(
      ['Rahul:', 'bread', 'eggs', '2 eggs', 'dozen eggs'].join('\n'),
    );

    expect(itemsOf(result, 'Rahul')).toEqual([
      { ...item('bread', 1000, 'piece', 'low'), sourceLine: 'bread' },
      { ...item('eggs', 1000, 'piece', 'low'), sourceLine: 'eggs' },
      { ...item('eggs', 2000, 'piece'), sourceLine: '2 eggs' },
      { ...item('eggs', 1000, 'dozen'), sourceLine: 'dozen eggs' },
    ]);
  });

  it('handles bullets, request filler words, and "of" between quantity and item', () => {
    const result = parsePastedList(
      ['Rahul:', '- 2 kg of rice', '* Please bring 1 L milk', '2. 1 packet bread'].join('\n'),
    );

    expect(itemsOf(result, 'Rahul').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['rice', 2000, 'kg'],
      ['milk', 1000, 'L'],
      ['bread', 1000, 'packet'],
    ]);
  });

  it('uses the configured default unit when a line has no unit', () => {
    const result = parsePastedList('Rahul: 6 eggs', { defaultUnit: 'piece' });
    expect(itemsOf(result, 'Rahul')[0]).toMatchObject({ qtyMilli: 6000, unit: 'piece' });
  });

  it('parses "Aster 2 piece" (name before quantity) as quantity 2 piece', () => {
    // Regression: the quick-add box used to ignore typed quantities entirely,
    // so "Aster 2 piece" always landed as 1 piece.
    for (const line of [
      'Aster 2 piece',
      'Aster 2 pieces',
      'Aster - 2 piece',
      'Aster 2',
      '2 piece Aster',
      'Aster (2 piece)',
      'Aster x2',
      'Aster two piece',
    ]) {
      const result = parsePastedList(line);
      expect(result.unassigned).toEqual([]);
      expect(itemsOf(result, 'Me')[0]).toMatchObject({
        name: 'Aster',
        qtyMilli: 2000,
        unit: 'piece',
        confidence: 'high',
      });
    }
  });
});

describe('parsePastedList — product lines and long names', () => {
  it('treats "item - qty" as an item, not a person named after the product', () => {
    const result = parsePastedList(
      ['Rice - 2 kg', 'Toor dal - 500 g', 'Oil', 'Milk - 1 L'].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Me']);
    expect(result.unassigned).toEqual([]);
    expect(itemsOf(result, 'Me').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['Rice', 2000, 'kg'],
      ['Toor dal', 500000, 'g'],
      ['Oil', 1000, 'piece'],
      ['Milk', 1000, 'L'],
    ]);
  });

  it('keeps a real person header when the dash remainder contains items', () => {
    const result = parsePastedList('Priya - 12 eggs, 1 packet bread');

    expect(result.people.map((person) => person.name)).toEqual(['Priya']);
    expect(itemsOf(result, 'Priya').map((entry) => entry.name)).toEqual(['eggs', 'bread']);
  });

  it('parses compact item-quantity hyphens like Rice-2kg', () => {
    const result = parsePastedList(['Rahul:', 'Rice-2kg', 'Milk-500ml'].join('\n'));

    expect(itemsOf(result, 'Rahul').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['Rice', 2000, 'kg'],
      ['Milk', 500000, 'ml'],
    ]);
  });

  it('parses a list of products pasted with no quantities into one unnamed person', () => {
    const result = parsePastedList(['Rice', 'Milk', 'Oil', 'Toor dal'].join('\n'));

    expect(result.unassigned).toEqual([]);
    expect(result.people.map((person) => person.name)).toEqual(['Me']);
    expect(itemsOf(result, 'Me').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['Rice', 1000, 'piece'],
      ['Milk', 1000, 'piece'],
      ['Oil', 1000, 'piece'],
      ['Toor dal', 1000, 'piece'],
    ]);
    expect(itemsOf(result, 'Me').every((entry) => entry.confidence === 'low')).toBe(true);
  });

  it('does not turn a bare product into a header in a mixed bare and quantity list', () => {
    const result = parsePastedList(['Rice', 'Milk', '2 kg atta', 'Oil', '1 L water'].join('\n'));

    expect(result.unassigned).toEqual([]);
    expect(result.people.map((person) => person.name)).toEqual(['Me']);
    expect(itemsOf(result, 'Me').map((entry) => [entry.name, entry.qtyMilli, entry.unit])).toEqual([
      ['Rice', 1000, 'piece'],
      ['Milk', 1000, 'piece'],
      ['atta', 2000, 'kg'],
      ['Oil', 1000, 'piece'],
      ['water', 1000, 'L'],
    ]);
  });

  it('still accepts a known person header followed by items without quantities', () => {
    const result = parsePastedList(['Rahul', 'Rice', 'Milk'].join('\n'), {
      knownPeople: ['Rahul'],
    });

    expect(result.people.map((person) => person.name)).toEqual(['Rahul']);
    expect(itemsOf(result, 'Rahul').map((entry) => entry.name)).toEqual(['Rice', 'Milk']);
  });

  it('accepts longer bare item names instead of dropping them', () => {
    const result = parsePastedList('Rahul: Aloo bhujia namkeen pack');

    expect(itemsOf(result, 'Rahul')[0]).toMatchObject({
      name: 'Aloo bhujia namkeen pack',
      qtyMilli: 1000,
      unit: 'piece',
      confidence: 'low',
    });
  });
});

describe('parsePastedList — people merging and empty input', () => {
  it('merges duplicate names case-insensitively and keeps the first spelling', () => {
    const result = parsePastedList(
      ['Rahul: 2 kg rice', 'rahul - 1 kg sugar', 'RAHUL ke liye 1 L oil'].join('\n'),
    );

    expect(result.people).toHaveLength(1);
    expect(result.people[0]?.name).toBe('Rahul');
    expect(result.people[0]?.items.map((entry) => entry.name)).toEqual(['rice', 'sugar', 'oil']);
    expect(result.unassigned).toEqual([]);
  });

  it('uses canonical spelling from knownPeople', () => {
    const result = parsePastedList('rahul sharma: 2 kg rice\nPriya: 1 L oil', {
      knownPeople: ['Rahul Sharma', 'Priya'],
    });

    expect(result.people.map((person) => person.name)).toEqual(['Rahul Sharma', 'Priya']);
  });

  it('merges unnamed items into one Me person even across blank lines', () => {
    const result = parsePastedList('\n\n2 kg rice\n\n1 L oil\n\n');
    expect(result.people).toHaveLength(1);
    expect(result.people[0]).toMatchObject({ name: 'Me' });
    expect(result.people[0]?.items).toHaveLength(2);
  });

  it('returns empty results for empty, blank, null-like, or separator-only input', () => {
    expect(parsePastedList('')).toEqual({ people: [], unassigned: [] });
    expect(parsePastedList('   \n\t\n\n')).toEqual({ people: [], unassigned: [] });
    expect(parsePastedList(undefined as unknown as string)).toEqual({ people: [], unassigned: [] });
    expect(parsePastedList(null as unknown as string)).toEqual({ people: [], unassigned: [] });
    expect(parsePastedList(', , ,,,,, \n ; ; ;')).toEqual({ people: [], unassigned: [] });
  });
});

describe('parsePastedList — unassigned lines and garbage', () => {
  it('puts a header with no items into unassigned instead of creating an empty person', () => {
    const result = parsePastedList(['Rahul:', 'Priya: 1 kg sugar'].join('\n'));

    expect(result.people.map((person) => person.name)).toEqual(['Priya']);
    expect(result.unassigned).toEqual([
      { text: 'Rahul:', sourceLine: 'Rahul:', reason: 'person-without-items' },
    ]);
  });

  it('routes unparseable lines to unassigned without dropping them or stopping valid lines', () => {
    const result = parsePastedList(
      ['Rahul:', '2 kg rice', '???', '2 kg', 'Priya:', '1 L oil'].join('\n'),
    );

    expect(result.people.map((person) => person.name)).toEqual(['Rahul', 'Priya']);
    expect(itemsOf(result, 'Rahul').map((entry) => entry.name)).toEqual(['rice']);
    expect(itemsOf(result, 'Priya').map((entry) => entry.name)).toEqual(['oil']);
    expect(result.unassigned).toEqual([
      { text: '???', sourceLine: '???', reason: 'no-item-name' },
      { text: '2 kg', sourceLine: '2 kg', reason: 'no-item-name' },
    ]);
  });

  it('does not crash on pure garbage and returns unassigned entries', () => {
    const inputs = [
      '!!! ??? 12345',
      'this is just a random sentence with far too many words to be an item',
      '<Media omitted>',
      '\u0000\u0001 \u{1F600} \u{1F9E0}',
    ];

    for (const input of inputs) {
      expect(() => parsePastedList(input)).not.toThrow();
    }

    const symbols = parsePastedList('!!! ??? 12345');
    expect(symbols.people).toEqual([]);
    expect(symbols.unassigned).toEqual([
      { text: '!!! ??? 12345', sourceLine: '!!! ??? 12345', reason: 'no-item-name' },
    ]);

    const sentence = parsePastedList(
      'this is just a random sentence with far too many words to be an item',
    );
    expect(sentence.people).toEqual([]);
    expect(sentence.unassigned[0]).toMatchObject({ reason: 'unrecognized' });

    const media = parsePastedList('<Media omitted>');
    expect(media.people).toEqual([]);
    expect(media.unassigned).toEqual([
      { text: '<Media omitted>', sourceLine: '<Media omitted>', reason: 'unrecognized' },
    ]);
  });

  it('lists garbage inside a named header as unassigned without treating the header as empty', () => {
    const result = parsePastedList('Rahul: ???\nPriya: 1 kg sugar');

    expect(result.people.map((person) => person.name)).toEqual(['Priya']);
    expect(result.unassigned).toEqual([
      { text: '???', sourceLine: 'Rahul: ???', reason: 'no-item-name' },
    ]);
  });

  it('keeps source lines intact for multi-line and inline items', () => {
    const result = parsePastedList(
      ['Rahul:', '- 2 kg rice', 'Priya - 1 L oil, 2 packets of bread'].join('\n'),
    );

    expect(itemsOf(result, 'Rahul')[0]?.sourceLine).toBe('- 2 kg rice');
    expect(itemsOf(result, 'Priya').map((entry) => entry.sourceLine)).toEqual([
      'Priya - 1 L oil, 2 packets of bread',
      'Priya - 1 L oil, 2 packets of bread',
    ]);
    expect(itemsOf(result, 'Priya')[1]).toMatchObject({ name: 'bread', qtyMilli: 2000, unit: 'packet' });
  });
});

describe('catalog fuzzy suggestions', () => {
  it('suggests a correction for a near-miss item name without renaming silently', () => {
    const result = parsePastedList('Rahul: 2 kg chwal', { catalog: ['atta', 'chawal', 'sugar'] });
    const parsed = itemsOf(result, 'Rahul')[0];

    expect(parsed).toMatchObject({ name: 'chwal', suggestion: 'chawal' });
  });

  it('does not suggest when the name already matches the catalog exactly', () => {
    const result = parsePastedList('Rahul: 2 kg chawal', { catalog: ['chawal', 'atta'] });
    const parsed = itemsOf(result, 'Rahul')[0];

    expect(parsed?.name).toBe('chawal');
    expect(parsed && 'suggestion' in parsed).toBe(false);
  });

  it('does not suggest unrelated catalog entries', () => {
    const result = parsePastedList('Rahul: 2 kg milk', { catalog: ['chawal', 'atta', 'sugar'] });
    const parsed = itemsOf(result, 'Rahul')[0];

    expect(parsed && 'suggestion' in parsed).toBe(false);
  });

  it('handles repeated catalog names, object entries, and usage-count tie-breaks', () => {
    expect(
      suggestCatalogName('chwal', [
        'chawal',
        { name: 'chawal', usageCount: 12 },
        { name: 'Chawal', usageCount: 3 },
      ]),
    ).toBe('chawal');

    // Both "super" and "sugar" are one edit from "suger"; usage_count wins.
    expect(
      suggestCatalogName('suger', [
        { name: 'super', usageCount: 1 },
        { name: 'sugar', usageCount: 9 },
      ]),
    ).toBe('sugar');
  });

  it('short or empty names are not fuzzy matched', () => {
    expect(suggestCatalogName('mil', ['milk'])).toBeUndefined();
    expect(suggestCatalogName('', ['milk'])).toBeUndefined();
    expect(suggestCatalogName('milk', undefined)).toBeUndefined();
  });

  it('does not mistake a catalog item followed by " - qty" for a person header', () => {
    const result = parsePastedList('rice - 2 kg', { catalog: ['rice'] });

    expect(result.people.map((person) => person.name)).toEqual(['Me']);
    expect(itemsOf(result, 'Me')[0]).toMatchObject({ name: 'rice', qtyMilli: 2000, unit: 'kg' });
  });
});

describe('paste parser — bracketed notes and bullet lists', () => {
  it('keeps separators inside [..] / (..) so bracketed notes stay one item', () => {
    const result = parsePastedList(
      ['2 kg atta (chakki, fresh)', '1 L oil [mustard, filtered]', 'soap and 1 kg sugar'].join('\n'),
    );

    expect(result.unassigned).toEqual([]);
    expect(itemsOf(result, 'Me').map((entry) => entry.name)).toEqual([
      'atta (chakki, fresh)',
      'oil [mustard, filtered]',
      'soap',
      'sugar',
    ]);
  });

  it('still splits separators outside brackets on the same line', () => {
    const result = parsePastedList('Rahul: 1 kg rice, 2 kg sugar (fine, white), 1 L oil');

    expect(result.unassigned).toEqual([]);
    expect(itemsOf(result, 'Rahul').map((entry) => entry.name)).toEqual([
      'rice',
      'sugar (fine, white)',
      'oil',
    ]);
  });

  it('parses the 17-line bullet shopping list without mangling bracketed items', () => {
    const sample = [
      '* 2 underwear ',
      '* 1 gangi',
      '* Bartan [ khane ka ]',
      '* Kapada [ Formal, Informal]',
      '* Money [Online / Offline]',
      '* Toothbrush ',
      '* Toothpaste',
      '* Sope',
      '* chadr and kambal',
      '* pillow ',
      '* Chargers',
      '* Locker Bag aur tala chavi',
      '* Achaar',
      '* Shoes, Sandel and shocks',
      '* Kanghi',
      '* Facecream and Facewash',
      '* Bottle and Tiffin',
    ].join('\n');

    const result = parsePastedList(sample);

    expect(result.unassigned).toEqual([]);
    expect(result.people.map((person) => person.name)).toEqual(['Me']);
    expect(itemsOf(result, 'Me').map((entry) => entry.name)).toEqual([
      'underwear',
      'gangi',
      'Bartan [khane ka]',
      'Kapada [Formal, Informal]',
      'Money [Online / Offline]',
      'Toothbrush',
      'Toothpaste',
      'Sope',
      'chadr',
      'kambal',
      'pillow',
      'Chargers',
      'Locker Bag',
      'tala chavi',
      'Achaar',
      'Shoes',
      'Sandel',
      'shocks',
      'Kanghi',
      'Facecream',
      'Facewash',
      'Bottle',
      'Tiffin',
    ]);

    const items = itemsOf(result, 'Me');
    // Explicit quantities survive; items without one default to 1 piece (low confidence).
    expect(items[0]).toMatchObject({ name: 'underwear', qtyMilli: 2000, confidence: 'high' });
    expect(items[1]).toMatchObject({ name: 'gangi', qtyMilli: 1000, confidence: 'high' });
    expect(items[2]).toMatchObject({ qtyMilli: 1000, unit: 'piece', confidence: 'low' });

    // Names are never renamed; typos only get a hint from the built-in item list.
    const suggestionOf = (name: string): string | undefined =>
      items.find((entry) => entry.name === name)?.suggestion;
    expect(suggestionOf('Sope')).toBe('Soap');
    expect(suggestionOf('Sandel')).toBe('Sandal');
    expect(suggestionOf('shocks')).toBe('Socks');
    expect(suggestionOf('chadr')).toBe('Chadar');
    // Exact and simple plural forms do not trigger noisy hints.
    expect(suggestionOf('Chargers')).toBeUndefined();
    expect(suggestionOf('Shoes')).toBeUndefined();
    expect(suggestionOf('pillow')).toBeUndefined();
  });

  it('suggests a short-name typo from the built-in list without touching the catalog API', () => {
    expect(suggestCatalogName('sope', [])).toBeUndefined(); // catalog-only helper stays opt-in
    const result = parsePastedList('* Sope');
    expect(itemsOf(result, 'Me')[0]).toMatchObject({ name: 'Sope', suggestion: 'Soap' });
  });
});
