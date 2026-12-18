import { forwardRef, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import { monoFont, spacing } from '../theme';
import { formatDisplayDate } from '../utils/date';
import { formatPaise, formatSignedPaise } from '../utils/money';
import {
  formatSlipTimestamp,
  shouldShowRoundOff,
  type SlipDocument,
  type SlipLine,
} from '../utils/slip';

const paper = {
  ink: '#111111',
  muted: '#555555',
  faint: '#666666',
  rule: '#A3A3A3',
  negative: '#B91C1C',
} as const;

interface SlipPaperProps {
  document: SlipDocument;
}

function Rule() {
  return (
    <Text style={styles.rule} numberOfLines={1} adjustsFontSizeToFit>
      {'- '.repeat(36)}
    </Text>
  );
}

function LineRow({ line }: { line: SlipLine }) {
  const amount = line.signed ? formatSignedPaise(line.amountPaise) : formatPaise(line.amountPaise);
  return (
    <View style={styles.row}>
      <View style={styles.rowLabel}>
        <Text style={styles.labelText}>{line.name}</Text>
        {line.detail ? <Text style={styles.detail}>{line.detail}</Text> : null}
      </View>
      <Text style={styles.amount}>{amount}</Text>
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, styles.summaryLabel]}>{label}</Text>
      <Text style={styles.amount}>{value}</Text>
    </View>
  );
}

/**
 * In-app receipt preview. Also captured to PNG for image sharing, so it must
 * stay a pure white "paper" surface with all receipt content inside this view.
 * `src/utils/slipHtml.ts` mirrors this layout for PDF export.
 */
export const SlipPaper = forwardRef<ComponentRef<typeof View>, SlipPaperProps>(
  function SlipPaper({ document: doc }, ref) {
  const modeTitle =
    doc.kind === 'trip'
      ? t('slip.titleTrip')
      : t('slip.titlePerson', { name: doc.personName ?? '' });
  const extraSummaryLabel =
    doc.kind === 'trip' ? t('split.extraCharges') : t('split.personExtras');
  const generated = formatSlipTimestamp(doc.generatedAt);

  return (
    <View ref={ref} collapsable={false} style={styles.paper}>
      <View style={styles.header}>
        <Text style={styles.brand}>{t('app.name').toUpperCase()}</Text>
        <Text style={styles.tripTitle}>{doc.tripTitle}</Text>
        <Text style={styles.date}>{formatDisplayDate(doc.tripDate)}</Text>
        <Text style={styles.mode}>{modeTitle}</Text>
      </View>

      <Rule />

      <Text style={styles.sectionTitle}>{t('slip.itemsHeading')}</Text>
      {doc.items.length === 0 ? (
        <Text style={styles.empty}>{t('slip.noItems')}</Text>
      ) : (
        doc.items.map((line, index) => (
          <LineRow key={`${line.name}-${index}`} line={line} />
        ))
      )}

      {doc.extras.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>{t('slip.extrasHeading')}</Text>
          {doc.extras.map((line, index) => (
            <LineRow key={`${line.name}-${index}`} line={line} />
          ))}
        </>
      ) : null}

      <Rule />

      <SummaryRow label={t('split.itemsSubtotal')} value={formatPaise(doc.itemsSubtotalPaise)} />
      <SummaryRow
        label={extraSummaryLabel}
        value={formatSignedPaise(doc.extraChargesPaise)}
      />
      {shouldShowRoundOff(doc) ? (
        <SummaryRow label={t('split.roundOff')} value={formatSignedPaise(doc.roundOffPaise)} />
      ) : null}

      <Rule />

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>{t('split.grandTotal')}</Text>
        <Text style={[styles.totalValue, doc.totalPaise < 0 && styles.negative]}>
          {formatPaise(doc.totalPaise)}
        </Text>
      </View>

      {doc.personTotals.length > 0 ? (
        <>
          <Rule />
          <Text style={styles.sectionTitle}>{t('slip.perPersonHeading')}</Text>
          {doc.personTotals.map((person, index) => (
            <View key={`${person.name}-${index}`} style={styles.row}>
              <Text style={styles.rowLabel}>{person.name}</Text>
              <Text style={[styles.amount, person.totalPaise < 0 && styles.negative]}>
                {formatPaise(person.totalPaise)}
              </Text>
            </View>
          ))}
        </>
      ) : null}

      {doc.unpricedItemCount > 0 ? (
        <Text style={styles.note}>{tCount('slip.unpricedNote', doc.unpricedItemCount)}</Text>
      ) : null}

      {generated ? (
        <Text style={styles.footer}>{t('slip.generated', { date: generated })}</Text>
      ) : null}
    </View>
  );
  },
);

const styles = StyleSheet.create({
  paper: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  header: {
    alignItems: 'center',
  },
  brand: {
    color: paper.muted,
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.5,
    marginBottom: 6,
  },
  tripTitle: {
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  date: {
    color: paper.muted,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  mode: {
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 8,
    textAlign: 'center',
  },
  rule: {
    color: paper.rule,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.5,
    marginVertical: 10,
    textAlign: 'center',
  },
  sectionTitle: {
    color: paper.muted,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 8,
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 3,
  },
  rowLabel: {
    flex: 1,
    minWidth: 0,
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 13,
    lineHeight: 18,
  },
  labelText: {
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  detail: {
    color: paper.faint,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 1,
  },
  summaryLabel: {
    color: paper.muted,
    fontWeight: '400',
  },
  amount: {
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  empty: {
    color: paper.faint,
    fontFamily: monoFont,
    fontSize: 13,
    lineHeight: 18,
    paddingVertical: 3,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 2,
  },
  totalLabel: {
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    flex: 1,
  },
  totalValue: {
    color: paper.ink,
    fontFamily: monoFont,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  negative: {
    color: paper.negative,
  },
  note: {
    color: paper.faint,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 10,
  },
  footer: {
    color: '#777777',
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.4,
    textAlign: 'center',
    marginTop: 14,
  },
});
