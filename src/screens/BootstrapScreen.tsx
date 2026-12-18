import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { t } from '../i18n';
import { colors, radius, spacing, textStyles } from '../theme';

interface BootstrapScreenProps {
  status: 'loading' | 'error';
  detail: string | null;
  onRetry: () => void;
}

/** Shown while SQLite opens/migrates, or if local storage fails to initialise. */
export function BootstrapScreen({ status, detail, onRetry }: BootstrapScreenProps) {
  if (status === 'loading') {
    return (
      <View style={styles.container}>
        <View style={styles.logoWrap}>
          <Ionicons name="receipt-outline" size={36} color={colors.accent} />
        </View>
        <Text style={styles.brand}>{t('app.name')}</Text>
        <Text style={styles.loadingText}>{t('bootstrap.loading')}</Text>
        <ActivityIndicator style={styles.spinner} color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.logoWrap, styles.errorIconWrap]}>
        <Ionicons name="warning-outline" size={34} color={colors.danger} />
      </View>
      <Text style={styles.errorTitle}>{t('bootstrap.errorTitle')}</Text>
      <Text style={styles.errorMessage}>{t('bootstrap.errorMessage')}</Text>
      {detail ? (
        <Text style={styles.detail} numberOfLines={4}>
          {detail}
        </Text>
      ) : null}
      <Button
        label={t('bootstrap.retry')}
        icon="refresh"
        onPress={onRetry}
        fullWidth={false}
        style={styles.retryButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
  },
  logoWrap: {
    width: 80,
    height: 80,
    borderRadius: radius.xxl,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  errorIconWrap: {
    backgroundColor: colors.dangerMuted,
    borderColor: colors.dangerBorder,
  },
  brand: {
    ...textStyles.display,
    marginBottom: spacing.sm,
  },
  loadingText: {
    ...textStyles.secondary,
  },
  spinner: {
    marginTop: spacing.xxl,
  },
  errorTitle: {
    ...textStyles.title,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  errorMessage: {
    ...textStyles.secondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  detail: {
    ...textStyles.caption,
    textAlign: 'center',
    marginTop: spacing.md,
    maxWidth: 320,
  },
  retryButton: {
    marginTop: spacing.xl,
  },
});
