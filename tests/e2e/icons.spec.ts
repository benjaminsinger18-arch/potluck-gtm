import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

const RED = "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>').toString("base64");

async function start(page: Page) {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
}

test("company icons: off until pressed, one request a site, kept after a reload", async ({ page }) => {
  const asked: string[] = [];
  await page.route("**/api/icon", (r) => {
    const { domain } = r.request().postDataJSON() as { domain: string };
    asked.push(domain);
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ icon: domain === "none.example" ? null : domain === "bad.example" ? "data:image/png;base64,AAAA" : RED }) });
  });
  await start(page);
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain\nRed One,one.example\nNo Icon,none.example\nBad Icon,bad.example\nNo Site,");
  await page.getByRole("button", { name: "Add 4" }).click();
  const row = (n: string) => page.getByRole("row", { name: new RegExp(`^${n}`) });
  await expect(row("Red One")).toBeVisible();
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Icons", exact: true }).click();
  await expect(row("Red One").locator("img:visible")).toHaveAttribute("src", /^data:image\/png/);
  await expect.poll(() => [...asked].sort()).toEqual(["bad.example", "none.example", "one.example"]);
  await expect(row("No Icon").locator("img")).toHaveCount(0);
  await expect(row("Bad Icon").locator("img")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Icons", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "qa-out/icons.png" });
  await page.waitForTimeout(2200); // saved
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(row("Red One").locator("img:visible")).toBeVisible();
  expect(asked).toHaveLength(3);
});

test("a password in the Groq box is never sent, and Ranking falls back to the chat apps", async ({ page }) => {
  const out: string[] = [];
  await page.route("https://api.groq.com/**", (r) => { out.push(r.request().url()); return r.fulfill({ status: 401, body: "{}" }); });
  await start(page);
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: "Add companies", exact: true }).click();
  await page.getByLabel("CSV text").fill("company,domain\nOne,one.example");
  await page.getByRole("button", { name: "Add 1" }).click();
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "AI", exact: true }).click();
  await page.getByRole("radio", { name: /^Groq/ }).click();
  await page.getByLabel("API key").fill("my-vault-password-1");
  await expect(page.getByText("Starts with gsk_")).toBeVisible();
  await page.waitForTimeout(1200);
  await page.goto("/#/scoring");
  await expect(page.getByRole("group", { name: "Chat apps" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Make rules" })).toHaveCount(0);
  expect(out).toEqual([]);
});

test("Find info: only the companies on screen, one PeeringDB load, and it says what it found", async ({ page }) => {
  const sites = new Set<string>(), pdb: string[] = [];

  await page.route("**/api/site", (r) => {
    const { domain, path } = r.request().postDataJSON() as { domain: string; path: string };
    sites.add(domain);
    return r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: path ? null : `<meta name="description" content="Fiber internet for rural Ohio."><a href="tel:4015550123">Call</a><a href="https://www.linkedin.com/company/${domain.split(".")[0]}">in</a>` }) });
  });
  await page.route("https://www.peeringdb.com/**", (r) => {
    pdb.push(r.request().url());
    const h = { "access-control-allow-origin": "*" };

    const data = r.request().url().includes("/net?") ? [{ id: 1, website: "https://p1.example", info_type: "NSP", info_traffic: "", ix_count: 3, fac_count: 2 }] : [{ net_id: 1, speed: 400000, created: "2026-11-05T00:00:00Z", name: "DE-CIX Dallas" }];
    return r.fulfill({ headers: h, contentType: "application/json", body: JSON.stringify({ data }) });
  });
  await start(page);
  const add = async (where: string, csv: string, n: number) => {
    await page.goto(`/#/${where}`);
    await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
    await page.getByLabel("CSV text").fill(csv);
    await page.getByRole("button", { name: `Add ${n}`, exact: true }).click();
  };
  await add("accounts", "company,domain\nMine Co,mine.example", 1);
  await add("prospects", "company,domain\nP One,p1.example\nP Two,p2.example", 2);
  await page.getByRole("main").getByRole("button", { name: "Find info" }).click();
  const dlg = page.getByRole("dialog", { name: "Find info" });
  await expect(dlg.getByText("2 companies")).toBeVisible();
  await dlg.getByRole("button", { name: "More places to look" }).click();
  for (const s of await dlg.getByRole("switch").all()) {
    const want = /Their website|PeeringDB/.test((await s.getAttribute("aria-label"))!);
    if ((await s.getAttribute("aria-checked") === "true") !== want) await s.click();
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: "qa-out/find-info.png" });
  await dlg.getByRole("button", { name: "Find info" }).click();
  await expect(page.getByText("New info for 2 of 2", { exact: true })).toBeVisible();
  expect([...sites].sort()).toEqual(["p1.example", "p2.example"]);
  expect(pdb).toHaveLength(3);
  await page.getByRole("row", { name: /P One/ }).click({ position: { x: 20, y: 20 } });
  const panel = page.getByRole("dialog", { name: /P One/ });
  await expect(panel).toContainText("Fiber internet for rural Ohio.");
  await expect(panel).toContainText("(401) 555-0123");
  await expect(panel).toContainText("400G at DE-CIX Dallas, Nov 2026");
  await expect(panel.getByRole("link", { name: "linkedin.com/company/p1" })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "qa-out/find-info-panel.png" });
});

test("a busy server is not an answer: nobody gets \"No contact found\", and it takes a break", async ({ page }) => {
  let busy = true, asked = 0;
  await page.route(/^https:\/\//, (r) => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: "{}" }));
  await page.route("**/api/open", (r) => r.fulfill({ contentType: "application/json", body: "{}" }));
  await page.route("**/api/site", (r) => { asked++; return busy ? r.fulfill({ status: 429, contentType: "application/json", body: "{}" }) : r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: r.request().postDataJSON().path ? null : `<a href="tel:4015550123">Call</a>` }) }); });
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain\nP One,p1.example\nP Two,p2.example");
  await page.getByRole("button", { name: "Add 2", exact: true }).click();
  await page.getByRole("button", { name: /^Find contacts/ }).first().click();
  await expect(page.getByText(/^Taking a break/)).toBeVisible();
  await expect(page.getByText("No contact found")).toHaveCount(0);
  const n = asked; await page.waitForTimeout(1500); expect(asked).toBe(n); // it really rests
  busy = false;
  await page.getByRole("button", { name: /^Find contacts/ }).first().click();
  await expect(page.getByRole("row", { name: /P One/ })).toContainText("(401) 555-0123", { timeout: 20_000 });
});
