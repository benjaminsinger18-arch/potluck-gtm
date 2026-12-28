import Dexie, { type Table } from "dexie";
import { b64, cleanCode, deriveKey, deriveRaw, halvesKey, newCode, open, passwordForms, rawKey, PBKDF2_ITERATIONS, randomBytes, seal, unb64, type Sealed } from "@potluck/core";
import { tabs } from "./tabs";
import { withFeature } from "./egress";

/** Everything at rest is AES-GCM encrypted with a key derived from the user's passphrase. Nothing is stored in plain text. */
interface Row { id: string; salt?: string; iterations?: number; data: Sealed; half?: string; token?: string; hint?: string }

class PotluckDB extends Dexie {
  rows!: Table<Row, string>;
  constructor() {
    super("potluck-gtm");
    this.version(1).stores({ rows: "id" });
  }
}

const db = new PotluckDB();
let key: CryptoKey | null = null;
/** Salt of the key in use. After a reset elsewhere it no longer matches, and nothing is written with the old key. */
let keySalt = "";

/** Looking around with sample data: nothing is read from or written to this device. */
export const demo = { on: false, /** This browser also holds a real workspace. */ saved: false };
/** The last line of defence: whatever a screen offers, the demo can't change what is stored here. */
const real = () => { if (demo.on) throw new Error("This is the sample. Nothing here is saved."); };
export const isUnlocked = () => key !== null;

export async function hasVault(): Promise<boolean> {
  return (await db.rows.get("meta")) !== undefined;
}

/** Thrown by createVault when another tab created a vault first. */
export class VaultExists extends Error { constructor() { super("Vault exists"); } }

/** Creates the key record. Never overwrites an existing one: if a vault already exists, throws VaultExists. */
export async function createVault(passphrase: string) {
  real();
  const salt = randomBytes(16);
  const k = await deriveKey(passphrase, salt);
  const row: Row = { id: "meta", salt: b64(salt), iterations: PBKDF2_ITERATIONS, data: await seal(k, { check: "potluck" }) };
  await db.transaction("rw", db.rows, async () => {
    if (await db.rows.get("meta")) throw new VaultExists();
    await db.rows.clear(); // rows left without a key record can never be opened
    await db.rows.add(row);
  }).catch((e) => { throw e instanceof VaultExists || (e as Error)?.name === "ConstraintError" ? new VaultExists() : e; });
  key = k; keySalt = row.salt!;
  tabs.post({ t: "created" });
}

export async function unlock(passphrase: string): Promise<boolean> {
  const meta = await db.rows.get("meta");
  if (!meta?.salt) return false;
  const salt = unb64(meta.salt);
  // NFC first (how keys are made now), then the raw and NFD forms for vaults made before normalization.
  for (const form of passwordForms(passphrase)) {
    try {
      const k = await deriveKey(form, salt, meta.iterations, false);
      const v = await open<{ check: string }>(k, meta.data);
      if (v.check !== "potluck") continue;
      key = k; keySalt = meta.salt;
      return true;
    } catch { /* try the next form */ }
  }
  return false;
}

export function lock() { key = null; onLock.forEach((f) => f()); sourceCache.mem = new Map(); sourceCache.loaded = false; }

export async function save(id: string, value: unknown) {
  real();
  if (!key) throw new Error("Locked");
  const data = await seal(key, value);
  // Skip if the vault was deleted (e.g. in another tab): never write rows without a key record.
  await db.transaction("rw", db.rows, async () => {
    const meta = await db.rows.get("meta");
    if (!meta) throw new Error("No vault");
    if (meta.salt !== keySalt) throw new Error("Locked");
    await db.rows.put({ id, data });
  });
}

export async function load<T>(id: string): Promise<T | undefined> {
  if (!key) throw new Error("Locked");
  const row = await db.rows.get(id);
  return row ? open<T>(key, row.data) : undefined;
}

/** Runs when the vault locks, to drop what was read from it. */
export const onLock = new Set<() => void>();

/* ---------- Password reset by email ----------
 * The vault key is wrapped with two halves: one stays in this browser, the other is a code only the email holds.
 * The server seals the address and code into a token it can't use alone, and stores nothing. */

async function ask(body: Record<string, string>): Promise<{ token?: string }> {
  let r: Response;
  try { r = await withFeature("password reset", () => fetch("/api/reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })); }
  catch { throw new Error("Couldn't connect"); }
  const j = (await r.json().catch(() => ({}))) as { token?: string; error?: string };
  if (!r.ok) throw new Error(j.error ?? "Try again later");
  return j;
}

const mask = (e: string) => e.replace(/^(.)[^@]*@/, "$1•••@");

/** The masked address reset codes go to, or null when resets are off. */
export async function resetHint(): Promise<string | null> { return (await db.rows.get("reset"))?.hint ?? null; }

/** Turns reset emails on. False when the password is wrong. */
export async function setReset(passphrase: string, email: string): Promise<boolean> {
  real();
  const meta = await db.rows.get("meta");
  if (!meta?.salt) return false;
  for (const form of passwordForms(passphrase)) {
    const raw = await deriveRaw(form, unb64(meta.salt), meta.iterations, false);
    try { await open(await rawKey(raw), meta.data); } catch { continue; }
    const half = randomBytes(32), code = newCode(), { token } = await ask({ op: "on", email: email.trim(), code });
    if (!token) throw new Error("Try again later");
    await db.rows.put({ id: "reset", half: b64(half), token, hint: mask(email.trim()), data: await seal(await halvesKey(half, code), { raw: b64(raw) }) });
    return true;
  }
  return false;
}

export const clearReset = async () => { real(); await db.rows.delete("reset"); };

export async function sendReset() {
  const row = await db.rows.get("reset");
  if (!row?.token) throw new Error("Reset emails are off");
  await ask({ op: "send", token: row.token });
}

/** Opens the vault with the emailed code and re-encrypts everything under the new password. False when the code is wrong. */
export async function resetPassword(typed: string, passphrase: string): Promise<boolean> {
  const row = await db.rows.get("reset"), code = cleanCode(typed);
  if (!row?.half || code.length !== 16) return false;
  const wrap = await halvesKey(unb64(row.half), code);
  let old: CryptoKey;
  try { old = await rawKey(unb64((await open<{ raw: string }>(wrap, row.data)).raw)); } catch { return false; }
  const letGo = await tabs.claim(); // another tab with the vault open saves and locks first
  try {
    const rows = await db.rows.toArray(), meta = rows.find((r) => r.id === "meta")!;
    const salt = randomBytes(16), raw = await deriveRaw(passphrase, salt), next = await rawKey(raw), out: Row[] = [];
    for (const r of rows) {
      if (r.id === "reset") out.push({ ...r, data: await seal(wrap, { raw: b64(raw) }) });
      else if (r.id === "meta") out.push({ id: "meta", salt: b64(salt), iterations: PBKDF2_ITERATIONS, data: await seal(next, await open(old, r.data)) });
      else out.push({ ...r, data: await seal(next, await open(old, r.data)) });
    }
    await db.transaction("rw", db.rows, async () => {
      if ((await db.rows.get("meta"))?.salt !== meta.salt) throw new Error("Vault changed");
      await db.rows.bulkPut(out); // all or nothing
    });
    key = next; keySalt = b64(salt);
    return true;
  } finally { letGo(); }
}

/** Delete every byte this app stored on the device. */
export async function nuke() {
  real();
  key = null;
  db.close();
  await Dexie.delete("potluck-gtm");
  localStorage.clear();
  sessionStorage.clear();
  if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
  await db.open(); // fresh, empty database so a new vault can be created without a reload
  tabs.post({ t: "wiped" });
}

/** 24h encrypted cache for source lookups. */
export const sourceCache = {
  mem: new Map<string, { at: number; v: unknown }>(),
  loaded: false,
  async ensure() {
    if (this.loaded || demo.on) return; // looking around keeps lookups in memory only
    const saved = (await load<[string, { at: number; v: unknown }][]>("cache")) ?? [];
    this.mem = new Map(saved.filter(([, e]) => Date.now() - e.at < 7 * 864e5));
    this.loaded = true;
  },
  async get(k: string) {
    await this.ensure();
    const e = this.mem.get(k);
    return e && Date.now() - e.at < 864e5 ? e.v : undefined; // also expires while the app stays open
  },
  /** Kept a week for when a source says no today. */
  async old(k: string) { await this.ensure(); return this.mem.get(k)?.v; },
  async set(k: string, v: unknown) { await this.ensure(); this.mem.set(k, { at: Date.now(), v }); },
  async flush() { if (this.loaded) await save("cache", [...this.mem.entries()].slice(-3000)); },
  async clear() { this.mem.clear(); if (demo.on) return; this.loaded = true; await save("cache", []); },
};
