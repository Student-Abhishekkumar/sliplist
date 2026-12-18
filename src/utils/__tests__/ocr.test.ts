type OcrModule = typeof import('../ocr');

function loadOcr(): OcrModule {
  let loaded: OcrModule | null = null;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = require('../ocr') as OcrModule;
  });
  if (!loaded) throw new Error('Expected ocr module');
  return loaded;
}

describe('ocr wrapper', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.resetModules();
  });

  afterEach(() => {
    jest.dontMock('expo-mlkit-ocr');
    warnSpy.mockRestore();
  });

  it('recognizes text through the on-device module', async () => {
    const recognizeText = jest.fn().mockResolvedValue({
      text: 'Rahul:\n2 kg rice',
      blocks: [],
    });
    jest.doMock('expo-mlkit-ocr', () => ({
      isSupported: () => true,
      recognizeText,
    }));

    const ocr = loadOcr();
    expect(ocr.isOcrAvailable()).toBe(true);
    await expect(ocr.recognizeImageText('file:///page-1.jpg')).resolves.toBe(
      'Rahul:\n2 kg rice',
    );
    expect(recognizeText).toHaveBeenCalledTimes(1);
    expect(recognizeText).toHaveBeenCalledWith('file:///page-1.jpg');
  });

  it('returns an empty string when the result has no text', async () => {
    jest.doMock('expo-mlkit-ocr', () => ({
      isSupported: () => true,
      recognizeText: jest.fn().mockResolvedValue({}),
    }));

    const ocr = loadOcr();
    await expect(ocr.recognizeImageText('file:///blank.jpg')).resolves.toBe('');
  });

  it('is unavailable when the native module cannot be loaded', async () => {
    jest.doMock('expo-mlkit-ocr', () => {
      throw new Error('native module missing');
    });

    const ocr = loadOcr();
    expect(ocr.isOcrAvailable()).toBe(false);
    await expect(ocr.recognizeImageText('file:///page.jpg')).rejects.toBeInstanceOf(
      ocr.OcrUnavailableError,
    );
  });

  it('is unavailable when the device does not support OCR', async () => {
    const recognizeText = jest.fn();
    jest.doMock('expo-mlkit-ocr', () => ({
      isSupported: () => false,
      recognizeText,
    }));

    const ocr = loadOcr();
    expect(ocr.isOcrAvailable()).toBe(false);
    await expect(ocr.recognizeImageText('file:///page.jpg')).rejects.toBeInstanceOf(
      ocr.OcrUnavailableError,
    );
    expect(recognizeText).not.toHaveBeenCalled();
  });

  it('is unavailable when the support check throws', async () => {
    jest.doMock('expo-mlkit-ocr', () => ({
      isSupported: () => {
        throw new Error('bridge error');
      },
      recognizeText: jest.fn(),
    }));

    const ocr = loadOcr();
    expect(ocr.isOcrAvailable()).toBe(false);
    await expect(ocr.recognizeImageText('file:///page.jpg')).rejects.toBeInstanceOf(
      ocr.OcrUnavailableError,
    );
  });

  it('turns recognition failures into OcrFailedError', async () => {
    jest.doMock('expo-mlkit-ocr', () => ({
      isSupported: () => true,
      recognizeText: jest.fn().mockRejectedValue(new Error('INVALID_URI')),
    }));

    const ocr = loadOcr();
    await expect(ocr.recognizeImageText('content://page')).rejects.toBeInstanceOf(
      ocr.OcrFailedError,
    );
  });

  it('exposes stable error names', () => {
    const ocr = loadOcr();
    expect(new ocr.OcrUnavailableError().name).toBe('OcrUnavailableError');
    expect(new ocr.OcrFailedError().name).toBe('OcrFailedError');
  });
});
