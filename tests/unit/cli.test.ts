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

import { mkdtemp, readFile, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { macStore, findKey, checkKey, type KeyStore, type Run } from "../../packages/cli/src/keys";
import { resolvePublic } from "../../packages/cli/src/serve";
import { rewriteDrafts } from "../../packages/cli/src/ai";
import { main } from "../../packages/cli/src/cli";
import { sayName, draftFor, getPack, scoreAll, accountsFromCsv } from "@potluck/core";

const memStore = (): KeyStore => {
  const m = new Map<string, string>();
  return { name: "memory", get: async (p) => m.get(p) ?? null, set: async (p, k) => void m.set(p, k), remove: async (p) => m.delete(p) };
};

describe("key storage", () => {
  it("macOS: the key goes over stdin, never in the command arguments", async () => {
    const calls: { args: string[]; input?: string }[] = [];
    const fake: Run = async (_cmd, args, input) => { calls.push({ args, input }); return { code: 0, out: "k-123\n", err: "" }; };
    const s = macStore(fake);
    await s.set("openai", "sk-secret-abc");
    expect(calls[0]!.args.join(" ")).not.toContain("sk-secret-abc");
    expect(calls[0]!.input).toContain('-w "sk-secret-abc"');
    expect(await s.get("openai")).toBe("k-123");
  });
  it("refuses keys that could break out of the quoted command", () => {
    expect(() => checkKey('abc" ; delete-keychain')).toThrow();
    expect(() => checkKey("has space")).toThrow();
    expect(checkKey("  sk-ok_1.2  ")).toBe("sk-ok_1.2");
  });
  it("an env var wins over the keychain", async () => {
    const s = memStore(); await s.set("groq", "from-store");
    expect((await findKey("groq", s, {}))?.key).toBe("from-store");
    expect((await findKey("groq", s, { POTLUCK_GROQ_KEY: "from-env" }))?.from).toBe("POTLUCK_GROQ_KEY");
  });
});

describe("bridge DNS vetting", () => {
  const fakeDns = (addrs: string[]) => (async () => addrs.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }))) as never;
  it("refuses a host if any address is private", async () => {
    await expect(resolvePublic("evil.test", fakeDns(["93.184.216.34", "127.0.0.1"]))).rejects.toThrow(/Private/);
    await expect(resolvePublic("meta.test", fakeDns(["169.254.169.254"]))).rejects.toThrow(/Private/);
    await expect(resolvePublic("[::1]")).rejects.toThrow(/Private/);
  });
  it("returns the vetted public address to connect to", async () => {
    expect((await resolvePublic("ok.test", fakeDns(["93.184.216.34"]))).address).toBe("93.184.216.34");
    expect((await resolvePublic("8.8.8.8")).address).toBe("8.8.8.8");
  });
});

describe("draft --ai", () => {
  it("swaps the company and sender name out before the request and back in after", async () => {
    let seen = "";
    const srv = createServer((req, res) => {
      let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
        seen = b;
        const company = (b.match(/⟦COMPANY_\d+⟧/) ?? ["?"])[0];
        res.writeHead(200, { "content-type": "text/event-stream" });
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: `Subject: Hi ${company}\n\nShort note for ${company}.` } }] })}\n\ndata: [DONE]\n\n`);
      });
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const port = (srv.address() as AddressInfo).port;
    try {
      const { accounts } = accountsFromCsv("name,domain,employees\nCopperleaf Manufacturing,copperleaf.example,240\n");
      const scored = scoreAll(accounts, getPack("generic-b2b").scoring);
      const profile = { company: "Acme", product: "Flow", valueProp: "faster close", senderName: "Sam Rivera", postalAddress: "1 Main St", optOutLine: "", euWarning: false };
      const d = draftFor(scored[0]!, getPack("generic-b2b").templates, profile);
      const r = await rewriteDrafts([d], scored, profile, { kind: "custom", baseUrl: `http://127.0.0.1:${port}/v1`, model: "m", shield: true, store: memStore() }, () => {});
      expect(seen).not.toContain("Copperleaf");
      expect(seen).not.toContain("Sam Rivera");
      expect(r.drafts[0]!.subject).toBe("Hi Copperleaf Manufacturing");
      expect(r.drafts[0]!.flags).toContain("ai-rewritten");
    } finally { srv.close(); }
  });
});

describe("draft --ai: odd company names", () => {
  for (const name of ["株式会社テスト", "Harbor, Inc.", "🍀 Lucky Co", "شركة الاختبار"]) {
    it(`never sends ${name}`, async () => {
      let seen = "";
      const srv = createServer((req, res) => {
        let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
          seen = b;
          const company = (b.match(/⟦COMPANY_\d+⟧/) ?? ["?"])[0];
          res.writeHead(200, { "content-type": "text/event-stream" });
          res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: `Subject: Hi ${company}\n\nNote.` } }] })}\n\ndata: [DONE]\n\n`);
        });
      });
      await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
      const port = (srv.address() as AddressInfo).port;
      try {
        const { accounts } = accountsFromCsv(`name,domain,employees\n"${name}",odd.example,240\n`);
        const scored = scoreAll(accounts, getPack("generic-b2b").scoring);
        const profile = { company: "Acme", product: "Flow", valueProp: "faster close", senderName: "Sam Rivera", postalAddress: "1 Main St", optOutLine: "", euWarning: false };
        const d = draftFor(scored[0]!, getPack("generic-b2b").templates, profile);
        const r = await rewriteDrafts([d], scored, profile, { kind: "custom", baseUrl: `http://127.0.0.1:${port}/v1`, model: "m", shield: true, store: memStore() }, () => {});
        expect(JSON.parse(seen).messages.map((m: { content: string }) => m.content).join("\n")).not.toContain(name);
        expect(r.drafts[0]!.subject).toBe(`Hi ${sayName(name)}`);
      } finally { srv.close(); }
    });
  }
});

describe("weekly", () => {
  it("snapshots, compares with last week and drafts changed companies first", async () => {
    const dir = await mkdtemp(join(tmpdir(), "potluck-weekly-"));
    const w1 = join(dir, "w1.csv"), w2 = join(dir, "w2.csv"), out = join(dir, "weekly");
    await writeFile(w1, "name,domain,employees,jobs\nBig Co,big.example,400,\nSmall Co,small.example,12,\n");
    await writeFile(w2, "name,domain,employees,jobs\nBig Co,big.example,400,\nSmall Co,small.example,300,Head of Sales\n");
    const log: string[] = [];
    await main(["weekly", w1, "--dir", out], { today: "2026-12-07", store: memStore(), log: (l) => log.push(l) });
    expect(log.join("\n")).toContain("First run");
    await main(["weekly", w2, "--dir", out], { today: "2026-12-14", store: memStore(), log: (l) => log.push(l) });
    expect(await readdir(out)).toEqual(["2026-12-07", "2026-12-14"]);
    const summary = await readFile(join(out, "2026-12-14", "summary.md"), "utf8");
    expect(summary).toContain("## Act now");
    expect(summary).toContain("**Small Co**");
    const drafts = await readFile(join(out, "2026-12-14", "drafts.csv"), "utf8");
    expect(drafts.split("\n")[1]).toMatch(/^Small Co,/);
    expect(await readFile(join(out, "2026-12-14", "snapshot.csv"), "utf8")).toContain("Head of Sales");
  });
});
