type SpeechModule = typeof import('../speech');

function loadSpeech(): SpeechModule {
  let loaded: SpeechModule | null = null;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = require('../speech') as SpeechModule;
  });
  if (!loaded) throw new Error('Expected speech module');
  return loaded;
}

describe('speech wrapper', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.resetModules();
  });

  afterEach(() => {
    jest.dontMock('expo');
    jest.dontMock('expo-speech-recognition');
    jest.dontMock('expo-intent-launcher');
    jest.dontMock('react-native');
    warnSpy.mockRestore();
  });

  it('reports unavailable without touching or logging the missing native module', async () => {
    let packageLoaded = false;
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn(() => null),
    }));
    jest.doMock('expo-speech-recognition', () => {
      packageLoaded = true;
      throw new Error("Cannot find native module 'ExpoSpeechRecognition'");
    });

    const speech = loadSpeech();
    expect(speech.isSpeechRecognitionAvailable()).toBe(false);
    expect(speech.addSpeechRecognitionListener('result', jest.fn())).toBeNull();
    expect(() => speech.startSpeechRecognition()).toThrow(speech.SpeechUnavailableError);
    await expect(speech.requestSpeechPermission()).rejects.toBeInstanceOf(
      speech.SpeechUnavailableError,
    );
    expect(() => speech.stopSpeechRecognition()).not.toThrow();
    expect(() => speech.abortSpeechRecognition()).not.toThrow();
    expect(packageLoaded).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('does not touch the native module for stop/abort before it is loaded', () => {
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn(() => null),
    }));
    const speech = loadSpeech();
    expect(() => speech.stopSpeechRecognition()).not.toThrow();
    expect(() => speech.abortSpeechRecognition()).not.toThrow();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('starts, listens, stops, and aborts through the native module', async () => {
    const remove = jest.fn();
    const native = {
      isRecognitionAvailable: jest.fn(() => true),
      requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
      start: jest.fn(),
      stop: jest.fn(),
      abort: jest.fn(),
      addListener: jest.fn(() => ({ remove })),
    };
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn(() => native),
    }));
    jest.doMock('expo-speech-recognition', () => ({
      ExpoSpeechRecognitionModule: native,
    }));

    const speech = loadSpeech();
    expect(speech.isSpeechRecognitionAvailable()).toBe(true);
    await expect(speech.requestSpeechPermission()).resolves.toBe(true);

    speech.startSpeechRecognition({
      lang: 'hi-IN',
      interimResults: false,
      continuous: true,
      addsPunctuation: false,
      contextualStrings: ['atta', 'dal'],
    });
    expect(native.start).toHaveBeenCalledWith({
      lang: 'hi-IN',
      interimResults: false,
      continuous: true,
      addsPunctuation: false,
      maxAlternatives: 1,
      contextualStrings: ['atta', 'dal'],
    });

    speech.startSpeechRecognition();
    expect(native.start).toHaveBeenLastCalledWith({
      lang: 'en-IN',
      interimResults: true,
      continuous: false,
      addsPunctuation: true,
      maxAlternatives: 1,
    });

    const listener = jest.fn();
    const subscription = speech.addSpeechRecognitionListener('result', listener);
    expect(native.addListener).toHaveBeenCalledWith('result', listener);
    subscription?.remove();
    expect(remove).toHaveBeenCalledTimes(1);

    speech.stopSpeechRecognition();
    speech.abortSpeechRecognition();
    expect(native.stop).toHaveBeenCalledTimes(1);
    expect(native.abort).toHaveBeenCalledTimes(1);
  });

  it('returns false when permission is denied and reports native failures', async () => {
    const native = {
      isRecognitionAvailable: jest.fn(() => true),
      requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
      start: jest.fn(),
      stop: jest.fn(),
      abort: jest.fn(),
      addListener: jest.fn(() => {
        throw new Error('listener failed');
      }),
    };
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn(() => native),
    }));
    jest.doMock('expo-speech-recognition', () => ({
      ExpoSpeechRecognitionModule: native,
    }));

    const speech = loadSpeech();
    await expect(speech.requestSpeechPermission()).resolves.toBe(false);
    expect(speech.addSpeechRecognitionListener('end', jest.fn())).toBeNull();

    native.start.mockImplementation(() => {
      throw new Error('recognizer busy');
    });
    expect(() => speech.startSpeechRecognition()).toThrow(speech.SpeechFailedError);

    native.requestPermissionsAsync.mockRejectedValueOnce(new Error('permission prompt failed'));
    await expect(speech.requestSpeechPermission()).rejects.toBeInstanceOf(
      speech.SpeechFailedError,
    );

    native.isRecognitionAvailable.mockReturnValueOnce(false);
    expect(speech.isSpeechRecognitionAvailable()).toBe(false);
    native.isRecognitionAvailable.mockImplementationOnce(() => {
      throw new Error('service missing');
    });
    expect(speech.isSpeechRecognitionAvailable()).toBe(false);
  });

  it('falls back to the Android system speech dialog when the native module is absent', async () => {
    const startActivityAsync = jest.fn().mockResolvedValue({
      resultCode: -1,
      extra: { 'android.speech.extra.RESULTS': ['atta do kilo, doodh ek litre'] },
    });
    let packageLoaded = false;
    jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn((name: string) =>
        name === 'ExpoIntentLauncher' ? { startActivityAsync } : null,
      ),
    }));
    jest.doMock('expo-speech-recognition', () => {
      packageLoaded = true;
      throw new Error("Cannot find native module 'ExpoSpeechRecognition'");
    });
    jest.doMock('expo-intent-launcher', () => ({ startActivityAsync }));

    const speech = loadSpeech();
    expect(speech.getSpeechRecognitionMode()).toBe('android-system');
    expect(speech.isSpeechRecognitionAvailable()).toBe(true);
    expect(packageLoaded).toBe(false);

    const result = await speech.recognizeSpeechWithSystemDialog({
      lang: 'hi-IN',
      prompt: 'Speak your shopping list',
    });
    expect(result).toEqual({ status: 'ok', transcript: 'atta do kilo, doodh ek litre' });
    expect(startActivityAsync).toHaveBeenCalledWith('android.speech.action.RECOGNIZE_SPEECH', {
      extra: {
        'android.speech.extra.LANGUAGE_MODEL': 'free_form',
        'android.speech.extra.LANGUAGE': 'hi-IN',
        'android.speech.extra.MAX_RESULTS': 1,
        'android.speech.extra.PROMPT': 'Speak your shopping list',
      },
    });
    expect(packageLoaded).toBe(false);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('reports cancellation, empty, missing recognizer, and failures from the system dialog', async () => {
    const startActivityAsync = jest
      .fn()
      .mockResolvedValueOnce({ resultCode: 0 })
      .mockResolvedValueOnce({ resultCode: -1, extra: {} })
      .mockRejectedValueOnce(new Error('No Activity found to handle Intent'))
      .mockRejectedValueOnce(new Error('boom'));
    jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn((name: string) =>
        name === 'ExpoIntentLauncher' ? { startActivityAsync } : null,
      ),
    }));
    jest.doMock('expo-intent-launcher', () => ({ startActivityAsync }));

    const speech = loadSpeech();
    await expect(speech.recognizeSpeechWithSystemDialog()).resolves.toEqual({ status: 'cancelled' });
    expect(startActivityAsync).toHaveBeenLastCalledWith('android.speech.action.RECOGNIZE_SPEECH', {
      extra: {
        'android.speech.extra.LANGUAGE_MODEL': 'free_form',
        'android.speech.extra.LANGUAGE': 'en-IN',
        'android.speech.extra.MAX_RESULTS': 1,
      },
    });
    await expect(speech.recognizeSpeechWithSystemDialog()).resolves.toEqual({ status: 'empty' });
    await expect(speech.recognizeSpeechWithSystemDialog()).resolves.toEqual({
      status: 'unavailable',
    });
    await expect(speech.recognizeSpeechWithSystemDialog()).resolves.toEqual({ status: 'failed' });
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('reports none when Android has neither native speech nor the intent launcher', async () => {
    jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
    jest.doMock('expo', () => ({
      requireOptionalNativeModule: jest.fn(() => null),
    }));

    const speech = loadSpeech();
    expect(speech.getSpeechRecognitionMode()).toBe('none');
    expect(speech.isSpeechRecognitionAvailable()).toBe(false);
    await expect(speech.recognizeSpeechWithSystemDialog()).resolves.toEqual({
      status: 'unavailable',
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
