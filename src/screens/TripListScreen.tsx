import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { Screen, ContentContainer } from '../components/Screen';
import { TripCard } from '../components/TripCard';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useTripStore } from '../store/useTripStore';
import { colors, layout, radius, shadows, spacing, states, sunsetGradientDeep, textStyles } from '../theme';
import { formatDisplayDate, todayIso } from '../utils/date';

type Props = NativeStackScreenProps<TripsStackParamList, 'TripList'>;

/** Home tab: hero overview, quick capture actions and active slips grid. */
export function TripListScreen({ navigation }: Props) {
  useLanguage();

  const trips = useTripStore((state) => state.trips);
  const loading = useTripStore((state) => state.tripsLoading);
  const saving = useTripStore((state) => state.saving);
  const error = useTripStore((state) => state.error);
  const loadTrips = useTripStore((state) => state.loadTrips);
  const createMarketSlip = useTripStore((state) => state.createMarketSlip);
  const clearError = useTripStore((state) => state.clearError);
  const [creating, setCreating] = useState(false);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      void loadTrips();
    }, [loadTrips]),
  );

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
        <Text style={styles.heroEyebrow}>{t('app.name')}</Text>
        <Text style={styles.heroTitle}>{t('trips.heroTitle')}</Text>
        <Text style={styles.heroSubtitle}>{t('app.tagline')}</Text>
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

      <View style={[styles.quickRow, isNarrow && styles.quickRowStack]}>
        <Pressable
          onPress={() => navigation.navigate('PasteList')}
          accessibilityRole="button"
          accessibilityLabel={t('trips.quickPaste')}
          style={({ pressed }) => [
            styles.quickCard,
            isNarrow && styles.quickCardFull,
            pressed && styles.quickCardPressed,
          ]}
        >
          <View style={[styles.quickIcon, styles.quickIconPaste]}>
            <Ionicons name="clipboard-outline" size={20} color={colors.accent} />
          </View>
          <View style={styles.quickText}>
            <Text style={styles.quickTitle} numberOfLines={1}>
              {t('trips.quickPaste')}
            </Text>
            <Text style={styles.quickHint} numberOfLines={2}>
              {t('trips.quickPasteHint')}
            </Text>
          </View>
        </Pressable>
        <Pressable
          onPress={() => navigation.navigate('ScanList')}
          accessibilityRole="button"
          accessibilityLabel={t('trips.quickScan')}
          style={({ pressed }) => [
            styles.quickCard,
            isNarrow && styles.quickCardFull,
            pressed && styles.quickCardPressed,
          ]}
        >
          <View style={[styles.quickIcon, styles.quickIconScan]}>
            <Ionicons name="scan-outline" size={20} color={colors.structure} />
          </View>
          <View style={styles.quickText}>
            <Text style={styles.quickTitle} numberOfLines={1}>
              {t('trips.quickScan')}
            </Text>
            <Text style={styles.quickHint} numberOfLines={2}>
              {t('trips.quickScanHint')}
            </Text>
          </View>
        </Pressable>
      </View>

      {trips.length > 0 ? (
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>{t('trips.sectionTitle')}</Text>
          <View style={styles.sectionCount}>
            <Text style={styles.sectionCountText}>{trips.length}</Text>
          </View>
        </View>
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
          key={`trips-${numColumns}`}
          data={trips}
          keyExtractor={(item) => item.id}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.gridRow : undefined}
          renderItem={({ item }) => (
            <View style={[styles.gridItem, numColumns > 1 && styles.gridItemHalf]}>
              <TripCard
                trip={item}
                showStatus
                onPress={() => navigation.navigate('ShoppingList', { tripId: item.id })}
              />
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

      {/* "+" stays at the bottom-right, just above the floating glass tab bar. */}
      <View style={styles.fabWrap} pointerEvents="box-none">
        <Pressable
          onPress={() => void goNew()}
          disabled={creating || (saving && !creating)}
          accessibilityRole="button"
          accessibilityLabel={t('trips.newTrip')}
          accessibilityState={{ disabled: creating || saving, busy: creating }}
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
            <Ionicons name="add" size={28} color={colors.onAccent} />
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
  listContent: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
  },
  headerBlock: {
    gap: spacing.md,
    marginBottom: spacing.md,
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
  fabWrap: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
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
