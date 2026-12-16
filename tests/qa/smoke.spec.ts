import { expect, test } from "@playwright/test";
import { freshVault, guard } from "./helpers";

test("smoke: fresh vault reaches dashboard clean", async ({ page, baseURL }) => {
  const g = guard(page, new URL(baseURL!).origin);
  await freshVault(page);
  await page.waitForLoadState("networkidle");
  expect(g.errors).toEqual([]);
  expect(g.outside).toEqual([]);
});
