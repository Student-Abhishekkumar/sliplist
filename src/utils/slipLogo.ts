import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { logWarning } from './errors';

/**
 * Shop logo storage helpers. Picked gallery images are copied into the app's
 * document directory so the receipt keeps working after the picker's temporary
 * cache file is cleaned up. Files are never deleted automatically because the
 * reusable profile and several trip slips may point at the same copied image.
 */

const LOGO_DIR_NAME = 'slip-logos';
const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};
const EXTENSION_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export type PickSlipLogoResult =
  | { status: 'picked'; uri: string }
  | { status: 'cancelled' }
  | { status: 'permission-denied' };

function extensionFromPath(path: string): string | null {
  const clean = path.split(/[?#]/)[0] ?? '';
  const match = /\.([a-zA-Z0-9]{1,5})$/.exec(clean);
  if (!match?.[1]) return null;
  const ext = match[1].toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext) ? ext : null;
}

function logoExtension(asset: ImagePicker.ImagePickerAsset): string {
  const fromMime = asset.mimeType ? EXTENSION_BY_MIME[asset.mimeType.toLowerCase()] : undefined;
  if (fromMime) return fromMime;
  const fromName = asset.fileName ? extensionFromPath(asset.fileName) : null;
  if (fromName) return fromName;
  return extensionFromPath(asset.uri) ?? 'jpg';
}

function ensureLogoDirectory(): Directory {
  const directory = new Directory(Paths.document, LOGO_DIR_NAME);
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
}

/**
 * Ask for gallery access and copy the chosen image into the document folder.
 * Throws on unexpected picker/filesystem errors; callers show a friendly error.
 */
export async function pickSlipLogo(): Promise<PickSlipLogoResult> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { status: 'permission-denied' };

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  if (result.canceled) return { status: 'cancelled' };

  const asset = result.assets[0];
  if (!asset) return { status: 'cancelled' };

  const directory = ensureLogoDirectory();
  const extension = logoExtension(asset);
  const random = Math.random().toString(36).slice(2, 8);
  const destination = new File(
    directory,
    `logo_${Date.now()}_${random}.${extension === 'jpeg' ? 'jpg' : extension}`,
  );
  const source = new File(asset.uri);
  await source.copy(destination, { overwrite: true });
  return { status: 'picked', uri: destination.uri };
}

export function logoMimeType(uri: string): string {
  const extension = extensionFromPath(uri);
  if (!extension) return 'image/jpeg';
  return MIME_BY_EXTENSION[extension] ?? 'image/jpeg';
}

/** Read a copied logo as a data URI for the printable HTML / PDF export. */
export async function readSlipLogoDataUri(uri: string | null): Promise<string | null> {
  if (!uri) return null;
  try {
    const file = new File(uri);
    if (!file.exists) return null;
    const base64 = await file.base64();
    if (!base64) return null;
    return `data:${logoMimeType(uri)};base64,${base64}`;
  } catch (error) {
    logWarning('slip.logo.read', error);
    return null;
  }
}
