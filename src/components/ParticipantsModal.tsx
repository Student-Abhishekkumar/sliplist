import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import type { ShoppingItem } from '../repositories';
import { colors, radius, spacing, textStyles } from '../theme';
import { formatQtyWithUnit } from '../utils/quantity';
import { BottomSheetModal } from './BottomSheetModal';
import { Button } from './Button';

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
    <BottomSheetModal
      visible={visible}
      title={t('participants.title')}
      subtitle={t('participants.subtitle', {
        item: item.name,
        qty: formatQtyWithUnit(item.totalQtyMilli, item.unit),
      })}
      onClose={onCancel}
      sheetStyle={styles.sheet}
    >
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
              accessibilityLabel={`${candidate.personName}, ${t('participants.requestedQty', {
                qty: formatQtyWithUnit(candidate.qtyMilli, item.unit),
              })}`}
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
                <Text style={styles.name} numberOfLines={2}>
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
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    maxHeight: '82%',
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
    minHeight: 54,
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
    flexShrink: 0,
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.structureBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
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
