import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { lookup } from "node:dns";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import type { LookupFunction } from "node:net";
import { checkUrl, isPublicIp } from "./guard";

export interface ServeOptions {
  port: number;
  webDir: string;
  /** Extra hosts the web app may call (added to the page's CSP connect-src). */
  allow: string[];
  /** Extra web origins allowed to use the bridge (the hosted site is always allowed). */
  origins: string[];
  userAgent: string;
  log: (line: string) => void;
}

export const HOSTED_ORIGIN = "https://potluck-gtm.vercel.app";
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json",
};

const SECURITY_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cross-origin-opener-policy": "same-origin",
};

/** DNS lookup that refuses non-public addresses, so the vetted IP is the one we connect to (no rebinding gap). */
const safeLookup: LookupFunction = (hostname, options, cb) => {
  lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return (cb as (e: Error | null, a: string, f: number) => void)(err, "", 4);
    const list = (addresses as { address: string; family: number }[]).filter((a) => isPublicIp(a.address));
    if (!list.length) return (cb as (e: Error | null, a: string, f: number) => void)(new Error("Private address blocked"), "", 4);
    if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: typeof list) => void)(null, list);
    (cb as (e: null, a: string, f: number) => void)(null, list[0]!.address, list[0]!.family);
  });
};

interface Fetched { status: number; type: string; body: Buffer }

function fetchPublic(raw: string, ua: string, accept: string, hops = 0): Promise<Fetched> {
  const url = checkUrl(raw);
  const req = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((ok, fail) => {
    const r = req(url, { method: "GET", lookup: safeLookup, timeout: TIMEOUT_MS, headers: { "user-agent": ua, accept: accept || "*/*", "accept-encoding": "identity" } }, (res) => {
      const status = res.statusCode ?? 502;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        if (hops >= MAX_REDIRECTS) return fail(new Error("Too many redirects"));
        return fetchPublic(new URL(res.headers.location, url).href, ua, accept, hops + 1).then(ok, fail);
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) { r.destroy(new Error("Response over 5 MB")); return; }
        chunks.push(c);
      });
      res.on("end", () => ok({ status, type: String(res.headers["content-type"] ?? "application/octet-stream"), body: Buffer.concat(chunks) }));
      res.on("error", fail);
    });
    r.on("timeout", () => r.destroy(new Error("Timed out")));
    r.on("error", fail);
    r.end();
  });
}

function sameToken(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function serve(o: ServeOptions) {
  const token = randomBytes(24).toString("base64url");
  const self = [`http://127.0.0.1:${o.port}`, `http://localhost:${o.port}`];
  const origins = new Set([...self, HOSTED_ORIGIN, ...o.origins]);
  const hosts = new Set([`127.0.0.1:${o.port}`, `localhost:${o.port}`]);
  const root = resolve(o.webDir);

  const cors = (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    if (origin && origins.has(origin)) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
      res.setHeader("access-control-allow-headers", "x-potluck-token, accept");
      res.setHeader("access-control-allow-methods", "GET");
      res.setHeader("access-control-allow-private-network", "true");
    }
  };

  const send = (res: ServerResponse, status: number, body: string | Buffer, type = "text/plain; charset=utf-8") => {
    res.writeHead(status, { ...SECURITY_HEADERS, "content-type": type, "cache-control": "no-store" });
    res.end(body);
  };

  const server = createServer(async (req, res) => {
    // DNS-rebinding guard: only answer to our own host names.
    if (!hosts.has(String(req.headers.host))) return send(res, 421, "Wrong host");
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    cors(req, res);
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "GET only");

    if (url.pathname === "/health" || url.pathname === "/proxy") {
      const origin = req.headers.origin;
      if (origin && !origins.has(origin)) return send(res, 403, "Origin not allowed");
      if (!sameToken(String(req.headers["x-potluck-token"] ?? ""), token)) return send(res, 401, "Bad token");
      if (url.pathname === "/health") return send(res, 200, JSON.stringify({ ok: true, v: 1 }), "application/json");
      const target = url.searchParams.get("url") ?? "";
      try {
        const r = await fetchPublic(target, o.userAgent, String(req.headers.accept ?? "*/*"));
        o.log(`proxy ${r.status} ${new URL(target).host} ${r.body.length}B`);
        return send(res, r.status, r.body, r.type);
      } catch (e) {
        o.log(`proxy blocked ${target.slice(0, 80)}: ${(e as Error).message}`);
        return send(res, 502, (e as Error).message);
      }
    }

    // Static web app.
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
    if (!path || path.endsWith(sep)) path += "index.html";
    let file = join(root, path);
    if (!file.startsWith(root + sep) && file !== root) return send(res, 403, "Forbidden");
    try { if (!(await stat(file)).isFile()) throw new Error(); } catch { file = join(root, "index.html"); }
    let body: Buffer | string = await readFile(file);
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    if (file.endsWith("index.html") && o.allow.length) {
      const extra = o.allow.map((h) => (h.includes("://") ? h : `https://${h}`)).join(" ");
      body = body.toString("utf8").replace(/connect-src ([^;"]*)/, (_m, list: string) => `connect-src ${list} ${extra}`);
    }
    res.writeHead(200, { ...SECURITY_HEADERS, "content-type": type, "cache-control": file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "no-cache" });
    res.end(req.method === "HEAD" ? undefined : body);
  });

  return new Promise<{ url: string; token: string; close: () => void }>((ok, fail) => {
    server.on("error", fail);
    server.listen(o.port, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${o.port}/#/?bridge=${token}`, token, close: () => server.close() }));
  });
}
