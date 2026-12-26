import { createServer, type Server } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as apollo } from "../../api/apollo";
import { POST as icon, iconLinks, imageType, isPublic } from "../../api/icon";
import { POST as site, slim } from "../../api/site";
import { peopleFrom } from "@potluck/sources";
import { POST as reset } from "../../api/reset";

const call = (f: (r: Request) => Promise<Response>, body: unknown, h: Record<string, string> = {}) =>
  f(new Request("https://p.example/api/x", { method: "POST", headers: { origin: "https://p.example", "x-forwarded-host": "p.example", "x-real-ip": "1.1.1.1", ...h }, body: JSON.stringify(body) }));

/** A mail server that keeps what it is sent. */
const mails: string[] = [];
let smtp: Server;
beforeAll(async () => {
  smtp = createServer((s) => {
    let data = false, buf = "";
    s.write("220 test\r\n");
    s.on("data", (d) => {
      buf += d.toString();
      if (data) { if (buf.includes("\r\n.\r\n")) { mails.push(buf); buf = ""; data = false; s.write("250 ok\r\n"); } return; }
      for (let i; (i = buf.indexOf("\r\n")) >= 0;) {
        const l = buf.slice(0, i).toUpperCase(); buf = buf.slice(i + 2);
        if (l.startsWith("EHLO")) s.write("250-test\r\n250 AUTH PLAIN\r\n");
        else if (l.startsWith("AUTH")) s.write("235 ok\r\n");
        else if (l === "DATA") { data = true; s.write("354 go\r\n"); }
        else if (l === "QUIT") s.end("221 bye\r\n");
        else s.write("250 ok\r\n");
      }
    });
    s.on("error", () => {});
  });
  await new Promise<void>((ok) => smtp.listen(0, "127.0.0.1", ok));
  Object.assign(process.env, { RESET_KEY: "k".repeat(64), SMTP_USER: "potluck@mail.example", SMTP_PASS: "x", SMTP_HOST: "127.0.0.1", SMTP_PORT: String((smtp.address() as { port: number }).port), SMTP_PLAIN: "1" });
});
afterAll(() => smtp.close());
afterEach(() => { vi.unstubAllGlobals(); });

const CODE = "ABCDEFGHIJKLMN23";

describe("reset emails", () => {
  it("seals the address, then emails the code to it and nobody else", async () => {
    const on = await call(reset, { op: "on", email: " pat@mail.example ", code: CODE }), { token } = await on.json() as { token: string };
    expect(on.status).toBe(200);
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toMatch(/pat@|ABCDEFG/);
    expect((await call(reset, { op: "send", token, email: "evil@x.example" })).status).toBe(200);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatch(/To: pat@mail\.example/);
    expect(mails[0]).toContain("ABCD-EFGH-IJKL-MN23");
    expect(mails[0]).not.toContain("evil");
    for (let i = 0; i < 2; i++) expect((await call(reset, { op: "send", token }, { "x-real-ip": `2.2.2.${i}` })).status).toBe(200);
    expect((await call(reset, { op: "send", token }, { "x-real-ip": "3.3.3.3" })).status).toBe(429); // 3 an hour per address
    expect(mails).toHaveLength(3);
  });

  it("refuses other sites, forged tokens, odd input, and header tricks", async () => {
    expect((await call(reset, { op: "on", email: "a@b.example", code: CODE }, { origin: "https://evil.example" })).status).toBe(403);
    for (const b of [{ op: "send", token: "AAAA" }, { op: "send", token: "A".repeat(200) }, { op: "send" }, { op: "on", email: "a@b", code: CODE }, { op: "on", email: "a@b.example\r\nBcc: c@d.example", code: CODE }, { op: "on", email: "a@b.example,c@d.example", code: CODE }, { op: "on", email: "a@b.example", code: "buy now https://x" }, {}, [], null])
      expect((await call(reset, b)).status, JSON.stringify(b)).toBe(400);
    expect(mails).toHaveLength(3);
  });
});

describe("Apollo relay", () => {
  it("passes the user's key on, trims the answer, hides the rest", async () => {
    const f = vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify({ organizations: [{ name: "A", primary_domain: "a.example", estimated_num_employees: 5, phone: "555", account: { owner_id: 1 } }, null] })));
    vi.stubGlobal("fetch", f);
    const r = await call(apollo, { details: [{ name: "A", secret: "no" }, { domain: "b.example" }] }, { "x-apollo-key": "key_1234567890" });
    expect(f.mock.calls[0]![0]).toBe("https://api.apollo.io/api/v1/organizations/bulk_enrich");
    expect(JSON.parse(String(f.mock.calls[0]![1].body))).toEqual({ details: [{ name: "A" }, { domain: "b.example" }] });
    expect(new Headers(f.mock.calls[0]![1].headers).get("x-api-key")).toBe("key_1234567890");
    const t = await r.text();
    expect(JSON.parse(t).organizations).toHaveLength(2);
    expect(t).not.toMatch(/555|owner_id/);
  });

  it("never calls Apollo for bad input, and passes its errors back", async () => {
    const f = vi.fn(async () => new Response('{"error_details":{"message":"This API key is not valid."}}', { status: 401 }));
    vi.stubGlobal("fetch", f);
    const k = { "x-apollo-key": "key_1234567890" };
    for (const [b, h] of [[{ details: [] }, k], [{ details: [{}] }, k], [{ details: Array(11).fill({ name: "a" }) }, k], [{ details: [{ name: "a" }] }, {}]] as const) expect((await call(apollo, b, h)).status).toBe(400);
    expect((await call(apollo, { details: [{ name: "a" }] }, { ...k, origin: "https://evil.example" })).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
    const r = await call(apollo, { details: [{ name: "a" }] }, k);
    expect([r.status, await r.json()]).toEqual([401, { error: "This API key is not valid." }]);
  });
});

describe("website reader", () => {
  it("reads only a few kinds of public page, for the site itself", async () => {
    for (const b of [{ domain: "localhost" }, { domain: "127.0.0.1" }, { domain: "a.internal" }, { domain: "a.example", path: "admin/users" }, { domain: "a.example", path: "about/../admin" }, { domain: "a.example", path: "about?x=1" }, { domain: "a.example", path: "//evil.example/about:80" }]) expect((await call(site, b)).status, JSON.stringify(b)).toBe(400);
    expect((await call(site, { domain: "a.example" }, { origin: "https://evil.example" })).status).toBe(403);
  });
  it("drops scripts and styles, keeps links and page details", () => {
    expect(slim(`<div class=x><script>evil()</script><script type="application/ld+json">{"telephone":"1"}</script><style>a{}</style><a href="/about">Ab<b>out</b></a><!-- c --></div>`).trim()).toBe(`<p><script type="application/ld+json">{"telephone":"1"}</script> <a href="/about">Ab out </a> <p>`);
  });
  it("keeps enough shape to tell a name from the job title under it", () => {
    const page = `<nav><a>Meet Our Team</a></nav><section><div class="card"><h3 class="n">Dana <b>Fields</b></h3><span class="t">President &amp; CEO</span></div><div class="card"><h3>Lee Park</h3><p>Chief Lending Officer</p></div></section>`;
    expect(peopleFrom(slim(page))).toEqual(peopleFrom(page));
    expect(peopleFrom(slim(page))).toEqual([{ name: "Dana Fields", title: "President & CEO" }, { name: "Lee Park", title: "Chief Lending Officer" }]);
  });
});

describe("company icons", () => {
  it("only talks to the open internet", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.16.0.1", "192.168.1.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "fd00::1", "fe80::1", "64:ff9b::7f00:1", "2002:7f00:1::", "nope"]) expect(isPublic(ip), ip).toBe(false);
    for (const ip of ["1.1.1.1", "93.184.215.14", "2606:4700::1111"]) expect(isPublic(ip), ip).toBe(true);
    for (const domain of ["localhost", "127.0.0.1", "[::1]", "a.internal", "x.example:8080", "a.example/path", "user@a.example", "", "printer.local"]) expect((await call(icon, { domain })).status, domain).toBe(400);
    expect((await call(icon, { domain: "a.example" }, { origin: "https://evil.example" })).status).toBe(403);
  });
  it("picks the sharpest icon link and ignores the rest", () => {
    const html = `<link rel="stylesheet" href="/a.css"><link rel="icon" sizes="16x16" href="/16.png"><link rel='apple-touch-icon' href='/apple.png?a=1&amp;b=2'><LINK REL="shortcut icon" HREF=fav.ico><link rel="mask-icon" href="/m.svg"><link rel="icon" href="data:,">`;
    expect(iconLinks(html, new URL("https://a.example/x/")).map(String)).toEqual(["https://a.example/apple.png?a=1&b=2", "https://a.example/x/fav.ico", "https://a.example/16.png"]);
  });
  it("goes by the bytes, not the label", () => {
    expect(imageType(Buffer.from("89504e470d0a1a0a", "hex"))).toBe("image/png");
    expect(imageType(Buffer.from('<?xml version="1.0"?><svg xmlns="x"></svg>'))).toBe("image/svg+xml");
    expect(imageType(Buffer.from("<!doctype html><svg></svg>"))).toBeNull();
    expect(imageType(Buffer.from("not found"))).toBeNull();
  });
});

describe("reset with only the mailbox set", () => {
  it("works without a RESET_KEY, and ignores the spaces Google shows", async () => {
    const was = { ...process.env };
    try {
      delete process.env.RESET_KEY; process.env.SMTP_PASS = "abcd efgh ijkl mnop";
      const { token } = await (await call(reset, { op: "on", email: "solo@mail.example", code: CODE }, { "x-real-ip": "8.8.8.8" })).json() as { token: string };
      process.env.SMTP_PASS = "abcdefghijklmnop";
      expect((await call(reset, { op: "send", token }, { "x-real-ip": "8.8.8.8" })).status).toBe(200);
      process.env.SMTP_PASS = "another";
      expect((await call(reset, { op: "send", token }, { "x-real-ip": "8.8.8.8" })).status).toBe(400);
      delete process.env.SMTP_PASS;
      expect((await call(reset, { op: "send", token }, { "x-real-ip": "8.8.8.8" })).status).toBe(503);
    } finally { Object.assign(process.env, was); }
  });
});
