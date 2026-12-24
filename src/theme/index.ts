import { DefaultTheme, type Theme } from '@react-navigation/native';
import { Platform, StyleSheet } from 'react-native';

export { receiptColors } from './receipt';

/**
 * SlipList palette (Sunset Pop): warm cream paper, soft white glass surfaces,
 * deep rose primary ink and burnt-orange structure accents. Rose is reserved
 * for primary actions, selection and focus; orange carries secondary controls
 * and metadata. Coral/rose/amber gradients are used only for heroes, primary
 * buttons and the floating glass tab highlight. All text pairs meet WCAG AA
 * (4.5:1) on their surfaces. Print/receipt colours live in `receipt.ts`.
 */
export const colors = {
  background: '#FFF6EC',
  backgroundElevated: '#FFFDF8',
  surface: '#FFFDF8',
  surfaceHigh: '#FFEFE0',
  surfacePressed: '#FFE3D3',
  border: '#F3DFCE',
  borderSubtle: '#F7EADB',
  divider: '#F9EEDF',

  accent: '#BE123C',
  accentPressed: '#9F1239',
  accentMuted: 'rgba(190, 18, 60, 0.08)',
  accentBorder: 'rgba(190, 18, 60, 0.28)',
  onAccent: '#FFFFFF',

  structure: '#C2410C',
  structureMuted: 'rgba(194, 65, 12, 0.08)',
  structureBorder: 'rgba(194, 65, 12, 0.28)',

  textPrimary: '#1D1235',
  textSecondary: '#564E70',
  textMuted: '#6E5F74',
  textDisabled: '#B3ABC6',

  danger: '#D92D4B',
  dangerMuted: 'rgba(217, 45, 75, 0.08)',
  dangerBorder: 'rgba(217, 45, 75, 0.28)',
  success: '#14663F',
  successMuted: 'rgba(20, 102, 63, 0.08)',
  successBorder: 'rgba(20, 102, 63, 0.28)',
  warning: '#8A5A00',
  warningMuted: 'rgba(138, 90, 0, 0.10)',
  warningBorder: 'rgba(138, 90, 0, 0.28)',

  overlay: 'rgba(29, 18, 53, 0.62)',
  scrim: 'rgba(29, 18, 53, 0.42)',
  shadow: '#7C2D12',
  transparent: 'transparent',
} as const;

/** Sunset Pop gradient stops (coral → rose → amber) for heroes and primary actions. */
export const sunsetGradient = ['#FF6B35', '#F43F5E', '#FFB03A'] as const;
/** Deep stops where white text must stay readable (gradient start / solid pills). */
export const sunsetGradientDeep = ['#BE123C', '#F43F5E', '#FF8A3D'] as const;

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
