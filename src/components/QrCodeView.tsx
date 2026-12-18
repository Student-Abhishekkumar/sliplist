import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { receiptColors } from '../theme';
import type { QrMatrix } from '../utils/qr';

interface QrCodeViewProps {
  matrix: QrMatrix;
  size?: number;
  accessibilityLabel?: string;
}

interface Run {
  dark: boolean;
  length: number;
}

/**
 * Render a QR matrix with plain Views (no native SVG dependency). Adjacent
 * modules in each row are merged into runs to keep the view tree small.
 */
export function QrCodeView({ matrix, size = 136, accessibilityLabel }: QrCodeViewProps) {
  const rows = useMemo(() => {
    const result: Run[][] = [];
    for (const row of matrix.modules) {
      const runs: Run[] = [];
      for (const dark of row) {
        const last = runs[runs.length - 1];
        if (last && last.dark === dark) last.length += 1;
        else runs.push({ dark, length: 1 });
      }
      result.push(runs);
    }
    return result;
  }, [matrix]);

  const cell = size / matrix.size;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.tile, { width: size, height: size }]}
    >
      {rows.map((runs, rowIndex) => (
        <View key={rowIndex} style={{ flexDirection: 'row', height: cell }}>
          {runs.map((run, runIndex) => (
            <View
              key={runIndex}
              style={{
                width: run.length * cell,
                height: cell,
                backgroundColor: run.dark ? receiptColors.qrInk : 'transparent',
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    backgroundColor: receiptColors.qrTile,
    overflow: 'hidden',
  },
});
