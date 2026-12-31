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

/** The AI answers this, streamed the way Groq does. */
const says = (page: Page, content: string) => page.route("https://api.groq.com/**/chat/completions", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "text/event-stream",
  body: `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n` }));

test("five things in the menu, and every page is one tab away", async ({ page }) => {
  await start(page);
  const menu = page.getByRole("navigation", { name: "Main", exact: true });
  const five = ["Dashboard", "Find", "Prospects", "Drafts", "Settings"];
  await expect(menu.getByRole("button")).toHaveCount(5);
  // The grey line naming the other pages is for the eye only: the button keeps its short name.
  for (const [i, name] of five.entries()) await expect(menu.getByRole("button").nth(i)).toHaveAccessibleName(name);
  for (const [hub, tabs] of [["Find", ["Find", "Market", "Similar"]], ["Prospects", ["Prospects", "Decision makers", "Companies", "Changes"]], ["Settings", ["Settings", "Playbook", "Ranking"]]] as const) {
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
  await says(page, "Subject: Hello");
  await groq(page);
  await page.goto("/#/drafts");
  await page.getByRole("main").getByRole("button", { name: /^Draft \d/ }).click();
  await expect(page.getByText(/AI wrote 0\. The rest use your template/)).toBeVisible();
  await expect(page.getByLabel("Edit body")).toContainText(/Hi /);
});

test("a number the AI made up is marked to check", async ({ page }) => {
  await start(page);
  await addSample(page);
  await world(page);
  await says(page, "Subject: Hello\n\nHi there,\n\nBanks like yours cut costs 47% with us. Got 15 minutes?");
  await groq(page);
  await page.goto("/#/drafts");
  await page.getByRole("main").getByRole("button", { name: /^Draft \d/ }).click();
  const body = page.getByLabel("Edit body");
  await expect(body.locator("mark", { hasText: "47%" })).toBeVisible();
  await expect(body.locator("mark", { hasText: "15" })).toHaveCount(0);
});
