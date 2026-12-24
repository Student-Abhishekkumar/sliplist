import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { ContentContainer, Screen } from '../components/Screen';
import { SwipeRow } from '../components/SwipeRow';
import { TripCard } from '../components/TripCard';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useTripStore } from '../store/useTripStore';
import { colors, layout, radius, shadows, spacing } from '../theme';

type Props = NativeStackScreenProps<TripsStackParamList, 'History'>;

/** Completed trips with instant local search across title, person, item, and date. */
export function HistoryScreen({ navigation }: Props) {
  useLanguage();

  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const header = useCollapsibleHeader();
  const debouncedQuery = useDebouncedValue(query, 250);

  const history = useTripStore((state) => state.history);
  const loading = useTripStore((state) => state.historyLoading);
  const error = useTripStore((state) => state.error);
  const loadHistory = useTripStore((state) => state.loadHistory);
  const deleteTrip = useTripStore((state) => state.deleteTrip);
  const setTripStatus = useTripStore((state) => state.setTripStatus);
  const clearError = useTripStore((state) => state.clearError);

  useFocusEffect(
    useCallback(() => {
      void loadHistory(debouncedQuery);
    }, [loadHistory, debouncedQuery]),
  );

  const hasQuery = debouncedQuery.trim().length > 0;
  const showInitialLoader = loading && history.length === 0;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadHistory(debouncedQuery);
    } finally {
      setRefreshing(false);
    }
  }, [loadHistory, debouncedQuery]);

  // Swipe actions on slip cards: right = reopen, left = delete (with confirm).
  const confirmDeleteTrip = useCallback(
    (tripId: string) => {
      Alert.alert(t('trips.deleteSlipTitle'), t('trips.deleteSlipMessage'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteTrip(tripId);
          },
        },
      ]);
    },
    [deleteTrip],
  );

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <CollapsibleHeader control={header} title={t('history.title')} onBack={() => navigation.goBack()} />
      <ContentContainer>
        <View style={styles.searchWrap}>
          <View style={styles.searchBar}>
            <Ionicons name="search" size={20} color={colors.accent} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('history.searchPlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              selectionColor={colors.accent}
              cursorColor={colors.accent}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel={t('history.searchLabel')}
            />
            {query.length > 0 ? (
              <IconButton
                icon="close-circle"
                onPress={() => setQuery('')}
                accessibilityLabel={t('history.clearSearch')}
                iconSize={20}
              />
            ) : null}
          </View>
        </View>
      </ContentContainer>

      {error ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner
            message={error}
            onRetry={() => void loadHistory(debouncedQuery)}
            onDismiss={clearError}
          />
        </ContentContainer>
      ) : null}

      {showInitialLoader ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <SwipeRow
              onSwipeRight={() => void setTripStatus(item.id, 'open')}
              rightLabel={t('tripDetail.reopen')}
              rightIcon="arrow-undo-outline"
              onSwipeLeft={() => confirmDeleteTrip(item.id)}
              leftLabel={t('common.delete')}
            >
              <TripCard
                trip={item}
                onPress={() => navigation.navigate('TripDetail', { tripId: item.id })}
              />
            </SwipeRow>
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={[
            styles.listContent,
            history.length === 0 && styles.listContentEmpty,
          ]}
          showsVerticalScrollIndicator={false}
          onScroll={header.onScroll}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          }
          ListEmptyComponent={
            hasQuery ? (
              <EmptyState
                icon="search-outline"
                title={t('history.noResultsTitle')}
                message={t('history.noResultsMessage')}
              />
            ) : (
              <EmptyState
                icon="time-outline"
                title={t('history.emptyTitle')}
                message={t('history.emptyMessage')}
              />
            )
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
  },
  searchBar: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radius.lg,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    ...shadows.card,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    color: colors.textPrimary,
    fontSize: 16,
    paddingVertical: spacing.sm,
  },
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
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  separator: {
    height: spacing.md,
  },
});
