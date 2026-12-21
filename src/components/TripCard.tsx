import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import type { TripSummary } from '../repositories';
import { colors, notebook, radius, spacing, states, textStyles } from '../theme';
import { formatDisplayDate, titleIncludesDate } from '../utils/date';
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
  const dateLabel = formatDisplayDate(trip.date);
  const showDateMeta = !titleIncludesDate(trip.title, trip.date);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        showDateMeta ? `${trip.title}, ${dateLabel}` : trip.title
      }
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <View style={styles.titleWrap}>
            <Text style={styles.title} numberOfLines={2}>
              {trip.title}
            </Text>
          </View>
          {showStatus ? (
            <View style={styles.statusWrap}>
              <Badge
                label={isOpen ? t('trips.statusOpen') : t('trips.statusCompleted')}
                tone={isOpen ? 'accent' : 'neutral'}
              />
            </View>
          ) : null}
        </View>

        <View style={styles.metaRow}>
          {showDateMeta ? (
            <View style={styles.metaItem}>
              <Ionicons name="calendar-outline" size={14} color={colors.structure} />
              <Text style={styles.metaText} numberOfLines={1}>
                {dateLabel}
              </Text>
            </View>
          ) : null}
          <View style={styles.metaItem}>
            <Ionicons name="people-outline" size={14} color={colors.structure} />
            <Text style={styles.metaText} numberOfLines={1}>
              {tCount('trips.peopleCount', trip.peopleCount)}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="cart-outline" size={14} color={colors.structure} />
            <Text style={styles.metaText} numberOfLines={1}>
              {tCount('trips.itemCount', trip.itemCount)}
            </Text>
          </View>
        </View>

        {peoplePreview.length > 0 ? (
          <Text style={styles.people} numberOfLines={1}>
            {peoplePreview}
          </Text>
        ) : null}
      </View>
      <View style={styles.chevron}>
        <Ionicons name="chevron-forward" size={16} color={colors.structure} />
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
    borderLeftWidth: 4,
    borderLeftColor: notebook.marginRule,
    padding: spacing.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.24,
    shadowRadius: 0,
    shadowOffset: { width: 3, height: 3 },
    elevation: 3,
  },
  pressed: {
    backgroundColor: colors.surfaceHigh,
    opacity: states.pressedOpacity,
    transform: [{ scale: states.pressedScale }],
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs + 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
  },
  statusWrap: {
    flexShrink: 1,
    maxWidth: '48%',
    paddingTop: 1,
  },
  title: {
    ...textStyles.heading,
    fontSize: 17,
    lineHeight: 23,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: notebook.highlight,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: 2,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.xs + 2,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
    maxWidth: '100%',
  },
  metaText: {
    ...textStyles.secondary,
    flexShrink: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
  },
  people: {
    ...textStyles.caption,
    color: colors.textSecondary,
    lineHeight: 17,
  },
  chevron: {
    flexShrink: 0,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.structureMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
