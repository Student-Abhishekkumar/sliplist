import {
  formatQtyMilli,
  formatQtyWithUnit,
  isUnit,
  parseQtyToMilli,
  UNITS,
} from '../quantity';

describe('parseQtyToMilli', () => {
  it('parses whole numbers exactly', () => {
    expect(parseQtyToMilli('2')).toBe(2000);
    expect(parseQtyToMilli('0')).toBe(0);
    expect(parseQtyToMilli('15')).toBe(15000);
  });

  it('parses decimals into thousandths without floating point drift', () => {
    expect(parseQtyToMilli('2.5')).toBe(2500);
    expect(parseQtyToMilli('0.5')).toBe(500);
    expect(parseQtyToMilli('.5')).toBe(500);
    expect(parseQtyToMilli('2.125')).toBe(2125);
    expect(parseQtyToMilli('0.1')).toBe(100);
    expect(parseQtyToMilli('0.001')).toBe(1);
  });

  it('accepts comma as a decimal separator and ignores surrounding spaces', () => {
    expect(parseQtyToMilli('2,5')).toBe(2500);
    expect(parseQtyToMilli('  3.25  ')).toBe(3250);
  });

  it('accepts a trailing decimal point while typing', () => {
    expect(parseQtyToMilli('2.')).toBe(2000);
  });

  it('accepts the largest value with 3 decimals', () => {
    expect(parseQtyToMilli('999999.999')).toBe(999999999);
  });

  it('rejects empty, non-numeric, negative and over-precise input', () => {
    expect(parseQtyToMilli('')).toBeNull();
    expect(parseQtyToMilli('   ')).toBeNull();
    expect(parseQtyToMilli('abc')).toBeNull();
    expect(parseQtyToMilli('-2')).toBeNull();
    expect(parseQtyToMilli('+2')).toBeNull();
    expect(parseQtyToMilli('1e3')).toBeNull();
    expect(parseQtyToMilli('1.2.3')).toBeNull();
    expect(parseQtyToMilli('2.1234')).toBeNull();
    expect(parseQtyToMilli('1000000')).toBeNull();
    expect(parseQtyToMilli('9999999')).toBeNull();
  });
});

describe('formatQtyMilli', () => {
  it('formats whole quantities without decimals', () => {
    expect(formatQtyMilli(2000)).toBe('2');
    expect(formatQtyMilli(0)).toBe('0');
  });

  it('trims trailing zeros in the fraction', () => {
    expect(formatQtyMilli(2500)).toBe('2.5');
    expect(formatQtyMilli(2125)).toBe('2.125');
    expect(formatQtyMilli(500)).toBe('0.5');
    expect(formatQtyMilli(1)).toBe('0.001');
    expect(formatQtyMilli(100)).toBe('0.1');
  });

  it('round-trips through the parser', () => {
    for (const value of [2500, 1, 100, 999999999, 123456]) {
      expect(parseQtyToMilli(formatQtyMilli(value))).toBe(value);
    }
  });

  it('formats with unit', () => {
    expect(formatQtyWithUnit(2500, 'kg')).toBe('2.5 kg');
    expect(formatQtyWithUnit(1000, 'L')).toBe('1 L');
  });
});

describe('units', () => {
  it('exposes exactly the supported units', () => {
    expect(UNITS).toEqual(['kg', 'g', 'L', 'ml', 'dozen', 'packet', 'piece']);
  });

  it('validates unit strings', () => {
    expect(isUnit('kg')).toBe(true);
    expect(isUnit('piece')).toBe(true);
    expect(isUnit('KG')).toBe(false);
    expect(isUnit('box')).toBe(false);
  });
});
