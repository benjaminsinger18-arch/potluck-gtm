import { describe, expect, it } from "vitest";
import { checkUrl, isPublicIp } from "../../packages/cli/src/guard";

describe("bridge SSRF guard", () => {
  it("blocks private, loopback, link-local and metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1"]) expect(isPublicIp(ip), ip).toBe(false);
    for (const ip of ["93.184.216.34", "8.8.8.8", "2606:4700::1111"]) expect(isPublicIp(ip), ip).toBe(true);
  });
  it("only allows plain http(s) without credentials or odd ports", () => {
    expect(() => checkUrl("file:///etc/passwd")).toThrow();
    expect(() => checkUrl("https://user:pw@example.com")).toThrow();
    expect(() => checkUrl("http://example.com:22/")).toThrow();
    expect(() => checkUrl("http://127.0.0.1/")).toThrow();
    expect(checkUrl("https://example.com/x").host).toBe("example.com");
  });
});
