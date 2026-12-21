import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import type { TripSummary } from '../repositories';
import { colors, notebook, radius, spacing, textStyles } from '../theme';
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
          <View style={styles.titleWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {trip.title}
            </Text>
          </View>
          {showStatus ? (
            <Badge
              label={isOpen ? t('trips.statusOpen') : t('trips.statusCompleted')}
              tone={isOpen ? 'accent' : 'neutral'}
            />
          ) : null}
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={14} color={colors.accent} />
            <Text style={styles.metaText}>{formatDisplayDate(trip.date)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="people-outline" size={14} color={colors.accent} />
            <Text style={styles.metaText}>{tCount('trips.peopleCount', trip.peopleCount)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="cart-outline" size={14} color={colors.accent} />
            <Text style={styles.metaText}>{tCount('trips.itemCount', trip.itemCount)}</Text>
          </View>
        </View>

        {peoplePreview.length > 0 ? (
          <Text style={styles.people} numberOfLines={1}>
            {peoplePreview}
          </Text>
        ) : null}
      </View>
      <View style={styles.chevron}>
        <Ionicons name="chevron-forward" size={18} color={colors.accent} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    borderLeftWidth: 5,
    borderLeftColor: notebook.marginRule,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.28,
    shadowRadius: 0,
    shadowOffset: { width: 4, height: 4 },
    elevation: 4,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    transform: [{ scale: 0.99 }],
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
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...textStyles.heading,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: notebook.highlight,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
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
  chevron: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
