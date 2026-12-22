/**
 * SlipList receipt palette shared by the in-app SlipPaper preview and the
 * printable HTML export (slipHtml.ts). Kept free of React Native imports so
 * the pure HTML renderer and Jest tests can use the exact same colours.
 */
export const receiptColors = {
  paper: '#FFFDFB',
  panel: '#FFF1F5',
  border: '#E7DDEB',
  rowBorder: '#F2EAF4',
  ink: '#211B35',
  muted: '#564E70',
  faint: '#6E6686',
  accent: '#CC1F5A',
  negative: '#B3163F',
  qrTile: '#FFFFFF',
  qrInk: '#211B35',
  noteText: '#3B3355',
} as const;
