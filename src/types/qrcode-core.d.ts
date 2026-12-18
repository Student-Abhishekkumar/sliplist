declare module 'qrcode/lib/core/qrcode' {
  export interface QrBitMatrix {
    size: number;
    get(row: number, col: number): number | boolean;
  }

  export interface QrSymbol {
    modules: QrBitMatrix;
    version: number;
  }

  export function create(
    text: string,
    options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'; version?: number },
  ): QrSymbol;
}
