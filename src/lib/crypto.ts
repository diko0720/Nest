import type { Cipher } from '../domain/types';

const te = new TextEncoder();
const td = new TextDecoder();

export const KDF_ITERATIONS = 310_000;

export function toB64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** URL-safe base64 without padding, used for recovery keys and raw device keys. */
export function toB64Url(bytes: Uint8Array): string {
  return toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64Url(s: string): Uint8Array {
  let b = s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '');
  while (b.length % 4) b += '=';
  return fromB64(b);
}

export function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

const buf = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

export async function deriveKEK(passphrase: string, saltB64: string, iterations = KDF_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: buf(fromB64(saltB64)) as BufferSource, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function generateDEK(): Promise<{ raw: string; key: CryptoKey }> {
  const bytes = randomBytes(32);
  const key = await crypto.subtle.importKey('raw', buf(bytes) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { raw: toB64Url(bytes), key };
}

export async function importDEK(raw: string): Promise<CryptoKey> {
  const bytes = fromB64Url(raw);
  if (bytes.length !== 32) throw new Error('Invalid key');
  return crypto.subtle.importKey('raw', buf(bytes) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key: CryptoKey, data: Uint8Array): Promise<Cipher> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(iv) as BufferSource, tagLength: 128 }, key, buf(data) as BufferSource);
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function decryptBytes(key: CryptoKey, c: Cipher): Promise<Uint8Array> {
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buf(fromB64(c.iv)) as BufferSource, tagLength: 128 },
    key,
    buf(fromB64(c.ct)) as BufferSource,
  );
  return new Uint8Array(pt);
}

export async function encryptText(key: CryptoKey, text: string): Promise<Cipher> {
  return encryptBytes(key, te.encode(text));
}

export async function decryptText(key: CryptoKey, c: Cipher): Promise<string> {
  return td.decode(await decryptBytes(key, c));
}

/** Wrap the raw data key with a key-encryption key (derived from a passphrase). */
export async function wrapKey(dekRaw: string, kek: CryptoKey): Promise<Cipher> {
  return encryptBytes(kek, fromB64Url(dekRaw));
}

export async function unwrapKey(kek: CryptoKey, wrapped: Cipher): Promise<string> {
  const raw = await decryptBytes(kek, wrapped);
  if (raw.length !== 32) throw new Error('Invalid key');
  return toB64Url(raw);
}

export function newSalt(): string {
  return toB64(randomBytes(16));
}

/** Group a recovery key into 4-character chunks for easier transcription. */
export function formatRecoveryKey(raw: string): string {
  return raw.replace(/(.{4})/g, '$1 ').trim();
}
