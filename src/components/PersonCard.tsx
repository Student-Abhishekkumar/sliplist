import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import type { PersonWithItems } from '../repositories';
import { colors, notebook, radius, spacing, textStyles } from '../theme';
import type { Item } from '../db/models';
import { formatQtyWithUnit } from '../utils/quantity';
import { getInitials } from '../utils/text';
import { Card } from './Card';
import { IconButton } from './IconButton';

interface PersonCardProps {
  person: PersonWithItems;
  onAddItem: () => void;
  onEditPerson: () => void;
  onDeletePerson: () => void;
  onEditItem: (item: Item) => void;
  onDeleteItem: (item: Item) => void;
}

/**
 * Each person gets their own box/card. Items are listed inside the card, with
 * an add-item action pinned at the bottom of the card.
 */
export function PersonCard({
  person,
  onAddItem,
  onEditPerson,
  onDeletePerson,
  onEditItem,
  onDeleteItem,
}: PersonCardProps) {
  const itemsCount = tCount('personCard.itemsCount', person.items.length);
  const meta = person.phone ? `${person.phone} · ${itemsCount}` : itemsCount;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{getInitials(person.name)}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.name} numberOfLines={2}>
            {person.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <IconButton
          icon="pencil-outline"
          onPress={onEditPerson}
          accessibilityLabel={t('personCard.editPerson', { name: person.name })}
          iconSize={20}
        />
        <IconButton
          icon="trash-outline"
          onPress={onDeletePerson}
          accessibilityLabel={t('personCard.deletePerson', { name: person.name })}
          iconSize={20}
        />
      </View>

      <View style={styles.items}>
        {person.items.length === 0 ? (
          <Text style={styles.noItems}>{t('personCard.noItems')}</Text>
        ) : (
          person.items.map((item, index) => (
            <View
              key={item.id}
              style={[styles.itemRow, index > 0 && styles.itemDivider]}
            >
              <View style={styles.bullet} />
              <Pressable
                onPress={() => onEditItem(item)}
                accessibilityRole="button"
                accessibilityLabel={`${t('personCard.editItem', { name: item.name })}, ${formatQtyWithUnit(item.qtyMilli, item.unit)}`}
                style={({ pressed }) => [styles.itemMain, pressed && styles.itemPressed]}
              >
                <View style={styles.itemText}>
                  <Text style={styles.itemName} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.note ? (
                    <Text style={styles.itemNote} numberOfLines={1}>
                      {item.note}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.qty}>{formatQtyWithUnit(item.qtyMilli, item.unit)}</Text>
              </Pressable>
              <IconButton
                icon="trash-outline"
                onPress={() => onDeleteItem(item)}
                accessibilityLabel={t('personCard.deleteItem', { name: item.name })}
                iconSize={18}
              />
            </View>
          ))
        )}
      </View>

      <Pressable
        onPress={onAddItem}
        accessibilityRole="button"
        accessibilityLabel={t('personCard.addItem')}
        style={({ pressed }) => [styles.addButton, pressed && styles.addButtonPressed]}
      >
        <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
        <Text style={styles.addLabel} numberOfLines={1}>
          {t('personCard.addItem')}
        </Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md + 2,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    flexShrink: 0,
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
    fontSize: 15,
    fontWeight: '700',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.xs,
  },
  name: {
    ...textStyles.heading,
  },
  meta: {
    ...textStyles.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  items: {
    backgroundColor: colors.backgroundElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderLeftWidth: 2,
    borderLeftColor: notebook.marginRule,
    paddingHorizontal: spacing.sm,
  },
  noItems: {
    ...textStyles.secondary,
    color: colors.textMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  itemRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingLeft: spacing.xs,
    paddingRight: 0,
    paddingVertical: spacing.xs,
  },
  itemMain: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  itemDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  itemPressed: {
    opacity: 0.75,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
    marginLeft: spacing.xs,
  },
  itemText: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    ...textStyles.bodyStrong,
  },
  itemNote: {
    ...textStyles.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  qty: {
    flexShrink: 1,
    maxWidth: '42%',
    textAlign: 'right',
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  addButton: {
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
    borderStyle: 'dashed',
    backgroundColor: colors.accentMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  addButtonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.99 }],
  },
  addLabel: {
    flexShrink: 1,
    minWidth: 0,
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
});
