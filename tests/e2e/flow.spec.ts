import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Look around first" }).click();
  await expect(page.getByRole("note")).toContainText("made up");
});

test("start with the best one left, then step through the list with buttons or J and K", async ({ page }) => {
  await page.getByRole("button", { name: /^Start with / }).click();
  const panel = page.getByRole("dialog");
  const name = () => panel.getByRole("heading", { level: 2 }).innerText();
  await expect(panel).toHaveCount(1);
  await expect(page.getByLabel("Contacted")).toHaveValue("new");
  await expect(panel.getByRole("button", { name: "Previous company" })).toBeDisabled();
  await expect(page.getByText(/^\d+ of 18 Show all$/)).toBeVisible(); // says it is filtered
  await expect(panel.locator("dt").getByText(/^(Contact|Title|Phone|Email)$/)).toHaveCount(0); // not listed again below
  const first = await name();
  await panel.getByRole("button", { name: "Next company" }).click();
  await expect(panel).toHaveCount(1);
  await expect(panel.getByRole("heading", { level: 2 })).not.toHaveText(first);
  await expect(panel.getByLabel(/^Company 2 of \d+$/)).toBeVisible();
  await page.keyboard.press("j");
  await expect(panel.getByLabel(/^Company 3 of /)).toBeVisible();
  await page.keyboard.press("k"); await page.keyboard.press("k");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText(first);
  // Typing a j in a field is only a j.
  await panel.getByRole("button", { name: "Edit", exact: true }).click();
  await panel.getByLabel("Name").press("j");
  await expect(panel.getByLabel(/^Company 1 of /)).toBeVisible();
});

test("deleting and marking sent can be undone", async ({ page }) => {
  await page.goto("/#/drafts");
  await expect(page.getByText("How should it sound?")).toHaveCount(0); // letters first
  await expect(page.getByLabel("Subject")).toBeInViewport();
  const list = page.getByRole("list", { name: "Drafts" }).getByRole("button");
  const all = await list.count(), top = await list.first().innerText();
  await page.getByRole("button", { name: "Mark sent" }).click();
  await expect(list).not.toHaveCount(all + 1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list).toHaveCount(all);
  await expect(list.first()).toHaveText(top, { useInnerText: true });
  await page.getByRole("button", { name: "Delete draft" }).click();
  await page.getByRole("button", { name: "Confirm delete draft" }).click();
  await expect(list).toHaveCount(all - 1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list).toHaveCount(all);

  await page.goto("/#/prospects");
  const row = page.getByRole("row", { name: /^Cumberland Gap/ });
  await row.click({ position: { x: 12, y: 8 } });
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /again|Delete\?/i }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toBeVisible();
  await page.goto("/#/drafts");
  await expect(list).toHaveCount(all);
});

test("ranking rules use names, not column codes, and pop-ups stay clear of the lists", async ({ page }) => {
  await page.goto("/#/scoring");
  await page.getByRole("button", { name: /^Business share of loans/ }).click();
  const field = page.getByLabel(/^Field \d+$/).first();
  await expect(field.locator("option:checked")).toHaveText("Business share of loans %");
  expect((await field.locator("option").allInnerTexts()).filter((t) => t.includes("_"))).toEqual([]);
  await page.getByRole("button", { name: "Reset" }).click();
  expect((await page.getByText("Back to the usual rules for your field").boundingBox())!.y).toBeLessThan(80);
});

test("on a phone, Prospects shows a prospect without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/prospects");
  await page.getByRole("row", { name: /^Penobscot/ }).waitFor();
  await page.waitForTimeout(500);
  const y = (await page.getByRole("row", { name: /^Penobscot/ }).boundingBox())!.y;
  expect(y).toBeLessThan(740); // above the menu at the bottom
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a change opens the company it is about", async ({ page }) => {
  await page.getByRole("button", { name: /^Brazos Bend Bank Employees/ }).click();
  await expect(page.getByRole("dialog", { name: "Brazos Bend Bank" })).toBeVisible();
  await page.goto("/#/signals");
  await page.getByRole("button", { name: "Granite Notch Bank", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Granite Notch Bank" })).toBeVisible();
  await page.goto("/#/signals");
  await page.getByRole("button", { name: "Draft for Granite Notch Bank" }).click();
  await expect(page).toHaveURL(/drafts/);
});
