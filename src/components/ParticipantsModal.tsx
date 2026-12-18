import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import type { ShoppingItem } from '../repositories';
import { colors, radius, spacing, textStyles } from '../theme';
import { formatQtyWithUnit } from '../utils/quantity';
import { Button } from './Button';
import { IconButton } from './IconButton';

export interface ParticipantCandidate {
  personId: string;
  personName: string;
  /** Total requested quantity for this item across the trip, in thousandths. */
  qtyMilli: number;
}

interface ParticipantsModalProps {
  visible: boolean;
  item: ShoppingItem | null;
  candidates: ParticipantCandidate[];
  loading?: boolean;
  onCancel: () => void;
  onSave: (personIds: string[]) => void;
}

/**
 * Choose who shares one purchase line. Unticked people keep their requests
 * in their own separate line; at least one person must stay selected.
 */
export function ParticipantsModal({
  visible,
  item,
  candidates,
  loading = false,
  onCancel,
  onSave,
}: ParticipantsModalProps) {
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<string[]>([]);

  const itemId = item?.id;
  useEffect(() => {
    if (!visible || !item) return;
    setSelected(item.participants.map((participant) => participant.personId));
    // Initialise only when the sheet opens for a different line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, itemId]);

  if (!item) return null;

  const toggle = (personId: string) => {
    setSelected((current) => {
      if (current.includes(personId)) {
        if (current.length <= 1) return current; // at least one person is required
        return current.filter((id) => id !== personId);
      }
      return [...current, personId];
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessibilityLabel={t('common.cancel')}
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={textStyles.heading}>{t('participants.title')}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {t('participants.subtitle', {
                  item: item.name,
                  qty: formatQtyWithUnit(item.totalQtyMilli, item.unit),
                })}
              </Text>
            </View>
            <IconButton
              icon="close"
              onPress={onCancel}
              accessibilityLabel={t('common.close')}
              variant="surface"
              iconSize={20}
            />
          </View>

          <Text style={styles.hint}>{t('participants.hint')}</Text>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {candidates.map((candidate) => {
              const checked = selected.includes(candidate.personId);
              return (
                <Pressable
                  key={candidate.personId}
                  onPress={() => toggle(candidate.personId)}
                  disabled={loading}
                  accessibilityRole="checkbox"
                  accessibilityLabel={candidate.personName}
                  accessibilityState={{ checked, disabled: loading }}
                  style={({ pressed }) => [
                    styles.row,
                    checked && styles.rowChecked,
                    pressed && !loading && styles.rowPressed,
                  ]}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                    {checked ? (
                      <Ionicons name="checkmark" size={18} color={colors.onAccent} />
                    ) : null}
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.name} numberOfLines={1}>
                      {candidate.personName}
                    </Text>
                    <Text style={styles.qty}>
                      {t('participants.requestedQty', {
                        qty: formatQtyWithUnit(candidate.qtyMilli, item.unit),
                      })}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Button
            label={t('participants.save')}
            icon="checkmark"
            onPress={() => onSave(selected)}
            loading={loading}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.backgroundElevated,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    maxHeight: '82%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  headerText: {
    flex: 1,
    paddingRight: spacing.md,
  },
  subtitle: {
    ...textStyles.secondary,
    marginTop: 2,
  },
  hint: {
    ...textStyles.caption,
    marginBottom: spacing.md,
  },
  list: {
    marginBottom: spacing.md,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowChecked: {
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentMuted,
  },
  rowPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  rowText: {
    flex: 1,
  },
  name: {
    ...textStyles.bodyStrong,
  },
  qty: {
    ...textStyles.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
});
