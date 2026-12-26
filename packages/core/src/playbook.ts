import type { LogEntry, ScoredAccount } from "./types";

/** Obsidian-ready Markdown export of the workspace state. */
const ICP_NAME: Record<string, string> = { pain: "Problem it solves", buyer: "Buyer", user: "User", size: "Size", regions: "Where", triggers: "Signs they are ready", disqualifiers: "Bad fit", summary: "Summary" };

export function playbookMarkdown(o: { title: string; icp: Record<string, string>; scored: ScoredAccount[]; log: LogEntry[] }): string {
  const tiers = o.scored.reduce<Record<string, number>>((m, s) => ((m[s.tier] = (m[s.tier] ?? 0) + 1), m), {});
  const lines = [
    `# ${o.title}`,
    "",
    `Exported: ${new Date().toISOString().slice(0, 10)}`,
    "",
    "## Who to sell to",
    ...Object.entries(o.icp).filter(([, v]) => v).map(([k, v]) => `- **${ICP_NAME[k] ?? k}:** ${v}`),
    "",
    "## Accounts",
    ...Object.entries(tiers).map(([t, n]) => `- Tier ${t}: ${n}`),
    "",
    "## Top 10",
    ...o.scored.filter((s) => s.tier === "A" || s.tier === "B").slice(0, 10).map((s) => `- ${s.account.name} (${s.tier}, ${s.fit}): ${s.why.slice(0, 3).join("; ")}`),
    "",
    "## Notes and changes",
    ...o.log.filter((l) => l.kind !== "open").map((l) => `- ${l.at}: ${l.text}`),
    "",
    "## Open",
    ...o.log.filter((l) => l.kind === "open").map((l) => `- [ ] ${l.text}`),
    "",
  ];
  return lines.join("\n");
}
