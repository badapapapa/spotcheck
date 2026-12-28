import { expect, test, type Page } from "@playwright/test";

// Acceptance tests for docs/device-audit/tickets/03-copy-link-jump.md.
// Written before the fix; the ticket's builder may not edit this file.
//
// "Link copied" is wider than "Copy link", so on some phone widths the links
// beside the button wrapped for two seconds and the page jumped.

const URL = "/?c=USD&a=9000&s=2026-10-17&d=2027-08-01";

/** Loads the page with a clipboard that records instead of copying. */
async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.addInitScript(() => {
    const w = window as unknown as { copied: string[] };
    w.copied = [];
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          w.copied.push(text);
        },
      },
    });
  });
  await page.goto(URL);
  await expect(page.getByTestId("results-status")).toContainText("USD 9,000");
  await page.evaluate(() => document.fonts.ready);
}

const geometry = (page: Page) =>
  page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) =>
      /Copy link|Link copied/.test(b.textContent ?? ""),
    )!;
    const { width, height } = button.getBoundingClientRect();
    return { width, height, page: document.documentElement.scrollHeight };
  });

for (const width of [320, 375, 390, 393, 412, 440])
  test(`${width}px: copying the link moves nothing`, async ({
    page,
    browserName,
  }) => {
    await open(page, width);
    const button = page.getByRole("button", {
      name: "Copy link to this scenario",
      exact: true,
    });
    await button.scrollIntoViewIfNeeded();
    // Let anything still settling finish before measuring.
    await page.waitForTimeout(500);
    const before = await geometry(page);
    // Every shift counts, including the ones the browser forgives because
    // they follow a click (hadRecentInput). Only Chromium reports them.
    await page.evaluate(() => {
      const w = window as unknown as { shifts: number };
      w.shifts = 0;
      if (PerformanceObserver.supportedEntryTypes.includes("layout-shift"))
        new PerformanceObserver((list) => {
          for (const e of list.getEntries())
            w.shifts += (e as unknown as { value: number }).value;
        }).observe({ type: "layout-shift" });
    });

    await button.click();
    const copied = page.getByRole("button", {
      name: "Link copied",
      exact: true,
    });
    await expect(copied).toBeVisible();
    expect(await geometry(page)).toEqual(before);

    // It says so for about two seconds, then changes back.
    await expect(button).toBeVisible({ timeout: 4000 });
    expect(await geometry(page)).toEqual(before);
    await page.waitForTimeout(200);
    if (browserName === "chromium")
      expect(
        await page.evaluate(
          () => (window as unknown as { shifts: number }).shifts,
        ),
      ).toBe(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { copied: string[] }).copied,
      ),
    ).toEqual([expect.stringContaining("a=9000")]);
  });

test("both labels sit in the middle of the button, beside the icon", async ({
  page,
}) => {
  await open(page, 390);
  const button = page.getByRole("button", { name: /^(Copy link|Link copied)/ });
  await button.scrollIntoViewIfNeeded();
  const offCentre = (text: string) =>
    button.evaluate((b, text) => {
      const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      while (walker.nextNode())
        if (walker.currentNode.textContent === text)
          range.selectNodeContents(walker.currentNode);
      const middle = (r: DOMRect) => r.top + r.height / 2;
      const label = range.getBoundingClientRect();
      if (label.height === 0) throw new Error(`"${text}" isn't drawn`);
      return Math.abs(middle(label) - middle(b.getBoundingClientRect()));
    }, text);
  // The standard button height (DESIGN.md: 44px).
  expect((await button.boundingBox())!.height).toBe(44);
  expect(await offCentre("Copy link")).toBeLessThanOrEqual(1);
  await button.click();
  await expect(button).toHaveText(/Link copied/);
  expect(await offCentre("Link copied")).toBeLessThanOrEqual(1);
});

test("320px: the longer label for an entry with an error fits", async ({
  page,
}) => {
  await open(page, 320);
  // At rest it only makes room for "Link copied", not for this longer label.
  const resting = (await page
    .getByRole("button", { name: "Copy link to this scenario", exact: true })
    .boundingBox())!;
  await page.getByLabel("Amount needed (USD)").fill("1.500,50");
  const button = page.getByRole("button", {
    name: "Copy link to that entry",
    exact: true,
  });
  await button.scrollIntoViewIfNeeded();
  const before = (await button.boundingBox())!;
  expect(before.x + before.width).toBeLessThanOrEqual(320);
  expect(resting.width).toBeLessThan(before.width - 20);
  expect(await button.evaluate((b) => b.scrollWidth <= b.clientWidth + 1)).toBe(
    true,
  );
  await button.click();
  const after = (await page
    .getByRole("button", { name: "Link copied", exact: true })
    .boundingBox())!;
  expect([after.width, after.height]).toEqual([before.width, before.height]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
