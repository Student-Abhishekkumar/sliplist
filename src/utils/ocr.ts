import { logWarning } from './errors';

/**
 * Thin wrapper around expo-mlkit-ocr. The native module is required lazily so
 * Expo Go and Jest can import the screen without crashing when the native
 * module is not linked; callers show a clear "use a development build" notice.
 */

type OcrModule = typeof import('expo-mlkit-ocr');

export class OcrUnavailableError extends Error {
  constructor() {
    super('On-device text recognition is unavailable in this build.');
    this.name = 'OcrUnavailableError';
  }
}

export class OcrFailedError extends Error {
  constructor() {
    super('Could not read text from this image.');
    this.name = 'OcrFailedError';
  }
}

let cachedModule: OcrModule | null | undefined;

function loadOcrModule(): OcrModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('expo-mlkit-ocr') as OcrModule;
  } catch (error) {
    logWarning('ocr.load', error);
    cachedModule = null;
  }
  return cachedModule;
}

export function isOcrAvailable(): boolean {
  const module = loadOcrModule();
  if (!module) return false;
  try {
    return module.isSupported();
  } catch (error) {
    logWarning('ocr.isSupported', error);
    return false;
  }
}

/**
 * Recognize text in one image file. Throws OcrUnavailableError when the
 * on-device module is missing/unsupported, or OcrFailedError on OCR failure.
 */
export async function recognizeImageText(uri: string): Promise<string> {
  const module = loadOcrModule();
  if (!module) throw new OcrUnavailableError();

  let supported = false;
  try {
    supported = module.isSupported();
  } catch (error) {
    logWarning('ocr.isSupported', error);
  }
  if (!supported) throw new OcrUnavailableError();

  try {
    const result = await module.recognizeText(uri);
    return typeof result?.text === 'string' ? result.text : '';
  } catch (error) {
    logWarning('ocr.recognizeText', error);
    throw new OcrFailedError();
  }
}
