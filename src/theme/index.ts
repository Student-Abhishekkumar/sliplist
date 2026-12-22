import { DefaultTheme, type Theme } from '@react-navigation/native';
import { Platform, StyleSheet } from 'react-native';

export { receiptColors } from './receipt';

/**
 * SlipList palette: warm cream paper, clean white cards with soft hairline
 * borders, berry action ink and violet structure accents. Pink is reserved for
 * primary actions, selection and focus; violet carries secondary controls and
 * metadata. All text pairs below meet WCAG AA (4.5:1) on their surfaces.
 */
export const colors = {
  background: '#FBF8F5',
  backgroundElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHigh: '#F6F1FA',
  surfacePressed: '#ECE4F7',
  border: '#E9E1F2',
  borderSubtle: '#EFE9F6',
  divider: '#F0EAF5',

  accent: '#CC1F5A',
  accentPressed: '#A81447',
  accentMuted: 'rgba(204, 31, 90, 0.08)',
  accentBorder: 'rgba(204, 31, 90, 0.28)',
  onAccent: '#FFFFFF',

  structure: '#5B4BD6',
  structureMuted: 'rgba(91, 75, 214, 0.08)',
  structureBorder: 'rgba(91, 75, 214, 0.28)',

  textPrimary: '#211B35',
  textSecondary: '#564E70',
  textMuted: '#6E6686',
  textDisabled: '#B3ABC6',

  danger: '#D92D4B',
  dangerMuted: 'rgba(217, 45, 75, 0.08)',
  dangerBorder: 'rgba(217, 45, 75, 0.28)',
  success: '#0B7A6B',
  successMuted: 'rgba(11, 122, 107, 0.08)',
  successBorder: 'rgba(11, 122, 107, 0.28)',
  warning: '#9A5B00',
  warningMuted: 'rgba(154, 91, 0, 0.10)',
  warningBorder: 'rgba(154, 91, 0, 0.28)',

  overlay: 'rgba(33, 27, 53, 0.62)',
  scrim: 'rgba(33, 27, 53, 0.42)',
  shadow: '#2B1F5C',
  transparent: 'transparent',
} as const;

/**
 * Interaction-state tokens shared by Button, Chip, IconButton, ToggleRow and
 * TextField so pressed/disabled/focus feedback stays consistent everywhere.
 */
export const states = {
  pressedOpacity: 0.82,
  pressedScale: 0.98,
  disabledOpacity: 0.45,
  focusRingColor: colors.accent,
  focusRingWidth: 2,
  focusRingOffset: 2,
} as const;

/** Soft paper accents (highlight tint, rules, margin, tape). */
export const notebook = {
  rule: 'rgba(91, 75, 214, 0.08)',
  marginRule: 'rgba(204, 31, 90, 0.24)',
  highlight: '#FFE9F0',
  tape: '#FFD6E4',
} as const;

/** Soft backdrop glow palette (kept under the legacy `anime` export name). */
export const anime = {
  ink: '#211B35',
  pink: '#E63E77',
  violet: '#5B4BD6',
  sky: '#5AB8F5',
  lemon: '#FFD66B',
  blush: '#FFB7D5',
  skyGlow: 'rgba(90, 184, 245, 0.12)',
  blushGlow: 'rgba(255, 183, 213, 0.16)',
  sparkle: 'rgba(255, 214, 107, 0.80)',
} as const;

/** Soft elevation presets (cards float gently instead of hard offset blocks). */
export const shadows = {
  card: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  raised: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  dock: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -6 },
    elevation: 8,
  },
  sheet: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    elevation: 12,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 28,
  pill: 999,
} as const;

export const layout = {
  screenPadding: spacing.lg,
  touchTarget: 48,
  maxContentWidth: 760,
} as const;

export const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

/** Clean bold sans used for headings and screen titles. */
export const headingFont = Platform.select({
  ios: 'AvenirNext-Bold',
  android: 'sans-serif',
  default: 'sans-serif',
});

/**
 * Shared text presets. Screens combine these with layout styles so typography
 * stays consistent across the app.
 */
export const textStyles = StyleSheet.create({
  display: {
    color: colors.textPrimary,
    fontFamily: headingFont,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  title: {
    color: colors.textPrimary,
    fontFamily: headingFont,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  heading: {
    color: colors.textPrimary,
    fontFamily: headingFont,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  body: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
  },
  bodyStrong: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  secondary: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
  },
  caption: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});

export const navigationTheme: Theme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.backgroundElevated,
    text: colors.textPrimary,
    border: colors.divider,
    notification: colors.accent,
  },
};
