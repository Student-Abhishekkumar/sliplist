import { DarkTheme, type Theme } from '@react-navigation/native';
import { Platform, StyleSheet } from 'react-native';

export { receiptColors } from './receipt';

/**
 * SlipList is dark-only by design. There is intentionally no light palette.
 * High contrast values are chosen to stay readable in bright shop lighting.
 */
export const colors = {
  background: '#000000',
  backgroundElevated: '#0A0A0A',
  surface: '#141414',
  surfaceHigh: '#1C1C1C',
  surfacePressed: '#242424',
  border: '#262626',
  borderSubtle: '#1A1A1A',
  divider: '#1F1F1F',

  accent: '#2DD4BF',
  accentPressed: '#14B8A6',
  accentMuted: 'rgba(45, 212, 191, 0.14)',
  accentBorder: 'rgba(45, 212, 191, 0.35)',
  onAccent: '#042F2E',

  textPrimary: '#F5F5F5',
  textSecondary: '#A3A3A3',
  textMuted: '#737373',
  textDisabled: '#525252',

  danger: '#F87171',
  dangerMuted: 'rgba(248, 113, 113, 0.12)',
  dangerBorder: 'rgba(248, 113, 113, 0.35)',
  success: '#4ADE80',
  warning: '#FBBF24',

  overlay: 'rgba(0, 0, 0, 0.72)',
  scrim: 'rgba(0, 0, 0, 0.6)',
  transparent: 'transparent',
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
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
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

/**
 * Shared text presets. Screens combine these with layout styles so typography
 * stays consistent across the app.
 */
export const textStyles = StyleSheet.create({
  display: {
    color: colors.textPrimary,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  heading: {
    color: colors.textPrimary,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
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
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
});

export const navigationTheme: Theme = {
  ...DarkTheme,
  dark: true,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.backgroundElevated,
    text: colors.textPrimary,
    border: colors.divider,
    notification: colors.accent,
  },
};
