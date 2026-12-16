import { describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { b64, deriveKey, exportVault, importVault, iterationsOk, open, passwordForms, passwordOk, randomBytes, seal, strength, type Vault } from "@potluck/core";

/** Build a backup the way older versions did: key from the raw (unnormalized) password. */
async function legacyBackup(pass: string, data: unknown, iterations = 100_000): Promise<Vault> {
  const salt = randomBytes(16);
  const key = await deriveKey(pass, salt, iterations, false);
  return { potluck: "vault", v: 1, salt: b64(salt), iterations, data: await seal(key, data) };
}

describe("password rule", () => {
  it("counts code points, not UTF-16 units", () => {
    expect(passwordOk("🍉🍉🍉🍉")).toBe(false);
    expect(passwordOk("🍉🍉🍉🍉🍉🍉🍉🍉")).toBe(true);
    expect(passwordOk("abcdefg")).toBe(false);
    expect(passwordOk("abcdefgh")).toBe(true);
  });
  it("rejects whitespace-only passwords", () => {
    expect(passwordOk("        ")).toBe(false);
    expect(passwordOk("\t\n        ")).toBe(false);
    expect(passwordOk("  abc  de ")).toBe(true);
  });
  it("counts NFD accents as one character", () => {
    expect(passwordOk("éééééée".normalize("NFD"))).toBe(false); // 7 visible characters
  });
  it("strength uses real characters", () => {
    expect(strength("🍉🍉🍉🍉🍉")).toBe(0); // 5 characters, 10 UTF-16 units
  });
});

describe("iteration cap", () => {
  it("accepts 100k..5M integers only", () => {
    for (const n of [100_000, 600_000, 5_000_000]) expect(iterationsOk(n)).toBe(true);
    for (const n of [99_999, 5_000_001, 2_000_000_000, 1, 0, -1, 600_000.5, NaN, Infinity, "600000", null, undefined]) expect(iterationsOk(n)).toBe(false);
  });
  it("a backup with an absurd iteration count fails fast", async () => {
    const v = await exportVault("correct horse battery staple", { a: 1 });
    const t = Date.now();
    await expect(importVault("correct horse battery staple", { ...v, iterations: 2_000_000_000 })).rejects.toThrow();
    await expect(importVault("correct horse battery staple", { ...v, iterations: 1 })).rejects.toThrow();
    expect(Date.now() - t).toBeLessThan(1000);
  }, 20000);
  it("rejects null and non-vault input", async () => {
    await expect(importVault("x", null as unknown as Vault)).rejects.toThrow();
    await expect(importVault("x", { potluck: "nope" } as unknown as Vault)).rejects.toThrow();
  });
  it("keeps the default iteration count", async () => {
    expect((await exportVault("correct horse battery staple", 1)).iterations).toBe(600_000);
  }, 20000);
});

describe("NFC normalization", () => {
  const nfc = "Crème-brûlée-fake-2026".normalize("NFC");
  const nfd = nfc.normalize("NFD");
  it("forms: NFC first, then raw, then NFD, deduped", () => {
    expect(passwordForms(nfd)).toEqual([nfc, nfd]);
    expect(passwordForms(nfc)).toEqual([nfc, nfd]);
    expect(passwordForms("plain-ascii")).toEqual(["plain-ascii"]);
  });
  it("deriveKey gives the same key for NFC and NFD input", async () => {
    const salt = randomBytes(16);
    const sealed = await seal(await deriveKey(nfc, salt, 100_000), { ok: 1 });
    expect(await open(await deriveKey(nfd, salt, 100_000), sealed)).toEqual({ ok: 1 });
  }, 20000);
  it("a backup made in one form opens with the other", async () => {
    const v = await exportVault(nfc, { ok: 1 });
    expect(await importVault(nfd, v)).toEqual({ ok: 1 });
  }, 20000);
  it("legacy backups keyed on the raw NFD string still open with either form", async () => {
    const v = await legacyBackup(nfd, { old: true });
    expect(await importVault(nfd, v)).toEqual({ old: true });
    expect(await importVault(nfc, v)).toEqual({ old: true });
    await expect(importVault("Creme-brulee-fake-2026", v)).rejects.toThrow();
  }, 30000);
  it("new keys match a plain WebCrypto derivation of the NFC bytes", async () => {
    const salt = randomBytes(16);
    const base = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(nfc), "PBKDF2", false, ["deriveKey"]);
    const k = await webcrypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100_000 }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const sealed = await seal(k as CryptoKey, "x");
    expect(await open(await deriveKey(nfd, salt, 100_000), sealed)).toBe("x");
  }, 20000);
});
