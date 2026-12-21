import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomDock } from '../components/BottomDock';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CollapsibleHeader, useCollapsibleHeader } from '../components/CollapsibleHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorBanner } from '../components/ErrorBanner';
import { ContentContainer, Screen } from '../components/Screen';
import { ScreenHeader } from '../components/ScreenHeader';
import { useLanguage } from '../hooks/useLanguage';
import { t } from '../i18n';
import type { TripsStackParamList } from '../navigation/types';
import { useShoppingStore } from '../store/useShoppingStore';
import { colors, notebook, radius, spacing, textStyles } from '../theme';
import { formatPaise, formatSignedPaise } from '../utils/money';
import { formatQtyMilli } from '../utils/quantity';
import { computeTripSplit, type SplitLine } from '../utils/split';
import { toTripSplitInput } from '../utils/splitInput';
import { getInitials } from '../utils/text';

type Props = NativeStackScreenProps<TripsStackParamList, 'SplitPreview'>;

function formatLineQty(line: SplitLine): string {
  const qty = formatQtyMilli(line.qtyMilli);
  return line.unit ? `${qty} ${line.unit}` : qty;
}

/** Per-person split preview: subtotal, shared extras, round-off, and grand total. */
export function SplitPreviewScreen({ navigation, route }: Props) {
  useLanguage();

  const { tripId } = route.params;

  const data = useShoppingStore((state) => state.data);
  const loading = useShoppingStore((state) => state.loading);
  const error = useShoppingStore((state) => state.error);
  const loadShopping = useShoppingStore((state) => state.loadShopping);
  const clearError = useShoppingStore((state) => state.clearError);
  const header = useCollapsibleHeader();

  useFocusEffect(
    useCallback(() => {
      void loadShopping(tripId);
    }, [loadShopping, tripId]),
  );

  const shopping = data?.trip.id === tripId ? data : null;

  const split = useMemo(() => {
    if (!shopping) return null;
    return computeTripSplit(toTripSplitInput(shopping));
  }, [shopping]);

  if (!shopping || !split) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader title={t('split.title')} onBack={() => navigation.goBack()} />
        </ContentContainer>
        <View style={styles.centered}>
          {loading || !error ? (
            <ActivityIndicator color={colors.accent} size="large" />
          ) : (
            <View style={styles.stateWrap}>
              <ErrorBanner message={error} onRetry={() => void loadShopping(tripId)} />
              <EmptyState
                icon="receipt-outline"
                title={t('shopping.notFoundTitle')}
                message={t('shopping.notFoundMessage')}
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

  if (shopping.people.length === 0) {
    return (
      <Screen>
        <ContentContainer>
          <ScreenHeader
            title={t('split.title')}
            subtitle={shopping.trip.title}
            onBack={() => navigation.goBack()}
          />
        </ContentContainer>
        <View style={styles.centered}>
          <EmptyState
            icon="git-network-outline"
            title={t('split.emptyTitle')}
            message={t('split.emptyMessage')}
            actionLabel={t('split.emptyAction')}
            actionIcon="arrow-back-outline"
            onAction={() => navigation.goBack()}
          />
        </View>
      </Screen>
    );
  }

  const showRoundOffColumn =
    shopping.trip.roundOffMode !== 'none' || split.totalRoundOffPaise !== 0;

  return (
    <Screen>
      <CollapsibleHeader
        control={header}
        title={t('split.title')}
        subtitle={shopping.trip.title}
        onBack={() => navigation.goBack()}
      />

      {error ? (
        <ContentContainer style={styles.bannerWrap}>
          <ErrorBanner
            message={error}
            onRetry={() => void loadShopping(tripId)}
            onDismiss={clearError}
          />
        </ContentContainer>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        onScroll={header.onScroll}
        scrollEventThrottle={16}
      >
        <ContentContainer style={styles.content}>
          <Card style={styles.summaryCard}>
            <SummaryRow
              label={t('split.itemsSubtotal')}
              value={formatPaise(split.totalSubtotalPaise)}
            />
            <SummaryRow
              label={t('split.extraCharges')}
              value={formatSignedPaise(split.extraChargesPaise)}
              valueStyle={split.extraChargesPaise < 0 ? styles.amountDiscount : undefined}
            />
            {showRoundOffColumn ? (
              <SummaryRow
                label={t('split.roundOff')}
                value={formatSignedPaise(split.totalRoundOffPaise)}
              />
            ) : null}
            <View style={styles.divider} />
            <View style={styles.grandRow}>
              <Text style={styles.grandLabel}>{t('split.grandTotal')}</Text>
              <Text
                style={[styles.grandValue, split.grandTotalPaise < 0 && styles.amountNegative]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatPaise(split.grandTotalPaise)}
              </Text>
            </View>
          </Card>

          <Text style={styles.sectionLabel}>{t('tripDetail.peopleHeading')}</Text>

          <View style={styles.peopleList}>
            {split.people.map((person) => {
              const visibleLines = person.lines.filter((line) => line.amountPaise !== 0);
              return (
                <Card key={person.personId} style={styles.personCard}>
                  <View style={styles.personHeader}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{getInitials(person.personName)}</Text>
                    </View>
                    <View style={styles.personNameWrap}>
                      <Text style={styles.personName} numberOfLines={2}>
                        {person.personName}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.personTotal,
                        person.totalPaise < 0 && styles.amountNegative,
                      ]}
                      numberOfLines={1}
                    >
                      {formatPaise(person.totalPaise)}
                    </Text>
                  </View>

                  {visibleLines.length === 0 ? (
                    <Text style={styles.noLines}>{t('split.noLines')}</Text>
                  ) : (
                    <View style={styles.lines}>
                      {visibleLines.map((line, index) => (
                        <View
                          key={`${line.purchaseId ?? line.name}-${index}`}
                          style={styles.lineRow}
                        >
                          <View style={styles.lineText}>
                            <Text style={styles.lineName} numberOfLines={2}>
                              {line.name}
                            </Text>
                            <Text style={styles.lineQty}>{formatLineQty(line)}</Text>
                          </View>
                          <Text style={styles.lineAmount}>{formatPaise(line.amountPaise)}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={styles.breakdown}>
                    <BreakdownRow
                      label={t('split.personItems')}
                      value={formatPaise(person.subtotalPaise)}
                    />
                    <BreakdownRow
                      label={t('split.personExtras')}
                      value={formatSignedPaise(person.extraChargesSharePaise)}
                    />
                    {showRoundOffColumn || person.roundOffPaise !== 0 ? (
                      <BreakdownRow
                        label={t('split.personRoundOff')}
                        value={formatSignedPaise(person.roundOffPaise)}
                      />
                    ) : null}
                    <View style={styles.divider} />
                    <BreakdownRow
                      label={t('split.grandTotal')}
                      value={formatPaise(person.totalPaise)}
                      strong
                      negative={person.totalPaise < 0}
                    />
                  </View>
                </Card>
              );
            })}
          </View>

          <View style={styles.noteRow}>
            <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} />
            <Text style={styles.note}>{t('split.note')}</Text>
          </View>
        </ContentContainer>
      </ScrollView>

      <BottomDock>
        <Button
          label={t('slip.title')}
          icon="receipt-outline"
          onPress={() => navigation.navigate('SlipPreview', { tripId })}
        />
      </BottomDock>
    </Screen>
  );
}

interface SummaryRowProps {
  label: string;
  value: string;
  valueStyle?: object;
}

function SummaryRow({ label, value, valueStyle }: SummaryRowProps) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, valueStyle]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

interface BreakdownRowProps {
  label: string;
  value: string;
  strong?: boolean;
  negative?: boolean;
}

function BreakdownRow({ label, value, strong = false, negative = false }: BreakdownRowProps) {
  return (
    <View style={styles.breakdownRow}>
      <Text style={[styles.breakdownLabel, strong && styles.breakdownLabelStrong]}>{label}</Text>
      <Text
        style={[
          styles.breakdownValue,
          strong && styles.breakdownValueStrong,
          negative && styles.amountNegative,
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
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
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.lg,
  },
  summaryCard: {
    gap: spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 28,
  },
  summaryLabel: {
    ...textStyles.secondary,
    flex: 1,
    minWidth: 0,
  },
  summaryValue: {
    flexShrink: 0,
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.xs,
  },
  grandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  grandLabel: {
    ...textStyles.label,
    flex: 1,
    minWidth: 0,
  },
  grandValue: {
    minWidth: 0,
    maxWidth: '55%',
    color: colors.accent,
    fontSize: 24,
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
  amountDiscount: {
    color: colors.success,
  },
  amountNegative: {
    color: colors.danger,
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
    marginBottom: -spacing.xs,
  },
  peopleList: {
    gap: spacing.md,
  },
  personCard: {
    gap: spacing.md,
  },
  personHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: notebook.highlight,
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  personNameWrap: {
    flex: 1,
    minWidth: 0,
  },
  personName: {
    ...textStyles.heading,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: notebook.highlight,
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: 'hidden',
  },
  personTotal: {
    minWidth: 0,
    maxWidth: '50%',
    color: colors.accent,
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  noLines: {
    ...textStyles.secondary,
    color: colors.textMuted,
  },
  lines: {
    gap: spacing.sm,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  lineText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  lineName: {
    ...textStyles.bodyStrong,
    fontSize: 14,
  },
  lineQty: {
    ...textStyles.caption,
  },
  lineAmount: {
    flexShrink: 0,
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  breakdown: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 24,
  },
  breakdownLabel: {
    flex: 1,
    minWidth: 0,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  breakdownLabelStrong: {
    color: colors.textPrimary,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  breakdownValue: {
    flexShrink: 0,
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  breakdownValueStrong: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  note: {
    ...textStyles.caption,
    flex: 1,
    minWidth: 0,
    lineHeight: 18,
  },
});
