import Dexie, { type Table } from "dexie";
import { b64, deriveKey, open, PBKDF2_ITERATIONS, randomBytes, seal, unb64, type Sealed } from "@potluck/core";

/** Everything at rest is AES-GCM encrypted with a key derived from the user's passphrase. Nothing is stored in plain text. */
interface Row { id: string; salt?: string; iterations?: number; data: Sealed }

class PotluckDB extends Dexie {
  rows!: Table<Row, string>;
  constructor() {
    super("potluck-gtm");
    this.version(1).stores({ rows: "id" });
  }
}

const db = new PotluckDB();
let key: CryptoKey | null = null;

export const isUnlocked = () => key !== null;

export async function hasVault(): Promise<boolean> {
  return (await db.rows.get("meta")) !== undefined;
}

export async function createVault(passphrase: string) {
  const salt = randomBytes(16);
  key = await deriveKey(passphrase, salt);
  await db.rows.put({ id: "meta", salt: b64(salt), iterations: PBKDF2_ITERATIONS, data: await seal(key, { check: "potluck" }) });
}

export async function unlock(passphrase: string): Promise<boolean> {
  const meta = await db.rows.get("meta");
  if (!meta?.salt) return false;
  const k = await deriveKey(passphrase, unb64(meta.salt), meta.iterations);
  try {
    const v = await open<{ check: string }>(k, meta.data);
    if (v.check !== "potluck") return false;
    key = k;
    return true;
  } catch {
    return false;
  }
}

export function lock() { key = null; }

export async function save(id: string, value: unknown) {
  if (!key) throw new Error("Locked");
  await db.rows.put({ id, data: await seal(key, value) });
}

export async function load<T>(id: string): Promise<T | undefined> {
  if (!key) throw new Error("Locked");
  const row = await db.rows.get(id);
  return row ? open<T>(key, row.data) : undefined;
}

/** Delete every byte this app stored on the device. */
export async function nuke() {
  key = null;
  db.close();
  await Dexie.delete("potluck-gtm");
  localStorage.clear();
  sessionStorage.clear();
  if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
  await db.open(); // fresh, empty database so a new vault can be created without a reload
}

/** 24h encrypted cache for source lookups. */
export const sourceCache = {
  mem: new Map<string, { at: number; v: unknown }>(),
  loaded: false,
  async ensure() {
    if (this.loaded) return;
    const saved = (await load<[string, { at: number; v: unknown }][]>("cache")) ?? [];
    this.mem = new Map(saved.filter(([, e]) => Date.now() - e.at < 864e5));
    this.loaded = true;
  },
  async get(k: string) { await this.ensure(); return this.mem.get(k)?.v; },
  async set(k: string, v: unknown) { await this.ensure(); this.mem.set(k, { at: Date.now(), v }); },
  async flush() { if (this.loaded) await save("cache", [...this.mem.entries()].slice(-3000)); },
  async clear() { this.mem.clear(); this.loaded = true; await save("cache", []); },
};
