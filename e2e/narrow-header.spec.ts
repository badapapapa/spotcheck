import { expect, test } from "@playwright/test";

// Ticket 08: under 340px wide the header takes two lines, and the last few
// pixels of it used to show below the Edit bar that covers it.

const PLAN = "c=USD&a=9000&s=2026-10-17&d=2027-08-01";

test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith("mobile"), "phones only");
});

for (const width of [300, 320, 335, 339, 340, 375])
  test(`the Edit bar covers the whole header at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.goto(`/?${PLAN}`);
    await expect(page.getByTestId("results-status")).toContainText("updated");
    await page.evaluate(() => window.scrollTo(0, 1800));
    const edit = page.getByRole("button", { name: "Edit", exact: true });
    await expect(edit).toBeInViewport();
    const bottom = (selector: string) =>
      page
        .locator(selector)
        .evaluate((el) => el.getBoundingClientRect().bottom);
    const header = await bottom(".header-bar");
    expect(header).toBeGreaterThan(0);
    expect(await bottom(".summary-bar")).toBeGreaterThanOrEqual(header);
    await expect(page.getByTestId("bar-disclaimer")).toBeInViewport();
  });
