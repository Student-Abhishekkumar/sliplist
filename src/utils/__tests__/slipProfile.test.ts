import {
  DEFAULT_SLIP_HIDE_FLAGS,
  DEFAULT_SLIP_PROFILE,
  formatSlipNo,
  normalizeHideFlags,
  normalizeSlipPrefix,
  normalizeSlipProfile,
  parseSlipProfile,
  serializeSlipProfile,
} from '../slipProfile';

describe('slip profile helpers', () => {
  it('normalizes prefixes safely', () => {
    expect(normalizeSlipPrefix('sl')).toBe('SL');
    expect(normalizeSlipPrefix('  inv-26! ')).toBe('INV-26');
    expect(normalizeSlipPrefix('bill_2026')).toBe('BILL_2026');
    expect(normalizeSlipPrefix('a'.repeat(30))).toHaveLength(12);
    expect(normalizeSlipPrefix('')).toBe(DEFAULT_SLIP_PROFILE.slipPrefix);
    expect(normalizeSlipPrefix('!!!')).toBe(DEFAULT_SLIP_PROFILE.slipPrefix);
    expect(normalizeSlipPrefix(undefined)).toBe(DEFAULT_SLIP_PROFILE.slipPrefix);
    expect(normalizeSlipPrefix(null)).toBe(DEFAULT_SLIP_PROFILE.slipPrefix);
  });

  it('formats auto-generated slip numbers', () => {
    expect(formatSlipNo('sl', 7)).toBe('SL-0007');
    expect(formatSlipNo('sl', 12345)).toBe('SL-12345');
    expect(formatSlipNo('sl', 0)).toBe('SL-0001');
    expect(formatSlipNo('sl', -3)).toBe('SL-0001');
    expect(formatSlipNo('sl', Number.NaN)).toBe('SL-0001');
    expect(formatSlipNo('  ', 2)).toBe('SL-0002');
  });

  it('normalizes hide flags, treating only boolean true as hidden', () => {
    expect(normalizeHideFlags(null)).toEqual(DEFAULT_SLIP_HIDE_FLAGS);
    expect(normalizeHideFlags('nope')).toEqual(DEFAULT_SLIP_HIDE_FLAGS);
    expect(
      normalizeHideFlags({
        time: true,
        shopAddress: 'yes',
        unknown: true,
        upiQr: true,
      }),
    ).toEqual({
      ...DEFAULT_SLIP_HIDE_FLAGS,
      time: true,
      upiQr: true,
    });
    const first = normalizeHideFlags(null);
    const second = normalizeHideFlags(null);
    expect(first).not.toBe(second);
    expect(first).not.toBe(DEFAULT_SLIP_HIDE_FLAGS);
  });

  it('returns safe defaults for unknown or invalid profile data', () => {
    expect(normalizeSlipProfile(null)).toEqual(DEFAULT_SLIP_PROFILE);
    expect(normalizeSlipProfile('garbage')).toEqual(DEFAULT_SLIP_PROFILE);
    expect(normalizeSlipProfile({})).toEqual(DEFAULT_SLIP_PROFILE);
  });

  it('sanitizes fields, payment mode, lengths, GSTIN, logo, and hide flags', () => {
    const profile = normalizeSlipProfile({
      shopName: `  ${'S'.repeat(130)}  `,
      shopAddress: '  MG Road  ',
      shopPhone: ' 98765 ',
      buyerName: ' Rahul ',
      buyerPhone: ' 91234 ',
      paymentMode: 'upi',
      gstin: ' 22aaaaa0000a1z5 ',
      gstinVisible: true,
      note: ' Keep dry ',
      logoUri: '  file:///docs/logo.png  ',
      upiId: ' shop@upi ',
      slipPrefix: ' inv ',
      hideFlags: { note: true, buyer: true },
    });

    expect(profile.shopName).toHaveLength(120);
    expect(profile).toMatchObject({
      shopAddress: 'MG Road',
      shopPhone: '98765',
      buyerName: 'Rahul',
      buyerPhone: '91234',
      paymentMode: 'upi',
      gstin: '22AAAAA0000A1Z5',
      gstinVisible: true,
      note: 'Keep dry',
      logoUri: 'file:///docs/logo.png',
      upiId: 'shop@upi',
      slipPrefix: 'INV',
    });
    expect(profile.hideFlags).toEqual({
      ...DEFAULT_SLIP_HIDE_FLAGS,
      note: true,
      buyer: true,
    });

    expect(
      normalizeSlipProfile({
        paymentMode: 'bitcoin',
        logoUri: '   ',
        gstinVisible: 'true',
        slipPrefix: '***',
      }),
    ).toMatchObject({
      paymentMode: 'cash',
      logoUri: null,
      gstinVisible: false,
      slipPrefix: DEFAULT_SLIP_PROFILE.slipPrefix,
    });
  });

  it('parses and serializes safely, filling missing fields with defaults', () => {
    expect(parseSlipProfile(null)).toEqual(DEFAULT_SLIP_PROFILE);
    expect(parseSlipProfile('')).toEqual(DEFAULT_SLIP_PROFILE);
    expect(parseSlipProfile('{bad json')).toEqual(DEFAULT_SLIP_PROFILE);
    expect(parseSlipProfile(JSON.stringify({ shopName: 'Shop', paymentMode: 'card' }))).toMatchObject({
      shopName: 'Shop',
      paymentMode: 'card',
      slipPrefix: 'SL',
      hideFlags: DEFAULT_SLIP_HIDE_FLAGS,
    });

    const original = normalizeSlipProfile({
      shopName: 'Sharma Store',
      shopAddress: 'MG Road',
      paymentMode: 'upi',
      gstin: '22aaaaa0000a1z5',
      gstinVisible: true,
      upiId: 'shop@upi',
      slipPrefix: 'inv-26',
      hideFlags: { time: true, upiQr: true },
    });
    const raw = serializeSlipProfile(original);
    expect(parseSlipProfile(raw)).toEqual(original);
    expect(parseSlipProfile(JSON.stringify(original))).toEqual(original);
  });
});
