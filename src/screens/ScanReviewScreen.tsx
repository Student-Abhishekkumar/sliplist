import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { PastePreview } from '../components/PastePreview';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLanguage } from '../hooks/useLanguage';
import { t, tCount } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { buildPasteDraft, usePasteDraftStore } from '../store/usePasteDraftStore';
import { useScanStore } from '../store/useScanStore';
import { useTripStore } from '../store/useTripStore';
import { colors, notebook, radius, spacing, textStyles } from '../theme';
import { isValidIsoDate, todayIso } from '../utils/date';
import { parseScannedPages } from '../utils/scan';
import { cleanName } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'ScanReview'>;

/**
 * Mandatory Scan-to-List review: the original captured page sits beside the
 * parsed list (side by side on wide screens, original page first on phones).
 * "Continue to edit" builds the in-memory draft and opens the normal draft
 * editor; nothing is saved to SQLite until the draft is confirmed there.
 */
export function ScanReviewScreen({ navigation, route }: Props) {
  useLanguage();

  const scanId = route.params.scanId;
  const { width } = useWindowDimensions();
  const isWide = width >= 640;

  const session = useScanStore((state) => state.session);
  const activeTrip = useTripStore((state) => state.activeTrip);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const error = useTripStore((state) => state.error);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const catalogNames = useTripStore((state) => state.catalogNames);
  const loadCatalogNames = useTripStore((state) => state.loadCatalogNames);
  const clearError = useTripStore((state) => state.clearError);
  const setDraft = usePasteDraftStore((state) => state.setDraft);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [imageErrorUri, setImageErrorUri] = useState<string | null>(null);

  const sessionMatches = Boolean(session && session.id === scanId);
  const targetTripId = sessionMatches && session ? session.targetTripId : null;
  const pages = useMemo(
    () => (sessionMatches && session ? session.pages : []),
    [sessionMatches, session],
  );
  const targetTrip =
    targetTripId && activeTrip?.trip.id === targetTripId ? activeTrip : null;

  useFocusEffect(
    useCallback(() => {
      clearError();
      void loadCatalogNames();
      if (targetTripId) void loadTrip(targetTripId);
    }, [clearError, loadCatalogNames, loadTrip, targetTripId]),
  );

  useEffect(() => {
    if (selectedIndex >= pages.length && pages.length > 0) {
      setSelectedIndex(pages.length - 1);
    }
  }, [pages.length, selectedIndex]);

  const knownPeople = useMemo(
    () => (targetTrip ? targetTrip.people.map((person) => person.name) : []),
    [targetTrip],
  );
  const defaultPersonName = t('paste.me');

  const parsed = useMemo(
    () =>
      parseScannedPages(
        pages.map((page) => page.text),
        {
          catalog: catalogNames,
          knownPeople,
          defaultPersonName,
        },
      ),
    [pages, catalogNames, knownPeople, defaultPersonName],
  );
  const header = useCollapsibleHeader();

  if (!sessionMatches || !session) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader
            title={t('scan.reviewTitle')}
            onBack={() => navigation.goBack()}
          />
        </ContentContainer>
        <EmptyState
          icon="scan-outline"
          title={t('scan.sessionNotFoundTitle')}
          message={t('scan.sessionNotFoundMessage')}
          actionLabel={t('common.back')}
          actionIcon="arrow-back-outline"
          onAction={() => navigation.goBack()}
          style={styles.centered}
        />
      </Screen>
    );
  }

  const safeIndex = pages.length > 0 ? Math.min(selectedIndex, pages.length - 1) : 0;
  const selectedPage = pages[safeIndex];
  const hasPrev = safeIndex > 0;
  const hasNext = safeIndex < pages.length - 1;

  const totalItems = parsed.people.reduce((sum, person) => sum + person.items.length, 0);
  const targetReady = !targetTripId || targetTrip !== null;
  const canContinue = totalItems > 0 && targetReady;

  const headerSubtitle = targetTrip
    ? t('scan.subtitleForTrip', { title: targetTrip.trip.title })
    : tCount('scan.pageCount', pages.length);

  const handleContinue = () => {
    if (!canContinue) return;
    const isExistingTrip = Boolean(targetTripId);
    const title = isExistingTrip
      ? (targetTrip?.trip.title ?? '')
      : cleanName(session.initialTitle ?? '') || t('scan.defaultTitle');
    const date = isExistingTrip
      ? (targetTrip?.trip.date ?? todayIso())
      : session.initialDate && isValidIsoDate(session.initialDate)
        ? session.initialDate
        : todayIso();

    const draft = buildPasteDraft({
      targetTripId,
      targetTripTitle: targetTrip?.trip.title ?? '',
      title,
      date,
      parsed,
      scanPages: session.pages.map((page) => ({ id: page.id, uri: page.uri })),
    });
    setDraft(draft);
    navigation.replace('TripDetail', { draftId: draft.id });
  };

  const imagePanel = (
    <Card style={styles.imageCard}>
      <Text style={styles.sectionLabel}>{t('scan.sourceHeading')}</Text>
      {selectedPage ? (
        <>
          <View style={styles.pageFrame}>
            {imageErrorUri === selectedPage.uri ? (
              <View style={styles.imageFallback}>
                <Ionicons name="image-outline" size={28} color={colors.textMuted} />
                <Text style={styles.imageFallbackText}>{t('scan.pageImageFailed')}</Text>
              </View>
            ) : (
              <Image
                key={selectedPage.uri}
                source={{ uri: selectedPage.uri }}
                style={styles.pageImage}
                resizeMode="contain"
                accessibilityLabel={t('scan.pageImageLabel', { number: safeIndex + 1 })}
                onError={() => setImageErrorUri(selectedPage.uri)}
              />
            )}
          </View>

          <View style={styles.pageControls}>
            <IconButton
              icon="chevron-back"
              accessibilityLabel={t('scan.previousPage')}
              variant="surface"
              onPress={() => setSelectedIndex(safeIndex - 1)}
              disabled={!hasPrev}
            />
            <Text style={styles.pageCounter}>
              {t('scan.pageOf', { current: safeIndex + 1, total: pages.length })}
            </Text>
            <IconButton
              icon="chevron-forward"
              accessibilityLabel={t('scan.nextPage')}
              variant="surface"
              onPress={() => setSelectedIndex(safeIndex + 1)}
              disabled={!hasNext}
            />
          </View>

          {pages.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbRow}
            >
              {pages.map((page, index) => {
                const selected = index === safeIndex;
                return (
                  <Pressable
                    key={page.id}
                    onPress={() => setSelectedIndex(index)}
                    accessibilityRole="button"
                    accessibilityLabel={t('scan.pageLabel', { number: index + 1 })}
                    accessibilityState={{ selected }}
                    style={[styles.thumbButton, selected && styles.thumbButtonSelected]}
                  >
                    <Image
                      source={{ uri: page.uri }}
                      style={styles.thumbImage}
                      resizeMode="cover"
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </>
      ) : null}
    </Card>
  );

  const parsedPanel = (
    <View style={styles.parsedPanel}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>{t('scan.parsedHeading')}</Text>
        {totalItems > 0 ? (
          <Text style={styles.summaryText}>
            {tCount('paste.peopleCount', parsed.people.length)} ·{' '}
            {tCount('paste.itemsCount', totalItems)}
          </Text>
        ) : null}
      </View>

      {totalItems === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="search-outline" size={28} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>{t('scan.parsedEmptyTitle')}</Text>
          <Text style={styles.emptyMessage}>{t('scan.parsedEmptyMessage')}</Text>
        </Card>
      ) : null}

      {parsed.people.length > 0 || parsed.unassigned.length > 0 ? (
        <PastePreview parsed={parsed} />
      ) : null}
    </View>
  );

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('scan.reviewTitle')}
        subtitle={headerSubtitle}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={16}
      >
        <ContentContainer style={styles.content}>
          {error ? (
            <ErrorBanner
              message={error}
              onRetry={
                targetTripId && !detailLoading
                  ? () => void loadTrip(targetTripId)
                  : undefined
              }
              onDismiss={clearError}
            />
          ) : null}

          <Card style={styles.bannerCard}>
            <View style={styles.reviewRow}>
              <Ionicons name="eye-outline" size={20} color={colors.accent} />
              <Text style={styles.reviewText}>{t('scan.reviewBanner')}</Text>
            </View>
          </Card>

          <View style={[styles.reviewLayout, isWide && styles.reviewLayoutWide]}>
            <View style={isWide ? styles.imageColumnWide : undefined}>{imagePanel}</View>
            <View style={[styles.parsedColumn, isWide && styles.parsedColumnWide]}>
              {parsedPanel}
            </View>
          </View>
        </ContentContainer>
      </ScrollView>

      <BottomDock>
        <View style={styles.footerRow}>
          <Button
            label={t('scan.changePages')}
            variant="secondary"
            icon="images-outline"
            onPress={() => navigation.goBack()}
            fullWidth={false}
            style={styles.footerHalf}
            testID="scan-review-back"
          />
          <Button
            label={t('scan.continue')}
            icon="arrow-forward-circle-outline"
            onPress={handleContinue}
            disabled={!canContinue}
            fullWidth={false}
            style={styles.footerHalf}
            testID="scan-review-continue"
          />
        </View>
      </BottomDock>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  bannerCard: {
    padding: spacing.md,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  reviewText: {
    flex: 1,
    minWidth: 0,
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  reviewLayout: {
    gap: spacing.lg,
  },
  reviewLayoutWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  imageColumnWide: {
    flex: 1,
    minWidth: 0,
  },
  imageCard: {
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
  pageFrame: {
    width: '100%',
    height: 320,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundElevated,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageImage: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  imageFallbackText: {
    ...textStyles.secondary,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  pageControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  pageCounter: {
    ...textStyles.secondary,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  thumbRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  thumbButton: {
    width: 52,
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.backgroundElevated,
    overflow: 'hidden',
  },
  thumbButtonSelected: {
    borderColor: colors.accent,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  parsedPanel: {
    gap: spacing.md,
  },
  parsedColumn: {
    minWidth: 0,
  },
  parsedColumnWide: {
    flex: 1.25,
  },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  emptyTitle: {
    ...textStyles.heading,
    textAlign: 'center',
  },
  emptyMessage: {
    ...textStyles.secondary,
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerHalf: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
});
