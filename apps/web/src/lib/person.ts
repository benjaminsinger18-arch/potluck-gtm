import type { Account } from "@potluck/core";

export type Box = "contact" | "contact_title" | "phone" | "email" | "contact_linkedin";
const text = (v: unknown) => String(v ?? "").trim();

/** What you type is about the person in this row, so the number and address are marked as theirs. */
export function withPerson(a: Account, k: Box, v: string): Account {
  const f = { ...a.fields }, val = v.trim();
  if (val) f[k] = val; else delete f[k];
  delete f[`_src_${k}`];
  const who = text(f.contact);
  // A new name is a new person: the old one's profile and title came with the old name.
  if (k === "contact") { if (a.fields.contact) { delete f.contact_linkedin; delete f.contact_title; } delete f.contact_source; }
  if (k === "phone" || k === "email") { if (val && who) f[`${k}_for`] = who; else delete f[`${k}_for`]; }
  return { ...a, fields: f };
}
