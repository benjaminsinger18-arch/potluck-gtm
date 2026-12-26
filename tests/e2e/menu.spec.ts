import { expect, test, type Page } from "@playwright/test";
import { addSample, TEST_PASSPHRASE } from "./fixtures";
import { groq, world } from "./world";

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

test("five things in the menu, and every page is one tab away", async ({ page }) => {
  await start(page);
  const menu = page.getByRole("navigation", { name: "Main", exact: true });
  await expect(menu.getByRole("button")).toHaveText(["Dashboard", "Find", "Prospects", "Drafts", "Settings"]);
  for (const [hub, tabs] of [["Find", ["Find", "Market", "Similar"]], ["Prospects", ["Prospects", "Companies", "Changes"]], ["Settings", ["Settings", "Playbook", "Ranking"]]] as const) {
    await menu.getByRole("button", { name: hub }).click();
    const nav = page.getByRole("navigation", { name: `${hub} pages` });
    await expect(nav.getByRole("button")).toHaveText([...tabs]);
    for (const t of tabs) {
      await nav.getByRole("button", { name: t }).click();
      await expect(page.locator("main h1")).toHaveText(t);
      await expect(menu.getByRole("button", { name: hub })).toHaveAttribute("aria-current", /page|true/);
    }
  }
  // Prospects opens on the list that has companies in it.
  await addSample(page);
  await menu.getByRole("button", { name: "Drafts" }).click();
  await menu.getByRole("button", { name: "Prospects" }).click();
  await expect(page.locator("main h1")).toHaveText("Companies");
});

test("the same five sit under your thumb on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  const bar = page.getByRole("navigation", { name: "Main, bottom" });
  await expect(bar).toBeInViewport();
  await bar.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("navigation", { name: "Settings pages" }).getByRole("button", { name: "Playbook" }).click();
  await expect(page.locator("main h1")).toHaveText("Playbook");
});

test("an empty AI answer leaves the draft as it was", async ({ page }) => {
  await start(page);
  await addSample(page);
  await world(page);
  await page.route("https://api.groq.com/**/chat/completions", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify({ choices: [{ message: { content: "Subject: Hello" } }] }) }));
  await groq(page);
  await page.goto("/#/drafts");
  await page.getByRole("main").getByRole("button", { name: /^Draft \d/ }).click();
  await expect(page.getByText(/AI wrote 0\. The rest use your template/)).toBeVisible();
  await expect(page.getByLabel("Edit body")).toContainText(/Hi /);
});
