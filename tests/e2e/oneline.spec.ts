import { expect, test, type Page } from "@playwright/test";

/** Ben's rule: explanation text is one line at most, on a computer and on a phone. */
const wrapped = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>("main p, main span, main div, [role=dialog] p, [role=dialog] span, [role=note] *")) {
    if (!/(^|\s)text-(mute|zinc-300|zinc-400|peach)(\s|$)/.test(el.className?.toString() ?? "") || el.closest("nav, button, textarea, [data-letter], h1, h2, .whitespace-pre-wrap, .line-clamp-2, .line-clamp-3, [data-screen=playbook] li, [data-screen=playbook] .flex-wrap") || !el.checkVisibility()) continue;
    if (/whitespace-pre-wrap|line-clamp|truncate|sr-only/.test(el.className.toString())) continue;
    // Only text of its own: a box that holds other boxes isn't a sentence.
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().split(/\s+/).length > 2)) continue;
    const r = document.createRange(); r.selectNodeContents(el);
    const tops = new Set([...r.getClientRects()].filter((x) => x.width > 2).map((x) => Math.round(x.bottom / 8)));
    const lines = (el.getBoundingClientRect().height - parseFloat(getComputedStyle(el).paddingTop) - parseFloat(getComputedStyle(el).paddingBottom)) / parseFloat(getComputedStyle(el).lineHeight);
    if (tops.size > 1 && lines > 1.6) out.push(el.textContent!.trim().slice(0, 140));
  }
  return [...new Set(out)];
});

for (const [name, width] of [["computer", 1280], ["phone", 390]] as const) {
  test(`explanations fit on one line, ${name}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/#demo");
    await expect(page.getByRole("note")).toBeVisible();
    const bad: string[] = [];
    const look = async (at: string) => { await page.waitForTimeout(350); bad.push(...(await wrapped(page)).map((t) => `${at}: ${t}`)); };
    for (const r of ["dashboard", "find", "market", "lookalike", "prospects", "makers", "accounts", "signals", "drafts", "settings", "playbook", "scoring"]) {
      await page.goto(`/#/${r}`);
      await expect(page.locator(`[data-screen="${r}"]`)).toBeVisible();
      await look(r);
      const tabs = page.locator(`[data-screen="${r}"] [role=tab]`);
      for (let i = 0; i < (await tabs.count()); i++) { await tabs.nth(i).click(); await look(`${r}, ${await tabs.nth(i).innerText()}`); }
      if (r === "settings") for (const s of ["AI", "Data sources", "Privacy", "Appearance", "Backup"]) { const b = page.locator('[data-screen="settings"]').getByRole("button", { name: s, exact: true }).first(); if (await b.count()) { await b.click(); await look(`settings, ${s}`); } }
    }
    expect(bad).toEqual([]);
  });
}

test("the tour: one line a stop, and Decision makers shows the titles that pick the contact", async ({ page }) => {
  await page.goto("/#demo");
  await page.getByRole("button", { name: "Tour", exact: true }).click();
  const tour = page.getByRole("dialog", { name: "Tour" });
  for (const title of ["Dashboard", "Find", "Prospects", "Decision makers", "Drafts", "Settings"]) {
    await expect(tour.getByRole("heading")).toHaveText(title);
    await expect(tour.locator("p")).toHaveCount(1);
    expect((await tour.locator("p").boundingBox())!.height).toBeLessThan(30);
    if (title === "Decision makers") {
      await expect(tour).toContainText("These titles decide which contact comes up.");
      await expect(page.getByRole("tab", { name: "Who to look for" })).toHaveAttribute("aria-selected", "true");
      await expect(page.locator("[data-titles]")).toHaveCSS("outline-style", "solid");
      await page.screenshot({ path: "qa-out/tour-makers.png" });
    }
    await tour.getByRole("button", { name: /Next|Done/ }).click();
  }
  await expect(page.locator("html")).not.toHaveAttribute("data-tour");
});
