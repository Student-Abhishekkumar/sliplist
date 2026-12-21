import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { colors, radius, receiptColors, spacing } from '../theme';
import { logWarning } from '../utils/errors';
import { pickSlipLogo } from '../utils/slipLogo';
import { Button } from './Button';

interface SlipLogoPickerProps {
  value: string | null;
  onChange: (uri: string | null) => void;
  helper?: string;
  disabled?: boolean;
}

/** Optional shop logo picker: previews the copied file and handles errors. */
export function SlipLogoPicker({ value, onChange, helper, disabled = false }: SlipLogoPickerProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [value]);

  const handlePick = async () => {
    if (busy || disabled) return;
    setBusy(true);
    setError(null);
    try {
      const result = await pickSlipLogo();
      if (result.status === 'picked') {
        onChange(result.uri);
      } else if (result.status === 'permission-denied') {
        setError(t('logo.permissionDenied'));
      }
    } catch (err) {
      logWarning('slip.logo.pick', err);
      setError(t('logo.pickError'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = () => {
    setError(null);
    onChange(null);
  };

  const showImage = Boolean(value) && !imageFailed;

  return (
    <View>
      <Text style={styles.label}>{t('slip.logo')}</Text>
      <View style={styles.topRow}>
        <View style={styles.previewTile}>
          {showImage && value ? (
            <Image
              source={{ uri: value }}
              style={styles.previewImage}
              resizeMode="contain"
              accessibilityLabel={t('logo.previewLabel')}
              onError={() => setImageFailed(true)}
            />
          ) : (
            <Ionicons name="image-outline" size={26} color={colors.textMuted} />
          )}
        </View>
        {helper ? <Text style={styles.helper}>{helper}</Text> : null}
      </View>
      <View style={styles.actionsRow}>
        <Button
          label={value ? t('logo.change') : t('logo.choose')}
          variant="secondary"
          icon="images-outline"
          onPress={() => void handlePick()}
          loading={busy}
          disabled={disabled}
          fullWidth={false}
          style={styles.pickButton}
        />
        {value ? (
          <Button
            label={t('logo.remove')}
            variant="danger"
            icon="trash-outline"
            onPress={handleRemove}
            disabled={disabled || busy}
            fullWidth={false}
          />
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  previewTile: {
    flexShrink: 0,
    width: 64,
    height: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  previewImage: {
    width: 56,
    height: 56,
    backgroundColor: receiptColors.qrTile,
    borderRadius: radius.sm,
  },
  helper: {
    flex: 1,
    minWidth: 0,
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  pickButton: {
    flexGrow: 1,
  },
  error: {
    maxWidth: '100%',
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: spacing.sm,
  },
});
