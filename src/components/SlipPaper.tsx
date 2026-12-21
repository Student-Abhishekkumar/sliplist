import { forwardRef, type ComponentRef } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { t, tCount } from '../i18n';
import { monoFont, receiptColors, spacing } from '../theme';
import { formatPaise, formatSignedPaise } from '../utils/money';
import { buildQrMatrix } from '../utils/qr';
import {
  buildUpiPaymentUri,
  formatReceiptDateTime,
  formatSlipTimestamp,
  shouldShowRoundOff,
  type SlipDocument,
  type SlipLine,
} from '../utils/slip';
import { PAYMENT_MODE_KEYS } from '../utils/slipProfile';
import { QrCodeView } from './QrCodeView';

interface SlipPaperProps {
  document: SlipDocument;
}

function Rule() {
  return <View style={styles.rule} />;
}

function MetaRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={[styles.metaValue, strong && styles.metaValueStrong]}>{value}</Text>
    </View>
  );
}

function LineRow({ line }: { line: SlipLine }) {
  const amount = line.signed ? formatSignedPaise(line.amountPaise) : formatPaise(line.amountPaise);
  return (
    <View style={styles.itemRow}>
      <View style={styles.itemLabel}>
        <Text style={styles.itemName}>{line.name}</Text>
        {line.detail ? <Text style={styles.itemDetail}>{line.detail}</Text> : null}
      </View>
      <Text style={[styles.itemAmount, line.amountPaise < 0 && styles.negative]}>{amount}</Text>
    </View>
  );
}

function SummaryRow({
  label,
  value,
  negative = false,
}: {
  label: string;
  value: string;
  negative?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, negative && styles.negative]}>{value}</Text>
    </View>
  );
}

/**
 * In-app anime-pop receipt preview. Also captured to PNG for image/WhatsApp
 * sharing, so every receipt element lives inside this view and the background
 * covers the full surface. `src/utils/slipHtml.ts` mirrors this layout for PDF.
 */
export const SlipPaper = forwardRef<ComponentRef<typeof View>, SlipPaperProps>(
  function SlipPaper({ document: doc }, ref) {
    const header = doc.header;
    const flags = header.hideFlags;
    const modeTitle =
      doc.kind === 'trip'
        ? t('slip.titleTrip')
        : t('slip.titlePerson', { name: doc.personName ?? '' });
    const extraSummaryLabel =
      doc.kind === 'trip' ? t('split.extraCharges') : t('split.personExtras');
    const generated = formatSlipTimestamp(doc.generatedAt);

    const slipNo = header.slipNo.trim();
    const dateSummary = formatReceiptDateTime(header.dateTime, flags.time);
    const shopName = header.shopName.trim();
    const shopAddress = header.shopAddress.trim();
    const shopPhone = header.shopPhone.trim();
    const gstin = header.gstin.trim();
    const buyerName = header.billedToName.trim();
    const buyerPhone = header.billedToPhone.trim();
    const note = header.note.trim();
    const upiId = header.upiId.trim();

    const showLogo = !flags.logo && Boolean(header.logoUri);
    const showAddress = !flags.shopAddress && shopAddress.length > 0;
    const showPhone = !flags.shopPhone && shopPhone.length > 0;
    const showGstin = header.gstinVisible && gstin.length > 0;
    const showPayment = !flags.paymentMode;
    const showBuyer = !flags.buyer && (buyerName.length > 0 || buyerPhone.length > 0);
    const showNote = !flags.note && note.length > 0;

    const upiUri =
      !flags.upiQr && doc.totalPaise > 0 ? buildUpiPaymentUri(header, doc.totalPaise) : null;
    const qrMatrix = upiUri ? buildQrMatrix(upiUri) : null;
    const showUpi = Boolean(upiUri) && qrMatrix !== null;
    const paymentLabel = t(PAYMENT_MODE_KEYS[header.paymentMode]);

    return (
      <View ref={ref} collapsable={false} style={styles.paper}>
        <View style={styles.header}>
          <Text style={styles.brand}>{t('app.name').toUpperCase()}</Text>
          {showLogo && header.logoUri ? (
            <View style={styles.logoWrap}>
              <Image
                source={{ uri: header.logoUri }}
                style={styles.logo}
                resizeMode="contain"
                accessibilityLabel={t('slip.logoAlt')}
              />
            </View>
          ) : null}
          <Text style={styles.mode}>{modeTitle}</Text>
          {shopName ? <Text style={styles.shopName}>{shopName}</Text> : null}
          {shopName ? (
            <Text style={styles.tripTitle}>{doc.tripTitle}</Text>
          ) : (
            <Text style={styles.titleMain}>{doc.tripTitle}</Text>
          )}
          {showAddress ? <Text style={styles.contact}>{shopAddress}</Text> : null}
          {showPhone ? <Text style={styles.contact}>{shopPhone}</Text> : null}
          {showGstin ? (
            <Text style={styles.gstin}>
              {t('slip.gstinLabel')}: {gstin}
            </Text>
          ) : null}
        </View>

        <Rule />

        <View style={styles.meta}>
          {slipNo ? <MetaRow label={t('slip.slipNoLabel')} value={slipNo} strong /> : null}
          {dateSummary ? <MetaRow label={t('slip.receiptDate')} value={dateSummary} /> : null}
          {showPayment ? <MetaRow label={t('slip.paymentLabel')} value={paymentLabel} /> : null}
          {showBuyer ? (
            <MetaRow
              label={t('slip.billedTo')}
              value={[buyerName, buyerPhone].filter((part) => part.length > 0).join('\n')}
            />
          ) : null}
        </View>

        <Rule />

        <Text style={styles.sectionTitle}>{t('slip.itemsHeading')}</Text>
        <View style={styles.tableHead}>
          <Text style={styles.tableHeadText}>{t('slip.colItem')}</Text>
          <Text style={styles.tableHeadText}>{t('slip.colAmount')}</Text>
        </View>
        {doc.items.length === 0 ? (
          <Text style={styles.empty}>{t('slip.noItems')}</Text>
        ) : (
          doc.items.map((line, index) => <LineRow key={`${line.name}-${index}`} line={line} />)
        )}

        {doc.extras.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>{t('slip.extrasHeading')}</Text>
            {doc.extras.map((line, index) => (
              <LineRow key={`${line.name}-${index}`} line={line} />
            ))}
          </>
        ) : null}

        <View style={styles.totals}>
          <SummaryRow label={t('split.itemsSubtotal')} value={formatPaise(doc.itemsSubtotalPaise)} />
          <SummaryRow
            label={extraSummaryLabel}
            value={formatSignedPaise(doc.extraChargesPaise)}
            negative={doc.extraChargesPaise < 0}
          />
          {shouldShowRoundOff(doc) ? (
            <SummaryRow
              label={t('split.roundOff')}
              value={formatSignedPaise(doc.roundOffPaise)}
              negative={doc.roundOffPaise < 0}
            />
          ) : null}
        </View>

        <View style={styles.totalBar}>
          <Text style={styles.totalLabel}>{t('split.grandTotal')}</Text>
          <Text style={[styles.totalValue, doc.totalPaise < 0 && styles.negative]}>
            {formatPaise(doc.totalPaise)}
          </Text>
        </View>

        {doc.personTotals.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>{t('slip.perPersonHeading')}</Text>
            {doc.personTotals.map((person, index) => (
              <View key={`${person.name}-${index}`} style={styles.personRow}>
                <Text style={styles.personName}>{person.name}</Text>
                <Text style={[styles.personAmount, person.totalPaise < 0 && styles.negative]}>
                  {formatPaise(person.totalPaise)}
                </Text>
              </View>
            ))}
          </>
        ) : null}

        {doc.unpricedItemCount > 0 ? (
          <Text style={styles.unpricedNote}>
            {tCount('slip.unpricedNote', doc.unpricedItemCount)}
          </Text>
        ) : null}

        {showUpi && qrMatrix && upiUri ? (
          <View style={styles.upiCard}>
            <View style={styles.qrWrap}>
              <QrCodeView matrix={qrMatrix} size={132} accessibilityLabel={t('slip.qrLabel')} />
            </View>
            <View style={styles.upiInfo}>
              <Text style={styles.upiTitle}>{t('slip.upiScan')}</Text>
              <Text style={styles.upiAmount}>{formatPaise(doc.totalPaise)}</Text>
              <Text style={styles.upiId} numberOfLines={2}>
                {t('slip.upiIdLabel')}: {upiId}
              </Text>
              <Text style={styles.upiHint}>{t('slip.upiHint')}</Text>
            </View>
          </View>
        ) : null}

        {showNote ? (
          <View style={styles.noteBox}>
            <Text style={styles.noteText}>{note}</Text>
          </View>
        ) : null}

        <Text style={styles.thankYou}>{t('slip.thankYou')}</Text>
        {generated ? (
          <Text style={styles.generated}>{t('slip.generated', { date: generated })}</Text>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  paper: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: receiptColors.paper,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  header: {
    alignItems: 'center',
    maxWidth: '100%',
  },
  brand: {
    maxWidth: '100%',
    color: receiptColors.muted,
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.4,
    marginBottom: 4,
  },
  logoWrap: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    borderRadius: 10,
    backgroundColor: receiptColors.qrTile,
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 52,
    height: 52,
  },
  mode: {
    maxWidth: '100%',
    color: receiptColors.accent,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: spacing.md,
  },
  shopName: {
    maxWidth: '100%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  tripTitle: {
    maxWidth: '100%',
    color: receiptColors.muted,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 2,
  },
  titleMain: {
    maxWidth: '100%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  contact: {
    maxWidth: '100%',
    color: receiptColors.muted,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 2,
  },
  gstin: {
    maxWidth: '100%',
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.3,
    textAlign: 'center',
    marginTop: 4,
  },
  rule: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: receiptColors.border,
    marginVertical: spacing.md,
  },
  meta: {
    gap: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaLabel: {
    flexShrink: 0,
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    minWidth: 84,
  },
  metaValue: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'right',
  },
  metaValueStrong: {
    fontWeight: '700',
  },
  sectionTitle: {
    maxWidth: '100%',
    color: receiptColors.muted,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
    marginBottom: 4,
  },
  tableHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: receiptColors.border,
  },
  tableHeadText: {
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 9.5,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: receiptColors.rowBorder,
  },
  itemLabel: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  itemDetail: {
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  itemAmount: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '45%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  empty: {
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
    paddingVertical: spacing.sm,
  },
  totals: {
    marginTop: spacing.md,
    gap: 3,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 2,
  },
  summaryLabel: {
    flex: 1,
    minWidth: 0,
    maxWidth: '100%',
    color: receiptColors.muted,
    fontFamily: monoFont,
    fontSize: 12.5,
    lineHeight: 18,
  },
  summaryValue: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '45%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  totalBar: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: receiptColors.panel,
    borderWidth: 1,
    borderColor: receiptColors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },
  totalLabel: {
    flex: 1,
    minWidth: 0,
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
  totalValue: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '48%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  negative: {
    color: receiptColors.negative,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: 3,
  },
  personName: {
    flex: 1,
    minWidth: 0,
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 12.5,
    lineHeight: 18,
  },
  personAmount: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '45%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  unpricedNote: {
    maxWidth: '100%',
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 10.5,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  upiCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
    padding: spacing.md,
    backgroundColor: receiptColors.panel,
    borderWidth: 1,
    borderColor: receiptColors.border,
    borderRadius: 14,
  },
  qrWrap: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  upiInfo: {
    flex: 1,
    minWidth: 0,
  },
  upiTitle: {
    color: receiptColors.accent,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  upiAmount: {
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    marginTop: 2,
  },
  upiId: {
    color: receiptColors.muted,
    fontFamily: monoFont,
    fontSize: 10.5,
    lineHeight: 15,
    marginTop: 3,
  },
  upiHint: {
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 10.5,
    lineHeight: 15,
    marginTop: 3,
  },
  noteBox: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: receiptColors.panel,
    borderRadius: 10,
    borderLeftWidth: 2,
    borderLeftColor: receiptColors.accent,
  },
  noteText: {
    color: receiptColors.noteText,
    fontFamily: monoFont,
    fontSize: 11.5,
    lineHeight: 17,
  },
  thankYou: {
    maxWidth: '100%',
    color: receiptColors.ink,
    fontFamily: monoFont,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  generated: {
    maxWidth: '100%',
    color: receiptColors.faint,
    fontFamily: monoFont,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.4,
    textAlign: 'center',
    marginTop: 4,
  },
});
