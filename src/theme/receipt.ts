/**
 * Dark "store receipt" palette shared by the in-app SlipPaper preview and the
 * printable HTML export (slipHtml.ts). Kept free of React Native imports so the
 * pure HTML renderer and Jest tests can use the exact same colours.
 */
export const receiptColors = {
  paper: '#0D1114',
  panel: '#151C21',
  border: '#27323A',
  rowBorder: '#1B242A',
  ink: '#F2F5F4',
  muted: '#9AA7AC',
  faint: '#6C7A80',
  accent: '#2DD4BF',
  negative: '#F87171',
  qrTile: '#FFFFFF',
  qrInk: '#0B0F12',
  noteText: '#C7D0D3',
} as const;
