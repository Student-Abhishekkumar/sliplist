import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { ErrorBanner } from '../components/ErrorBanner';
import { PastePreview } from '../components/PastePreview';
import { ContentContainer, Screen } from '../components/Screen';
import { TextField } from '../components/TextField';
import { useLanguage } from '../hooks/useLanguage';
import { t, tCount } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { buildPasteDraft, usePasteDraftStore } from '../store/usePasteDraftStore';
import { useTripStore } from '../store/useTripStore';
import { colors, monoFont, notebook, radius, spacing, textStyles } from '../theme';
import { isValidIsoDate, todayIso } from '../utils/date';
import { logWarning } from '../utils/errors';
import { parsePastedList } from '../utils/pasteParser';
import { cleanName } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'PasteList'>;

interface ClipboardNotice {
  tone: 'muted' | 'error';
  message: string;
}

/**
 * Paste-to-List: a large paste box with a live preview. Nothing is written to
 * the database here — "Create list" only builds an in-memory draft that opens
 * on the normal People/Items screen for review and confirmation.
 */
export function PasteListScreen({ navigation, route }: Props) {
  useLanguage();

  const tripId = route.params?.tripId;
  const initialTitle = route.params?.initialTitle;
  const initialDate = route.params?.initialDate;
  const initialText = route.params?.initialText;

  const activeTrip = useTripStore((state) => state.activeTrip);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const error = useTripStore((state) => state.error);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const catalogNames = useTripStore((state) => state.catalogNames);
  const loadCatalogNames = useTripStore((state) => state.loadCatalogNames);
  const clearError = useTripStore((state) => state.clearError);
  const setDraft = usePasteDraftStore((state) => state.setDraft);

  const [text, setText] = useState(() => initialText ?? '');
  const [clipboardNotice, setClipboardNotice] = useState<ClipboardNotice | null>(null);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      clearError();
      void loadCatalogNames();
      if (tripId) void loadTrip(tripId);
    }, [clearError, loadCatalogNames, loadTrip, tripId]),
  );

  const targetTrip = tripId && activeTrip?.trip.id === tripId ? activeTrip : null;
  const knownPeople = useMemo(
    () => (targetTrip ? targetTrip.people.map((person) => person.name) : []),
    [targetTrip],
  );
  const defaultPersonName = t('paste.me');

  const parsed = useMemo(
    () =>
      parsePastedList(text, {
        catalog: catalogNames,
        knownPeople,
        defaultPersonName,
      }),
    [text, catalogNames, knownPeople, defaultPersonName],
  );

  const peopleCount = parsed.people.length;
  const totalItems = parsed.people.reduce((sum, person) => sum + person.items.length, 0);
  const hasText = text.trim().length > 0;
  const targetReady = !tripId || targetTrip !== null;
  const canCreate = totalItems > 0 && targetReady;

  const handleChangeText = useCallback(
    (value: string) => {
      setText(value);
      if (clipboardNotice) setClipboardNotice(null);
    },
    [clipboardNotice],
  );

  const handlePasteClipboard = useCallback(async () => {
    try {
      const value = await Clipboard.getStringAsync();
      if (value.trim().length === 0) {
        setClipboardNotice({ tone: 'muted', message: t('paste.clipboardEmpty') });
        return;
      }
      setText(value);
      setClipboardNotice(null);
    } catch (clipboardError) {
      logWarning('clipboard', clipboardError);
      setClipboardNotice({ tone: 'error', message: t('paste.clipboardError') });
    }
  }, []);

  const handleCreate = useCallback(() => {
    if (!canCreate) return;
    const isExistingTrip = Boolean(tripId);
    const title = isExistingTrip
      ? (targetTrip?.trip.title ?? '')
      : cleanName(initialTitle ?? '') || t('paste.defaultTitle');
    const date = isExistingTrip
      ? (targetTrip?.trip.date ?? todayIso())
      : initialDate && isValidIsoDate(initialDate)
        ? initialDate
        : todayIso();

    const draft = buildPasteDraft({
      targetTripId: tripId ?? null,
      targetTripTitle: targetTrip?.trip.title ?? '',
      title,
      date,
      parsed,
    });
    setDraft(draft);
    navigation.navigate('TripDetail', { draftId: draft.id });
  }, [canCreate, tripId, targetTrip, initialTitle, initialDate, parsed, setDraft, navigation]);

  const subtitle = targetTrip
    ? t('paste.subtitleForTrip', { title: targetTrip.trip.title })
    : t('paste.subtitle');

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('paste.title')}
        subtitle={subtitle}
        onBack={() => navigation.goBack()}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onScroll={header.onScroll}
          scrollEventThrottle={16}
        >
          <ContentContainer style={styles.content}>
            {error ? (
              <ErrorBanner
                message={error}
                onRetry={
                  tripId && !detailLoading ? () => void loadTrip(tripId) : undefined
                }
                onDismiss={clearError}
              />
            ) : null}

            <TextField
              label={t('paste.inputLabel')}
              placeholder={t('paste.placeholder')}
              value={text}
              onChangeText={handleChangeText}
              helper={t('paste.inputHelper')}
              multiline
              autoCapitalize="sentences"
              autoCorrect={false}
              inputStyle={styles.pasteInput}
              testID="paste-input"
            />

            <Button
              label={t('paste.clipboardButton')}
              variant="secondary"
              icon="clipboard-outline"
              onPress={() => void handlePasteClipboard()}
              testID="paste-clipboard"
            />

            {clipboardNotice ? (
              <View
                style={[
                  styles.notice,
                  clipboardNotice.tone === 'error' && styles.noticeError,
                ]}
                accessibilityLiveRegion="polite"
              >
                <Ionicons
                  name={
                    clipboardNotice.tone === 'error'
                      ? 'warning-outline'
                      : 'information-circle-outline'
                  }
                  size={18}
                  color={clipboardNotice.tone === 'error' ? colors.danger : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.noticeText,
                    clipboardNotice.tone === 'error' && styles.noticeTextError,
                  ]}
                >
                  {clipboardNotice.message}
                </Text>
              </View>
            ) : null}

            <View style={styles.previewSection}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>{t('paste.previewTitle')}</Text>
                {totalItems > 0 ? (
                  <Text style={styles.summaryText}>
                    {tCount('paste.peopleCount', peopleCount)} ·{' '}
                    {tCount('paste.itemsCount', totalItems)}
                  </Text>
                ) : null}
              </View>

              {!hasText ? (
                <Card style={styles.previewEmpty}>
                  <Ionicons name="sparkles-outline" size={28} color={colors.accent} />
                  <Text style={styles.previewEmptyTitle}>{t('paste.previewEmptyTitle')}</Text>
                  <Text style={styles.previewEmptyMessage}>{t('paste.previewEmptyMessage')}</Text>
                </Card>
              ) : totalItems === 0 && parsed.unassigned.length === 0 ? (
                <Card style={styles.previewEmpty}>
                  <Ionicons name="search-outline" size={28} color={colors.textMuted} />
                  <Text style={styles.previewEmptyTitle}>{t('paste.noItemsTitle')}</Text>
                  <Text style={styles.previewEmptyMessage}>{t('paste.noItemsMessage')}</Text>
                </Card>
              ) : (
                <>
                  {totalItems === 0 ? (
                    <Card style={styles.previewEmpty}>
                      <Ionicons name="search-outline" size={28} color={colors.textMuted} />
                      <Text style={styles.previewEmptyTitle}>{t('paste.noItemsTitle')}</Text>
                      <Text style={styles.previewEmptyMessage}>{t('paste.noItemsMessage')}</Text>
                    </Card>
                  ) : null}
                  <PastePreview parsed={parsed} />
                </>
              )}
            </View>
          </ContentContainer>
        </ScrollView>

        <BottomDock>
          <Button
            label={t('paste.createList')}
            icon="arrow-forward-circle-outline"
            onPress={handleCreate}
            disabled={!canCreate}
            testID="paste-create"
          />
        </BottomDock>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  pasteInput: {
    minHeight: 190,
    fontSize: 15,
    lineHeight: 22,
    paddingTop: spacing.md,
    fontFamily: monoFont,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  noticeError: {
    backgroundColor: colors.dangerMuted,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  noticeText: {
    flex: 1,
    minWidth: 0,
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  noticeTextError: {
    color: colors.danger,
  },
  previewSection: {
    marginTop: spacing.sm,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  sectionLabel: {
    ...textStyles.label,
    maxWidth: '100%',
    color: colors.accent,
    fontWeight: '700',
    alignSelf: 'flex-start',
    backgroundColor: notebook.highlight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  summaryText: {
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  previewEmpty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  previewEmptyTitle: {
    ...textStyles.heading,
    textAlign: 'center',
  },
  previewEmptyMessage: {
    ...textStyles.secondary,
    textAlign: 'center',
  },
});
