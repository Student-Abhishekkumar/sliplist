import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Badge } from '../components/Badge';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { ContentContainer, Screen } from '../components/Screen';
import { useLanguage } from '../hooks/useLanguage';
import { t, tCount } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useScanStore } from '../store/useScanStore';
import { useTripStore } from '../store/useTripStore';
import { colors, notebook, radius, spacing, textStyles } from '../theme';
import { logWarning } from '../utils/errors';
import {
  OcrUnavailableError,
  recognizeImageText,
} from '../utils/ocr';
import {
  joinScanPageTexts,
  MAX_SCAN_PAGES,
  remainingScanPageSlots,
} from '../utils/scan';

type Props = NativeStackScreenProps<TripsStackParamList, 'ScanList'>;

interface ScanNotice {
  tone: 'muted' | 'error';
  message: string;
}

/**
 * Scan-to-List capture: photograph one or more pages or pick images from the
 * gallery, then read them on-device with OCR. "Review list" opens the mandatory
 * review screen with the original pages beside the parsed list. Nothing is
 * written to SQLite here.
 */
export function ScanListScreen({ navigation, route }: Props) {
  useLanguage();

  const tripId = route.params?.tripId;
  const initialTitle = route.params?.initialTitle;
  const initialDate = route.params?.initialDate;

  const activeTrip = useTripStore((state) => state.activeTrip);
  const error = useTripStore((state) => state.error);
  const detailLoading = useTripStore((state) => state.detailLoading);
  const loadTrip = useTripStore((state) => state.loadTrip);
  const loadCatalogNames = useTripStore((state) => state.loadCatalogNames);
  const clearError = useTripStore((state) => state.clearError);

  const session = useScanStore((state) => state.session);
  const startSession = useScanStore((state) => state.startSession);
  const addPages = useScanStore((state) => state.addPages);
  const removePage = useScanStore((state) => state.removePage);
  const markPageDone = useScanStore((state) => state.markPageDone);
  const markPageError = useScanStore((state) => state.markPageError);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ScanNotice | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanningPageId, setScanningPageId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const header = useCollapsibleHeader();

  const mountedRef = useRef(true);
  const initializedRef = useRef(false);
  const pickingRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Start a fresh in-memory session whenever the screen is entered. Returning
  // from the review screen keeps the mounted screen and its pages intact.
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const id = startSession({
      targetTripId: tripId ?? null,
      initialTitle: initialTitle ?? null,
      initialDate: initialDate ?? null,
    });
    sessionIdRef.current = id;
    setSessionId(id);
  }, [startSession, tripId, initialTitle, initialDate]);

  useFocusEffect(
    useCallback(() => {
      clearError();
      void loadCatalogNames();
      if (tripId) void loadTrip(tripId);
    }, [clearError, loadCatalogNames, loadTrip, tripId]),
  );

  const pages = session && session.id === sessionId ? session.pages : [];
  const remainingSlots = remainingScanPageSlots(pages.length);
  const atLimit = remainingSlots <= 0;
  const allRead = pages.length > 0 && pages.every((page) => page.status === 'done');

  const canAddToCurrentSession = () =>
    mountedRef.current &&
    sessionIdRef.current !== null &&
    useScanStore.getState().session?.id === sessionIdRef.current;

  const handleTakePhoto = useCallback(async () => {
    if (scanning || pickingRef.current) return;
    if (remainingScanPageSlots(useScanStore.getState().session?.pages.length ?? 0) <= 0) {
      setNotice({ tone: 'muted', message: tCount('scan.maxPages', MAX_SCAN_PAGES) });
      return;
    }
    pickingRef.current = true;
    setNotice(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        if (mountedRef.current) {
          setNotice({ tone: 'error', message: t('scan.cameraPermissionDenied') });
        }
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) return;
      if (!canAddToCurrentSession()) return;
      addPages([{ uri: asset.uri, source: 'camera' }]);
    } catch (cameraError) {
      logWarning('scan.camera', cameraError);
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: t('scan.cameraError') });
      }
    } finally {
      pickingRef.current = false;
    }
  }, [scanning, addPages]);

  const handleChooseGallery = useCallback(async () => {
    if (scanning || pickingRef.current) return;
    const currentCount = useScanStore.getState().session?.pages.length ?? 0;
    const slots = remainingScanPageSlots(currentCount);
    if (slots <= 0) {
      setNotice({ tone: 'muted', message: tCount('scan.maxPages', MAX_SCAN_PAGES) });
      return;
    }
    pickingRef.current = true;
    setNotice(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        if (mountedRef.current) {
          setNotice({ tone: 'error', message: t('scan.galleryPermissionDenied') });
        }
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: slots,
        quality: 0.9,
      });
      if (result.canceled) return;
      const assets = result.assets ?? [];
      if (assets.length === 0) return;
      if (!canAddToCurrentSession()) return;
      addPages(
        assets.slice(0, slots).map((asset) => ({ uri: asset.uri, source: 'gallery' as const })),
      );
    } catch (galleryError) {
      logWarning('scan.gallery', galleryError);
      if (mountedRef.current) {
        setNotice({ tone: 'error', message: t('scan.galleryError') });
      }
    } finally {
      pickingRef.current = false;
    }
  }, [scanning, addPages]);

  const handleRemovePage = useCallback(
    (pageId: string) => {
      if (scanning) return;
      removePage(pageId);
      setNotice(null);
    },
    [scanning, removePage],
  );

  const handleScanPages = useCallback(async () => {
    if (scanning) return;
    const currentSession = useScanStore.getState().session;
    if (!currentSession || currentSession.pages.length === 0) return;

    const pagesToRead = currentSession.pages.filter((page) => page.status !== 'done');
    if (pagesToRead.length === 0) {
      const merged = joinScanPageTexts(currentSession.pages.map((page) => page.text));
      if (merged.length === 0) {
        setNotice({ tone: 'error', message: t('scan.noText') });
        return;
      }
      navigation.navigate('ScanReview', { scanId: currentSession.id });
      return;
    }

    setScanning(true);
    setNotice(null);
    setProgress({ current: 1, total: pagesToRead.length });
    setScanningPageId(pagesToRead[0]?.id ?? null);

    const sessionAlive = () =>
      mountedRef.current &&
      sessionIdRef.current === currentSession.id &&
      useScanStore.getState().session?.id === currentSession.id;

    try {
      for (let index = 0; index < pagesToRead.length; index += 1) {
        const page = pagesToRead[index];
        if (!page) continue;
        if (!sessionAlive()) return;
        setScanningPageId(page.id);
        setProgress({ current: index + 1, total: pagesToRead.length });
        try {
          const text = await recognizeImageText(page.uri);
          if (!sessionAlive()) return;
          markPageDone(page.id, text);
        } catch (ocrError) {
          if (!sessionAlive()) return;
          if (ocrError instanceof OcrUnavailableError) {
            markPageError(page.id, 'unavailable');
            break;
          }
          logWarning('scan.ocr', ocrError);
          markPageError(page.id, 'failed');
        }
      }
    } finally {
      if (mountedRef.current) {
        setScanning(false);
        setScanningPageId(null);
        setProgress(null);
      }
    }

    if (!mountedRef.current) return;
    const latestSession = useScanStore.getState().session;
    if (!latestSession || latestSession.id !== currentSession.id) return;

    const failedIndex = latestSession.pages.findIndex((page) => page.status === 'error');
    if (failedIndex >= 0) {
      const failedPage = latestSession.pages[failedIndex];
      setNotice({
        tone: 'error',
        message:
          failedPage?.error === 'unavailable'
            ? t('scan.ocrUnavailable')
            : t('scan.pageFailed', { number: failedIndex + 1 }),
      });
      return;
    }

    const merged = joinScanPageTexts(latestSession.pages.map((page) => page.text));
    if (merged.length === 0) {
      setNotice({ tone: 'error', message: t('scan.noText') });
      return;
    }
    navigation.navigate('ScanReview', { scanId: latestSession.id });
  }, [scanning, navigation, markPageDone, markPageError]);

  const targetTrip = tripId && activeTrip?.trip.id === tripId ? activeTrip : null;
  const subtitle = targetTrip
    ? t('scan.subtitleForTrip', { title: targetTrip.trip.title })
    : t('scan.subtitle');

  const primaryLabel = progress
    ? t('scan.readingPage', { current: progress.current, total: progress.total })
    : allRead
      ? t('scan.reviewPages')
      : t('scan.readPages');

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('scan.title')}
        subtitle={subtitle}
        onBack={() => navigation.goBack()}
      />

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

          <Card style={styles.howCard}>
            <View style={styles.howRow}>
              <Ionicons name="scan-outline" size={20} color={colors.accent} />
              <Text style={styles.howTitle}>{t('scan.howTitle')}</Text>
            </View>
            <Text style={styles.howMessage}>{t('scan.howMessage')}</Text>
          </Card>

          <View style={styles.captureRow}>
            <Button
              label={t('scan.takePhoto')}
              variant="secondary"
              icon="camera-outline"
              onPress={() => void handleTakePhoto()}
              disabled={scanning || atLimit}
              fullWidth={false}
              style={styles.captureButton}
              testID="scan-camera"
            />
            <Button
              label={t('scan.chooseGallery')}
              variant="secondary"
              icon="images-outline"
              onPress={() => void handleChooseGallery()}
              disabled={scanning || atLimit}
              fullWidth={false}
              style={styles.captureButton}
              testID="scan-gallery"
            />
          </View>

          {atLimit ? (
            <Text style={styles.limitHint}>{tCount('scan.maxPages', MAX_SCAN_PAGES)}</Text>
          ) : null}

          {notice ? (
            <View
              style={[styles.notice, notice.tone === 'error' && styles.noticeError]}
              accessibilityLiveRegion="polite"
            >
              <Ionicons
                name={
                  notice.tone === 'error'
                    ? 'warning-outline'
                    : 'information-circle-outline'
                }
                size={18}
                color={notice.tone === 'error' ? colors.danger : colors.textSecondary}
              />
              <Text
                style={[
                  styles.noticeText,
                  notice.tone === 'error' && styles.noticeTextError,
                ]}
              >
                {notice.message}
              </Text>
            </View>
          ) : null}

          <View style={styles.pagesSection}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLabel}>{t('scan.pagesHeading')}</Text>
              {pages.length > 0 ? (
                <Text style={styles.summaryText}>
                  {tCount('scan.pageCount', pages.length)}
                </Text>
              ) : null}
            </View>

            {pages.length === 0 ? (
              <Card style={styles.pagesEmpty}>
                <Ionicons name="images-outline" size={28} color={colors.accent} />
                <Text style={styles.pagesEmptyTitle}>{t('scan.pagesEmptyTitle')}</Text>
                <Text style={styles.pagesEmptyMessage}>{t('scan.pagesEmptyMessage')}</Text>
              </Card>
            ) : (
              <View style={styles.pageList}>
                {pages.map((page, index) => {
                  const isReading = scanning && scanningPageId === page.id;
                  return (
                    <Card key={page.id} style={styles.pageRow}>
                      <Image
                        source={{ uri: page.uri }}
                        style={styles.pageThumb}
                        resizeMode="cover"
                        accessibilityLabel={t('scan.pageImageLabel', { number: index + 1 })}
                      />
                      <View style={styles.pageInfo}>
                        <Text style={styles.pageTitle} numberOfLines={2}>
                          {t('scan.pageLabel', { number: index + 1 })}
                        </Text>
                        <Text style={styles.pageSource} numberOfLines={1}>
                          {page.source === 'camera'
                            ? t('scan.sourceCamera')
                            : t('scan.sourceGallery')}
                        </Text>
                        {page.status === 'error' ? (
                          <Badge label={t('scan.pageFailedShort')} tone="danger" />
                        ) : page.status === 'done' ? (
                          <Badge label={t('scan.pageDoneShort')} tone="accent" />
                        ) : isReading ? (
                          <View style={styles.pageReading}>
                            <ActivityIndicator size="small" color={colors.accent} />
                            <Text style={styles.pageReadingText}>
                              {t('scan.pageReadingShort')}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <IconButton
                        icon="trash-outline"
                        variant="danger"
                        accessibilityLabel={t('scan.removePageLabel', { number: index + 1 })}
                        onPress={() => handleRemovePage(page.id)}
                        disabled={scanning}
                      />
                    </Card>
                  );
                })}
              </View>
            )}
          </View>
        </ContentContainer>
      </ScrollView>

      <BottomDock>
        <Button
          label={primaryLabel}
          icon={allRead ? 'eye-outline' : 'scan-outline'}
          onPress={() => void handleScanPages()}
          disabled={scanning || pages.length === 0}
          loading={scanning}
          testID="scan-start"
        />
      </BottomDock>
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
    gap: spacing.md,
  },
  howCard: {
    gap: spacing.sm,
  },
  howRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  howTitle: {
    ...textStyles.bodyStrong,
    flex: 1,
  },
  howMessage: {
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  captureRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  captureButton: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
  limitHint: {
    ...textStyles.caption,
    color: colors.textMuted,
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
  pagesSection: {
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
  pagesEmpty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
  pagesEmptyTitle: {
    ...textStyles.heading,
    textAlign: 'center',
  },
  pagesEmptyMessage: {
    ...textStyles.secondary,
    textAlign: 'center',
  },
  pageList: {
    gap: spacing.md,
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  pageThumb: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.backgroundElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  pageInfo: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  pageTitle: {
    ...textStyles.bodyStrong,
  },
  pageSource: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  pageReading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pageReadingText: {
    ...textStyles.caption,
    color: colors.accent,
  },
});
