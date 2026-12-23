import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { read, reply, sameSite, tooMany, visitor } from "./_guard.js";

/**
 * Password reset by email. Nothing is stored here.
 * "on":   seals the email and the browser's reset code into a token only this server can read. The browser keeps the token.
 * "send": opens a token and emails the code to the address inside it.
 * The code is useless without the other half of the key, which never leaves the user's browser.
 */
const HOUR = 3600_000;
/** Seals the tokens. Without a RESET_KEY it comes from the mailbox password, so changing that password ends saved resets. */
const key = () => process.env.RESET_KEY ? createHash("sha256").update(process.env.RESET_KEY).digest() : Buffer.from(hkdfSync("sha256", pass(), "potluck", "reset token", 32));
/** Google shows app passwords in groups of four; the spaces aren't part of it. */
const pass = () => (process.env.SMTP_PASS ?? "").replace(/\s/g, "");
const ready = () => !!(process.env.SMTP_USER && pass());

export function sealToken(x: { e: string; c: string }): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  return Buffer.concat([iv, c.update(JSON.stringify(x), "utf8"), c.final(), c.getAuthTag()]).toString("base64url");
}

function openToken(t: string): { e: string; c: string } | null {
  try {
    const b = Buffer.from(t, "base64url"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(-16));
    return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString("utf8"));
  } catch { return null; }
}

const EMAIL = /^[^\s@<>(),;:"\\[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

export async function POST(req: Request): Promise<Response> {
  if (!sameSite(req)) return reply({ error: "Not allowed" }, 403);
  if (!ready()) return reply({ error: "Reset emails are off" }, 503);
  const b = await read(req), ip = visitor(req);
  if (b?.op === "on") {
    const e = String(b.email ?? "").trim(), c = String(b.code ?? "");
    if (e.length > 254 || !EMAIL.test(e) || !/^[A-Z2-7]{16}$/.test(c)) return reply({ error: "Check the email" }, 400);
    if (tooMany(`on ${ip}`, 20, HOUR)) return reply({ error: "Too many tries. Wait an hour." }, 429);
    return reply({ token: sealToken({ e, c }) });
  }
  if (b?.op === "send") {
    const t = typeof b.token === "string" ? openToken(b.token) : null;
    if (!t) return reply({ error: "This reset no longer works" }, 400);
    if (tooMany(`ip ${ip}`, 10, HOUR) || tooMany(`to ${t.e.toLowerCase()}`, 3, HOUR)) return reply({ error: "Too many emails. Wait an hour." }, 429);
    try {
      const port = Number(process.env.SMTP_PORT ?? 465);
      await nodemailer.createTransport({
        host: process.env.SMTP_HOST ?? "smtp.gmail.com", port, secure: port === 465, requireTLS: port !== 465 && process.env.SMTP_PLAIN !== "1",
        auth: { user: process.env.SMTP_USER!, pass: pass() }, connectionTimeout: 10_000, socketTimeout: 15_000,
      }).sendMail({
        from: { name: "Potluck", address: process.env.SMTP_USER! }, to: t.e, subject: "Your Potluck reset code",
        text: `Your code: ${t.c.match(/.{4}/g)!.join("-")}\n\nEnter it on Potluck's lock screen, in the browser where you use Potluck. It works only there.\n\nDidn't ask for this? Ignore it. Nothing has changed.`,
      });
    } catch (e) { console.error("reset email failed:", (e as { code?: string }).code ?? "unknown"); return reply({ error: "Couldn't send the email. Try again later." }, 502); }
    return reply({ ok: true });
  }
  return reply({ error: "Bad request" }, 400);
}
