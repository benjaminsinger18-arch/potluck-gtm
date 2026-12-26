import { getPack, readRules, ruleFields, rulesFromSize, scoreAll, withRules, type Plan, type PlanPart, type Rule } from "@potluck/core";
import { today } from "./utils";
import type { Workspace } from "./workspace";

export const fieldsFor = (ws: Workspace) => {
  const pack = getPack(ws.packId), mine = new Set(scoreAll(ws.accounts, pack.scoring, { customers: ws.customers }).filter((s) => s.tier === "CUSTOMER").map((s) => s.account.id));
  return ruleFields(ws.accounts, pack, mine);
};
export const rulesOf = (ws: Workspace, p: Plan): Rule[] => {
  const got = p.rules.length ? readRules(p.rules, fieldsFor(ws), ws.config.rules) : null;
  if (got) return got;
  // No AI: the sizes in the playbook take the place of the ones in the rules now. The other rules stay.
  const size = rulesFromSize(p.icp.size ?? "");
  if (!size.length) return [];
  const mine = size.map((r) => ({ ...r, id: `plan-${r.field}`, points: ws.config.rules.find((x) => x.field === r.field && x.points > 0)?.points ?? r.points }));
  return [...mine, ...ws.config.rules.filter((r) => !size.some((x) => x.field === r.field))];
};

/** A call script with the playbook's own answers in place of the standard four. */
const withAnswers = (script: string, o: Plan["objections"]) => {
  if (!o.length) return script;
  const lines = o.map((x) => `${x.they.replace(/[:.]$/, "")}: "${x.you.replace(/^["“]|["”]$/g, "")}"`).join("\n");
  return /^If they say$/m.test(script) ? script.replace(/^If they say\n[\s\S]*?(?=\n\n|$(?![\s\S]))/m, () => `If they say\n${lines}`) : `${script}\n\nIf they say\n${lines}`;
};

/** Puts the chosen parts of a playbook into the workspace. What a part doesn't mention stays as it was. */
export function applyPlan(ws: Workspace, p: Plan, on: ReadonlySet<PlanPart>): Workspace {
  const w = { ...ws };
  if (on.has("product")) w.profile = { ...w.profile, ...p.profile };
  if (on.has("buyer")) w.icp = { ...w.icp, ...p.icp };
  if (on.has("who")) {
    const have = new Set(w.who.map((x) => x.label.toLowerCase()));
    w.who = [...p.who.filter((x) => !have.has(x.toLowerCase())).map((label) => ({ label, words: [label], on: true })), ...w.who].slice(0, 12);
  }
  if (on.has("rank")) { const r = rulesOf(ws, p); if (r.length) w.config = withRules(w.config, r, w.accounts); }
  if (p.good.trim() && on.has("rank")) w.ask = { ...w.ask, rank: p.good.trim() };
  const { email, linkedin, call } = p.messages;
  if (on.has("email") && email) w.templates = [{ id: "mine", label: "Yours", when: { field: "name" }, subject: email.subject, body: email.body }, ...w.templates.filter((t) => t.id !== "mine")];
  if (on.has("linkedin") && linkedin) w.linkedin = w.linkedin.map((t, i) => (i ? t : { ...t, body: linkedin.body }));
  if (on.has("call")) w.call = w.call.map((t, i) => (i ? t : { ...t, body: withAnswers(call?.body ?? t.body, p.objections) }));
  if (on.has("follow")) w.sequence = p.followUps.map((body, i) => ({ id: `plan${i + 1}`, label: `Follow-up ${i + 1}`, subject: "Re: {{name}}", body }));
  if (on.has("avoid")) {
    const have = new Set(w.excludes.map((x) => (x.domain ?? x.name).toLowerCase()));
    w.excludes = [...w.excludes, ...p.avoid.filter((x) => !have.has((x.domain ?? x.name).toLowerCase()))];
  }
  if (p.tone && !w.brand.sound.trim() && (on.has("email") || on.has("linkedin") || on.has("call"))) w.brand = { ...w.brand, sound: p.tone };
  const at = today();
  w.log = [...w.log, { at, kind: "decision", text: "Playbook added" }, ...(on.has("todo") ? p.todo.filter((t) => !w.log.some((l) => l.kind === "open" && l.text === t)).map((text) => ({ at, kind: "open" as const, text })).reverse() : [])];
  return { ...w, onboarded: true };
}
