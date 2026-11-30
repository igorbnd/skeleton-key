export type Hasher = (bytes: Uint8Array) => Promise<string>;

export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

/** Default SHA-256 over SubtleCrypto. Lower-case hex. */
export const subtleSha256: Hasher = async (bytes) => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy);
  return toHex(new Uint8Array(digest));
};
