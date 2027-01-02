/** A value encrypted by {@link encryptJson}, in a form IndexedDB can store. */
export type Encrypted = {
  /** AES-GCM key that scripts can use but not export. */
  key: CryptoKey;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};

/** Whether the browser offers encryption here: Web Crypto needs https or localhost. */
export function canEncrypt(): boolean {
  return globalThis.crypto?.subtle !== undefined;
}

/**
 * Encrypt `value` with a new key that is returned along with the data, so both
 * are stored and replaced together. This keeps the value from being read or
 * copied as plain text; it does not stop code running on this site, or someone
 * with access to the browser profile, from decrypting it.
 */
export async function encryptJson(value: unknown): Promise<Encrypted> {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return { key, iv, data };
}

/** Decrypt a value from {@link encryptJson}; rejects if it is damaged. */
export async function decryptJson({ key, iv, data }: Encrypted) {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return JSON.parse(new TextDecoder().decode(plain)) as unknown;
}
