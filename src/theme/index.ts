import { DefaultTheme, type Theme } from '@react-navigation/native';
import { Platform, StyleSheet } from 'react-native';

export { receiptColors } from './receipt';

/**
 * Anime-pop palette: sakura cream paper, bright white panels with deep indigo
 * "cel" outlines, hot-pink action ink, violet rules and lemon highlights.
 * High contrast values stay readable in bright shop lighting.
 */
export const colors = {
  background: '#FFF3F8',
  backgroundElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceHigh: '#FFE7F2',
  surfacePressed: '#FFD2E4',
  border: '#3B2A6B',
  borderSubtle: '#ECD9F5',
  divider: '#D9C2EE',

  accent: '#FF3D7F',
  accentPressed: '#D92663',
  accentMuted: 'rgba(255, 61, 127, 0.12)',
  accentBorder: 'rgba(255, 61, 127, 0.42)',
  onAccent: '#FFFFFF',

  textPrimary: '#241B4B',
  textSecondary: '#51467A',
  textMuted: '#7D719E',
  textDisabled: '#ABA0C4',

  danger: '#D92D4B',
  dangerMuted: 'rgba(217, 45, 75, 0.10)',
  dangerBorder: 'rgba(217, 45, 75, 0.35)',
  success: '#0E9F8A',
  warning: '#C77700',
  warningMuted: 'rgba(199, 119, 0, 0.12)',
  warningBorder: 'rgba(199, 119, 0, 0.35)',

  overlay: 'rgba(36, 27, 75, 0.62)',
  scrim: 'rgba(36, 27, 75, 0.48)',
  shadow: '#2B1F5C',
  transparent: 'transparent',
} as const;

/** Decorative anime-sketchbook accents (rules, margin, highlighter, tape). */
export const notebook = {
  rule: 'rgba(124, 92, 255, 0.16)',
  marginRule: 'rgba(255, 61, 127, 0.55)',
  highlight: '#FFE45E',
  tape: '#FFC2DE',
} as const;

/** Extra anime palette used for backdrop glows and sparkle decorations. */
export const anime = {
  ink: '#241B4B',
  pink: '#FF3D7F',
  violet: '#6C5CE7',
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
