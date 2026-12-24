import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import type { TripSummary } from '../repositories';
import { colors, radius, shadows, spacing, states, sunsetGradient } from '../theme';
import { formatDisplayDate, titleIncludesDate } from '../utils/date';
import { formatPaise } from '../utils/money';

interface TripCardProps {
  trip: TripSummary;
  onPress: () => void;
  showStatus?: boolean;
}

const AVATAR_COLORS = [colors.accent, colors.structure, colors.success, '#B45309'];

/**
 * Slip summary card used in the active list and history. Receipt-style
 * design from the Sunset Pop preview: solid warm card (one fill family for
 * body and border, so nothing looks mismatched) with a vertical sunset
 * accent bar, status pill, avatar stack along the top row, then a dashed
 * tear line with the picked-progress bar and slip total underneath.
 */
export function TripCard({ trip, onPress, showStatus = false }: TripCardProps) {
  const isOpen = trip.status === 'open';
  const peoplePreview = trip.peopleNames.join(' · ');
  const dateLabel = formatDisplayDate(trip.date);
  const showDateMeta = !titleIncludesDate(trip.title, trip.date);
  const avatarPeople = trip.peopleNames.slice(0, 3);
  const progressPct =
    trip.groupCount > 0 ? Math.round((trip.pickedCount / trip.groupCount) * 100) : 0;

  const metaParts = [
    ...(showDateMeta ? [dateLabel] : []),
    tCount('trips.peopleCount', trip.peopleCount),
    tCount('trips.itemCount', trip.itemCount),
  ];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        showDateMeta ? `${trip.title}, ${dateLabel}` : trip.title
      }
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        <LinearGradient
          pointerEvents="none"
          colors={[...sunsetGradient]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.accentBar}
        />
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>
            {trip.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {metaParts.join(' · ')}
          </Text>
          {peoplePreview.length > 0 ? (
            <Text style={styles.people} numberOfLines={1}>
              {peoplePreview}
            </Text>
          ) : null}
        </View>
        {showStatus ? (
          isOpen ? (
            <LinearGradient
              pointerEvents="none"
              colors={['#FF6B35', '#F43F5E']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.pill}
            >
              <Text style={styles.pillText}>{t('trips.statusOpen')}</Text>
            </LinearGradient>
          ) : (
            <View style={[styles.pill, styles.pillDone]}>
              <Text style={styles.pillText}>{t('trips.statusCompleted')}</Text>
            </View>
          )
        ) : null}
        {avatarPeople.length > 0 ? (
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
        ) : null}
      </View>

      <View style={styles.tear}>
        <View style={styles.progressTrack}>
          <LinearGradient
            pointerEvents="none"
            colors={[...sunsetGradient]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.progressFill, { width: `${progressPct}%` }]}
          />
        </View>
        <View style={styles.progressLab}>
          <Text style={styles.progressText} numberOfLines={1}>
            {trip.groupCount > 0
              ? t('shopping.pickedCount', { picked: trip.pickedCount, total: trip.groupCount })
              : t('shopping.pickedCountEmpty')}
          </Text>
          <View style={styles.amountRow}>
            <Ionicons name="cart-outline" size={14} color={colors.structure} />
            <Text style={styles.amount}>{formatPaise(trip.totalPaise)}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md + 2,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  pressed: {
    backgroundColor: colors.surfacePressed,
    opacity: states.pressedOpacity,
    transform: [{ scale: states.pressedScale }],
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  accentBar: {
    width: 5,
    borderRadius: 3,
    alignSelf: 'stretch',
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  people: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 1,
    paddingVertical: 5,
    flexShrink: 0,
    overflow: 'hidden',
  },
  pillDone: {
    backgroundColor: colors.success,
  },
  pillText: {
    color: colors.onAccent,
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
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
    borderColor: colors.surface,
  },
  avatarFirst: {
    marginLeft: 0,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  tear: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: colors.border,
    paddingTop: spacing.sm + 2,
    gap: spacing.xs + 1,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(29, 18, 53, 0.10)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressLab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressText: {
    flex: 1,
    minWidth: 0,
    color: colors.textMuted,
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  amount: {
    color: colors.textPrimary,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
