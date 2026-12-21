import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PAYMENT_MODES, type SlipHideFlags } from '../db/models';
import { t } from '../i18n';
import { colors, monoFont, notebook, radius, spacing, textStyles } from '../theme';
import { formatReceiptDateTime, type SlipHeaderFields } from '../utils/slip';
import { PAYMENT_MODE_KEYS } from '../utils/slipProfile';
import { Card } from './Card';
import { Chip } from './Chip';
import { DateTimeField } from './DateTimeField';
import { SlipLogoPicker } from './SlipLogoPicker';
import { SlipVisibilityToggles } from './SlipVisibilityToggles';
import { TextField } from './TextField';

export type SlipSaveStatus = 'idle' | 'saving' | 'saved';

interface SlipHeaderEditorProps {
  slipNo: string;
  fields: SlipHeaderFields;
  onChange: (next: SlipHeaderFields) => void;
  titleError?: string | null;
  dateError?: string | null;
  selectedPersonName?: string | null;
  upiId: string;
  status?: SlipSaveStatus;
  disabled?: boolean;
}

/**
 * Collapsible "Slip details" card above the receipt. Every field updates the
 * live preview immediately; the screen persists changes (debounced) on change.
 */
export function SlipHeaderEditor({
  slipNo,
  fields,
  onChange,
  titleError,
  dateError,
  selectedPersonName,
  upiId,
  status = 'idle',
  disabled = false,
}: SlipHeaderEditorProps) {
  const [open, setOpen] = useState(true);

  const update = <K extends keyof SlipHeaderFields>(key: K, value: SlipHeaderFields[K]) => {
    onChange({ ...fields, [key]: value });
  };

  const updateHideFlag = (key: keyof SlipHideFlags, hidden: boolean) => {
    onChange({ ...fields, hideFlags: { ...fields.hideFlags, [key]: hidden } });
  };

  const dateSummary = formatReceiptDateTime(fields.dateTime, fields.hideFlags.time);
  const summary = [slipNo, dateSummary].filter((part) => part.length > 0).join(' · ');
  const statusText =
    status === 'saving' ? t('slip.saving') : status === 'saved' ? t('slip.saved') : null;

  return (
    <Card style={styles.card}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={t('slip.detailsTitle')}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
      >
        <View style={styles.headerIcon}>
          <Ionicons name="receipt-outline" size={20} color={colors.accent} />
        </View>
        <View style={styles.headerText}>
          <Text style={textStyles.heading}>{t('slip.detailsTitle')}</Text>
          <Text style={styles.headerSubtitle} numberOfLines={2}>
            {summary || fields.tripTitle}
          </Text>
        </View>
        {statusText ? (
          <Text
            style={[
              styles.statusText,
              status === 'saved' ? styles.statusSaved : styles.statusSaving,
            ]}
          >
            {statusText}
          </Text>
        ) : null}
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.textSecondary}
        />
      </Pressable>

      {open ? (
        <View style={styles.content}>
          <Text style={styles.hint}>{t('slip.detailsHint')}</Text>

          <View style={styles.slipNoBox}>
            <Text style={styles.fieldLabel}>{t('slip.slipNoLabel')}</Text>
            <Text style={styles.slipNoValue}>{slipNo || '—'}</Text>
            <Text style={styles.helper}>{t('slip.slipNoHint')}</Text>
          </View>

          <DateTimeField
            label={t('slip.dateTime')}
            value={fields.dateTime}
            onChange={(iso) => update('dateTime', iso)}
            showTime={!fields.hideFlags.time}
            error={dateError}
            disabled={disabled}
          />

          <TextField
            label={t('slip.tripTitle')}
            value={fields.tripTitle}
            onChangeText={(value) => update('tripTitle', value)}
            placeholder={t('slip.tripTitlePlaceholder')}
            error={titleError}
            maxLength={80}
            editable={!disabled}
          />

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>{t('slip.shopSection')}</Text>

          <TextField
            label={t('slip.shopName')}
            value={fields.shopName}
            onChangeText={(value) => update('shopName', value)}
            placeholder={t('slip.shopNamePlaceholder')}
            maxLength={120}
            editable={!disabled}
          />
          <TextField
            label={t('slip.shopAddress')}
            value={fields.shopAddress}
            onChangeText={(value) => update('shopAddress', value)}
            placeholder={t('slip.shopAddressPlaceholder')}
            maxLength={240}
            multiline
            inputStyle={styles.compactMultiline}
            editable={!disabled}
          />
          <TextField
            label={t('slip.shopPhone')}
            value={fields.shopPhone}
            onChangeText={(value) => update('shopPhone', value)}
            placeholder={t('slip.shopPhonePlaceholder')}
            keyboardType="phone-pad"
            maxLength={40}
            editable={!disabled}
          />

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>{t('slip.buyerSection')}</Text>
          <Text style={styles.sectionHint}>
            {selectedPersonName
              ? t('slip.buyerPersonHint', { name: selectedPersonName })
              : t('slip.buyerHint')}
          </Text>

          <TextField
            label={t('slip.buyerName')}
            value={fields.buyerName}
            onChangeText={(value) => update('buyerName', value)}
            placeholder={t('slip.buyerNamePlaceholder')}
            maxLength={120}
            editable={!disabled}
          />
          <TextField
            label={t('slip.buyerPhone')}
            value={fields.buyerPhone}
            onChangeText={(value) => update('buyerPhone', value)}
            placeholder={t('slip.buyerPhonePlaceholder')}
            keyboardType="phone-pad"
            maxLength={40}
            editable={!disabled}
          />

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>{t('slip.paymentSection')}</Text>

          <View>
            <Text style={styles.fieldLabel}>{t('slip.paymentMode')}</Text>
            <View style={styles.chipWrap}>
              {PAYMENT_MODES.map((mode) => (
                <Chip
                  key={mode}
                  label={t(PAYMENT_MODE_KEYS[mode])}
                  selected={fields.paymentMode === mode}
                  onPress={() => update('paymentMode', mode)}
                  disabled={disabled}
                />
              ))}
            </View>
          </View>

          <TextField
            label={t('slip.gstin')}
            value={fields.gstin}
            onChangeText={(value) => update('gstin', value.toUpperCase())}
            placeholder={t('slip.gstinPlaceholder')}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
            editable={!disabled}
          />

          <TextField
            label={t('slip.note')}
            value={fields.note}
            onChangeText={(value) => update('note', value)}
            placeholder={t('slip.notePlaceholder')}
            maxLength={300}
            multiline
            inputStyle={styles.compactMultiline}
            editable={!disabled}
          />

          <SlipLogoPicker
            value={fields.logoUri}
            onChange={(uri) => update('logoUri', uri)}
            helper={t('logo.hint')}
            disabled={disabled}
          />

          <View style={styles.divider} />
          <Text style={styles.sectionTitle}>{t('slip.visibilityTitle')}</Text>
          <SlipVisibilityToggles
            hideFlags={fields.hideFlags}
            gstinVisible={fields.gstinVisible}
            onChangeHideFlag={updateHideFlag}
            onToggleGstin={(visible) => update('gstinVisible', visible)}
            hasUpiId={upiId.trim().length > 0}
            disabled={disabled}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 0,
    overflow: 'hidden',
  },
  header: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerPressed: {
    backgroundColor: colors.surfaceHigh,
  },
  headerIcon: {
    flexShrink: 0,
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: notebook.highlight,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  headerSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  statusText: {
    flexShrink: 1,
    maxWidth: '32%',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  statusSaving: {
    color: colors.textMuted,
  },
  statusSaved: {
    color: colors.success,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.xs,
    gap: spacing.lg,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  slipNoBox: {
    backgroundColor: notebook.highlight,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 2.5,
    borderBottomColor: colors.accentBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  slipNoValue: {
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
  },
  helper: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  sectionTitle: {
    ...textStyles.label,
    color: colors.accent,
    fontWeight: '700',
  },
  sectionHint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: -spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  compactMultiline: {
    minHeight: 76,
  },
});
