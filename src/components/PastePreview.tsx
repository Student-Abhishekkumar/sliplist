import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { t, tCount, type TranslationKey } from '../i18n';
import { colors, notebook, radius, spacing, textStyles } from '../theme';
import type {
  ParsedPasteList,
  UnassignedEntry,
  UnassignedReason,
} from '../utils/pasteParser';
import { formatQtyWithUnit } from '../utils/quantity';
import { getInitials } from '../utils/text';
import { Badge } from './Badge';
import { Card } from './Card';

function unassignedReasonKey(reason: UnassignedReason): TranslationKey {
  switch (reason) {
    case 'no-item-name':
      return 'paste.unassignedReason.no-item-name';
    case 'unrecognized':
      return 'paste.unassignedReason.unrecognized';
    case 'person-without-items':
      return 'paste.unassignedReason.person-without-items';
  }
}

interface PasteUnassignedCardProps {
  entries: readonly UnassignedEntry[];
  heading: string;
  hint?: string;
}

/** Lines the parser could not turn into items, shown with the reason. */
export function PasteUnassignedCard({ entries, heading, hint }: PasteUnassignedCardProps) {
  if (entries.length === 0) return null;

  return (
    <Card style={styles.unassignedCard}>
      <View style={styles.unassignedHeader}>
        <Ionicons name="alert-circle-outline" size={20} color={colors.warning} />
        <Text style={styles.unassignedHeading}>{heading}</Text>
      </View>
      <View style={styles.unassignedList}>
        {entries.map((entry, index) => (
          <View
            key={`${entry.sourceLine}-${entry.reason}-${index}`}
            style={[styles.unassignedRow, index > 0 && styles.rowDivider]}
          >
            <Text style={styles.unassignedText} numberOfLines={4}>
              {entry.text}
            </Text>
            <Text style={styles.unassignedReason}>{t(unassignedReasonKey(entry.reason))}</Text>
          </View>
        ))}
      </View>
      {hint ? <Text style={styles.unassignedHint}>{hint}</Text> : null}
    </Card>
  );
}

interface PastePreviewProps {
  parsed: ParsedPasteList;
}

/**
 * Live, read-only preview of the parsed paste: people as cards, items with
 * quantity + unit, low-confidence badges, catalog hints, and unassigned lines.
 */
export function PastePreview({ parsed }: PastePreviewProps) {
  return (
    <View style={styles.container}>
      {parsed.people.map((person, personIndex) => (
        <Card key={`${person.name}-${personIndex}`} style={styles.personCard}>
          <View style={styles.personHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{getInitials(person.name)}</Text>
            </View>
            <Text style={styles.personName} numberOfLines={2}>
              {person.name}
            </Text>
            <Text style={styles.personCount}>{tCount('paste.itemsCount', person.items.length)}</Text>
          </View>

          <View style={styles.items}>
            {person.items.map((item, itemIndex) => (
              <View
                key={`${item.sourceLine}-${item.name}-${itemIndex}`}
                style={[styles.itemRow, itemIndex > 0 && styles.rowDivider]}
              >
                <View style={styles.bullet} />
                <View style={styles.itemMain}>
                  <Text style={styles.itemName} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {item.confidence === 'low' || item.suggestion ? (
                    <View style={styles.itemMeta}>
                      {item.confidence === 'low' ? (
                        <Badge label={t('paste.lowConfidenceBadge')} tone="warning" />
                      ) : null}
                      {item.suggestion ? (
                        <Text style={styles.suggestion}>
                          {t('paste.suggestionHint', { name: item.suggestion })}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                <Text style={styles.qty}>{formatQtyWithUnit(item.qtyMilli, item.unit)}</Text>
              </View>
            ))}
          </View>
        </Card>
      ))}

      {parsed.unassigned.length > 0 ? (
        <PasteUnassignedCard
          entries={parsed.unassigned}
          heading={tCount('paste.unassignedCount', parsed.unassigned.length)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  personCard: {
    padding: spacing.md + 2,
    gap: spacing.md,
  },
  personHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    flexShrink: 0,
    width: 38,
    height: 38,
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
  personName: {
    flex: 1,
    minWidth: 0,
    ...textStyles.heading,
    fontSize: 17,
    lineHeight: 22,
  },
  personCount: {
    flexShrink: 0,
    ...textStyles.caption,
    color: colors.textSecondary,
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
  itemRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
    paddingVertical: spacing.sm,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
    marginLeft: spacing.xs,
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  itemName: {
    ...textStyles.bodyStrong,
  },
  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  suggestion: {
    ...textStyles.caption,
    color: colors.accent,
    flexShrink: 1,
    minWidth: 0,
  },
  qty: {
    flexShrink: 1,
    maxWidth: '42%',
    textAlign: 'right',
    color: colors.textPrimary,
    backgroundColor: notebook.highlight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginLeft: spacing.xs,
  },
  unassignedCard: {
    gap: spacing.md,
  },
  unassignedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  unassignedHeading: {
    ...textStyles.bodyStrong,
    flex: 1,
    minWidth: 0,
    color: colors.warning,
  },
  unassignedList: {
    backgroundColor: colors.backgroundElevated,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderLeftWidth: 2,
    borderLeftColor: colors.warning,
    paddingHorizontal: spacing.md,
  },
  unassignedRow: {
    paddingVertical: spacing.sm,
    gap: 2,
  },
  unassignedText: {
    ...textStyles.body,
    color: colors.textPrimary,
  },
  unassignedReason: {
    ...textStyles.caption,
    color: colors.warning,
  },
  unassignedHint: {
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
});
