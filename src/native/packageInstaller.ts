import { NativeModules, Platform } from 'react-native';

/**
 * Bridge to the native SlipListPackageInstaller module (Android only).
 * Returns null in Expo Go / on other platforms so callers can show a clear
 * "install from the release page" message instead of crashing.
 */
interface SlipListPackageInstallerNative {
  canInstall(): Promise<boolean>;
  openInstallPermissionSettings(): Promise<boolean>;
  sha256(filePath: string): Promise<string>;
  installApk(filePath: string): Promise<boolean>;
}

const nativeModule =
  Platform.OS === 'android'
    ? ((NativeModules.SlipListPackageInstaller as SlipListPackageInstallerNative | undefined) ??
      null)
    : null;

export function isNativeInstallerAvailable(): boolean {
  return nativeModule !== null;
}

export async function canInstallUnknownApps(): Promise<boolean> {
  if (!nativeModule) return false;
  return nativeModule.canInstall();
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (!nativeModule) throw new Error('Native installer is unavailable in this build.');
  await nativeModule.openInstallPermissionSettings();
}

/** Absolute filesystem path (no file:// prefix) for the native module. */
function toFilePath(uri: string): string {
  return uri.startsWith('file://') ? uri.slice('file://'.length) : uri;
}

export async function sha256OfFile(uriOrPath: string): Promise<string> {
  if (!nativeModule) throw new Error('Native installer is unavailable in this build.');
  return nativeModule.sha256(toFilePath(uriOrPath));
}

export async function installApkFile(uriOrPath: string): Promise<void> {
  if (!nativeModule) throw new Error('Native installer is unavailable in this build.');
  await nativeModule.installApk(toFilePath(uriOrPath));
}
