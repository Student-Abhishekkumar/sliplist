import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing, textStyles } from '../theme';
import { Button } from './Button';
import type { IoniconName } from './IconButton';

interface EmptyStateProps {
  icon: IoniconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: IoniconName;
  style?: StyleProp<ViewStyle>;
}

/** Friendly empty state with a short explanation and optional primary action. */
export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  actionIcon = 'add',
  style,
}: EmptyStateProps) {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={32} color={colors.accent} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="secondary"
          icon={actionIcon}
          fullWidth={false}
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxxl,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.accentMuted,
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...textStyles.heading,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  message: {
    ...textStyles.secondary,
    textAlign: 'center',
    maxWidth: 300,
  },
  action: {
    marginTop: spacing.xl,
  },
});
