import { expect, test } from "@playwright/test";

// Text is drawn slightly wider on some systems (GitHub's Linux machines, for
// one). These draw the two top bars about 3% wider than usual, to check that
// narrow phones have room for it.

const PLAN = "c=USD&a=15000&s=2026-10-17&d=2027-08-01";

test.beforeEach(({}, info) => {
  test.skip(!info.project.name.startsWith("mobile"), "phones only");
});

for (const width of [320, 339, 340, 344, 350, 359, 360, 375])
  test(`slightly wider text still fits the top bars at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.goto(`/?${PLAN}`);
    await expect(page.getByTestId("results-status")).toContainText("updated");
    await page.addStyleTag({
      content: ".header-bar *, .summary-bar * { letter-spacing: 0.016em }",
    });
    await page.evaluate(() => window.scrollTo(0, 1800));
    const bar = page.locator(".summary-bar");
    const edit = bar.getByRole("button", { name: "Edit" });
    await expect(edit).toBeInViewport();

    const plan = bar.getByText("USD 15,000 by 1 Aug 2027");
    expect(await plan.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    const bottom = (selector: string) =>
      page
        .locator(selector)
        .evaluate((el) => el.getBoundingClientRect().bottom);
    expect(await bottom(".summary-bar")).toBeGreaterThanOrEqual(
      await bottom(".header-bar"),
    );
    // Edit keeps a full-size tap target.
    const box = (await edit.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  });
