import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import type { TripSummary } from '../repositories';
import { colors, radius, spacing, textStyles } from '../theme';
import { formatDisplayDate } from '../utils/date';
import { Badge } from './Badge';

interface TripCardProps {
  trip: TripSummary;
  onPress: () => void;
  showStatus?: boolean;
}

/** Trip summary card used in the active list and history. */
export function TripCard({ trip, onPress, showStatus = false }: TripCardProps) {
  const isOpen = trip.status === 'open';
  const peoplePreview = trip.peopleNames.join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${trip.title}, ${formatDisplayDate(trip.date)}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {trip.title}
          </Text>
          {showStatus ? (
            <Badge
              label={isOpen ? t('trips.statusOpen') : t('trips.statusCompleted')}
              tone={isOpen ? 'accent' : 'neutral'}
            />
          ) : null}
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText}>{formatDisplayDate(trip.date)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="people-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText}>{tCount('trips.peopleCount', trip.peopleCount)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="cart-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.metaText}>{tCount('trips.itemCount', trip.itemCount)}</Text>
          </View>
        </View>

        {peoplePreview.length > 0 ? (
          <Text style={styles.people} numberOfLines={1}>
            {peoplePreview}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    borderColor: colors.border,
  },
  body: {
    flex: 1,
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...textStyles.heading,
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: spacing.xs,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metaText: {
    ...textStyles.secondary,
    fontSize: 13,
    lineHeight: 18,
  },
  people: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
});
