import {
  APP_VERSION,
  checkForUpdate,
  cleanVersion,
  compareVersions,
  extractReleaseInfo,
  isNewerVersion,
  parseVersion,
  RELEASES_API_URL,
  type FetchLike,
} from '../updates';

function fakePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tag_name: 'v1.2.0',
    name: 'SlipList v1.2.0',
    body: 'Fixes and paste improvements.',
    html_url: 'https://github.com/Student-Abhishekkumar/sliplist/releases/tag/v1.2.0',
    published_at: '2026-12-22T10:00:00Z',
    draft: false,
    prerelease: false,
    assets: [
      {
        name: 'SlipList-v1.2.0.apk',
        browser_download_url:
          'https://github.com/Student-Abhishekkumar/sliplist/releases/download/v1.2.0/SlipList-v1.2.0.apk',
      },
    ],
    ...overrides,
  };
}

function jsonResponse(payload: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}

function fakeFetch(
  handler: (url: string, init?: { headers?: Record<string, string> }) => ReturnType<FetchLike>,
): FetchLike & { calls: Array<{ url: string; init?: { headers?: Record<string, string> } }> } {
  const calls: Array<{ url: string; init?: { headers?: Record<string, string> } }> = [];
  const fetchImpl = ((url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, init });
    return handler(url, init);
  }) as FetchLike & { calls: typeof calls };
  fetchImpl.calls = calls;
  return fetchImpl;
}

describe('version helpers', () => {
  it('cleans tags and pre-release suffixes', () => {
    expect(cleanVersion('v1.2.3')).toBe('1.2.3');
    expect(cleanVersion(' V2.0 ')).toBe('2.0');
    expect(cleanVersion('1.4.0-beta.1')).toBe('1.4.0');
    expect(cleanVersion('1.4.0+42')).toBe('1.4.0');
    expect(cleanVersion('')).toBe('');
  });

  it('parses dotted numeric versions', () => {
    expect(parseVersion('v1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('2')).toEqual([2]);
    expect(parseVersion('')).toEqual([]);
  });

  it('compares versions with missing parts counted as zero', () => {
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.1', '1.0.0')).toBe(1);
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('2.0.0', '10.0.0')).toBe(-1);
  });

  it('detects newer versions and rejects empty/invalid tags', () => {
    expect(isNewerVersion('1.0.1', '1.0.0')).toBe(true);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
    expect(isNewerVersion('0.9.9', '1.0.0')).toBe(false);
    expect(isNewerVersion('', '1.0.0')).toBe(false);
    expect(isNewerVersion('nightly', '1.0.0')).toBe(false);
  });

  it('reads the app version from app.json', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/u);
  });
});

describe('extractReleaseInfo', () => {
  it('reads the tag, notes, release page, and APK asset', () => {
    const info = extractReleaseInfo(fakePayload());
    expect(info).toEqual({
      tag: 'v1.2.0',
      version: '1.2.0',
      notes: 'Fixes and paste improvements.',
      releaseUrl: 'https://github.com/Student-Abhishekkumar/sliplist/releases/tag/v1.2.0',
      apkUrl:
        'https://github.com/Student-Abhishekkumar/sliplist/releases/download/v1.2.0/SlipList-v1.2.0.apk',
      apkName: 'SlipList-v1.2.0.apk',
      apkSha256: null,
      apkSizeBytes: null,
      publishedAt: '2026-12-22T10:00:00Z',
    });
  });

  it('reads the APK digest and size for in-app install verification', () => {
    const hex64 = 'abcdef0123456789'.repeat(4);
    const info = extractReleaseInfo(
      fakePayload({
        assets: [
          {
            name: 'SlipList-v1.2.0.apk',
            browser_download_url: 'https://example.com/SlipList-v1.2.0.apk',
            digest: `sha256:${hex64.toUpperCase()}`,
            size: 48483055,
          },
        ],
      }),
    );
    expect(info?.apkSha256).toBe(hex64);
    expect(info?.apkSizeBytes).toBe(48483055);
  });

  it('prefers the APK asset matching the release version', () => {
    const info = extractReleaseInfo(
      fakePayload({
        tag_name: 'v1.3.0',
        assets: [
          {
            name: 'SlipList-v1.2.0.apk',
            browser_download_url: 'https://example.com/old.apk',
          },
          {
            name: 'notes.txt',
            browser_download_url: 'https://example.com/notes.txt',
          },
          {
            name: 'SlipList-v1.3.0.apk',
            browser_download_url: 'https://example.com/SlipList-v1.3.0.apk',
          },
        ],
      }),
    );
    expect(info?.apkUrl).toBe('https://example.com/SlipList-v1.3.0.apk');
  });

  it('returns a null apkUrl when the release has no APK asset', () => {
    const info = extractReleaseInfo(fakePayload({ assets: [] }));
    expect(info?.apkUrl).toBeNull();
    expect(info?.releaseUrl).toContain('/releases/tag/v1.2.0');
  });

  it('rejects draft releases, bad tags, and non-object payloads', () => {
    expect(extractReleaseInfo(fakePayload({ draft: true }))).toBeNull();
    expect(extractReleaseInfo(fakePayload({ tag_name: 'nightly' }))).toBeNull();
    expect(extractReleaseInfo(fakePayload({ tag_name: '' }))).toBeNull();
    expect(extractReleaseInfo(null)).toBeNull();
    expect(extractReleaseInfo('nope')).toBeNull();
  });
});

describe('checkForUpdate', () => {
  it('reports an available update when the release is newer', async () => {
    const fetchImpl = fakeFetch(async () => jsonResponse(fakePayload()));
    const result = await checkForUpdate({ currentVersion: '1.0.0', fetchImpl });

    expect(result.status).toBe('update');
    if (result.status === 'update') {
      expect(result.current).toBe('1.0.0');
      expect(result.release.version).toBe('1.2.0');
      expect(result.release.apkUrl).toContain('SlipList-v1.2.0.apk');
    }
    expect(fetchImpl.calls).toHaveLength(1);
    expect(fetchImpl.calls[0]?.url).toBe(RELEASES_API_URL);
    expect(fetchImpl.calls[0]?.init?.headers?.Accept).toBe('application/vnd.github+json');
  });

  it('reports latest when the installed build matches or is ahead', async () => {
    const same = await checkForUpdate({
      currentVersion: '1.2.0',
      fetchImpl: fakeFetch(async () => jsonResponse(fakePayload())),
    });
    expect(same.status).toBe('latest');

    const ahead = await checkForUpdate({
      currentVersion: '1.3.0',
      fetchImpl: fakeFetch(async () => jsonResponse(fakePayload())),
    });
    expect(ahead.status).toBe('latest');
  });

  it('maps a 404 to not-found (private repo or no release yet)', async () => {
    const result = await checkForUpdate({
      currentVersion: '1.0.0',
      fetchImpl: fakeFetch(async () => jsonResponse({ message: 'Not Found' }, 404)),
    });
    expect(result).toEqual({ status: 'error', current: '1.0.0', code: 'not-found' });
  });

  it('maps server errors, invalid payloads, and network failures to error codes', async () => {
    const serverError = await checkForUpdate({
      fetchImpl: fakeFetch(async () => jsonResponse({}, 500)),
    });
    expect(serverError).toMatchObject({ status: 'error', code: 'http-error' });

    const invalid = await checkForUpdate({
      fetchImpl: fakeFetch(async () => jsonResponse({ tag_name: '' })),
    });
    expect(invalid).toMatchObject({ status: 'error', code: 'invalid-response' });

    const offline = await checkForUpdate({
      fetchImpl: fakeFetch(async () => {
        throw new Error('Network request failed');
      }),
    });
    expect(offline).toMatchObject({ status: 'error', code: 'network' });
  });

  it('times out a hanging request instead of waiting forever', async () => {
    const hang: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const result = await checkForUpdate({ currentVersion: '1.0.0', fetchImpl: hang, timeoutMs: 20 });
    expect(result).toMatchObject({ status: 'error', code: 'timeout' });
  });
});
