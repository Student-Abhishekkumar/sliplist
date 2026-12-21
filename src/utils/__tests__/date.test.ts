import {
  addDaysIso,
  formatDisplayDate,
  formatShortDate,
  isValidIsoDate,
  parseIsoDate,
  stripDuplicateDateFromTitle,
  toIsoDate,
  todayIso,
} from '../date';

describe('ISO date parsing', () => {
  it('accepts valid calendar dates', () => {
    expect(isValidIsoDate('2026-12-18')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true); // leap year
    expect(parseIsoDate('2026-01-02')).toEqual({ year: 2026, month: 1, day: 2 });
  });

  it('rejects malformed and impossible dates', () => {
    expect(isValidIsoDate('')).toBe(false);
    expect(isValidIsoDate('18-12-2026')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('2026-00-10')).toBe(false);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('2025-02-29')).toBe(false); // non-leap year
    expect(isValidIsoDate('2026-12-18T00:00:00Z')).toBe(false);
    expect(isValidIsoDate('2026-1-8')).toBe(false);
  });
});

describe('date formatting', () => {
  it('formats long and short display dates deterministically', () => {
    expect(formatDisplayDate('2026-12-18')).toBe('18 Dec 2026');
    expect(formatDisplayDate('2026-01-05')).toBe('5 Jan 2026');
    expect(formatShortDate('2026-12-18')).toBe('18 Dec');
  });

  it('returns the input unchanged for invalid dates', () => {
    expect(formatDisplayDate('not-a-date')).toBe('not-a-date');
  });

  it('round-trips a local Date without UTC shifts', () => {
    const date = new Date(2026, 11, 18, 23, 30, 0);
    expect(toIsoDate(date)).toBe('2026-12-18');
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('stripDuplicateDateFromTitle', () => {
  it('removes the old auto-appended date suffix when it matches the slip date', () => {
    expect(stripDuplicateDateFromTitle('Market slip · 21 Dec 2026', '2026-12-21')).toBe(
      'Market slip',
    );
  });

  it('keeps custom titles and mismatched dates untouched', () => {
    expect(stripDuplicateDateFromTitle('Sunday market', '2026-12-21')).toBe('Sunday market');
    expect(stripDuplicateDateFromTitle('Diwali · 20 Dec 2026', '2026-12-21')).toBe(
      'Diwali · 20 Dec 2026',
    );
    expect(stripDuplicateDateFromTitle(' · 21 Dec 2026', '2026-12-21')).toBe(' · 21 Dec 2026');
  });
});

describe('addDaysIso', () => {
  it('crosses month and year boundaries', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysIso('2025-02-28', 1)).toBe('2025-03-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });
});
