import { requireOptionalNativeModule } from 'expo';
import type { ExpoSpeechRecognitionNativeEventMap } from 'expo-speech-recognition';
import { Platform } from 'react-native';
import { logWarning } from './errors';

/**
 * Speech-to-list backend.
 *
 * 1. Native development build: `expo-speech-recognition` (lazy-loaded, never
 *    evaluated unless its native module is linked).
 * 2. Android Expo Go / builds without the native module: launch the phone's
 *    own recognition dialog through `expo-intent-launcher`
 *    (ACTION_RECOGNIZE_SPEECH) and read the returned transcript. This works
 *    with modules bundled in Expo Go, so Android users can dictate without a
 *    development build.
 * 3. Anything else (e.g. iOS Expo Go): unavailable, UI falls back to the
 *    keyboard microphone.
 */

type SpeechModule = typeof import('expo-speech-recognition');
type IntentLauncherModule = typeof import('expo-intent-launcher');

export type SpeechRecognitionMode = 'native' | 'android-system' | 'none';

export const ANDROID_SPEECH_ACTION = 'android.speech.action.RECOGNIZE_SPEECH';
const ANDROID_RESULTS_EXTRA = 'android.speech.extra.RESULTS';

export class SpeechUnavailableError extends Error {
  constructor() {
    super('Speech recognition is unavailable in this build.');
    this.name = 'SpeechUnavailableError';
  }
}

export class SpeechFailedError extends Error {
  constructor(message = 'Could not start speech recognition.') {
    super(message);
    this.name = 'SpeechFailedError';
  }
}

export interface StartSpeechOptions {
  /** BCP-47 language tag, e.g. "en-IN" or "hi-IN". */
  lang?: string;
  interimResults?: boolean;
  continuous?: boolean;
  addsPunctuation?: boolean;
  contextualStrings?: string[];
}

export interface SpeechSubscription {
  remove: () => void;
}

export interface SystemSpeechOptions {
  /** BCP-47 language tag, e.g. "en-IN" or "hi-IN". */
  lang?: string;
  /** Optional prompt shown by recognizers that support it. */
  prompt?: string;
}

export type SystemSpeechResult =
  | { status: 'ok'; transcript: string }
  | { status: 'cancelled' }
  | { status: 'empty' }
  | { status: 'unavailable' }
  | { status: 'failed' };

let cachedModule: SpeechModule | null | undefined;
let cachedIntentModule: IntentLauncherModule | null | undefined;

/** Missing native module (e.g. Expo Go or an old dev build) is expected, not a crash. */
function isMissingNativeModuleError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /cannot find native module|native module.*not found|requireNativeModule/i.test(error.message);
}

/**
 * Check for the linked native module without touching the JS package.
 * expo-speech-recognition calls requireNativeModule at module scope, which
 * throws in Expo Go / builds without the native side, so never evaluate the
 * package unless that native module is actually registered.
 */
function hasNativeSpeechModule(): boolean {
  try {
    return requireOptionalNativeModule('ExpoSpeechRecognition') != null;
  } catch {
    return false;
  }
}

function hasIntentLauncherModule(): boolean {
  try {
    return requireOptionalNativeModule('ExpoIntentLauncher') != null;
  } catch {
    return false;
  }
}

function loadSpeechModule(): SpeechModule | null {
  if (cachedModule !== undefined) return cachedModule;
  if (!hasNativeSpeechModule()) {
    cachedModule = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('expo-speech-recognition') as SpeechModule;
  } catch (error) {
    // Stay silent when the native module is simply not linked in this build;
    // the UI shows the development-build fallback instead of LogBox noise.
    if (!isMissingNativeModuleError(error)) logWarning('speech.load', error);
    cachedModule = null;
  }
  return cachedModule;
}

function loadIntentModule(): IntentLauncherModule | null {
  if (cachedIntentModule !== undefined) return cachedIntentModule;
  if (Platform.OS !== 'android' || !hasIntentLauncherModule()) {
    cachedIntentModule = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedIntentModule = require('expo-intent-launcher') as IntentLauncherModule;
  } catch (error) {
    if (!isMissingNativeModuleError(error)) logWarning('speech.intentLoad', error);
    cachedIntentModule = null;
  }
  return cachedIntentModule;
}

function requireSpeechModule(): SpeechModule {
  const module = loadSpeechModule();
  if (!module || !module.ExpoSpeechRecognitionModule) throw new SpeechUnavailableError();
  return module;
}

export function getSpeechRecognitionMode(): SpeechRecognitionMode {
  const module = loadSpeechModule();
  if (module?.ExpoSpeechRecognitionModule) {
    try {
      if (module.ExpoSpeechRecognitionModule.isRecognitionAvailable() !== false) {
        return 'native';
      }
    } catch (error) {
      logWarning('speech.isRecognitionAvailable', error);
    }
  }
  if (loadIntentModule()) return 'android-system';
  return 'none';
}

export function isSpeechRecognitionAvailable(): boolean {
  return getSpeechRecognitionMode() !== 'none';
}

/** Subscribe to a native speech event; returns null when the build lacks the module. */
export function addSpeechRecognitionListener<K extends keyof ExpoSpeechRecognitionNativeEventMap>(
  eventName: K,
  listener: (event: ExpoSpeechRecognitionNativeEventMap[K]) => void,
): SpeechSubscription | null {
  const module = loadSpeechModule();
  if (!module || !module.ExpoSpeechRecognitionModule) return null;
  try {
    const moduleRecord = module.ExpoSpeechRecognitionModule as unknown as {
      addListener: (
        name: string,
        fn: (event: ExpoSpeechRecognitionNativeEventMap[K]) => void,
      ) => SpeechSubscription;
    };
    const subscription = moduleRecord.addListener(eventName, listener);
    return {
      remove: () => {
        try {
          subscription.remove();
        } catch (error) {
          logWarning('speech.listenerRemove', error);
        }
      },
    };
  } catch (error) {
    logWarning('speech.addListener', error);
    return null;
  }
}

/** Ask for microphone + speech recognition permission. Returns true when granted. */
export async function requestSpeechPermission(): Promise<boolean> {
  const module = requireSpeechModule();
  try {
    const result = await module.ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return Boolean(result?.granted);
  } catch (error) {
    logWarning('speech.requestPermission', error);
    throw new SpeechFailedError('Could not request microphone permission.');
  }
}

/** Start listening. Throws SpeechUnavailableError or SpeechFailedError. */
export function startSpeechRecognition(options: StartSpeechOptions = {}): void {
  const module = requireSpeechModule();
  try {
    module.ExpoSpeechRecognitionModule.start({
      lang: options.lang ?? 'en-IN',
      interimResults: options.interimResults ?? true,
      continuous: options.continuous ?? false,
      addsPunctuation: options.addsPunctuation ?? true,
      maxAlternatives: 1,
      ...(options.contextualStrings && options.contextualStrings.length > 0
        ? { contextualStrings: options.contextualStrings }
        : {}),
    });
  } catch (error) {
    logWarning('speech.start', error);
    throw new SpeechFailedError();
  }
}

/** Stop listening and ask for the final result. Safe to call when unavailable. */
export function stopSpeechRecognition(): void {
  // Only touch the native module if it was already loaded successfully.
  if (!cachedModule?.ExpoSpeechRecognitionModule) return;
  try {
    cachedModule.ExpoSpeechRecognitionModule.stop();
  } catch (error) {
    logWarning('speech.stop', error);
  }
}

/** Cancel listening immediately. Safe to call when unavailable. */
export function abortSpeechRecognition(): void {
  // Only touch the native module if it was already loaded successfully.
  if (!cachedModule?.ExpoSpeechRecognitionModule) return;
  try {
    cachedModule.ExpoSpeechRecognitionModule.abort();
  } catch (error) {
    logWarning('speech.abort', error);
  }
}

function extractSystemTranscript(extra: unknown): string {
  if (!extra || typeof extra !== 'object') return '';
  const record = extra as Record<string, unknown>;
  const raw = record[ANDROID_RESULTS_EXTRA] ?? record.results;
  const candidates = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  for (const entry of candidates) {
    if (typeof entry === 'string' && entry.trim().length > 0) return entry.trim();
  }
  return '';
}

function isMissingActivityError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /no activity|activity ?not ?found|unable to resolve|no speech recognizer|not found/i.test(
    message,
  );
}

/**
 * Launch Android's own speech input dialog and wait for one transcript.
 * Uses expo-intent-launcher, which is included in Expo Go on Android.
 * Cancellation is a normal outcome; missing recognizer returns 'unavailable'.
 */
export async function recognizeSpeechWithSystemDialog(
  options: SystemSpeechOptions = {},
): Promise<SystemSpeechResult> {
  const module = loadIntentModule();
  if (!module || typeof module.startActivityAsync !== 'function') {
    return { status: 'unavailable' };
  }

  const extra: Record<string, string | number> = {
    'android.speech.extra.LANGUAGE_MODEL': 'free_form',
    'android.speech.extra.LANGUAGE': options.lang ?? 'en-IN',
    'android.speech.extra.MAX_RESULTS': 1,
  };
  if (options.prompt) extra['android.speech.extra.PROMPT'] = options.prompt;

  try {
    // Android Activity RESULT_OK is -1 and RESULT_CANCELED is 0.
    const result = await module.startActivityAsync(ANDROID_SPEECH_ACTION, { extra });
    if (!result || result.resultCode === 0) return { status: 'cancelled' };
    if (result.resultCode !== -1) return { status: 'failed' };
    const transcript = extractSystemTranscript(result.extra);
    if (!transcript) return { status: 'empty' };
    return { status: 'ok', transcript };
  } catch (error) {
    if (isMissingActivityError(error)) return { status: 'unavailable' };
    logWarning('speech.systemDialog', error);
    return { status: 'failed' };
  }
}
