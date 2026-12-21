import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getLanguage, t, tCount } from '../i18n';
import { colors, radius, spacing, textStyles } from '../theme';
import { getErrorMessage, logWarning } from '../utils/errors';
import { parsePastedList, type ParsedPasteList } from '../utils/pasteParser';
import {
  abortSpeechRecognition,
  addSpeechRecognitionListener,
  getSpeechRecognitionMode,
  recognizeSpeechWithSystemDialog,
  requestSpeechPermission,
  SpeechFailedError,
  SpeechUnavailableError,
  startSpeechRecognition,
  stopSpeechRecognition,
  type SpeechRecognitionMode,
  type SpeechSubscription,
} from '../utils/speech';
import { normalizeSpokenList } from '../utils/voiceParser';
import { BottomSheetModal } from './BottomSheetModal';
import { Button } from './Button';
import { PastePreview } from './PastePreview';

interface VoiceListModalProps {
  visible: boolean;
  knownPeople: string[];
  defaultPersonName: string;
  onCancel: () => void;
  onAdd: (parsed: ParsedPasteList, normalizedText: string) => Promise<boolean>;
  onUseKeyboard: () => void;
}

interface VoiceNotice {
  tone: 'error' | 'muted';
  message: string;
}

function speechErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
      return t('voice.permissionDenied');
    case 'no-speech':
    case 'speech-timeout':
      return t('voice.errorNoSpeech');
    case 'network':
      return t('voice.errorNetwork');
    case 'language-not-supported':
    case 'service-not-allowed':
      return t('voice.errorUnavailable');
    default:
      return t('voice.errorGeneric');
  }
}

/**
 * Speech-to-list sheet. In a development build it uses the native recognizer
 * for live transcripts; in Android Expo Go it launches the phone's own speech
 * input dialog through expo-intent-launcher. Elsewhere (e.g. iOS Expo Go) it
 * offers the keyboard microphone fallback instead of crashing. Either way the
 * transcript stays editable, previews parsed items, and adds them to the slip.
 */
export function VoiceListModal({
  visible,
  knownPeople,
  defaultPersonName,
  onCancel,
  onAdd,
  onUseKeyboard,
}: VoiceListModalProps) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [mode, setMode] = useState<SpeechRecognitionMode>('none');
  const [listening, setListening] = useState(false);
  const [finalText, setFinalText] = useState('');
  const [partial, setPartial] = useState('');
  const [notice, setNotice] = useState<VoiceNotice | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const visibleRef = useRef(visible);
  const partialRef = useRef('');
  const listeningRef = useRef(false);
  const speechRunRef = useRef(0);
  const eventsActiveRef = useRef(false);
  const sessionCycleRef = useRef(0);

  const combinedText = partial.trim()
    ? finalText.trim()
      ? `${finalText.trim()} ${partial.trim()}`
      : partial
    : finalText;

  const normalizedText = useMemo(() => normalizeSpokenList(combinedText), [combinedText]);
  const parsed = useMemo(
    () =>
      parsePastedList(normalizedText, {
        knownPeople,
        defaultPersonName,
      }),
    [normalizedText, knownPeople, defaultPersonName],
  );
  const totalItems = parsed.people.reduce((sum, person) => sum + person.items.length, 0);
  const hasPreview = totalItems > 0 || parsed.unassigned.length > 0;

  const beginSystemRecognition = useCallback(async () => {
    if (listeningRef.current) return;
    const runId = speechRunRef.current + 1;
    speechRunRef.current = runId;
    listeningRef.current = true;
    setNotice(null);
    setListening(true);
    try {
      const result = await recognizeSpeechWithSystemDialog({
        lang: getLanguage() === 'hi' ? 'hi-IN' : 'en-IN',
        prompt: t('voice.systemPrompt'),
      });
      if (runId !== speechRunRef.current || !visibleRef.current) return;
      if (result.status === 'ok') {
        const said = result.transcript.trim();
        if (said) {
          setFinalText((previous) => (previous.trim() ? `${previous.trim()} ${said}` : said));
        } else {
          setNotice({ tone: 'error', message: t('voice.errorNoSpeech') });
        }
      } else if (result.status === 'empty') {
        setNotice({ tone: 'error', message: t('voice.errorNoSpeech') });
      } else if (result.status === 'unavailable') {
        setNotice({ tone: 'error', message: t('voice.errorUnavailable') });
      } else if (result.status === 'failed') {
        setNotice({ tone: 'error', message: t('voice.errorGeneric') });
      }
      // 'cancelled' (user backed out of the system dialog) stays quiet.
    } catch (error) {
      if (runId !== speechRunRef.current || !visibleRef.current) return;
      logWarning('voice.system', error);
      setNotice({ tone: 'error', message: t('voice.errorGeneric') });
    } finally {
      if (runId === speechRunRef.current) {
        listeningRef.current = false;
        if (visibleRef.current) setListening(false);
      }
    }
  }, []);

  const beginListening = useCallback(async () => {
    const currentMode = getSpeechRecognitionMode();
    if (currentMode === 'none') {
      setMode('none');
      setAvailable(false);
      return;
    }
    if (currentMode === 'android-system') {
      setMode('android-system');
      setAvailable(true);
      await beginSystemRecognition();
      return;
    }
    if (listeningRef.current) return;
    const runId = speechRunRef.current + 1;
    speechRunRef.current = runId;
    listeningRef.current = true;
    setMode('native');
    setAvailable(true);
    setNotice(null);
    try {
      const granted = await requestSpeechPermission();
      if (runId !== speechRunRef.current || !visibleRef.current) return;
      if (!granted) {
        listeningRef.current = false;
        setListening(false);
        setNotice({ tone: 'error', message: t('voice.permissionDenied') });
        return;
      }
      eventsActiveRef.current = true;
      startSpeechRecognition({
        lang: getLanguage() === 'hi' ? 'hi-IN' : 'en-IN',
        interimResults: true,
        continuous: false,
        addsPunctuation: true,
      });
      setListening(true);
    } catch (error) {
      if (runId !== speechRunRef.current) return;
      eventsActiveRef.current = false;
      listeningRef.current = false;
      setListening(false);
      if (error instanceof SpeechUnavailableError) {
        setMode('none');
        setAvailable(false);
        return;
      }
      logWarning('voice.start', error);
      if (error instanceof SpeechFailedError) {
        setNotice({ tone: 'error', message: t('voice.errorGeneric') });
      } else {
        setNotice({ tone: 'error', message: getErrorMessage(error, t('voice.errorGeneric')) });
      }
    }
  }, [beginSystemRecognition]);

  useEffect(() => {
    visibleRef.current = visible;
    sessionCycleRef.current += 1;
    eventsActiveRef.current = false;
    if (!visible) {
      // Don't load the native module just to close an unopened sheet; any
      // active session is stopped by the previous effect's cleanup.
      speechRunRef.current += 1;
      listeningRef.current = false;
      partialRef.current = '';
      setPartial('');
      setListening(false);
      setSubmitting(false);
      return;
    }

    const currentMode = getSpeechRecognitionMode();
    setMode(currentMode);
    const speechAvailable = currentMode !== 'none';
    setAvailable(speechAvailable);
    setListening(false);
    listeningRef.current = false;
    setFinalText('');
    setPartial('');
    partialRef.current = '';
    setNotice(null);
    setSubmitting(false);
    if (!speechAvailable) return;

    let resultSub: SpeechSubscription | null = null;
    let errorSub: SpeechSubscription | null = null;
    let endSub: SpeechSubscription | null = null;

    // Live native events only exist in a development build; the Android
    // system-dialog path returns a single transcript from a promise instead.
    if (currentMode === 'native') {
      resultSub = addSpeechRecognitionListener('result', (event) => {
        if (!eventsActiveRef.current) return;
        const said = event.results?.[0]?.transcript?.trim() ?? '';
        if (!said) return;
        if (event.isFinal) {
          partialRef.current = '';
          setPartial('');
          setFinalText((previous) => (previous.trim() ? `${previous.trim()} ${said}` : said));
        } else {
          partialRef.current = said;
          setPartial(said);
        }
      });
      errorSub = addSpeechRecognitionListener('error', (event) => {
        if (!eventsActiveRef.current) return;
        eventsActiveRef.current = false;
        listeningRef.current = false;
        setListening(false);
        if (event.error === 'aborted') return;
        setNotice({ tone: 'error', message: speechErrorMessage(event.error) });
      });
      endSub = addSpeechRecognitionListener('end', () => {
        if (!eventsActiveRef.current) return;
        eventsActiveRef.current = false;
        listeningRef.current = false;
        setListening(false);
        const tail = partialRef.current;
        if (tail) {
          partialRef.current = '';
          setPartial('');
          setFinalText((previous) => (previous.trim() ? `${previous.trim()} ${tail}` : tail));
        }
      });
    }

    const timer = setTimeout(() => {
      if (visibleRef.current) void beginListening();
    }, 350);

    return () => {
      clearTimeout(timer);
      resultSub?.remove();
      errorSub?.remove();
      endSub?.remove();
      eventsActiveRef.current = false;
      speechRunRef.current += 1;
      listeningRef.current = false;
      visibleRef.current = false;
      abortSpeechRecognition();
    };
  }, [visible, beginListening]);

  const handleMicPress = () => {
    if (mode === 'android-system') {
      // Re-opening while the system dialog is up would throw; just ignore.
      void beginSystemRecognition();
      return;
    }
    if (listening) {
      // Fold any live partial text into the transcript and ignore late events
      // from the stopped recognizer so user edits are never overwritten.
      eventsActiveRef.current = false;
      const tail = partialRef.current;
      if (tail) {
        partialRef.current = '';
        setPartial('');
        setFinalText((previous) => (previous.trim() ? `${previous.trim()} ${tail}` : tail));
      }
      stopSpeechRecognition();
      listeningRef.current = false;
      setListening(false);
    } else {
      void beginListening();
    }
  };

  const handleCancel = () => {
    if (submitting) return;
    eventsActiveRef.current = false;
    speechRunRef.current += 1;
    listeningRef.current = false;
    abortSpeechRecognition();
    setListening(false);
    onCancel();
  };

  const handleTextChange = (value: string) => {
    partialRef.current = '';
    setPartial('');
    setFinalText(value);
    if (notice) setNotice(null);
  };

  const handleAdd = async () => {
    if (totalItems === 0 || submitting) return;
    const cycle = sessionCycleRef.current;
    setSubmitting(true);
    setNotice(null);
    try {
      const ok = await onAdd(parsed, normalizedText);
      if (cycle !== sessionCycleRef.current || !visibleRef.current) return;
      if (!ok) {
        setNotice({ tone: 'error', message: t('voice.addFailed') });
      }
    } catch (error) {
      if (cycle !== sessionCycleRef.current) return;
      logWarning('voice.add', error);
      setNotice({ tone: 'error', message: getErrorMessage(error, t('voice.addFailed')) });
    } finally {
      if (cycle === sessionCycleRef.current) setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={t('voice.title')}
      subtitle={t('voice.subtitle')}
      dismissible={!submitting}
      onClose={handleCancel}
      sheetStyle={styles.sheet}
    >
      {available === null ? (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.accent} size="large" />
            </View>
          ) : !available ? (
            <View style={styles.unavailable}>
              <View style={styles.unavailableIcon}>
                <Ionicons name="mic-off-outline" size={30} color={colors.accent} />
              </View>
              <Text style={styles.unavailableTitle}>{t('voice.unavailableTitle')}</Text>
              <Text style={styles.unavailableMessage}>{t('voice.unavailableMessage')}</Text>
              <Button
                label={t('voice.useKeyboard')}
                icon="mic-outline"
                onPress={onUseKeyboard}
                testID="voice-use-keyboard"
              />
              <Button label={t('common.close')} variant="secondary" onPress={handleCancel} />
            </View>
          ) : (
            <>
              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.micCard}>
                  <Pressable
                    onPress={handleMicPress}
                    accessibilityRole="button"
                    accessibilityLabel={t('voice.micLabel')}
                    accessibilityState={{ busy: listening }}
                    testID="voice-mic"
                    style={({ pressed }) => [
                      styles.micButton,
                      listening && styles.micButtonActive,
                      pressed && styles.micButtonPressed,
                    ]}
                  >
                    <Ionicons
                      name={listening ? 'stop' : 'mic'}
                      size={30}
                      color={listening ? colors.onAccent : colors.accent}
                    />
                  </Pressable>
                  <Text style={styles.micStatus} accessibilityLiveRegion="polite">
                    {listening
                      ? t('voice.listening')
                      : finalText.trim()
                        ? t('voice.speakAgain')
                        : t('voice.tapToSpeak')}
                  </Text>
                  <Text style={styles.micHint}>
                    {mode === 'android-system'
                      ? t('voice.systemHint')
                      : t('voice.speakHint')}
                  </Text>
                </View>

                {notice ? (
                  <View
                    style={[styles.notice, notice.tone === 'error' && styles.noticeError]}
                    accessibilityLiveRegion="polite"
                  >
                    <Ionicons
                      name={
                        notice.tone === 'error'
                          ? 'warning-outline'
                          : 'information-circle-outline'
                      }
                      size={18}
                      color={notice.tone === 'error' ? colors.danger : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.noticeText,
                        notice.tone === 'error' && styles.noticeTextError,
                      ]}
                    >
                      {notice.message}
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.sectionLabel}>{t('voice.heardLabel')}</Text>
                <TextInput
                  value={combinedText}
                  onChangeText={handleTextChange}
                  editable={!listening}
                  multiline
                  placeholder={t('voice.heardPlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  selectionColor={colors.accent}
                  cursorColor={colors.accent}
                  autoCapitalize="sentences"
                  autoCorrect={false}
                  style={styles.transcript}
                  accessibilityLabel={t('voice.heardLabel')}
                  testID="voice-transcript"
                />

                <Text style={styles.sectionLabel}>{t('voice.previewHeading')}</Text>
                {hasPreview ? (
                  <PastePreview parsed={parsed} />
                ) : (
                  <Text style={styles.emptyPreview}>{t('voice.noItems')}</Text>
                )}
              </ScrollView>

              <View style={styles.footerRow}>
                <Button
                  label={t('common.cancel')}
                  variant="secondary"
                  onPress={handleCancel}
                  disabled={submitting}
                  fullWidth={false}
                  style={styles.footerHalf}
                />
                <Button
                  label={tCount('voice.addItems', totalItems)}
                  icon="add"
                  onPress={() => void handleAdd()}
                  disabled={totalItems === 0}
                  loading={submitting}
                  fullWidth={false}
                  style={styles.footerHalf}
                  testID="voice-add"
                />
              </View>
            </>
          )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    maxHeight: '88%',
  },
  loading: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
  },
  unavailable: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  unavailableIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailableTitle: {
    ...textStyles.heading,
    textAlign: 'center',
  },
  unavailableMessage: {
    ...textStyles.secondary,
    textAlign: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  micCard: {
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  micButton: {
    width: 68,
    height: 68,
    borderRadius: radius.pill,
    backgroundColor: colors.accentMuted,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  micButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  micButtonPressed: {
    opacity: 0.8,
  },
  micStatus: {
    ...textStyles.bodyStrong,
    textAlign: 'center',
  },
  micHint: {
    ...textStyles.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  noticeError: {
    backgroundColor: colors.dangerMuted,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  noticeText: {
    flex: 1,
    minWidth: 0,
    ...textStyles.secondary,
    color: colors.textSecondary,
  },
  noticeTextError: {
    color: colors.danger,
  },
  sectionLabel: {
    ...textStyles.label,
    maxWidth: '100%',
    marginTop: spacing.xs,
  },
  transcript: {
    minHeight: 92,
    maxHeight: 150,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  emptyPreview: {
    ...textStyles.secondary,
    color: colors.textMuted,
    paddingVertical: spacing.sm,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
  footerHalf: {
    flex: 1,
    paddingHorizontal: spacing.sm,
  },
});
