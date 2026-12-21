import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { IconButton } from '../components/IconButton';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import type { TripExtra } from '../db/models';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useShoppingStore } from '../store/useShoppingStore';
import { colors, notebook, spacing, textStyles } from '../theme';
import { formatSignedPaise } from '../utils/money';

type Props = NativeStackScreenProps<TripsStackParamList, 'ExtraCharges'>;

/** Extra charges and discounts for one trip, shared by subtotal in the split. */
export function ExtraChargesScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId } = route.params;

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const saving = useShoppingStore((state) => state.saving);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const deleteExtra = useShoppingStore((state) => state.deleteExtra);
  const clearError = useShoppingStore((state) => state.clearError);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      void loadShopping(tripId);
    }, [loadShopping, tripId]),
  );

  const shopping = data?.trip.id === tripId ? data : null;

  const goAdd = useCallback(() => {
    navigation.navigate('ExtraForm', { tripId });
  }, [navigation, tripId]);

  const confirmDelete = useCallback(
    (extra: TripExtra) => {
      Alert.alert(
        t('extras.deleteConfirmTitle'),
        t('extras.deleteConfirmMessage', { label: extra.label }),
        [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('common.delete'),
            style: 'destructive',
            onPress: () => {
              void deleteExtra(tripId, extra.id);
            },
          },
        ],
      );
    },
    [deleteExtra, tripId],
  );

  if (!shopping) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={t('extras.title')} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {loading || !error ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <View style={styles.stateWrap}>
              <ErrorBanner message={error} onRetry={() => void loadShopping(tripId)} />
              <EmptyState
                icon="pricetags-outline"
                title={t('extras.emptyTitle')}
                message={t('extras.emptyMessage')}
                actionLabel={t('common.back')}
                actionIcon="arrow-back-outline"
                onAction={() => navigation.goBack()}
              />
            </View>
          )}
        </View>
      </Screen>
    );
  }

  const extras = shopping.extras;
  const totalExtrasPaise = shopping.trip.extraChargesPaise;

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('extras.title')}
        subtitle={shopping.trip.title}
        onBack={() => navigation.goBack()}
      />

      {error ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner message={error} onDismiss={clearError} />
        </ContentContainer>
      ) : null}

      <FlatList
        data={extras}
        keyExtractor={(extra) => extra.id}
        contentContainerStyle={[
          styles.listContent,
          extras.length === 0 && styles.listContentEmpty,
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={16}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => {
          const isDiscount = item.amountPaise < 0;
          return (
            <Card style={styles.extraCard}>
              <Pressable
                onPress={() => navigation.navigate('ExtraForm', { tripId, extraId: item.id })}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={`${t('common.edit')}: ${item.label}`}
                style={({ pressed }) => [styles.extraText, pressed && !saving && styles.pressed]}
              >
                <Text style={styles.extraLabel} numberOfLines={2}>
                  {item.label}
                </Text>
                <Text style={styles.extraKind}>
                  {isDiscount ? t('extras.discount') : t('extras.charge')}
                </Text>
              </Pressable>
              <Text
                style={[styles.extraAmount, isDiscount && styles.extraAmountDiscount]}
                numberOfLines={1}
              >
                {formatSignedPaise(item.amountPaise)}
              </Text>
              <IconButton
                icon="pencil-outline"
                onPress={() => navigation.navigate('ExtraForm', { tripId, extraId: item.id })}
                accessibilityLabel={`${t('common.edit')}: ${item.label}`}
                iconSize={19}
                disabled={saving}
              />
              <IconButton
                icon="trash-outline"
                onPress={() => confirmDelete(item)}
                accessibilityLabel={`${t('common.delete')}: ${item.label}`}
                iconSize={19}
                disabled={saving}
              />
            </Card>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="pricetags-outline"
            title={t('extras.emptyTitle')}
            message={t('extras.emptyMessage')}
            actionLabel={t('extras.add')}
            onAction={goAdd}
          />
        }
      />

      <BottomDock>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{t('extras.totalLabel')}</Text>
          <Text
            style={[
              styles.totalAmount,
              totalExtrasPaise < 0 && styles.totalAmountDiscount,
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatSignedPaise(totalExtrasPaise)}
          </Text>
        </View>
        <Button
          label={t('extras.add')}
          icon="add"
          onPress={goAdd}
          disabled={saving}
        />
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
  stateWrap: {
    width: '100%',
    maxWidth: 680,
    gap: spacing.md,
  },
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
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
  separator: {
    height: spacing.md,
  },
  pressed: {
    opacity: 0.8,
  },
  extraCard: {
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  extraText: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
  extraLabel: {
    ...textStyles.bodyStrong,
    fontSize: 15,
    backgroundColor: notebook.highlight,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: 'hidden',
  },
  extraKind: {
    ...textStyles.caption,
    marginTop: 2,
  },
  extraAmount: {
    flexShrink: 0,
    color: colors.accent,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginRight: spacing.xs,
  },
  extraAmountDiscount: {
    color: colors.success,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  totalLabel: {
    flex: 1,
    minWidth: 0,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  totalAmount: {
    minWidth: 0,
    maxWidth: '55%',
    color: colors.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    backgroundColor: notebook.highlight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
    borderBottomWidth: 2,
    borderBottomColor: colors.accentBorder,
  },
  totalAmountDiscount: {
    color: colors.success,
  },
});
