import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { Screen, ContentContainer } from '../components/Screen';
import { SwipeRow } from '../components/SwipeRow';
import { TripCard } from '../components/TripCard';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import type { TripSummary } from '../repositories';
import { useTripStore } from '../store/useTripStore';
import { colors, layout, radius, shadows, spacing, states, sunsetGradientDeep, textStyles } from '../theme';
import { formatDisplayDate, todayIso } from '../utils/date';
import {
  checkForUpdate,
  downloadAndInstallUpdate,
  UpdateInstallError,
  type ReleaseInfo,
} from '../utils/updates';

type Props = NativeStackScreenProps<TripsStackParamList, 'TripList'>;

/** Home tab: hero overview, quick capture actions and active slips grid. */
export function TripListScreen({ navigation }: Props) {
  useLanguage();

  const trips = useTripStore((state) => state.trips);
  const loading = useTripStore((state) => state.tripsLoading);
  const saving = useTripStore((state) => state.saving);
  const error = useTripStore((state) => state.error);
  const loadTrips = useTripStore((state) => state.loadTrips);
  const history = useTripStore((state) => state.history);
  const loadHistory = useTripStore((state) => state.loadHistory);
  const createMarketSlip = useTripStore((state) => state.createMarketSlip);
  const deleteTrip = useTripStore((state) => state.deleteTrip);
  const setTripStatus = useTripStore((state) => state.setTripStatus);
  const clearError = useTripStore((state) => state.clearError);
  const [creating, setCreating] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [availableRelease, setAvailableRelease] = useState<ReleaseInfo | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [segment, setSegment] = useState<'open' | 'completed'>('open');
  const [query, setQuery] = useState('');
  const updateCheckedRef = useRef(false);
  const fabProgress = useSharedValue(0);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      void loadTrips();
      void loadHistory('');
    }, [loadTrips, loadHistory]),
  );

  // Silent in-app update check once per launch: the banner below downloads
  // and installs inside the app — no browser or external page is opened.
  useEffect(() => {
    if (updateCheckedRef.current) return;
    updateCheckedRef.current = true;
    void checkForUpdate()
      .then((result) => {
        if (result.status === 'update') setAvailableRelease(result.release);
      })
      .catch(() => undefined);
  }, []);

  const handleHomeUpdate = useCallback(async () => {
    const release = availableRelease;
    if (!release || updateProgress !== null) return;
    setUpdateError(null);
    setUpdateProgress(0);
    try {
      await downloadAndInstallUpdate(release, (fraction) => setUpdateProgress(fraction));
    } catch (error) {
      setUpdateError(
        error instanceof UpdateInstallError && error.code === 'permission-required'
          ? t('settings.updatesInstallPermission')
          : error instanceof UpdateInstallError && error.code === 'checksum-mismatch'
            ? t('settings.updatesInstallChecksum')
            : t('settings.updatesInstallFailed'),
      );
    } finally {
      setUpdateProgress(null);
    }
  }, [availableRelease, updateProgress]);

  // One tap creates today's slip with a default "Me" person and opens it
  // ready for typing items. The slip can be renamed inside.
  const goNew = useCallback(async () => {
    if (creating || saving) return;
    setCreating(true);
    try {
      const date = todayIso();
      const trip = await createMarketSlip(
        {
          title: `${t('trips.defaultTitle')} · ${formatDisplayDate(date)}`,
          date,
        },
        t('paste.me'),
      );
      if (trip) {
        navigation.navigate('ShoppingList', { tripId: trip.id });
      }
    } finally {
      setCreating(false);
    }
  }, [creating, saving, createMarketSlip, navigation]);

  const closeFab = useCallback(() => {
    setFabOpen(false);
    fabProgress.value = withSpring(0, { damping: 20, stiffness: 260 });
  }, [fabProgress]);

  const toggleFab = useCallback(() => {
    setFabOpen((open) => {
      const next = !open;
      fabProgress.value = withSpring(next ? 1 : 0, { damping: 18, stiffness: 260 });
      return next;
    });
  }, [fabProgress]);

  // Staggered rise for the three menu options (New slip, Paste, Scan).
  const fabOptionStyle = (offset: number) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks -- compose via the two fixed hooks below
    useAnimatedStyle(() => {
      const raw = Math.min(1, Math.max(0, fabProgress.value * 1.45 - offset));
      return {
        opacity: raw,
        transform: [
          { translateY: (1 - raw) * 18 },
          { scale: 0.8 + raw * 0.2 },
        ],
      };
    });
  const newSlipOptionStyle = fabOptionStyle(0.3);
  const pasteOptionStyle = fabOptionStyle(0.15);
  const scanOptionStyle = fabOptionStyle(0);
  const plusIconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${fabProgress.value * 45}deg` }],
  }));

  // Swipe actions on slip cards: right = complete/reopen, left = delete
  // (delete asks first, since it removes the slip and all its items).
  const confirmDeleteTrip = useCallback(
    (trip: TripSummary) => {
      Alert.alert(t('trips.deleteSlipTitle'), t('trips.deleteSlipMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteTrip(trip.id);
          },
        },
      ]);
    },
    [deleteTrip],
  );

  const handleSwipeSlipRight = useCallback(
    (trip: TripSummary) => {
      void setTripStatus(trip.id, trip.status === 'open' ? 'completed' : 'open');
    },
    [setTripStatus],
  );

  const showInitialLoader = loading && trips.length === 0;
  const { width } = useWindowDimensions();
  const numColumns = width >= 640 ? 2 : 1;
  const isNarrow = width < 380;

  const stats = useMemo(
    () => ({
      active: trips.filter((trip) => trip.status === 'open').length,
      items: trips.reduce((sum, trip) => sum + trip.itemCount, 0),
    }),
    [trips],
  );

  const weekBars = useMemo(() => {
    const counts: number[] = [];
    const all = [...trips, ...history];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date();
      day.setDate(day.getDate() - offset);
      const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
        day.getDate(),
      ).padStart(2, '0')}`;
      counts.push(all.filter((trip) => trip.date === iso).length);
    }
    const max = Math.max(1, ...counts);
    return counts.map((count) => 6 + (count / max) * 20);
  }, [trips, history]);

  const displayTrips = useMemo(() => {
    const base = segment === 'open' ? trips : history;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (trip) =>
        trip.title.toLowerCase().includes(q) ||
        trip.peopleNames.some((name) => name.toLowerCase().includes(q)),
    );
  }, [segment, trips, history, query]);

  const listHeader = (
    <View style={styles.headerBlock}>
      <View style={styles.hero}>
        <LinearGradient
          pointerEvents="none"
          colors={[...sunsetGradientDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View pointerEvents="none" style={styles.heroOrbLarge} />
        <View pointerEvents="none" style={styles.heroOrbSmall} />
        <View style={styles.heroTopRow}>
          <View style={styles.heroTopText}>
            <Text style={styles.heroEyebrow}>{t('app.name')}</Text>
            <Text style={styles.heroTitle}>{t('trips.heroTitle')}</Text>
            <Text style={styles.heroSubtitle}>{t('app.tagline')}</Text>
          </View>
          <View style={styles.weekBars}>
            {weekBars.map((height, index) => (
              <View key={index} style={[styles.weekBar, { height }]} />
            ))}
          </View>
        </View>
        <View style={styles.heroStats}>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatValue}>{stats.active}</Text>
            <Text style={styles.heroStatLabel} numberOfLines={1}>
              {t('trips.summaryActive')}
            </Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatValue}>{stats.items}</Text>
            <Text style={styles.heroStatLabel} numberOfLines={1}>
              {t('trips.summaryItems')}
            </Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatValue}>{trips.length}</Text>
            <Text style={styles.heroStatLabel} numberOfLines={1}>
              {t('trips.summarySlips')}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.segWrap}>
        <Pressable
          onPress={() => setSegment('open')}
          accessibilityRole="button"
          accessibilityLabel={t('trips.statusOpen')}
          accessibilityState={{ selected: segment === 'open' }}
          style={[styles.segOpt, segment === 'open' && styles.segOptOn]}
        >
          <Text style={[styles.segText, segment === 'open' && styles.segTextOn]}>
            {`${t('trips.statusOpen')} · ${trips.length}`}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSegment('completed')}
          accessibilityRole="button"
          accessibilityLabel={t('trips.statusCompleted')}
          accessibilityState={{ selected: segment === 'completed' }}
          style={[styles.segOpt, segment === 'completed' && styles.segOptOn]}
        >
          <Text style={[styles.segText, segment === 'completed' && styles.segTextOn]}>
            {`${t('trips.statusCompleted')} · ${history.length}`}
          </Text>
        </Pressable>
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color={colors.accent} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('history.searchPlaceholder')}
          placeholderTextColor={colors.textMuted}
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel={t('history.searchLabel')}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {availableRelease && !updateDismissed ? (
        <View style={styles.updateBanner}>
          <LinearGradient
            pointerEvents="none"
            colors={[...sunsetGradientDeep]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.updateBannerText}>
            <Text style={styles.updateBannerTitle}>
              {t('settings.updatesAvailable', { version: availableRelease.version })}
            </Text>
            {updateProgress !== null ? (
              <Text style={styles.updateBannerSub}>
                {t('settings.updatesDownloading', {
                  pct: Math.round(updateProgress * 100),
                })}
              </Text>
            ) : updateError ? (
              <Text style={styles.updateBannerSub}>{updateError}</Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => void handleHomeUpdate()}
            disabled={updateProgress !== null}
            accessibilityRole="button"
            accessibilityLabel={t('settings.updatesInstall')}
            style={styles.updateBannerBtn}
          >
            <Text style={styles.updateBannerBtnText}>
              {updateProgress !== null
                ? `${Math.round(updateProgress * 100)}%`
                : t('settings.updatesInstall')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setUpdateDismissed(true)}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
            style={styles.updateBannerLater}
          >
            <Text style={styles.updateBannerLaterText}>{t('common.cancel')}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Paste / Scan now live in the "+" FAB menu (bottom-right). */}

      {displayTrips.length > 0 ? (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>
              {segment === 'open' ? t('trips.sectionTitle') : t('history.title')}
            </Text>
            <View style={styles.sectionCount}>
              <Text style={styles.sectionCountText}>{displayTrips.length}</Text>
            </View>
          </View>
          <Text style={styles.swipeHint}>{t('trips.swipeHint')}</Text>
        </>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('trips.title')}
        subtitle={t('trips.subtitle')}
        right={
          <IconButton
            icon="time-outline"
            onPress={() => navigation.navigate('History')}
            accessibilityLabel={t('trips.history')}
            variant="surface"
          />
        }
      />

      {error ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner message={error} onRetry={() => void loadTrips()} onDismiss={clearError} />
        </ContentContainer>
      ) : null}

      {showInitialLoader ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <FlatList
          style={styles.listFlex}
          key={`trips-${numColumns}`}
          data={displayTrips}
          keyExtractor={(item) => item.id}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.gridRow : undefined}
          renderItem={({ item }) => (
            <View style={[styles.gridItem, numColumns > 1 && styles.gridItemHalf]}>
              <SwipeRow
                disabled={saving}
                onSwipeRight={() => handleSwipeSlipRight(item)}
                rightLabel={item.status === 'open' ? t('common.done') : t('tripDetail.reopen')}
                rightIcon={item.status === 'open' ? 'checkmark' : 'arrow-undo-outline'}
                onSwipeLeft={() => confirmDeleteTrip(item)}
                leftLabel={t('common.delete')}
              >
                <TripCard
                  trip={item}
                  showStatus
                  onPress={() => navigation.navigate('ShoppingList', { tripId: item.id })}
                />
              </SwipeRow>
            </View>
          )}
          ListHeaderComponent={listHeader}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onScroll={header.onScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={loading && trips.length > 0}
              onRefresh={() => void loadTrips()}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="bag-handle-outline"
              title={t('trips.emptyTitle')}
              message={t('trips.emptyMessage')}
            />
          }
        />
      )}

      {/* "+" stays at the bottom-right, just above the floating glass tab bar.
          Tapping it expands a small menu: New slip, Paste list, Scan list. */}
      {fabOpen ? (
        <Pressable
          style={styles.fabBackdrop}
          onPress={closeFab}
          accessibilityLabel={t('common.close')}
        />
      ) : null}
      <View style={styles.fabWrap} pointerEvents="box-none">
        <Animated.View
          pointerEvents={fabOpen ? 'auto' : 'none'}
          style={[styles.fabOption, newSlipOptionStyle]}
        >
          <View style={styles.fabOptionLabel}>
            <Text style={styles.fabOptionLabelText}>{t('trips.newTrip')}</Text>
          </View>
          <Pressable
            onPress={() => {
              closeFab();
              void goNew();
            }}
            disabled={creating || saving}
            accessibilityRole="button"
            accessibilityLabel={t('trips.newTrip')}
            style={({ pressed }) => [styles.fabMini, pressed && styles.fabPressed]}
          >
            <LinearGradient
              pointerEvents="none"
              colors={['#BE123C', '#F43F5E']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="add" size={24} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
        <Animated.View
          pointerEvents={fabOpen ? 'auto' : 'none'}
          style={[styles.fabOption, pasteOptionStyle]}
        >
          <View style={styles.fabOptionLabel}>
            <Text style={styles.fabOptionLabelText}>{t('trips.quickPaste')}</Text>
          </View>
          <Pressable
            onPress={() => {
              closeFab();
              navigation.navigate('PasteList');
            }}
            accessibilityRole="button"
            accessibilityLabel={t('trips.quickPaste')}
            style={({ pressed }) => [styles.fabMini, pressed && styles.fabPressed]}
          >
            <LinearGradient
              pointerEvents="none"
              colors={['#EA580C', '#FF8A3D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="clipboard-outline" size={22} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
        <Animated.View
          pointerEvents={fabOpen ? 'auto' : 'none'}
          style={[styles.fabOption, scanOptionStyle]}
        >
          <View style={styles.fabOptionLabel}>
            <Text style={styles.fabOptionLabelText}>{t('trips.quickScan')}</Text>
          </View>
          <Pressable
            onPress={() => {
              closeFab();
              navigation.navigate('ScanList');
            }}
            accessibilityRole="button"
            accessibilityLabel={t('trips.quickScan')}
            style={({ pressed }) => [styles.fabMini, pressed && styles.fabPressed]}
          >
            <LinearGradient
              pointerEvents="none"
              colors={['#FFB03A', '#FF6B35']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="scan-outline" size={22} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
        <Pressable
          onPress={toggleFab}
          disabled={creating}
          accessibilityRole="button"
          accessibilityLabel={t('trips.newTrip')}
          accessibilityState={{ disabled: creating, expanded: fabOpen }}
          testID="home-new-slip"
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={[...sunsetGradientDeep]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {creating ? (
            <ActivityIndicator color={colors.onAccent} size="small" />
          ) : (
            <Animated.View style={plusIconStyle}>
              <Ionicons name="add" size={28} color={colors.onAccent} />
            </Animated.View>
          )}
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listFlex: {
    flex: 1,
  },
  listContent: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + 84,
  },
  headerBlock: {
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  heroTopText: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  weekBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    paddingBottom: 2,
  },
  weekBar: {
    width: 10,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  segWrap: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    padding: 3,
    ...shadows.card,
  },
  segOpt: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  segOptOn: {
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  segText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.textMuted,
  },
  segTextOn: {
    color: colors.onAccent,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    ...shadows.card,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: colors.textPrimary,
    fontSize: 14.5,
    fontWeight: '500',
  },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.xs,
    overflow: 'hidden',
    shadowColor: colors.accent,
    shadowOpacity: 0.24,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  heroOrbLarge: {
    position: 'absolute',
    top: -70,
    right: -50,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  heroOrbSmall: {
    position: 'absolute',
    bottom: -50,
    left: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroEyebrow: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  heroTitle: {
    color: colors.onAccent,
    fontFamily: textStyles.title.fontFamily,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginTop: 2,
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  heroStats: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  heroStat: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: 1,
  },
  heroStatValue: {
    color: colors.onAccent,
    fontSize: 21,
    lineHeight: 25,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  heroStatLabel: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  quickRowStack: {
    flexDirection: 'column',
  },
  quickCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    ...shadows.card,
  },
  quickCardFull: {
    flex: 0,
    width: '100%',
  },
  quickCardPressed: {
    backgroundColor: colors.surfaceHigh,
    opacity: states.pressedOpacity,
    transform: [{ scale: states.pressedScale }],
  },
  quickIcon: {
    flexShrink: 0,
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconPaste: {
    backgroundColor: colors.accentMuted,
  },
  quickIconScan: {
    backgroundColor: colors.structureMuted,
  },
  quickText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  quickTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
  },
  quickHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  sectionTitle: {
    ...textStyles.heading,
    fontSize: 18,
    lineHeight: 24,
  },
  sectionCount: {
    minWidth: 28,
    height: 24,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCountText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  swipeHint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  gridRow: {
    gap: spacing.md,
  },
  gridItem: {
    flex: 1,
    minWidth: 0,
  },
  gridItemHalf: {
    maxWidth: '48.8%',
  },
  separator: {
    height: spacing.md,
  },
  updateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    overflow: 'hidden',
  },
  updateBannerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  updateBannerTitle: {
    color: colors.onAccent,
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: '800',
  },
  updateBannerSub: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '600',
  },
  updateBannerBtn: {
    backgroundColor: colors.onAccent,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  updateBannerBtnText: {
    color: colors.accent,
    fontSize: 12.5,
    fontWeight: '800',
  },
  updateBannerLater: {
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
  },
  updateBannerLaterText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12.5,
    fontWeight: '700',
  },
  fabWrap: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    zIndex: 10,
  },
  fabBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(29, 18, 53, 0.18)',
    zIndex: 5,
  },
  fabOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  fabOptionLabel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    ...shadows.raised,
  },
  fabOptionLabelText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  fabMini: {
    width: 50,
    height: 50,
    borderRadius: 25,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent,
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 7,
  },
  fab: {
    width: 58,
    height: 58,
    borderRadius: 29,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent,
    shadowOpacity: 0.32,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 8,
  },
  fabPressed: {
    opacity: states.pressedOpacity,
    transform: [{ scale: states.pressedScale }],
  },
});
