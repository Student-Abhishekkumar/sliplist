import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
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
import { colors, radius, spacing, textStyles } from '../theme';
import { formatDisplayDate, todayIso } from '../utils/date';

type Props = NativeStackScreenProps<TripsStackParamList, 'TripList'>;

/** Home tab: active slips, newest first, with a one-tap "New slip" button. */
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

  const stats = useMemo(
    () => ({
      active: trips.filter((trip) => trip.status === 'open').length,
      items: trips.reduce((sum, trip) => sum + trip.itemCount, 0),
    }),
    [trips],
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
          ListHeaderComponent={
            trips.length > 0 ? (
              <View style={styles.summaryBar}>
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryValue}>{stats.active}</Text>
                  <Text style={styles.summaryLabel} numberOfLines={1}>
                    {t('trips.summaryActive')}
                  </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryValue}>{stats.items}</Text>
                  <Text style={styles.summaryLabel} numberOfLines={1}>
                    {t('trips.summaryItems')}
                  </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryStat}>
                  <Text style={styles.summaryValue}>{trips.length}</Text>
                  <Text style={styles.summaryLabel} numberOfLines={1}>
                    {t('trips.summarySlips')}
                  </Text>
                </View>
              </View>
            ) : undefined
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={[
            styles.listContent,
            trips.length === 0 && styles.listContentEmpty,
          ]}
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

      <BottomDock insetBottom={false}>
        <Button
          label={t('trips.newTrip')}
          icon="add"
          onPress={() => void goNew()}
          loading={creating}
          disabled={saving && !creating}
          testID="home-new-slip"
        />
      </BottomDock>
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
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.structure,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.18,
    shadowRadius: 0,
    shadowOffset: { width: 2, height: 2 },
    elevation: 2,
  },
  summaryStat: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingHorizontal: spacing.xs,
  },
  summaryValue: {
    ...textStyles.heading,
    fontSize: 20,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  summaryLabel: {
    ...textStyles.caption,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  summaryDivider: {
    width: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.xs,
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
});
