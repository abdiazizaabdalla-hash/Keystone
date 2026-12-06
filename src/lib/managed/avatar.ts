// Profile photos: png, jpeg or webp up to 2 MB. The type is read from the file's own first bytes, never from what the browser claims.
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const AVATAR_BUCKET = 'managed-avatars';

export type AvatarCheck = { ok: true; ext: 'png' | 'jpg' | 'webp'; contentType: string } | { ok: false; error: string };

export function checkAvatar(bytes: Uint8Array): AvatarCheck {
  if (bytes.length === 0) return { ok: false, error: 'Choose an image first.' };
  if (bytes.length > MAX_AVATAR_BYTES) return { ok: false, error: 'That image is over 2 MB. Choose a smaller one.' };
  const at = (i: number) => bytes[i];
  if (bytes.length > 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return { ok: true, ext: 'png', contentType: 'image/png' };
  if (bytes.length > 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return { ok: true, ext: 'jpg', contentType: 'image/jpeg' };
  if (bytes.length > 12 && at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46 && at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50) return { ok: true, ext: 'webp', contentType: 'image/webp' };
  return { ok: false, error: 'Use a PNG, JPEG or WebP image.' };
}

// Monthly capacity is a whole number of files, 1 to 30.
export function cleanCapacity(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : null;
}
