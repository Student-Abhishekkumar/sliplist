import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import type { TripSummary } from '../repositories';
import { colors, radius, shadows, spacing, states, sunsetGradient, textStyles } from '../theme';
import { formatDisplayDate, titleIncludesDate } from '../utils/date';
import { Badge } from './Badge';

interface TripCardProps {
  trip: TripSummary;
  onPress: () => void;
  showStatus?: boolean;
}

const AVATAR_COLORS = [colors.accent, colors.structure, colors.success, '#B45309'];

/** Trip summary card used in the active list and history. */
export function TripCard({ trip, onPress, showStatus = false }: TripCardProps) {
  const isOpen = trip.status === 'open';
  const peoplePreview = trip.peopleNames.join(' · ');
  const dateLabel = formatDisplayDate(trip.date);
  const showDateMeta = !titleIncludesDate(trip.title, trip.date);
  const avatarPeople = trip.peopleNames.slice(0, 3);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        showDateMeta ? `${trip.title}, ${dateLabel}` : trip.title
      }
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={[...sunsetGradient]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.accentBar}
      />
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
          <View style={styles.peopleRow}>
            <View style={styles.avatarStack}>
              {avatarPeople.map((personName, index) => (
                <View
                  key={`${personName}-${index}`}
                  style={[
                    styles.avatar,
                    index === 0 && styles.avatarFirst,
                    { backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length] },
                  ]}
                >
                  <Text style={styles.avatarText}>
                    {(personName.trim()[0] ?? '?').toUpperCase()}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={styles.people} numberOfLines={1}>
              {peoplePreview}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.chevron}>
        <Ionicons name="chevron-forward" size={16} color={colors.accent} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(255, 253, 248, 0.62)',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    padding: spacing.lg,
    paddingLeft: spacing.xl + spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    overflow: 'hidden',
    shadowColor: colors.accent,
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 5,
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
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.md,
    rowGap: 2,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    marginTop: 2,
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
  peopleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  avatarStack: {
    flexDirection: 'row',
    flexShrink: 0,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -7,
    borderWidth: 2,
    borderColor: 'rgba(255, 253, 248, 0.95)',
  },
  avatarFirst: {
    marginLeft: 0,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  people: {
    ...textStyles.caption,
    color: colors.textSecondary,
    lineHeight: 17,
    flexShrink: 1,
    minWidth: 0,
  },
  chevron: {
    flexShrink: 0,
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
