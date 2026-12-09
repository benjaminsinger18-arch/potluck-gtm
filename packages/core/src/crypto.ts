/** Encryption at rest. AES-GCM-256, key from passphrase via PBKDF2-SHA256 (600k iterations). WebCrypto only. */
export const PBKDF2_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (u: Uint8Array) => { let s = ""; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function deriveKey(passphrase: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false, // not extractable: the key can't be read out of memory by script
    ["encrypt", "decrypt"],
  );
}

export interface Sealed { v: 1; iv: string; ct: string }

export async function seal(key: CryptoKey, data: unknown): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, enc.encode(JSON.stringify(data)));
  return { v: 1, iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}

export async function open<T = unknown>(key: CryptoKey, s: Sealed): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.iv) as BufferSource }, key, unb64(s.ct) as BufferSource);
  return JSON.parse(dec.decode(pt)) as T;
}

/** Self-contained encrypted export: salt + iterations travel with the file. */
export interface Vault { potluck: "vault"; v: 1; salt: string; iterations: number; data: Sealed }

export async function exportVault(passphrase: string, data: unknown): Promise<Vault> {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt);
  return { potluck: "vault", v: 1, salt: b64(salt), iterations: PBKDF2_ITERATIONS, data: await seal(key, data) };
}

export async function importVault<T = unknown>(passphrase: string, v: Vault): Promise<T> {
  if (v.potluck !== "vault") throw new Error("Not a Potluck vault file");
  const key = await deriveKey(passphrase, unb64(v.salt), v.iterations);
  return open<T>(key, v.data);
}

export { b64, unb64 };

/** Rough passphrase strength, 0-4. */
export function strength(p: string): number {
  let s = 0;
  if (p.length >= 10) s++;
  if (p.length >= 16) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s;
}
