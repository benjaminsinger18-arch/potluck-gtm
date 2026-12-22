import Dexie, { type Table } from "dexie";
import { b64, deriveKey, open, passwordForms, PBKDF2_ITERATIONS, randomBytes, seal, unb64, type Sealed } from "@potluck/core";
import { tabs } from "./tabs";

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

/** Thrown by createVault when another tab created a vault first. */
export class VaultExists extends Error { constructor() { super("Vault exists"); } }

/** Creates the key record. Never overwrites an existing one: if a vault already exists, throws VaultExists. */
export async function createVault(passphrase: string) {
  const salt = randomBytes(16);
  const k = await deriveKey(passphrase, salt);
  const row: Row = { id: "meta", salt: b64(salt), iterations: PBKDF2_ITERATIONS, data: await seal(k, { check: "potluck" }) };
  await db.transaction("rw", db.rows, async () => {
    if (await db.rows.get("meta")) throw new VaultExists();
    await db.rows.clear(); // rows left without a key record can never be opened
    await db.rows.add(row);
  }).catch((e) => { throw e instanceof VaultExists || (e as Error)?.name === "ConstraintError" ? new VaultExists() : e; });
  key = k;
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
      key = k;
      return true;
    } catch { /* try the next form */ }
  }
  return false;
}

export function lock() { key = null; sourceCache.mem = new Map(); sourceCache.loaded = false; }

export async function save(id: string, value: unknown) {
  if (!key) throw new Error("Locked");
  const data = await seal(key, value);
  // Skip if the vault was deleted (e.g. in another tab): never write rows without a key record.
  await db.transaction("rw", db.rows, async () => {
    if (!(await db.rows.get("meta"))) throw new Error("No vault");
    await db.rows.put({ id, data });
  });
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
  tabs.post({ t: "wiped" });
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
  async get(k: string) {
    await this.ensure();
    const e = this.mem.get(k);
    return e && Date.now() - e.at < 864e5 ? e.v : undefined; // also expires while the app stays open
  },
  async set(k: string, v: unknown) { await this.ensure(); this.mem.set(k, { at: Date.now(), v }); },
  async flush() { if (this.loaded) await save("cache", [...this.mem.entries()].slice(-3000)); },
  async clear() { this.mem.clear(); this.loaded = true; await save("cache", []); },
};
