import { DefaultTheme, type Theme } from '@react-navigation/native';
import { Platform, StyleSheet } from 'react-native';

export { receiptColors } from './receipt';

/**
 * Anime-pop palette: sakura cream paper, bright white panels with deep indigo
 * "cel" outlines, deep-pink action ink, violet structure and lemon highlights.
 * Pink is reserved for primary actions, selection and focus; violet/indigo
 * carries rules, panels and secondary controls. All text pairs below meet
 * WCAG AA (4.5:1) on their surfaces.
 */
export const colors = {
  background: '#FFF3F8',
  backgroundElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHigh: '#F2ECFF',
  surfacePressed: '#E4DBFF',
  border: '#3B2A6B',
  borderSubtle: '#DDD1F5',
  divider: '#CBBEEC',

  accent: '#CC1F5A',
  accentPressed: '#A81447',
  accentMuted: 'rgba(204, 31, 90, 0.10)',
  accentBorder: 'rgba(204, 31, 90, 0.40)',
  onAccent: '#FFFFFF',

  structure: '#5B4BD6',
  structureMuted: 'rgba(91, 75, 214, 0.10)',
  structureBorder: 'rgba(91, 75, 214, 0.38)',

  textPrimary: '#241B4B',
  textSecondary: '#51467A',
  textMuted: '#6B5F8C',
  textDisabled: '#A79BC4',

  danger: '#D92D4B',
  dangerMuted: 'rgba(217, 45, 75, 0.10)',
  dangerBorder: 'rgba(217, 45, 75, 0.35)',
  success: '#0B7A6B',
  successMuted: 'rgba(11, 122, 107, 0.10)',
  successBorder: 'rgba(11, 122, 107, 0.35)',
  warning: '#9A5B00',
  warningMuted: 'rgba(154, 91, 0, 0.12)',
  warningBorder: 'rgba(154, 91, 0, 0.35)',

  overlay: 'rgba(36, 27, 75, 0.62)',
  scrim: 'rgba(36, 27, 75, 0.48)',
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

/** Decorative anime-sketchbook accents (rules, margin, highlighter, tape). */
export const notebook = {
  rule: 'rgba(108, 92, 231, 0.14)',
  marginRule: 'rgba(108, 92, 231, 0.55)',
  highlight: '#FFE45E',
  tape: '#FFC2DE',
} as const;

/** Extra anime palette used for backdrop glows and sparkle decorations. */
export const anime = {
  ink: '#241B4B',
  pink: '#FF3D7F',
  violet: '#5B4BD6',
  sky: '#39C5FF',
  lemon: '#FFE45E',
  blush: '#FFB7D5',
  skyGlow: 'rgba(57, 197, 255, 0.14)',
  blushGlow: 'rgba(255, 183, 213, 0.24)',
  sparkle: 'rgba(255, 228, 94, 0.85)',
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
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 26,
  pill: 999,
} as const;

export const layout = {
  screenPadding: spacing.lg,
  touchTarget: 48,
  maxContentWidth: 680,
} as const;

export const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

/** Bold display sans used for anime-panel headings and screen titles. */
export const headingFont = Platform.select({
  ios: 'AvenirNext-Bold',
  android: 'sans-serif-condensed',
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
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    fontStyle: 'italic',
    letterSpacing: 0.1,
  },
  title: {
    color: colors.textPrimary,
    fontFamily: headingFont,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    fontStyle: 'italic',
    letterSpacing: 0.1,
  },
  heading: {
    color: colors.textPrimary,
    fontFamily: headingFont,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '800',
    fontStyle: 'italic',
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
    letterSpacing: 0.3,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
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
