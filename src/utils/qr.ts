import { create } from 'qrcode/lib/core/qrcode';

/**
 * Minimal QR matrix generator for the UPI payment block. Uses the pure-JS
 * encoder from `qrcode` (no canvas/native module) so it works in React Native
 * and in the printable HTML export. A 4-module quiet zone is included so the
 * code stays scannable on both dark and light backgrounds.
 */

export interface QrMatrix {
  /** Full size including quiet zone, in modules. */
  size: number;
  /** `modules[row][col]` is true for a dark module. */
  modules: boolean[][];
}

export function buildQrMatrix(text: string, quietZone = 4): QrMatrix | null {
  const value = text.trim();
  if (!value) return null;
  try {
    const symbol = create(value, { errorCorrectionLevel: 'M' });
    const size = symbol.modules.size;
    const total = size + quietZone * 2;
    const modules: boolean[][] = [];
    for (let row = 0; row < total; row += 1) {
      const cells: boolean[] = [];
      for (let col = 0; col < total; col += 1) {
        const sourceRow = row - quietZone;
        const sourceCol = col - quietZone;
        const inside = sourceRow >= 0 && sourceRow < size && sourceCol >= 0 && sourceCol < size;
        cells.push(inside ? Boolean(symbol.modules.get(sourceRow, sourceCol)) : false);
      }
      modules.push(cells);
    }
    return { size: total, modules };
  } catch {
    return null;
  }
}
