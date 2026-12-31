import { expect, test, type Page } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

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

/** The registers and the map know nothing, unless a test says otherwise. */
async function quiet(page: Page, map: unknown[] = [], trucks: unknown[] | Promise<unknown[]> = []) {
  let asked = 0;
  const open = (body: unknown) => ({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  await page.route("https://query.wikidata.org/**", (r) => r.fulfill(open({ results: { bindings: [] } })));
  await page.route("https://data.transportation.gov/**", async (r) => r.fulfill(open(await trucks)));
  await page.route("**/api/open", (r) => r.fulfill(open({})));
  await page.route("https://nominatim.openstreetmap.org/**", (r) => { asked++; return r.fulfill(open(map)); });
  return () => asked;
}

test("One tap finds the right person, their number and their address on the company's own site", async ({ page }) => {
  const html: Record<string, string> = {
    "": `<a href="/about/our-team">Our team</a><p>Lost card</p><a href="tel:8885550100">888-555-0100</a>`,
    "about/our-team": `<p>Pat Moss</p><p>President and CEO</p><p>(401) 555-0101</p><p>Lee Park</p><p>EVP</p><p>Chief Lending Officer</p><p>(401) 555-0102</p><a href="mailto:lee.park@acme.example">Email</a>`,
  };
  await page.route("**/api/site", (r) => { const { path } = r.request().postDataJSON() as { path: string }; return r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: html[path] ?? null }) }); });
  await quiet(page);
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain\nAcme Bank,acme.example");
  await page.getByRole("button", { name: "Add 1", exact: true }).click();
  await page.getByRole("row", { name: /Acme Bank/ }).click({ position: { x: 20, y: 20 } });
  const who = page.getByRole("dialog", { name: /Acme Bank/ }).getByRole("group", { name: "Who to reach" });
  await who.getByRole("button", { name: /^Find the/ }).click();
  await expect(who).toContainText("Pat Moss");
  await expect(who.getByText(/888\D+555/)).toHaveCount(0); // the lost-card line
  await expect(who.getByRole("link", { name: "(401) 555-0101" })).toHaveAttribute("href", "tel:4015550101");
  await expect(who.getByRole("link", { name: /on LinkedIn/ })).toHaveAttribute("href", /linkedin\.com%2Fin%20%22Pat%20Moss%22%20Acme%20Bank/);
});

test("The public map is asked last, and its number is marked as a backup", async ({ page }) => {
  await page.route("**/api/site", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: (r.request().postDataJSON() as { path: string }).path ? null : "<p>Welcome to Acme Bank</p>" }) }));
  const asked = await quiet(page, [{ name: "Acme Bank", display_name: "Acme Bank, Main St, Salina, Kansas", extratags: { phone: "+1-785-555-0100" } }]);
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,city,state\nAcme Bank,acme.example,Salina,KS");
  await page.getByRole("button", { name: "Add 1", exact: true }).click();
  await page.getByRole("row", { name: /Acme Bank/ }).click({ position: { x: 20, y: 20 } });
  const who = page.getByRole("dialog", { name: /Acme Bank/ }).getByRole("group", { name: "Who to reach" });
  expect(asked()).toBe(0);
  await who.getByRole("button", { name: /^Find the/ }).click();
  await expect(who.getByRole("link", { name: "(785) 555-0100" })).toBeVisible();
  await expect(who).toContainText("Map listing"); await expect(who).not.toContainText("Backup");
  expect(asked()).toBe(1);
});

test("One press fills the whole list, says whose each number is, and says so when there is nothing", async ({ page }) => {
  const sites: Record<string, string> = {
    "one.example": `<p>Lee Park</p><p>Chief Lending Officer</p><p>(401) 555-0102</p><a href="mailto:lee.park@one.example">Email</a>`,
    "two.example": `<p>Main</p><a href="tel:4015550100">401-555-0100</a><p>info@two.example</p>`, "three.example": "<p>Hello</p>",
  };
  await page.route("**/api/site", (r) => { const b = r.request().postDataJSON() as { domain: string; path: string }; return r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: b.path ? null : sites[b.domain] ?? null }) }); });
  await quiet(page);
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,city,state\nOne Works,one.example,Salina,KS\nTwo Works,two.example,Salina,KS\nThree Works,three.example,Salina,KS");
  await page.getByRole("button", { name: "Add 3", exact: true }).click();
  await page.getByRole("button", { name: "Find contacts", exact: true }).click();
  const row = (n: string) => page.getByRole("row", { name: new RegExp(n) });
  await expect(row("One Works").getByRole("link", { name: /555-0102/ })).toContainText("Direct");
  await expect(row("One Works")).toContainText("Lee Park");
  await expect(row("One Works").getByRole("link", { name: "LinkedIn for One Works" })).toHaveAttribute("href", /Lee(%20|\+)Park/);
  await expect(row("Two Works")).toContainText("Main line"); await expect(row("Two Works")).toContainText("Shared inbox");
  await expect(row("Three Works")).toContainText("No contact found");
  await expect(page.getByRole("button", { name: "Find contacts", exact: true })).toHaveCount(0);
});

test("A slow register holds nothing up, and its person is added when it answers", async ({ page }) => {
  let answer: (rows: unknown[]) => void = () => {};
  await page.route("**/api/site", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: (r.request().postDataJSON() as { path: string }).path ? null : `<p>Main</p><a href="tel:4015550100">401-555-0100</a>` }) }));
  await quiet(page, [], new Promise<unknown[]>((r) => { answer = r; }));
  await start(page);
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,city,state\nAcme Brewing,acme.example,Pella,IA");
  await page.getByRole("button", { name: "Add 1", exact: true }).click();
  await page.getByRole("button", { name: "Find contacts", exact: true }).click();
  const row = page.getByRole("row", { name: /Acme Brewing/ });
  await expect(row).toContainText("(401) 555-0100"); await expect(row).not.toContainText("Jan Roe");
  answer([{ legal_name: "ACME BREWING CO", phy_city: "PELLA", phy_state: "IA", phone: "4015550199", email_address: "jroe@acme.example", company_officer_1: "JAN ROE", power_units: "9", mcs150_date: `${new Date().getFullYear()}0101` }]);
  await expect(row).toContainText("Jan Roe"); await expect(row).toContainText("jroe@acme.example");
  await expect(row).toContainText("(401) 555-0100"); // their own site's number stays
});

test("the icon opens the finished email, then one press says it was sent", async ({ page, context }) => {
  await context.route(/^https:\/\/(?!127)/, (r) => r.fulfill({ contentType: "text/html", body: "<title>out</title>" }));
  await page.route("**/api/**", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ text: null }) }));
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  const next = page.getByRole("button", { name: /^Next/ }), done = page.getByRole("button", { name: /^Start/ });
  await expect(next).toBeVisible();
  for (let i = 0; i < 10 && !(await done.isVisible()); i++) await next.click();
  await done.click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/prospects");
  await page.getByRole("main").getByRole("button", { name: /^Add/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,contact,contact_title,email,phone\nP One,p1.example,Jan Roe,COO,jan.roe@p1.example,(401) 555-0101\nP Two,p2.example,Lee Park,COO,lee.park@p2.example,(401) 555-0102");
  await page.getByRole("button", { name: "Add 2", exact: true }).click();
  const main = page.getByRole("main"), ask = page.getByRole("region", { name: "Did you send it?" });
  // The first time you pick where you write.
  await main.getByRole("button", { name: "Email P One" }).click();
  let tab = context.waitForEvent("page");
  await page.getByRole("dialog").getByRole("link", { name: "Open in Gmail" }).click();
  await (await tab).close();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(ask.getByText("Jan Roe")).toBeVisible();
  // After that the icon goes straight there.
  tab = context.waitForEvent("page");
  await main.getByRole("button", { name: "Email P Two" }).click();
  const mail = await tab; await mail.waitForURL(/mail\.google\.com/); expect(decodeURIComponent(mail.url())).toContain("to=lee.park@p2.example"); await mail.close();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  tab = context.waitForEvent("page");
  await main.getByRole("link", { name: "LinkedIn for P Two" }).click();
  await (await tab).close();
  await expect(ask.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("Message copied. Paste it on LinkedIn.")).toBeVisible();
  await page.screenshot({ path: "qa-out/sent-ask.png" });
  await ask.getByRole("button", { name: "Sent to Jan Roe", exact: true }).click();
  await ask.getByRole("button", { name: "Not sent to Lee Park" }).first().click();
  await ask.getByRole("button", { name: "Sent to Lee Park", exact: true }).click();
  await expect(ask).toHaveCount(0);
  await page.goto("/#/drafts");
  await expect(page.getByRole("main").getByRole("tab", { name: /^Sent 2/ }).first()).toBeVisible();
});
