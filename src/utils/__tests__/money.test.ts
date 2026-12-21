import {
  formatPaise,
  formatSignedPaise,
  MAX_PRICE_PAISE,
  paiseToInput,
  parseRupeesToPaise,
  rateToTotalPaise,
  totalToRatePaise,
} from '../money';

describe('formatPaise', () => {
  it('formats paise with Indian digit grouping and two decimals', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(5)).toBe('₹0.05');
    expect(formatPaise(50)).toBe('₹0.50');
    expect(formatPaise(12345)).toBe('₹123.45');
    expect(formatPaise(123456)).toBe('₹1,234.56');
    expect(formatPaise(12345678)).toBe('₹1,23,456.78');
    expect(formatPaise(99999999)).toBe('₹9,99,999.99');
  });

  it('places the minus sign before the rupee symbol', () => {
    expect(formatPaise(-5)).toBe('-₹0.05');
    expect(formatPaise(-123456)).toBe('-₹1,234.56');
    expect(formatPaise(-0)).toBe('₹0.00');
  });

  it('never prints NaN for bad input', () => {
    expect(formatPaise(Number.NaN)).toBe('₹0.00');
    expect(formatPaise(Number.POSITIVE_INFINITY)).toBe('₹0.00');
  });
});

describe('formatSignedPaise', () => {
  it('shows an explicit plus for positive values and a minus for negative', () => {
    expect(formatSignedPaise(2000)).toBe('+₹20.00');
    expect(formatSignedPaise(-500)).toBe('-₹5.00');
    expect(formatSignedPaise(0)).toBe('₹0.00');
  });
});

describe('parseRupeesToPaise', () => {
  it('parses whole and decimal rupee strings exactly', () => {
    expect(parseRupeesToPaise('0')).toBe(0);
    expect(parseRupeesToPaise('2')).toBe(200);
    expect(parseRupeesToPaise('2.5')).toBe(250);
    expect(parseRupeesToPaise('2.50')).toBe(250);
    expect(parseRupeesToPaise('.5')).toBe(50);
    expect(parseRupeesToPaise('2.')).toBe(200);
    expect(parseRupeesToPaise('  40.05  ')).toBe(4005);
    expect(parseRupeesToPaise('1,234.56')).toBe(123456);
  });

  it('accepts the maximum supported value', () => {
    expect(parseRupeesToPaise('999999.99')).toBe(MAX_PRICE_PAISE);
  });

  it('rejects invalid, negative, over-precise, and oversized input', () => {
    expect(parseRupeesToPaise('')).toBeNull();
    expect(parseRupeesToPaise('   ')).toBeNull();
    expect(parseRupeesToPaise('.')).toBeNull();
    expect(parseRupeesToPaise('-5')).toBeNull();
    expect(parseRupeesToPaise('+5')).toBeNull();
    expect(parseRupeesToPaise('1.234')).toBeNull();
    expect(parseRupeesToPaise('abc')).toBeNull();
    expect(parseRupeesToPaise('1e3')).toBeNull();
    expect(parseRupeesToPaise('1000000')).toBeNull();
    expect(parseRupeesToPaise('9999999')).toBeNull();
    expect(parseRupeesToPaise(',5')).toBeNull();
    expect(parseRupeesToPaise('1,2')).toBeNull();
    expect(parseRupeesToPaise('1,,2')).toBeNull();
    expect(parseRupeesToPaise('12,34')).toBeNull();
  });

  it('accepts valid Indian and western digit grouping', () => {
    expect(parseRupeesToPaise('1,23,456')).toBe(12345600);
    expect(parseRupeesToPaise('1,23,456.78')).toBe(12345678);
    expect(parseRupeesToPaise('123,456')).toBe(12345600);
  });
});

describe('paiseToInput', () => {
  it('renders a clean keypad input string', () => {
    expect(paiseToInput(0)).toBe('');
    expect(paiseToInput(10000)).toBe('100');
    expect(paiseToInput(25050)).toBe('250.5');
    expect(paiseToInput(4005)).toBe('40.05');
  });

  it('round-trips through the parser', () => {
    for (const paise of [1, 5, 50, 100, 25050, 123456, MAX_PRICE_PAISE]) {
      expect(parseRupeesToPaise(paiseToInput(paise))).toBe(paise);
    }
  });
});

describe('rateToTotalPaise', () => {
  it('multiplies a per-unit rate by a fractional quantity', () => {
    expect(rateToTotalPaise(4000, 2500)).toBe(10000); // ₹40/kg × 2.5 kg = ₹100
    expect(rateToTotalPaise(100, 1000)).toBe(100); // ₹1/piece × 1 = ₹1
    expect(rateToTotalPaise(12345, 500)).toBe(6173); // 6172.5 rounds half-up
    expect(rateToTotalPaise(3333, 500)).toBe(1667); // 1666.5 rounds half-up
    expect(rateToTotalPaise(0, 5000)).toBe(0);
  });

  it('rejects negative or non-integer inputs', () => {
    expect(() => rateToTotalPaise(-1, 1000)).toThrow();
    expect(() => rateToTotalPaise(100, 1.5)).toThrow();
  });
});

describe('totalToRatePaise', () => {
  it('recovers a per-unit rate from a line total', () => {
    expect(totalToRatePaise(10000, 2500)).toBe(4000);
    expect(totalToRatePaise(100, 1000)).toBe(100);
    expect(totalToRatePaise(6173, 500)).toBe(12346); // 12346 exact
    expect(totalToRatePaise(1, 3)).toBe(333); // 333.33 rounded down
    expect(totalToRatePaise(2, 3)).toBe(667); // 666.67 rounded up
    expect(totalToRatePaise(0, 1000)).toBe(0);
  });

  it('rejects zero quantity', () => {
    expect(() => totalToRatePaise(100, 0)).toThrow();
    expect(() => totalToRatePaise(100, -100)).toThrow();
  });
});
