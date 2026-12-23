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
  await expect(row("Red One").locator("img")).toHaveAttribute("src", /^data:image\/png/);
  await expect.poll(() => [...asked].sort()).toEqual(["bad.example", "none.example", "one.example"]);
  await expect(row("No Icon").locator("img")).toHaveCount(0);
  await expect(row("Bad Icon").locator("img")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Icons", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "qa-out/icons.png" });
  await page.waitForTimeout(2200); // saved
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(row("Red One").locator("img")).toBeVisible();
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
