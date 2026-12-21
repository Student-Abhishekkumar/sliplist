/**
 * Pure helpers for turning spoken-list transcripts into text the existing
 * paste parser understands. Speech recognizers often return spoken separators
 * ("comma", "next item") or drop punctuation entirely.
 */
export function normalizeSpokenList(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    // Spoken separators become commas/newlines the paste parser splits on.
    .replace(/\b(?:comma|full stop|period)\b/gi, ',')
    .replace(/\b(?:new line|next line|next item|new item|and then)\b/gi, '\n')
    // Literal sentence punctuation (speech engines add it when punctuation is
    // enabled). Keep decimal points like "2.5 kg" intact by only splitting on
    // punctuation followed by whitespace or the end of the transcript.
    .replace(/[.!?]+(?=\s|$)/g, ',')
    // Clean up spacing around separators and collapse runs.
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/[ \t]*,[ \t]*/g, ', ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .trim();
}
