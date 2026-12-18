import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card } from '../components/Card';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import { colors, radius, spacing, textStyles } from '../theme';

const APP_VERSION = '1.0.0';

/** Phase 1 settings placeholder: dark, honest about what is not built yet. */
export function SettingsScreen() {
  useLanguage();

  return (
    <Screen>
      <ContentContainer>
        <ScreenHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
      </ContentContainer>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ContentContainer style={styles.content}>
          <Card style={styles.heroCard}>
            <View style={styles.iconWrap}>
              <Ionicons name="options-outline" size={26} color={colors.accent} />
            </View>
            <Text style={textStyles.heading}>{t('settings.placeholderTitle')}</Text>
            <Text style={styles.body}>{t('settings.placeholderMessage')}</Text>
          </Card>

          <Card style={styles.aboutCard}>
            <Text style={styles.cardTitle}>{t('settings.aboutTitle')}</Text>
            <View style={styles.row}>
              <Ionicons name="cloud-offline-outline" size={20} color={colors.accent} />
              <Text style={styles.body}>{t('settings.aboutOffline')}</Text>
            </View>
            <Text style={styles.version}>{t('settings.version', { version: APP_VERSION })}</Text>
          </Card>
        </ContentContainer>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  heroCard: {
    gap: spacing.md,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    ...textStyles.secondary,
    flex: 1,
  },
  aboutCard: {
    gap: spacing.md,
  },
  cardTitle: {
    ...textStyles.label,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  version: {
    ...textStyles.caption,
  },
});
