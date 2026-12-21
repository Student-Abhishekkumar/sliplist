import { cleanName, getInitials, normalizeName } from '../text';
import { isValidPhone, normalizePhone } from '../phone';

describe('text helpers', () => {
  it('trims and collapses whitespace without changing case', () => {
    expect(cleanName('  Rahul   Kumar  ')).toBe('Rahul Kumar');
  });

  it('normalizes names for grouping and search', () => {
    expect(normalizeName('  Sugar  ')).toBe('sugar');
    expect(normalizeName('Toor   Dal')).toBe('toor dal');
    expect(normalizeName('चीनी')).toBe('चीनी');
    // Canonically equivalent decomposed text groups with composed text.
    expect(normalizeName('cafe\u0301')).toBe(normalizeName('caf\u00e9'));
  });

  it('extracts initials safely', () => {
    expect(getInitials('Rahul Kumar')).toBe('RK');
    expect(getInitials('mummy')).toBe('M');
    expect(getInitials('   ')).toBe('?');
    expect(getInitials('A')).toBe('A');
    expect(getInitials('😀 Rahul')).toBe('😀R');
  });
});

describe('phone helpers', () => {
  it('treats an empty phone as null', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone('   ')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });

  it('keeps a clean phone string', () => {
    expect(normalizePhone(' +91 98765 43210 ')).toBe('+91 98765 43210');
  });

  it('validates optional phone numbers', () => {
    expect(isValidPhone('')).toBe(true); // optional
    expect(isValidPhone('9876543210')).toBe(true);
    expect(isValidPhone('+91 98765-43210')).toBe(true);
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('1234567890123456')).toBe(false);
    expect(isValidPhone('98765abc10')).toBe(false);
  });
});
