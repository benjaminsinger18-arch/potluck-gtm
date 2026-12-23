import { expect, type Page } from "@playwright/test";

const H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
export type Firms = Record<string, { name: string; people?: string; need: string; city?: string }>;
const SOME: Firms = {
  "acmeav.example": { name: "Acme AV", people: "Dana Reyes, Director of Engineering", need: "high", city: "Reno" },
  "boltsound.example": { name: "Bolt Sound", need: "medium" },
  "partyrent.example": { name: "Party Rent", need: "low" },
  "mine.example": { name: "Mine Already", need: "high" },
};
/** Stands in for Groq, the server that reads websites, the school purchase records and PeeringDB. */
export async function world(page: Page, FIRMS: Firms = SOME) {
  const asked: string[] = [];
  await page.route("**/api/site", (r) => {
    const { domain, path } = r.request().postDataJSON() as { domain: string; path: string };
    asked.push(domain);
    const f = FIRMS[domain];
    const text = !f || path === "robots.txt" ? null : path === "team" ? `<p>${f.people ?? ""}</p>` : `<title>${f.name} | Home</title><meta name="description" content="${f.name} builds control rooms."><p>${f.name} ${f.city ?? ""}, NV 89501. ${"We design and install systems. ".repeat(12)}</p><a href="/team">Team</a>`;
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ text }) });
  });
  await page.route((u) => u.hostname !== "127.0.0.1", async (r) => {
    const u = new URL(r.request().url()), body = r.request().postData() ?? "";
    const json = (b: unknown, status = 200) => r.fulfill({ status, headers: H, contentType: "application/json", body: JSON.stringify(b) });
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: H });
    if (u.hostname === "api.groq.com") {
      if (u.pathname.endsWith("/models")) return json({ data: [{ id: "openai/gpt-oss-120b" }] });
      asked.push(body);
      const say = (t: unknown) => json({ choices: [{ message: { content: JSON.stringify(t) } }] });
      if (body.includes("browser_search")) return json({ choices: [{ message: { content: "done", executed_tools: [{ output: Object.entries(FIRMS).map(([d, f], i) => `\u3010${i}\u2020${f.name}\u2020${d}\u3011`).join("\n") }] } }] });
      if (body.includes("You sort search results")) return say({ companies: Object.values(FIRMS).map((f, i) => ({ n: i + 1, name: f.name })) });
      if (body.includes("You check companies")) {
        const list = [...body.matchAll(/(\d+)\. ([^|\\]+) \| should be/g)];
        return say({ companies: list.map(([, n, name]) => { const f = Object.values(FIRMS).find((x) => x.name === name)!; return { n: Number(n), name, fits: true, need: f.need, contact: f.people?.split(", ")[0] ?? "", title: f.people?.split(", ")[1] ?? "", city: f.city ?? "", state: "NV" }; }) });
      }
      if (body.includes("You know who buys what")) return say({ types: [{ label: "Theme parks", words: ["theme park"] }] });
      return say({ types: [{ n: 1, words: ["av integrator"] }], companies: [] });
    }
    if (u.hostname === "datahub.usac.org") return u.pathname.includes("hbj5") ? json([{ funding_request_number: "1", form_version: "Original", organization_name: "School A", state: "NV", one_time_quantity: "10" }])
      : u.pathname.includes("qdmp") ? json([{ funding_request_number: "1", spin_name: "Cable Mart Inc" }]) : json([{ service_provider_name: "Cable Mart Inc", general_contact_name: "SAM LEE", general_contact_email: "sam@cablemart.example", physical_city: "ELKO", physical_state: "NV" }]);
    if (u.hostname === "www.peeringdb.com") return json({}, 429);
    if (u.hostname === "api.gdeltproject.org") return json({ articles: [] });
    throw new Error(`Unexpected request: ${u}`);
  });
  return asked;
}
export async function groq(page: Page) {
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "AI", exact: true }).or(page.getByRole("tab", { name: "AI", exact: true })).first().click();
  await page.getByRole("radio", { name: /Groq/ }).click();
  await page.getByLabel("API key").fill("gsk_test_not_real");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
}

