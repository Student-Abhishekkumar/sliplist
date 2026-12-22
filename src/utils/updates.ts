import appConfig from '../../app.json';

/**
 * Update checker backed by the public GitHub Releases feed for SlipList.
 *
 * The app is offline-first: nothing here runs in the background, and nothing is
 * sent except a plain GET for the latest release metadata when Settings is
 * opened or "Check for updates" is tapped.
 */

export const APP_VERSION: string = appConfig.expo.version;

export const UPDATE_REPO = 'Student-Abhishekkumar/sliplist';
export const RELEASES_API_URL = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
export const RELEASES_PAGE_URL = `https://github.com/${UPDATE_REPO}/releases`;

export type UpdateCheckErrorCode =
  | 'not-found'
  | 'network'
  | 'timeout'
  | 'invalid-response'
  | 'http-error';

export interface ReleaseInfo {
  /** Release tag, e.g. "v1.0.1". */
  tag: string;
  /** Normalised version without a leading "v", e.g. "1.0.1". */
  version: string;
  /** Release notes (may be empty). */
  notes: string;
  /** Public release page. */
  releaseUrl: string;
  /** Direct APK download URL when the release has an .apk asset. */
  apkUrl: string | null;
  /** ISO timestamp from GitHub, when present. */
  publishedAt: string | null;
}

export type UpdateCheckResult =
  | { status: 'update'; current: string; release: ReleaseInfo }
  | { status: 'latest'; current: string; release: ReleaseInfo }
  | { status: 'error'; current: string; code: UpdateCheckErrorCode };

export interface UpdateCheckOptions {
  /** Version installed right now. Defaults to app.json's expo.version. */
  currentVersion?: string;
  /** Injectable fetch for tests. Defaults to global fetch. */
  fetchImpl?: FetchLike;
  /** Network timeout in milliseconds. Defaults to 8000. */
  timeoutMs?: number;
}

export interface FetchLike {
  (
    input: string,
    init?: { headers?: Record<string, string>; signal?: AbortSignal },
  ): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
}

const DEFAULT_TIMEOUT_MS = 8000;

/** "v1.2.3-beta+4" -> "1.2.3"; trims whitespace and a leading v/V. */
export function cleanVersion(raw: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const withoutPrefix = trimmed.replace(/^[vV]\s*/u, '');
  const withoutSuffix = withoutPrefix.split(/[-+]/u)[0] ?? '';
  return withoutSuffix;
}

/** Parse a dotted numeric version into integer parts; non-numeric parts become 0. */
export function parseVersion(raw: string): number[] {
  const cleaned = cleanVersion(raw);
  if (cleaned === '') return [];
  return cleaned.split('.').map((part) => {
    const match = /^\d+/u.exec(part.trim());
    return match ? Number(match[0]) : 0;
  });
}

/**
 * Compare two versions. Returns 1 when `a` is newer, -1 when `b` is newer and
 * 0 when they are equal. Missing trailing parts count as 0 (1.0 == 1.0.0).
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const l = left[index] ?? 0;
    const r = right[index] ?? 0;
    if (l > r) return 1;
    if (l < r) return -1;
  }
  return 0;
}

/** True when `latest` is a strictly newer version than `current`. */
export function isNewerVersion(latest: string, current: string): boolean {
  const latestParts = parseVersion(latest);
  if (latestParts.length === 0) return false;
  return compareVersions(latest, current) > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Pick the Android APK asset from a GitHub release payload. Prefers the asset
 * whose name contains the release version, then any `.apk` asset.
 */
function findApkUrl(payload: Record<string, unknown>, version: string): string | null {
  const assets = payload.assets;
  if (!Array.isArray(assets)) return null;
  const apkAssets = assets.filter((asset): asset is Record<string, unknown> => {
    if (!isRecord(asset)) return false;
    const name = asset.name;
    const url = asset.browser_download_url;
    return typeof name === 'string' && typeof url === 'string' && /\.apk$/iu.test(name);
  });
  if (apkAssets.length === 0) return null;
  const normalizedVersion = version.toLowerCase();
  const preferred =
    apkAssets.find(
      (asset) =>
        normalizedVersion !== '' &&
        String(asset.browser_download_url).toLowerCase().includes(normalizedVersion),
    ) ?? apkAssets[0];
  return typeof preferred?.browser_download_url === 'string'
    ? preferred.browser_download_url
    : null;
}

/** Turn a GitHub "latest release" JSON payload into ReleaseInfo, or null if unusable. */
export function extractReleaseInfo(payload: unknown): ReleaseInfo | null {
  if (!isRecord(payload)) return null;
  if (payload.draft === true) return null;
  const rawTag = typeof payload.tag_name === 'string' ? payload.tag_name.trim() : '';
  const version = cleanVersion(rawTag);
  if (version === '' || !/^\d+(?:\.\d+)*$/u.test(version)) return null;

  const releaseUrl =
    typeof payload.html_url === 'string' && payload.html_url.trim() !== ''
      ? payload.html_url.trim()
      : RELEASES_PAGE_URL;

  return {
    tag: rawTag,
    version,
    notes: typeof payload.body === 'string' ? payload.body.trim() : '',
    releaseUrl,
    apkUrl: findApkUrl(payload, version),
    publishedAt: typeof payload.published_at === 'string' ? payload.published_at : null,
  };
}

/**
 * Ask GitHub Releases for the newest build and compare it with the installed
 * version. Never throws: network or feed problems come back as `status: 'error'`.
 */
export async function checkForUpdate(
  options: UpdateCheckOptions = {},
): Promise<UpdateCheckResult> {
  const current = options.currentVersion ?? APP_VERSION;
  const fetchImpl: FetchLike | undefined =
    options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  if (!fetchImpl) return { status: 'error', current, code: 'network' };

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  const timer =
    controller && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  try {
    const response = await fetchImpl(RELEASES_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `SlipList/${current}`,
      },
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (response.status === 404) {
      return { status: 'error', current, code: 'not-found' };
    }
    if (!response.ok) {
      return { status: 'error', current, code: 'http-error' };
    }

    const payload = await response.json();
    const release = extractReleaseInfo(payload);
    if (!release) {
      return { status: 'error', current, code: 'invalid-response' };
    }

    return isNewerVersion(release.version, current)
      ? { status: 'update', current, release }
      : { status: 'latest', current, release };
  } catch {
    return { status: 'error', current, code: timedOut ? 'timeout' : 'network' };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
