import { t, tCount } from '../i18n';
import { receiptColors } from '../theme/receipt';
import { formatPaise, formatSignedPaise } from './money';
import { buildQrMatrix, type QrMatrix } from './qr';
import {
  buildUpiPaymentUri,
  formatReceiptDateTime,
  formatSlipTimestamp,
  shouldShowRoundOff,
  type SlipDocument,
  type SlipLine,
} from './slip';
import { PAYMENT_MODE_KEYS } from './slipProfile';

/** Escape text for safe inclusion in HTML content and attributes. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escape text and keep user line breaks visible in the receipt. */
function escapeMultilineHtml(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, '<br />');
}

/** Only allow local base64 image data URIs we create for a picked shop logo. */
export function sanitizeLogoDataUri(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 4_000_000) return null;
  if (!/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function renderLineRow(line: SlipLine): string {
  const amount = line.signed ? formatSignedPaise(line.amountPaise) : formatPaise(line.amountPaise);
  const detail = line.detail
    ? `<div class="item-detail">${escapeHtml(line.detail)}</div>`
    : '';
  const negative = line.amountPaise < 0 ? ' negative' : '';
  return `<div class="item-row"><div class="item-label"><div class="item-name">${escapeHtml(
    line.name,
  )}</div>${detail}</div><div class="item-amount${negative}">${escapeHtml(amount)}</div></div>`;
}

function renderMetaRow(label: string, valueHtml: string, strong = false): string {
  return `<div class="meta-row"><div class="meta-label">${escapeHtml(
    label,
  )}</div><div class="meta-value${strong ? ' strong' : ''}">${valueHtml}</div></div>`;
}

function renderSummaryRow(label: string, value: string, negative = false): string {
  return `<div class="summary-row"><div class="summary-label">${escapeHtml(
    label,
  )}</div><div class="summary-value${negative ? ' negative' : ''}">${escapeHtml(value)}</div></div>`;
}

function renderQrSvg(matrix: QrMatrix, label: string): string {
  const parts: string[] = [];
  for (let row = 0; row < matrix.size; row += 1) {
    const cells = matrix.modules[row];
    if (!cells) continue;
    for (let col = 0; col < matrix.size; col += 1) {
      if (cells[col]) parts.push(`M${col} ${row}h1v1h-1z`);
    }
  }
  const path = parts.join('');
  return `<svg class="qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${matrix.size} ${matrix.size}" width="132" height="132" role="img" aria-label="${escapeHtml(
    label,
  )}" shape-rendering="crispEdges"><rect width="${matrix.size}" height="${
    matrix.size
  }" fill="${receiptColors.qrTile}"/><path d="${path}" fill="${receiptColors.qrInk}"/></svg>`;
}

export interface RenderSlipHtmlOptions {
  /** Base64 data URI for the shop logo, embedded when the logo is shown. */
  logoDataUri?: string | null;
}

/**
 * Render a slip as a standalone, print-safe HTML document for PDF export
 * (expo-print). Mirrors the in-app dark store-receipt SlipPaper preview using
 * the shared receipt palette: header/logo/meta, item table, totals, UPI QR,
 * note, and "Thank you" footer.
 */
export function renderSlipHtml(doc: SlipDocument, options: RenderSlipHtmlOptions = {}): string {
  const header = doc.header;
  const flags = header.hideFlags;
  const modeTitle =
    doc.kind === 'trip'
      ? t('slip.titleTrip')
      : t('slip.titlePerson', { name: doc.personName ?? '' });
  const extraSummaryLabel =
    doc.kind === 'trip' ? t('split.extraCharges') : t('split.personExtras');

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

  const safeLogo = !flags.logo && header.logoUri ? sanitizeLogoDataUri(options.logoDataUri) : null;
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

  const logoHtml = safeLogo
    ? `<div class="logo-wrap"><img class="logo" src="${escapeHtml(
        safeLogo,
      )}" alt="${escapeHtml(t('slip.logoAlt'))}" /></div>`
    : '';

  const headerHtml = `<div class="header">
  <div class="brand">${escapeHtml(t('app.name').toUpperCase())}</div>
  ${logoHtml}
  <div class="mode">${escapeHtml(modeTitle)}</div>
  ${
    shopName
      ? `<div class="shop-name">${escapeHtml(shopName)}</div><div class="trip-title">${escapeHtml(
          doc.tripTitle,
        )}</div>`
      : `<div class="title-main">${escapeHtml(doc.tripTitle)}</div>`
  }
  ${showAddress ? `<div class="contact">${escapeMultilineHtml(shopAddress)}</div>` : ''}
  ${showPhone ? `<div class="contact">${escapeHtml(shopPhone)}</div>` : ''}
  ${
    showGstin
      ? `<div class="gstin">${escapeHtml(t('slip.gstinLabel'))}: ${escapeHtml(gstin)}</div>`
      : ''
  }
</div>`;

  const billedToHtml = [buyerName, buyerPhone]
    .filter((part) => part.length > 0)
    .map(escapeHtml)
    .join('<br />');
  const metaHtml = `<div class="meta">
  ${slipNo ? renderMetaRow(t('slip.slipNoLabel'), escapeHtml(slipNo), true) : ''}
  ${dateSummary ? renderMetaRow(t('slip.receiptDate'), escapeHtml(dateSummary)) : ''}
  ${showPayment ? renderMetaRow(t('slip.paymentLabel'), escapeHtml(paymentLabel)) : ''}
  ${showBuyer ? renderMetaRow(t('slip.billedTo'), billedToHtml) : ''}
</div>`;

  const itemRows =
    doc.items.length > 0
      ? doc.items.map(renderLineRow).join('')
      : `<div class="empty">${escapeHtml(t('slip.noItems'))}</div>`;
  const itemsHtml = `<div class="section-title">${escapeHtml(
    t('slip.itemsHeading'),
  )}</div><div class="table-head"><div>${escapeHtml(
    t('slip.colItem'),
  )}</div><div>${escapeHtml(t('slip.colAmount'))}</div></div>${itemRows}`;

  const extrasHtml =
    doc.extras.length > 0
      ? `<div class="section-title">${escapeHtml(t('slip.extrasHeading'))}</div>${doc.extras
          .map(renderLineRow)
          .join('')}`
      : '';

  const subtotal = formatPaise(doc.itemsSubtotalPaise);
  const extraTotal = formatSignedPaise(doc.extraChargesPaise);
  const roundOff = shouldShowRoundOff(doc) ? formatSignedPaise(doc.roundOffPaise) : null;
  const total = formatPaise(doc.totalPaise);
  const totalsHtml = `<div class="totals">
  ${renderSummaryRow(t('split.itemsSubtotal'), subtotal)}
  ${renderSummaryRow(extraSummaryLabel, extraTotal, doc.extraChargesPaise < 0)}
  ${
    roundOff !== null
      ? renderSummaryRow(t('split.roundOff'), roundOff, doc.roundOffPaise < 0)
      : ''
  }
</div>
<div class="total-bar"><div class="total-label">${escapeHtml(
    t('split.grandTotal'),
  )}</div><div class="total-value${doc.totalPaise < 0 ? ' negative' : ''}">${escapeHtml(
    total,
  )}</div></div>`;

  const personHtml =
    doc.personTotals.length > 0
      ? `<div class="section-title">${escapeHtml(
          t('slip.perPersonHeading'),
        )}</div>${doc.personTotals
          .map(
            (person) =>
              `<div class="person-row"><div class="person-name">${escapeHtml(
                person.name,
              )}</div><div class="person-amount${
                person.totalPaise < 0 ? ' negative' : ''
              }">${escapeHtml(formatPaise(person.totalPaise))}</div></div>`,
          )
          .join('')}`
      : '';

  const unpricedHtml =
    doc.unpricedItemCount > 0
      ? `<div class="unpriced-note">${escapeHtml(
          tCount('slip.unpricedNote', doc.unpricedItemCount),
        )}</div>`
      : '';

  const upiHtml =
    showUpi && qrMatrix && upiUri
      ? `<div class="upi-card"><div class="qr-wrap">${renderQrSvg(
          qrMatrix,
          t('slip.qrLabel'),
        )}</div><div class="upi-info"><div class="upi-title">${escapeHtml(
          t('slip.upiScan'),
        )}</div><div class="upi-amount">${escapeHtml(
          formatPaise(doc.totalPaise),
        )}</div><div class="upi-id">${escapeHtml(t('slip.upiIdLabel'))}: ${escapeHtml(
          upiId,
        )}</div><div class="upi-hint">${escapeHtml(t('slip.upiHint'))}</div></div></div>`
      : '';

  const noteHtml = showNote
    ? `<div class="note-box"><div class="note-text">${escapeMultilineHtml(note)}</div></div>`
    : '';

  const generated = formatSlipTimestamp(doc.generatedAt);
  const footerHtml = `<div class="thank-you">${escapeHtml(t('slip.thankYou'))}</div>${
    generated
      ? `<div class="generated">${escapeHtml(t('slip.generated', { date: generated }))}</div>`
      : ''
  }`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(`${modeTitle} · ${doc.tripTitle}`)}</title>
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${receiptColors.paper};
    color: ${receiptColors.ink};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  body { font-family: 'Courier New', Courier, monospace; font-size: 12px; line-height: 1.45; }
  .slip {
    width: 100%;
    max-width: 420px;
    margin: 0 auto;
    padding: 26px 20px 30px;
    background: ${receiptColors.paper};
    color: ${receiptColors.ink};
  }
  .header { text-align: center; }
  .brand {
    color: ${receiptColors.muted};
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 2.4px;
    text-transform: uppercase;
    margin-bottom: 4px;
  }
  .logo-wrap {
    margin: 8px auto 0;
    width: 68px;
    height: 68px;
    padding: 8px;
    border-radius: 10px;
    background: ${receiptColors.qrTile};
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .logo { width: 52px; height: 52px; object-fit: contain; display: block; }
  .mode {
    color: ${receiptColors.accent};
    font-size: 11px;
    line-height: 15px;
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
    margin-top: 12px;
  }
  .shop-name {
    color: ${receiptColors.ink};
    font-size: 21px;
    line-height: 26px;
    font-weight: 700;
    margin-top: 4px;
    word-break: break-word;
  }
  .trip-title {
    color: ${receiptColors.muted};
    font-size: 12px;
    line-height: 17px;
    margin-top: 2px;
    word-break: break-word;
  }
  .title-main {
    color: ${receiptColors.ink};
    font-size: 19px;
    line-height: 24px;
    font-weight: 700;
    margin-top: 4px;
    word-break: break-word;
  }
  .contact {
    color: ${receiptColors.muted};
    font-size: 11px;
    line-height: 16px;
    margin-top: 2px;
    word-break: break-word;
  }
  .gstin {
    color: ${receiptColors.faint};
    font-size: 10px;
    line-height: 14px;
    letter-spacing: 0.3px;
    margin-top: 4px;
  }
  .rule { border-top: 1px dashed ${receiptColors.border}; margin: 12px 0; height: 0; }
  .meta { display: flex; flex-direction: column; gap: 5px; }
  .meta-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .meta-label {
    min-width: 84px;
    color: ${receiptColors.faint};
    font-size: 10px;
    line-height: 16px;
    font-weight: 700;
    letter-spacing: 0.8px;
    text-transform: uppercase;
  }
  .meta-value {
    flex: 1;
    color: ${receiptColors.ink};
    font-size: 12px;
    line-height: 17px;
    text-align: right;
    word-break: break-word;
  }
  .meta-value.strong { font-weight: 700; }
  .section-title {
    color: ${receiptColors.muted};
    font-size: 10px;
    line-height: 14px;
    font-weight: 700;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    margin-top: 16px;
    margin-bottom: 4px;
  }
  .table-head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 0 6px;
    border-bottom: 1px solid ${receiptColors.border};
    color: ${receiptColors.faint};
    font-size: 9.5px;
    line-height: 13px;
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
  }
  .item-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 8px 0;
    border-bottom: 1px solid ${receiptColors.rowBorder};
  }
  .item-label { flex: 1; min-width: 0; word-break: break-word; }
  .item-name { color: ${receiptColors.ink}; font-size: 13px; line-height: 18px; font-weight: 600; }
  .item-detail { color: ${receiptColors.faint}; font-size: 11px; line-height: 15px; margin-top: 2px; }
  .item-amount {
    color: ${receiptColors.ink};
    font-size: 12.5px;
    line-height: 18px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .empty { color: ${receiptColors.faint}; font-size: 12px; line-height: 17px; padding: 8px 0; }
  .totals { margin-top: 12px; }
  .summary-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    padding: 2px 0;
  }
  .summary-label { flex: 1; color: ${receiptColors.muted}; font-size: 12.5px; line-height: 18px; }
  .summary-value {
    color: ${receiptColors.ink};
    font-size: 12.5px;
    line-height: 18px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .total-bar {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
    margin-top: 8px;
    padding: 12px;
    background: ${receiptColors.panel};
    border: 1px solid ${receiptColors.border};
    border-radius: 12px;
  }
  .total-label { flex: 1; color: ${receiptColors.ink}; font-size: 16px; line-height: 22px; font-weight: 700; }
  .total-value {
    color: ${receiptColors.ink};
    font-size: 19px;
    line-height: 24px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .negative { color: ${receiptColors.negative}; }
  .person-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 3px 0;
  }
  .person-name { flex: 1; color: ${receiptColors.ink}; font-size: 12.5px; line-height: 18px; word-break: break-word; }
  .person-amount {
    color: ${receiptColors.ink};
    font-size: 12.5px;
    line-height: 18px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .unpriced-note {
    color: ${receiptColors.faint};
    font-size: 10.5px;
    line-height: 15px;
    text-align: center;
    margin-top: 12px;
  }
  .upi-card {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 16px;
    padding: 12px;
    background: ${receiptColors.panel};
    border: 1px solid ${receiptColors.border};
    border-radius: 14px;
  }
  .qr-wrap { flex: 0 0 auto; border-radius: 8px; overflow: hidden; line-height: 0; }
  .qr { display: block; width: 132px; height: 132px; }
  .upi-info { flex: 1; min-width: 0; }
  .upi-title {
    color: ${receiptColors.accent};
    font-size: 10px;
    line-height: 14px;
    font-weight: 700;
    letter-spacing: 1px;
    text-transform: uppercase;
  }
  .upi-amount { color: ${receiptColors.ink}; font-size: 17px; line-height: 22px; font-weight: 700; margin-top: 2px; }
  .upi-id { color: ${receiptColors.muted}; font-size: 10.5px; line-height: 15px; margin-top: 3px; word-break: break-word; }
  .upi-hint { color: ${receiptColors.faint}; font-size: 10.5px; line-height: 15px; margin-top: 3px; }
  .note-box {
    margin-top: 16px;
    padding: 8px 12px;
    background: ${receiptColors.panel};
    border-left: 2px solid ${receiptColors.accent};
    border-radius: 10px;
  }
  .note-text { color: ${receiptColors.noteText}; font-size: 11.5px; line-height: 17px; word-break: break-word; }
  .thank-you {
    color: ${receiptColors.ink};
    font-size: 14px;
    line-height: 19px;
    font-weight: 700;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    text-align: center;
    margin-top: 20px;
  }
  .generated {
    color: ${receiptColors.faint};
    font-size: 10px;
    line-height: 14px;
    letter-spacing: 0.4px;
    text-align: center;
    margin-top: 4px;
  }
</style>
</head>
<body>
<div class="slip">
  ${headerHtml}
  <div class="rule"></div>
  ${metaHtml}
  <div class="rule"></div>
  ${itemsHtml}
  ${extrasHtml}
  ${totalsHtml}
  ${personHtml}
  ${unpricedHtml}
  ${upiHtml}
  ${noteHtml}
  ${footerHtml}
</div>
</body>
</html>`;
}
