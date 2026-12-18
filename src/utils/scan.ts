import {
  parsePastedList,
  type ParsePastedListOptions,
  type ParsedPasteList,
} from './pasteParser';

/**
 * Pure Scan-to-List helpers. No React Native, database, network, or OCR module
 * imports, so this stays unit-testable and shared by capture and review.
 */

/** Maximum pages in one scan session; keeps OCR time and memory bounded. */
export const MAX_SCAN_PAGES = 10;

export type ScanPageSource = 'camera' | 'gallery';
export type ScanPageStatus = 'pending' | 'done' | 'error';

export function normalizeScanPageText(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim();
}

/**
 * Join per-page OCR output in page order into one text for the paste parser.
 * Empty pages are skipped; a newline always separates pages so a header at the
 * bottom of one page cannot merge with the first line of the next.
 */
export function joinScanPageTexts(texts: readonly string[]): string {
  return texts
    .map((text) => normalizeScanPageText(text))
    .filter((text) => text.length > 0)
    .join('\n');
}

/** Parse the combined OCR text of all scanned pages with the shared parser. */
export function parseScannedPages(
  texts: readonly string[],
  options?: ParsePastedListOptions,
): ParsedPasteList {
  return parsePastedList(joinScanPageTexts(texts), options);
}

export function remainingScanPageSlots(pageCount: number): number {
  return Math.max(0, MAX_SCAN_PAGES - pageCount);
}
