/** Encryption at rest. AES-GCM-256, key from passphrase via PBKDF2-SHA256 (600k iterations). WebCrypto only. */
export const PBKDF2_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (u: Uint8Array) => { let s = ""; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Iteration counts accepted from stored or imported data. Outside this range a file is rejected instead of hanging PBKDF2. */
export const MIN_ITERATIONS = 100_000;
export const MAX_ITERATIONS = 5_000_000;
export const iterationsOk = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= MIN_ITERATIONS && (n as number) <= MAX_ITERATIONS;

/** Password rule: 8+ real characters (code points, after NFC), not only whitespace. */
export const MIN_PASSWORD = 8;
export const passwordLength = (p: string) => [...p.normalize("NFC")].length;
export const passwordOk = (p: string) => passwordLength(p) >= MIN_PASSWORD && p.trim() !== "";

/**
 * Forms of a password to try when opening existing data. New keys are derived from the NFC form;
 * older vaults were derived from the raw string, so the raw and NFD forms are tried after it.
 */
export function passwordForms(p: string): string[] {
  return [...new Set([p.normalize("NFC"), p, p.normalize("NFD")])];
}

/** Derives an AES key. The passphrase is NFC-normalized unless `normalize` is false (legacy fallback). */
export async function deriveKey(passphrase: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS, normalize = true): Promise<CryptoKey> {
  if (!iterationsOk(iterations)) throw new Error("Bad iteration count");
  const base = await crypto.subtle.importKey("raw", enc.encode(normalize ? passphrase.normalize("NFC") : passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false, // not extractable: the key can't be read out of memory by script
    ["encrypt", "decrypt"],
  );
}

/** The same key as deriveKey, as bytes. Only for wrapping it, so a reset code can open the vault. */
export async function deriveRaw(passphrase: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS, normalize = true): Promise<Uint8Array> {
  if (!iterationsOk(iterations)) throw new Error("Bad iteration count");
  const base = await crypto.subtle.importKey("raw", enc.encode(normalize ? passphrase.normalize("NFC") : passphrase), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, 256));
}

export const rawKey = (raw: Uint8Array): Promise<CryptoKey> => crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** 80 random bits as 16 letters and digits. */
export const newCode = () => [...randomBytes(16)].map((b) => B32[b & 31]).join("");
/** What someone typed or pasted, as a code. 0, 1 and 8 aren't in the alphabet, so they are read as O, I and B. */
export const cleanCode = (t: string) => t.toUpperCase().replace(/0/g, "O").replace(/1/g, "I").replace(/8/g, "B").replace(/[^A-Z2-7]/g, "");

/** A key that needs both halves: 32 bytes kept in this browser, and the code that comes by email. */
export async function halvesKey(half: Uint8Array, code: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(code), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: half as BufferSource, info: enc.encode("potluck reset") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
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
  if (!v || v.potluck !== "vault") throw new Error("Not a Potluck vault file");
  if (!iterationsOk(v.iterations)) throw new Error("Not a Potluck vault file");
  const salt = unb64(v.salt);
  let last: unknown;
  for (const form of passwordForms(passphrase)) {
    try { return await open<T>(await deriveKey(form, salt, v.iterations, false), v.data); }
    catch (e) { last = e; }
  }
  throw last;
}

export { b64, unb64 };

/** Rough passphrase strength, 0-4. */
export function strength(p: string): number {
  let s = 0;
  const n = passwordLength(p);
  if (n >= 10) s++;
  if (n >= 16) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return s;
}
