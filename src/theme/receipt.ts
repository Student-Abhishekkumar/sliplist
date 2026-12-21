/**
 * Anime-pop receipt palette shared by the in-app SlipPaper preview and the
 * printable HTML export (slipHtml.ts). Kept free of React Native imports so
 * the pure HTML renderer and Jest tests can use the exact same colours.
 */
export const receiptColors = {
  paper: '#FFFBFD',
  panel: '#FFE8F3',
  border: '#B79BE3',
  rowBorder: '#EBD7F2',
  ink: '#241B4B',
  muted: '#51467A',
  faint: '#6B5F8C',
  accent: '#CC1F5A',
  negative: '#B3163F',
  qrTile: '#FFFFFF',
  qrInk: '#241B4B',
  noteText: '#3B3168',
} as const;
