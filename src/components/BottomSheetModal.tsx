import { BlurView } from 'expo-blur';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { colors, layout, radius, shadows, spacing, textStyles } from '../theme';
import { IconButton } from './IconButton';

interface BottomSheetModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** Disable backdrop/close dismissal while a save is in flight. */
  dismissible?: boolean;
  onClose: () => void;
  sheetStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Shared bottom sheet modal: scrim, grab handle, title/subtitle header, close
 * button, safe-area padding and keyboard avoidance.
 */
export function BottomSheetModal({
  visible,
  title,
  subtitle,
  dismissible = true,
  onClose,
  sheetStyle,
  children,
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();
  const sheetBottom = Math.max(insets.bottom, spacing.lg);
  const close = () => {
    if (dismissible) onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          disabled={!dismissible}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        />
        <View
          style={[styles.sheet, sheetStyle, { paddingBottom: sheetBottom }]}
          accessibilityViewIsModal
        >
          <BlurView
            pointerEvents="none"
            intensity={60}
            tint="light"
            blurMethod="dimezisBlurViewSdk31Plus"
            style={styles.sheetBlur}
          />
          <View style={styles.sheetHandle} />
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={textStyles.heading} numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={2}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <IconButton
              icon="close"
              onPress={close}
              accessibilityLabel={t('common.close')}
              variant="surface"
              iconSize={20}
              disabled={!dismissible}
            />
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 253, 248, 0.82)',
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    ...shadows.sheet,
  },
  sheetBlur: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  subtitle: {
    ...textStyles.secondary,
    fontSize: 13,
  },
});
