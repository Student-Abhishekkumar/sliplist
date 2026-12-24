import appConfig from '../../app.json';
import {
  canInstallUnknownApps,
  installApkFile,
  isNativeInstallerAvailable,
  openInstallPermissionSettings,
  sha256OfFile,
} from '../native/packageInstaller';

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
  /** APK asset file name (used for the on-device download path). */
  apkName: string | null;
  /** SHA-256 hex digest from the GitHub asset metadata, when published. */
  apkSha256: string | null;
  /** APK size in bytes from the GitHub asset metadata, when present. */
  apkSizeBytes: number | null;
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

interface ApkAssetInfo {
  url: string;
  name: string;
  sha256: string | null;
  sizeBytes: number | null;
}

/** Parse an optional "sha256:<hex>" digest from GitHub asset metadata. */
function parseAssetSha256(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const hex = value.trim().replace(/^sha256:/iu, '').toLowerCase();
  return /^[0-9a-f]{64}$/u.test(hex) ? hex : null;
}

/**
 * Pick the Android APK asset from a GitHub release payload. Prefers the asset
 * whose name contains the release version, then any `.apk` asset.
 */
function findApkAsset(payload: Record<string, unknown>, version: string): ApkAssetInfo | null {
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
  const url = preferred?.browser_download_url;
  if (typeof url !== 'string' || url === '') return null;
  const name = preferred?.name;
  return {
    url,
    name: typeof name === 'string' && name !== '' ? name : `SlipList-v${version}.apk`,
    sha256: parseAssetSha256(preferred?.digest),
    sizeBytes:
      typeof preferred?.size === 'number' && Number.isFinite(preferred.size)
        ? preferred.size
        : null,
  };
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

  const apkAsset = findApkAsset(payload, version);
  return {
    tag: rawTag,
    version,
    notes: typeof payload.body === 'string' ? payload.body.trim() : '',
    releaseUrl,
    apkUrl: apkAsset?.url ?? null,
    apkName: apkAsset?.name ?? null,
    apkSha256: apkAsset?.sha256 ?? null,
    apkSizeBytes: apkAsset?.sizeBytes ?? null,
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

/* -------------------------------------------------------------------------- */
/* In-app download + install (no external browser/page is ever opened)       */
/* -------------------------------------------------------------------------- */

export type UpdateInstallErrorCode =
  | 'no-apk'
  | 'installer-unavailable'
  | 'permission-required'
  | 'checksum-mismatch'
  | 'download-failed'
  | 'install-failed';

export class UpdateInstallError extends Error {
  readonly code: UpdateInstallErrorCode;

  constructor(code: UpdateInstallErrorCode, message: string) {
    super(message);
    this.name = 'UpdateInstallError';
    this.code = code;
  }
}

function sanitizeApkFileName(raw: string, version: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/gu, '_');
  return /\.apk$/iu.test(cleaned) && cleaned.length > 4
    ? cleaned
    : `SlipList-v${version}.apk`;
}

/**
 * Download the release APK inside the app, verify its SHA-256 when the
 * release publishes a digest, then hand it to Android's native installer
 * (PackageInstaller session — the system confirmation screen, never a
 * browser). Progress is reported as a 0..1 fraction.
 */
export async function downloadAndInstallUpdate(
  release: ReleaseInfo,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  if (!release.apkUrl) {
    throw new UpdateInstallError(
      'no-apk',
      'This release has no APK to install from inside the app.',
    );
  }
  if (!isNativeInstallerAvailable()) {
    throw new UpdateInstallError(
      'installer-unavailable',
      'In-app installing needs a device build of SlipList.',
    );
  }
  if (!(await canInstallUnknownApps())) {
    await openInstallPermissionSettings().catch(() => undefined);
    throw new UpdateInstallError(
      'permission-required',
      "Allow 'Install unknown apps' for SlipList, then tap Update again.",
    );
  }

  // Loaded lazily on purpose: update checks run on the home screen at launch,
  // and the (native-backed) file-system module should only load when the
  // user actually starts a download.
  const { cacheDirectory, createDownloadResumable, deleteAsync, getInfoAsync, makeDirectoryAsync } =
    await import('expo-file-system/legacy');

  const baseDir = `${cacheDirectory ?? ''}updates/`;
  await makeDirectoryAsync(baseDir, { intermediates: true }).catch(() => undefined);
  const fileName = sanitizeApkFileName(release.apkName ?? '', release.version);
  const destination = `${baseDir}${fileName}`;

  const existing = await getInfoAsync(destination).catch(() => null);
  if (existing?.exists) {
    await deleteAsync(destination, { idempotent: true }).catch(() => undefined);
  }

  const resumable = createDownloadResumable(release.apkUrl, destination, {}, (progress) => {
    if (progress.totalBytesWritten > 0) {
      onProgress?.(
        Math.min(1, progress.totalBytesWritten / progress.totalBytesExpectedToWrite),
      );
    }
  });

  let downloaded;
  try {
    downloaded = await resumable.downloadAsync();
  } catch (error) {
    throw new UpdateInstallError(
      'download-failed',
      error instanceof Error ? error.message : 'Download failed.',
    );
  }
  const localUri = downloaded?.uri ?? destination;
  const info = await getInfoAsync(localUri).catch(() => null);
  if (!info?.exists || !('size' in info) || info.size === 0) {
    throw new UpdateInstallError('download-failed', 'Downloaded APK is missing or empty.');
  }

  if (release.apkSha256) {
    let actual: string;
    try {
      actual = await sha256OfFile(localUri);
    } catch (error) {
      throw new UpdateInstallError(
        'download-failed',
        error instanceof Error ? error.message : 'Checksum verification failed.',
      );
    }
    if (actual.toLowerCase() !== release.apkSha256.toLowerCase()) {
      await deleteAsync(localUri, { idempotent: true }).catch(() => undefined);
      throw new UpdateInstallError(
        'checksum-mismatch',
        'Checksum verification failed — the downloaded file was deleted for safety.',
      );
    }
  }

  onProgress?.(1);
  try {
    await installApkFile(localUri);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Install failed.';
    const code: UpdateInstallErrorCode = message.includes('Install unknown apps')
      ? 'permission-required'
      : 'install-failed';
    throw new UpdateInstallError(code, message);
  }
}
