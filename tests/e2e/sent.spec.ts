import { expect, test } from "@playwright/test";
import { TEST_PASSPHRASE } from "./fixtures";

test("mark sent, follow-up comes due, reply ends it, and it all survives a lock", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-26T10:00:00") });
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/playbook.md");
  await page.getByRole("button", { name: "Read it" }).click();
  await page.getByRole("button", { name: /^Use / }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: /^Add( companies)?$/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,total_assets_usd,months_since_merger,acquired\nLakeside Bank,lakeside.example,900000000,3,Bay Savings\nHarbor Trust,harbor.example,700000000,3,Pine Bank");
  await page.getByRole("dialog").getByRole("button", { name: /^Add 2/ }).click();

  await page.goto("/#/drafts");
  await page.getByText("Follow-ups", { exact: true }).click();
  await page.getByRole("button", { name: /^Draft 2/ }).click();
  const list = page.getByRole("list", { name: "Drafts" }).getByRole("button"), all = await list.count();
  expect(all).toBeGreaterThan(3);
  await list.filter({ hasText: "Lakeside Bank" }).first().click();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.getByRole("button", { name: "Mark sent" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Mark sent" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/sent-phone.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Mark sent" }).click();
  await expect(page.getByText("Marked sent. 1 to go.")).toBeVisible();
  await expect(list).toHaveCount(all - 1);
  await expect(list.filter({ hasText: "Dec 29" })).toHaveCount(1); // the next one waits three days
  await page.getByRole("tab", { name: "Sent 1" }).click();
  await expect(page.getByText("Sent Dec 26")).toBeVisible();
  await expect(page.getByLabel("Edit body")).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/sent1.png` });
  await page.goto("/#/dashboard");
  await expect(page.getByText("1 company worth a call.")).toBeVisible(); // the other one is written to
  await expect(page.getByRole("row", { name: /Lakeside Bank/ })).toContainText("Contacted Dec 26");
  await expect(page.getByRole("button", { name: /To send/ })).toContainText("1");

  // Three days later, after a lock.
  await page.waitForTimeout(600);
  await page.clock.setFixedTime(new Date("2026-12-29T09:00:00"));
  await page.reload();
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("button", { name: /To send/ })).toContainText("2");
  await page.goto("/#/drafts");
  await expect(list.first()).toContainText("Lakeside Bank");
  await expect(list.first()).toContainText("Due");
  if (process.env.SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOT}/sent2.png` }); }

  await page.getByRole("tab", { name: "Sent 1" }).click();
  await page.getByRole("button", { name: "They replied" }).click();
  await expect(page.getByText("Sent Dec 26, replied Dec 29")).toBeVisible();
  await page.getByRole("tab", { name: /^Drafts \d/ }).click();
  await expect(list.filter({ hasText: "Lakeside Bank" })).toHaveCount(0);
  await page.goto("/#/accounts");
  await expect(page.getByRole("row", { name: /Lakeside Bank/ })).toContainText("Replied");
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/touched.png` });
  const rows = page.locator("tbody tr");
  await page.getByLabel("Contacted").selectOption("new");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Harbor Trust");
  await page.getByLabel("Contacted").selectOption("waiting");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("row", { name: /Lakeside Bank/ }).click({ position: { x: 150, y: 20 } });
  await expect(page.getByRole("dialog").getByText("Emailed Dec 26, replied Dec 29")).toBeVisible();

  // Both marks can be taken back.
  await page.keyboard.press("Escape");
  await page.goto("/#/drafts");
  await page.getByRole("tab", { name: "Sent 1" }).click();
  await page.getByRole("button", { name: "Undo reply" }).click();
  await page.getByRole("button", { name: "Not sent" }).click();
  await page.getByRole("tab", { name: /^Drafts \d/ }).click();
  await expect(list).toHaveCount(all);
});

test("follow-ups can be added after the first emails, and the top card shrinks once everyone is drafted", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: /Have a playbook/ }).click();
  await page.locator('input[type="file"]').setInputFiles("tests/fixtures/playbook.md");
  await page.getByRole("button", { name: "Read it" }).click();
  await page.getByRole("button", { name: /^Use / }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  await page.goto("/#/accounts");
  await page.getByRole("button", { name: /^Add( companies)?$/ }).first().click();
  await page.getByLabel("CSV text").fill("company,domain,total_assets_usd,months_since_merger,acquired\nLakeside Bank,lakeside.example,900000000,3,Bay Savings\nHarbor Trust,harbor.example,700000000,3,Pine Bank");
  await page.getByRole("dialog").getByRole("button", { name: /^Add 2/ }).click();
  await page.goto("/#/drafts");
  await expect(page.getByText("How should it sound?")).toBeVisible();
  await page.getByRole("button", { name: /^Draft 2/ }).click();
  await expect(page.getByText("All drafted")).toBeVisible();
  await expect(page.getByText("How should it sound?")).toHaveCount(0);
  await page.getByLabel("Subject").fill("Your loan desk");
  await page.getByRole("button", { name: "Add follow-ups for 2" }).click();
  await expect(page.getByRole("button", { name: /Add follow-ups/ })).toHaveCount(0);
  const list = page.getByRole("list", { name: "Drafts" }).getByRole("button");
  expect(await list.count()).toBeGreaterThan(3);
  await expect(list.nth(1)).toContainText("Re: Your loan desk"); // replies to the subject you changed
  if (process.env.SHOT) { await page.waitForTimeout(3500); await page.screenshot({ path: `${process.env.SHOT}/slim.png` }); }
  await page.getByRole("tab", { name: "Templates" }).click();
  await expect(page.getByText("How should it sound?")).toBeVisible();
});

test("the Dashboard reminds you to back up once there is something to lose, and stops when you did", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSPHRASE);
  await page.getByLabel("Repeat password").fill(TEST_PASSPHRASE);
  await page.getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "Skip setup" }).click();
  await page.getByRole("button", { name: "Close tour" }).click();
  const card = page.getByText("Back up your work");
  const add = async (n: number, from = 0) => {
    await page.goto("/#/accounts");
    await page.getByRole("button", { name: /^Add( companies)?$/ }).first().click();
    await page.getByLabel("CSV text").fill("name,domain\n" + Array.from({ length: n }, (_, i) => `Shop ${i + from},shop${i + from}.example`).join("\n"));
    await page.getByRole("dialog").getByRole("button", { name: /^Add \d/ }).click();
    await page.goto("/#/dashboard");
  };
  await add(3);
  await expect(page.locator("main h1")).toHaveText("Dashboard");
  await expect(card).toHaveCount(0);
  await add(25, 3);
  await expect(card).toBeVisible();
  if (process.env.SHOT) { await page.waitForTimeout(3500); await page.screenshot({ path: `${process.env.SHOT}/backup.png`, fullPage: true }); }
  await page.getByRole("button", { name: "Back up", exact: true }).click();
  await expect(page.getByText("Never backed up")).toBeVisible();
  await page.getByLabel("Backup password").fill("backup-test-only-1");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await file;
  await expect(page.getByText(/^Last backup /)).toBeVisible();
  await page.goto("/#/dashboard");
  await expect(page.locator("main h1")).toHaveText("Dashboard");
  await expect(card).toHaveCount(0);
});
