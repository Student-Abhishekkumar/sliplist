import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { ContentContainer, Screen } from '../components/Screen';
import { SlipLogoPicker } from '../components/SlipLogoPicker';
import { SlipVisibilityToggles } from '../components/SlipVisibilityToggles';
import { TextField } from '../components/TextField';
import { PAYMENT_MODES, type SlipHideFlags } from '../db/models';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';
import { useSlipStore } from '../store/useSlipStore';
import { colors, monoFont, notebook, radius, spacing, textStyles } from '../theme';
import {
  formatSlipNo,
  normalizeSlipPrefix,
  normalizeSlipProfile,
  PAYMENT_MODE_KEYS,
  type SlipProfile,
} from '../utils/slipProfile';

const APP_VERSION = '1.0.0';

type ProfileNotice = 'saved' | null;
type NumberingNotice = 'prefixSaved' | 'resetDone' | null;

function filterPrefixInput(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
}

function cloneProfile(profile: SlipProfile): SlipProfile {
  return { ...profile, hideFlags: { ...profile.hideFlags } };
}

/**
 * Settings: reusable slip profile (shop/buyer/payment/UPI/logo/visibility) and
 * slip-number prefix + counter reset. Profile edits use a local draft saved
 * explicitly; the About card stays at the bottom.
 */
export function SettingsScreen() {
  useLanguage();

  const profile = useSettingsStore((state) => state.slipProfile);
  const updateSlipProfile = useSettingsStore((state) => state.updateSlipProfile);

  const counter = useSlipStore((state) => state.counter);
  const counterLoaded = useSlipStore((state) => state.counterLoaded);
  const counterSaving = useSlipStore((state) => state.counterSaving);
  const counterError = useSlipStore((state) => state.counterError);
  const loadSlipCounter = useSlipStore((state) => state.loadSlipCounter);
  const resetSlipCounter = useSlipStore((state) => state.resetSlipCounter);
  const clearCounterError = useSlipStore((state) => state.clearCounterError);

  const [draft, setDraft] = useState<SlipProfile>(() => cloneProfile(profile));
  const [profileNotice, setProfileNotice] = useState<ProfileNotice>(null);
  const [prefixInput, setPrefixInput] = useState(() => profile.slipPrefix);
  const [numberingNotice, setNumberingNotice] = useState<NumberingNotice>(null);
  const [numberingError, setNumberingError] = useState<string | null>(null);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      void loadSlipCounter();
    }, [loadSlipCounter]),
  );

  // Keep the prefix field in sync if the saved prefix changes elsewhere.
  useEffect(() => {
    setPrefixInput(profile.slipPrefix);
  }, [profile.slipPrefix]);

  const normalizedDraft = useMemo(() => normalizeSlipProfile(draft), [draft]);
  const normalizedProfile = useMemo(() => normalizeSlipProfile(profile), [profile]);
  const profileDirty = useMemo(
    () => JSON.stringify(normalizedDraft) !== JSON.stringify(normalizedProfile),
    [normalizedDraft, normalizedProfile],
  );

  const normalizedPrefixInput = normalizeSlipPrefix(prefixInput);
  const prefixDirty = normalizedPrefixInput !== profile.slipPrefix;
  const nextSlipLabel = formatSlipNo(profile.slipPrefix, counter?.nextNumber ?? 1);

  const update = <K extends keyof SlipProfile>(key: K, value: SlipProfile[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setProfileNotice(null);
  };

  const updateHideFlag = (key: keyof SlipHideFlags, hidden: boolean) => {
    setDraft((previous) => ({
      ...previous,
      hideFlags: { ...previous.hideFlags, [key]: hidden },
    }));
    setProfileNotice(null);
  };

  const handleSaveProfile = () => {
    const next = normalizeSlipProfile(draft);
    updateSlipProfile(next);
    setDraft(cloneProfile(next));
    setProfileNotice('saved');
  };

  const handlePrefixChange = (value: string) => {
    setPrefixInput(filterPrefixInput(value));
    setNumberingNotice(null);
    setNumberingError(null);
    clearCounterError();
  };

  const handleSavePrefix = () => {
    const next = normalizeSlipPrefix(prefixInput);
    updateSlipProfile({ slipPrefix: next });
    setDraft((previous) => ({ ...previous, slipPrefix: next }));
    setPrefixInput(next);
    setNumberingNotice('prefixSaved');
    setNumberingError(null);
  };

  const runResetCounter = async (prefix: string) => {
    setNumberingNotice(null);
    setNumberingError(null);
    const result = await resetSlipCounter(prefix);
    if (result) {
      // Only adopt the typed prefix once the counter reset actually succeeded.
      if (prefix !== profile.slipPrefix) {
        updateSlipProfile({ slipPrefix: prefix });
        setDraft((previous) => ({ ...previous, slipPrefix: prefix }));
      }
      setPrefixInput(prefix);
      setNumberingNotice('resetDone');
    } else {
      setNumberingError(useSlipStore.getState().counterError ?? t('settings.resetError'));
    }
  };

  const confirmResetCounter = () => {
    if (counterSaving) return;
    const prefix = normalizeSlipPrefix(prefixInput);
    Alert.alert(
      t('settings.resetNumberingTitle'),
      t('settings.resetNumberingMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.resetNumberingConfirm'),
          style: 'destructive',
          onPress: () => {
            void runResetCounter(prefix);
          },
        },
      ],
      { cancelable: true },
    );
  };

  return (
    <Screen>
      <CollapsibleHeader control={header} title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={16}
      >
        <ContentContainer style={styles.content}>
          <Card style={styles.sectionCard}>
            <View style={styles.cardHeader}>
              <View style={styles.iconWrap}>
                <Ionicons name="storefront-outline" size={22} color={colors.accent} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle}>{t('settings.profileTitle')}</Text>
                <Text style={styles.hint}>{t('settings.profileHint')}</Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>{t('slip.shopSection')}</Text>
            <TextField
              label={t('slip.shopName')}
              value={draft.shopName}
              onChangeText={(value) => update('shopName', value)}
              placeholder={t('slip.shopNamePlaceholder')}
              maxLength={120}
            />
            <TextField
              label={t('slip.shopAddress')}
              value={draft.shopAddress}
              onChangeText={(value) => update('shopAddress', value)}
              placeholder={t('slip.shopAddressPlaceholder')}
              maxLength={240}
              multiline
              inputStyle={styles.compactMultiline}
            />
            <TextField
              label={t('slip.shopPhone')}
              value={draft.shopPhone}
              onChangeText={(value) => update('shopPhone', value)}
              placeholder={t('slip.shopPhonePlaceholder')}
              keyboardType="phone-pad"
              maxLength={40}
            />

            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>{t('settings.buyerSection')}</Text>
            <Text style={styles.sectionHint}>{t('slip.buyerHint')}</Text>
            <TextField
              label={t('slip.buyerName')}
              value={draft.buyerName}
              onChangeText={(value) => update('buyerName', value)}
              placeholder={t('slip.buyerNamePlaceholder')}
              maxLength={120}
            />
            <TextField
              label={t('slip.buyerPhone')}
              value={draft.buyerPhone}
              onChangeText={(value) => update('buyerPhone', value)}
              placeholder={t('slip.buyerPhonePlaceholder')}
              keyboardType="phone-pad"
              maxLength={40}
            />

            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>{t('settings.paymentSection')}</Text>
            <View>
              <Text style={styles.fieldLabel}>{t('slip.paymentMode')}</Text>
              <View style={styles.chipWrap}>
                {PAYMENT_MODES.map((mode) => (
                  <Chip
                    key={mode}
                    label={t(PAYMENT_MODE_KEYS[mode])}
                    selected={draft.paymentMode === mode}
                    onPress={() => update('paymentMode', mode)}
                  />
                ))}
              </View>
            </View>

            <TextField
              label={t('settings.upiId')}
              value={draft.upiId}
              onChangeText={(value) => update('upiId', value)}
              placeholder={t('settings.upiIdPlaceholder')}
              helper={t('settings.upiHelper')}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              maxLength={120}
            />

            <TextField
              label={t('slip.gstin')}
              value={draft.gstin}
              onChangeText={(value) => update('gstin', value.toUpperCase())}
              placeholder={t('slip.gstinPlaceholder')}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
            />

            <TextField
              label={t('slip.note')}
              value={draft.note}
              onChangeText={(value) => update('note', value)}
              placeholder={t('slip.notePlaceholder')}
              maxLength={300}
              multiline
              inputStyle={styles.compactMultiline}
            />

            <SlipLogoPicker
              value={draft.logoUri}
              onChange={(uri) => update('logoUri', uri)}
              helper={t('logo.hint')}
            />

            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>{t('settings.showOnSlipTitle')}</Text>
            <Text style={styles.sectionHint}>{t('settings.showOnSlipHint')}</Text>
            <SlipVisibilityToggles
              hideFlags={draft.hideFlags}
              gstinVisible={draft.gstinVisible}
              onChangeHideFlag={updateHideFlag}
              onToggleGstin={(visible) => update('gstinVisible', visible)}
              hasUpiId={draft.upiId.trim().length > 0}
            />

            {profileNotice === 'saved' ? (
              <Text style={styles.success} accessibilityLiveRegion="polite">
                {t('settings.profileSaved')}
              </Text>
            ) : null}
            <Button
              label={t('settings.saveProfile')}
              icon="save-outline"
              onPress={handleSaveProfile}
              disabled={!profileDirty}
            />
          </Card>

          <Card style={styles.sectionCard}>
            <View style={styles.cardHeader}>
              <View style={styles.iconWrap}>
                <Ionicons name="pricetag-outline" size={22} color={colors.accent} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={styles.cardTitle}>{t('settings.numberingTitle')}</Text>
                <Text style={styles.hint}>{t('settings.numberingHint')}</Text>
              </View>
            </View>

            <View style={styles.nextSlipBox}>
              <Text style={styles.fieldLabel}>{t('settings.nextSlip')}</Text>
              <Text style={styles.nextSlipValue}>
                {counterLoaded || counter ? nextSlipLabel : '…'}
              </Text>
            </View>

            <TextField
              label={t('settings.prefixLabel')}
              value={prefixInput}
              onChangeText={handlePrefixChange}
              onBlur={() => setPrefixInput(normalizeSlipPrefix(prefixInput))}
              placeholder={t('settings.prefixPlaceholder')}
              helper={t('settings.prefixHelper')}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={12}
            />

            {numberingNotice === 'prefixSaved' ? (
              <Text style={styles.success} accessibilityLiveRegion="polite">
                {t('settings.prefixSaved')}
              </Text>
            ) : null}
            {numberingNotice === 'resetDone' ? (
              <Text style={styles.success} accessibilityLiveRegion="polite">
                {t('settings.resetDone')}
              </Text>
            ) : null}
            {numberingError ?? counterError ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {numberingError ?? counterError}
              </Text>
            ) : null}

            <Button
              label={t('settings.savePrefix')}
              variant="secondary"
              icon="save-outline"
              onPress={handleSavePrefix}
              disabled={!prefixDirty || counterSaving}
            />

            <View style={styles.divider} />
            <Button
              label={t('settings.resetNumbering')}
              variant="danger"
              icon="refresh-outline"
              onPress={confirmResetCounter}
              loading={counterSaving}
              disabled={counterSaving}
            />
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
    paddingBottom: spacing.xxxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  sectionCard: {
    gap: spacing.lg,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: notebook.highlight,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cardTitle: {
    ...textStyles.heading,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  sectionTitle: {
    ...textStyles.label,
    color: colors.accent,
    fontWeight: '700',
  },
  sectionHint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: -spacing.sm,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  compactMultiline: {
    minHeight: 76,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  nextSlipBox: {
    backgroundColor: notebook.highlight,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 2.5,
    borderBottomColor: colors.accentBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  nextSlipValue: {
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
  },
  success: {
    color: colors.success,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  aboutCard: {
    gap: spacing.md,
  },
  body: {
    ...textStyles.secondary,
    flex: 1,
    minWidth: 0,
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
