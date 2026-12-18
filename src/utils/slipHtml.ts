import { t, tCount } from '../i18n';
import { formatDisplayDate } from './date';
import { formatPaise, formatSignedPaise } from './money';
import { formatSlipTimestamp, shouldShowRoundOff, type SlipDocument, type SlipLine } from './slip';

/** Escape text for safe inclusion in HTML content and attributes. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderLineRow(line: SlipLine): string {
  const amount = line.signed ? formatSignedPaise(line.amountPaise) : formatPaise(line.amountPaise);
  const detail = line.detail
    ? `<span class="detail">${escapeHtml(line.detail)}</span>`
    : '';
  return `<div class="row"><span class="label">${escapeHtml(line.name)}${detail}</span><span class="amount">${escapeHtml(amount)}</span></div>`;
}

function renderSummaryRow(label: string, value: string, className = ''): string {
  const labelClass = className ? `label ${className}` : 'label muted';
  const amountClass = className ? `amount ${className}` : 'amount';
  return `<div class="row"><span class="${labelClass}">${escapeHtml(label)}</span><span class="${amountClass}">${escapeHtml(value)}</span></div>`;
}

/**
 * Render a slip as a standalone, print-safe HTML document for PDF export
 * (expo-print). Mirrors the in-app SlipPaper preview: white paper, monospace
 * receipt layout, dashed rules.
 */
export function renderSlipHtml(doc: SlipDocument): string {
  const modeTitle =
    doc.kind === 'trip'
      ? t('slip.titleTrip')
      : t('slip.titlePerson', { name: doc.personName ?? '' });
  const extraSummaryLabel =
    doc.kind === 'trip' ? t('split.extraCharges') : t('split.personExtras');

  const itemRows =
    doc.items.length > 0
      ? doc.items.map(renderLineRow).join('')
      : `<div class="empty">${escapeHtml(t('slip.noItems'))}</div>`;

  const extrasSection =
    doc.extras.length > 0
      ? `<div class="section-title">${escapeHtml(t('slip.extrasHeading'))}</div>${doc.extras
          .map(renderLineRow)
          .join('')}`
      : '';

  const roundOffRow = shouldShowRoundOff(doc)
    ? renderSummaryRow(t('split.roundOff'), formatSignedPaise(doc.roundOffPaise))
    : '';

  const totalClass = doc.totalPaise < 0 ? 'amount negative' : 'amount';

  const personSection =
    doc.personTotals.length > 0
      ? `<div class="rule"></div><div class="section-title">${escapeHtml(
          t('slip.perPersonHeading'),
        )}</div>${doc.personTotals
          .map(
            (person) =>
              `<div class="row"><span class="label">${escapeHtml(person.name)}</span><span class="amount${
                person.totalPaise < 0 ? ' negative' : ''
              }">${escapeHtml(formatPaise(person.totalPaise))}</span></div>`,
          )
          .join('')}`
      : '';

  const unpricedNote =
    doc.unpricedItemCount > 0
      ? `<div class="note">${escapeHtml(tCount('slip.unpricedNote', doc.unpricedItemCount))}</div>`
      : '';

  const generated = formatSlipTimestamp(doc.generatedAt);
  const footer = generated
    ? `<div class="footer">${escapeHtml(t('slip.generated', { date: generated }))}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(`${modeTitle} · ${doc.tripTitle}`)}</title>
<style>
  @page { margin: 16px; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #ffffff; color: #111111; }
  body { font-family: 'Courier New', Courier, monospace; font-size: 13px; line-height: 1.45; }
  .slip { width: 100%; max-width: 360px; margin: 0 auto; padding: 24px 8px 32px; }
  .center { text-align: center; }
  .brand { font-size: 11px; letter-spacing: 2.5px; text-transform: uppercase; color: #555555; margin-bottom: 6px; }
  h1 { margin: 0; font-size: 19px; line-height: 1.25; letter-spacing: -0.2px; word-break: break-word; }
  .date { margin-top: 4px; font-size: 12px; color: #555555; }
  .mode { margin-top: 8px; font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; }
  .rule { border-top: 1px dashed #9e9e9e; margin: 12px 0; height: 0; }
  .section-title { font-size: 10px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; color: #555555; margin-bottom: 6px; margin-top: 10px; }
  .section-title:first-of-type { margin-top: 0; }
  .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 3px 0; }
  .label { flex: 1; min-width: 0; word-break: break-word; }
  .detail { display: block; font-size: 11px; color: #666666; margin-top: 1px; }
  .amount { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
  .muted { color: #555555; }
  .total { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 18px; font-weight: 700; padding: 4px 0; }
  .negative { color: #b91c1c; }
  .empty { color: #666666; padding: 4px 0; }
  .note { font-size: 11px; color: #666666; text-align: center; margin-top: 10px; }
  .footer { margin-top: 14px; text-align: center; font-size: 10px; color: #777777; letter-spacing: 0.4px; }
</style>
</head>
<body>
<div class="slip">
  <div class="center">
    <div class="brand">${escapeHtml(t('app.name'))}</div>
    <h1>${escapeHtml(doc.tripTitle)}</h1>
    <div class="date">${escapeHtml(formatDisplayDate(doc.tripDate))}</div>
    <div class="mode">${escapeHtml(modeTitle)}</div>
  </div>
  <div class="rule"></div>
  <div class="section-title">${escapeHtml(t('slip.itemsHeading'))}</div>
  ${itemRows}
  ${extrasSection}
  <div class="rule"></div>
  ${renderSummaryRow(t('split.itemsSubtotal'), formatPaise(doc.itemsSubtotalPaise))}
  ${renderSummaryRow(extraSummaryLabel, formatSignedPaise(doc.extraChargesPaise))}
  ${roundOffRow}
  <div class="rule"></div>
  <div class="total"><span>${escapeHtml(t('split.grandTotal'))}</span><span class="${totalClass}">${escapeHtml(
    formatPaise(doc.totalPaise),
  )}</span></div>
  ${personSection}
  ${unpricedNote}
  ${footer}
</div>
</body>
</html>`;
}
