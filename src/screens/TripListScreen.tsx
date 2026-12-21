import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { Screen, ContentContainer } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { TripCard } from '../components/TripCard';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useTripStore } from '../store/useTripStore';
import { colors, spacing } from '../theme';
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

  return (
    <Screen>
      <ContentContainer>
        <ScreenHeader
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
      </ContentContainer>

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
          data={trips}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TripCard
              trip={item}
              showStatus
              onPress={() => navigation.navigate('ShoppingList', { tripId: item.id })}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={[
            styles.listContent,
            trips.length === 0 && styles.listContentEmpty,
          ]}
          showsVerticalScrollIndicator={false}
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
              actionLabel={t('trips.emptyAction')}
              onAction={() => void goNew()}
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
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  separator: {
    height: spacing.md,
  },
});
