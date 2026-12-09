import { isIP } from "node:net";

/**
 * SSRF guard for the bridge proxy. The proxy only fetches public internet addresses:
 * no loopback, private, link-local, carrier-grade NAT, multicast or reserved ranges.
 */
export function isPublicIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return isPublicV4(ip);
  if (v === 6) {
    const s = ip.toLowerCase();
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPublicV4(mapped[1]!);
    if (s === "::" || s === "::1") return false;
    const first = parseInt(s.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return false; // ff00::/8 multicast
    if (s.startsWith("64:ff9b:") || s.startsWith("2001:db8:") || s.startsWith("100::")) return false;
    return true;
  }
  return false;
}

function isPublicV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number) as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false; // 192.0.0.0/24, 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51) return false;
  if (a === 203 && b === 0) return false;
  if (a >= 224) return false; // multicast + reserved
  return true;
}

/** Only plain http(s) URLs on default or common ports, no credentials in the URL. */
export function checkUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("Not a valid URL"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only http and https URLs");
  if (u.username || u.password) throw new Error("No credentials in URLs");
  if (u.port && !["80", "443", "8080", "8443"].includes(u.port)) throw new Error("Port not allowed");
  if (isIP(u.hostname.replace(/^\[|\]$/g, "")) && !isPublicIp(u.hostname.replace(/^\[|\]$/g, ""))) throw new Error("Private address blocked");
  return u;
}
