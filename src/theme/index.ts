import { DefaultTheme, type Theme } from '@react-navigation/native';
import { Platform, StyleSheet } from 'react-native';

export { receiptColors } from './receipt';

/**
 * SlipList palette (matched light theme): warm cream background, pure
 * white surfaces, one neutral border/text family, solid rose accent with
 * orange structure. No gradients anywhere in the UI — flat solid colours
 * with layered elevation shadows carry the depth. All text pairs meet
 * WCAG AA (4.5:1) on their surfaces. Print/receipt colours live in
 * `receipt.ts`.
 */
export const colors = {
  background: '#FFF8F0',
  backgroundElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHigh: '#FFF1E6',
  surfacePressed: '#FFE4D3',
  border: '#E4E4E7',
  borderSubtle: '#ECECF1',
  divider: '#F1F1F4',

  accent: '#E11D48',
  accentPressed: '#BE123C',
  accentMuted: 'rgba(225, 29, 72, 0.08)',
  accentBorder: 'rgba(225, 29, 72, 0.28)',
  onAccent: '#FFFFFF',

  structure: '#EA580C',
  structureMuted: 'rgba(234, 88, 12, 0.09)',
  structureBorder: 'rgba(234, 88, 12, 0.32)',

  textPrimary: '#18181B',
  textSecondary: '#3F3F46',
  textMuted: '#71717A',
  textDisabled: '#A1A1AA',

  danger: '#DC2626',
  dangerMuted: 'rgba(220, 38, 38, 0.08)',
  dangerBorder: 'rgba(220, 38, 38, 0.28)',
  success: '#16A34A',
  successMuted: 'rgba(22, 163, 74, 0.10)',
  successBorder: 'rgba(22, 163, 74, 0.30)',
  warning: '#92400E',
  warningMuted: 'rgba(146, 64, 14, 0.10)',
  warningBorder: 'rgba(146, 64, 14, 0.28)',

  overlay: 'rgba(24, 24, 27, 0.62)',
  scrim: 'rgba(24, 24, 27, 0.42)',
  shadow: '#18181B',
  transparent: 'transparent',
} as const;

/** Solid accent stops kept for callers that still import the old names. */
export const sunsetGradient = ['#F97316', '#F43F5E', '#F43F5E'] as const;
/** Kept for compatibility; UI surfaces now use solid `colors.accent`. */
export const sunsetGradientDeep = ['#E11D48', '#E11D48', '#E11D48'] as const;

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
  rule: 'rgba(190, 18, 60, 0.08)',
  marginRule: 'rgba(190, 18, 60, 0.24)',
  highlight: '#FFE4E6',
  tape: '#FFD6C2',
} as const;

/** Soft backdrop glow palette (kept under the legacy `anime` export name). */
export const anime = {
  ink: '#1D1235',
  pink: '#F43F5E',
  violet: '#FF6B35',
  sky: '#FFB03A',
  lemon: '#FFD66B',
  blush: '#FFB7D5',
  skyGlow: 'rgba(255, 176, 58, 0.12)',
  blushGlow: 'rgba(244, 63, 94, 0.14)',
  sparkle: 'rgba(255, 138, 61, 0.80)',
} as const;

/** Soft elevation presets (cards float gently instead of hard offset blocks). */
export const shadows = {
  card: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  raised: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  dock: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  sheet: {
    shadowColor: colors.shadow,
    shadowOpacity: 0.22,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 16 },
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
