import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir, unlink, writeFile, readFile } from "node:fs/promises";

/**
 * AI keys live in the operating system's own secret store, never in a plain file:
 * macOS Keychain, the Linux Secret Service (GNOME Keyring / KWallet via secret-tool),
 * or on Windows a file encrypted with DPAPI for the current user.
 * Keys are passed to these tools on stdin, never as command arguments (which other users can see).
 */

export const SERVICE = "potluck-gtm";

export interface Run { (cmd: string, args: string[], input?: string): Promise<{ code: number; out: string; err: string }> }

export const run: Run = (cmd, args, input) => new Promise((ok, fail) => {
  const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  let out = "", err = "";
  p.stdout.on("data", (c) => (out += c));
  p.stderr.on("data", (c) => (err += c));
  p.on("error", fail);
  p.on("close", (code) => ok({ code: code ?? 1, out, err }));
  p.stdin.end(input ?? "");
});

export interface KeyStore {
  name: string;
  get(provider: string): Promise<string | null>;
  set(provider: string, key: string): Promise<void>;
  remove(provider: string): Promise<boolean>;
}

/** Keys are printable ASCII without quotes, backslashes or spaces: true of every provider's keys, and safe to pipe. */
export function checkKey(key: string): string {
  const k = key.trim();
  if (!k) throw new Error("Empty key");
  if (k.length > 512 || !/^[\x21-\x7e]+$/.test(k) || /["'\\]/.test(k)) throw new Error("That doesn't look like an API key");
  return k;
}

export function checkProvider(p: string): string {
  if (!/^[a-z][a-z0-9-]{1,30}$/.test(p)) throw new Error(`Bad provider name "${p}"`);
  return p;
}

export function macStore(r: Run = run): KeyStore {
  return {
    name: "macOS Keychain",
    async get(p) {
      const x = await r("security", ["find-generic-password", "-s", SERVICE, "-a", checkProvider(p), "-w"]);
      return x.code === 0 ? x.out.trim() || null : null;
    },
    async set(p, key) {
      // `security -i` reads commands from stdin, so the key never shows up in the process list.
      const x = await r("security", ["-i"], `add-generic-password -U -s ${SERVICE} -a ${checkProvider(p)} -l "Potluck GTM (${p})" -w "${checkKey(key)}"\n`);
      if (x.code !== 0 || /error/i.test(x.err)) throw new Error(`Keychain refused the key: ${x.err.trim() || x.code}`);
    },
    async remove(p) {
      return (await r("security", ["delete-generic-password", "-s", SERVICE, "-a", checkProvider(p)])).code === 0;
    },
  };
}

export function linuxStore(r: Run = run): KeyStore {
  const attrs = (p: string) => ["service", SERVICE, "account", checkProvider(p)];
  return {
    name: "Secret Service (secret-tool)",
    async get(p) {
      const x = await r("secret-tool", ["lookup", ...attrs(p)]).catch(() => ({ code: 1, out: "", err: "" }));
      return x.code === 0 ? x.out.trim() || null : null;
    },
    async set(p, key) {
      const x = await r("secret-tool", ["store", `--label=Potluck GTM (${p})`, ...attrs(p)], checkKey(key)).catch((e: Error) => {
        throw new Error(`secret-tool is not available (${e.message}). Install libsecret-tools, or set POTLUCK_${p.toUpperCase().replace(/-/g, "_")}_KEY.`);
      });
      if (x.code !== 0) throw new Error(`secret-tool refused the key: ${x.err.trim() || x.code}`);
    },
    async remove(p) {
      return (await r("secret-tool", ["clear", ...attrs(p)]).catch(() => ({ code: 1 }))).code === 0;
    },
  };
}

export function windowsStore(r: Run = run, dir = join(process.env.APPDATA ?? homedir(), SERVICE, "keys")): KeyStore {
  const file = (p: string) => join(dir, `${checkProvider(p)}.dpapi`);
  const ps = (script: string, input?: string) => r("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], input);
  return {
    name: "Windows DPAPI (current user)",
    async get(p) {
      let blob: string;
      try { blob = (await readFile(file(p), "utf8")).trim(); } catch { return null; }
      const x = await ps("$b=[Console]::In.ReadToEnd().Trim();$s=ConvertTo-SecureString $b;[Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))", blob);
      return x.code === 0 ? x.out.trim() || null : null;
    },
    async set(p, key) {
      const x = await ps("$k=[Console]::In.ReadToEnd().Trim();ConvertTo-SecureString $k -AsPlainText -Force | ConvertFrom-SecureString", checkKey(key));
      if (x.code !== 0 || !x.out.trim()) throw new Error(`Windows refused the key: ${x.err.trim() || x.code}`);
      await mkdir(dir, { recursive: true });
      await writeFile(file(p), x.out.trim(), { mode: 0o600 });
    },
    async remove(p) {
      try { await unlink(file(p)); return true; } catch { return false; }
    },
  };
}

export function osStore(platform = process.platform): KeyStore {
  return platform === "darwin" ? macStore() : platform === "win32" ? windowsStore() : linuxStore();
}

export const envName = (p: string) => `POTLUCK_${p.toUpperCase().replace(/-/g, "_")}_KEY`;

/** Environment variable first (for CI and scripts), then the OS store. */
export async function findKey(p: string, store: KeyStore = osStore(), env = process.env): Promise<{ key: string; from: string } | null> {
  const e = env[envName(p)];
  if (e) return { key: e.trim(), from: envName(p) };
  const k = await store.get(p);
  return k ? { key: k, from: store.name } : null;
}

/** Read a line without echoing it (TTY), or the whole of stdin when piped. */
export function readSecret(prompt: string, stdin = process.stdin, stderr = process.stderr): Promise<string> {
  return new Promise((ok, fail) => {
    if (!stdin.isTTY) {
      let buf = "";
      stdin.setEncoding("utf8");
      stdin.on("data", (c) => (buf += c));
      stdin.on("end", () => ok(buf.trim()));
      stdin.on("error", fail);
      return;
    }
    stderr.write(prompt);
    let buf = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const done = (v: string | null) => {
      stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); stderr.write("\n");
      if (v === null) fail(new Error("Cancelled")); else ok(v.trim());
    };
    const onData = (s: string) => {
      for (const ch of s) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") return done(buf);
        if (ch === "\u0003") return done(null);
        if (ch === "\u007f" || ch === "\b") buf = buf.slice(0, -1);
        else if (ch >= " ") buf += ch;
      }
    };
    stdin.on("data", onData);
  });
}
