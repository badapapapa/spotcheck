import { expect, test } from "@playwright/test";

// Ticket 10. In the range charts a row's name sits in a fixed column, and
// must end before that row's line and bar begin.
const Q = "c=USD&a=9000&s=2026-10-17&d=2027-08-01";

test.beforeEach(({}, info) => {
  test.skip(
    !["desktop", "mobile-safari"].includes(info.project.name),
    "sets its own widths; one run per engine",
  );
});

for (const width of [640, 820, 1024, 1440])
  test(`Hedging: names end before their bars at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/advanced?${Q}`);
    const chart = page.getByRole("group", { name: /^Range of SGD cost/ });
    await expect(chart).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const names = await chart.locator("text.font-medium").evaluateAll((texts) =>
      texts.map((text) => {
        const marks = [
          ...text.parentElement!.querySelectorAll(
            "line[stroke-width='1.5'], rect[height='10'], circle",
          ),
        ];
        return {
          name: text.textContent,
          gap:
            Math.min(...marks.map((m) => m.getBoundingClientRect().left)) -
            text.getBoundingClientRect().right,
        };
      }),
    );
    expect(names).toHaveLength(3);
    for (const { name, gap } of names) expect(gap, name!).toBeGreaterThan(0);
  });

test("the full name is still under the chart and in the table", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "hover");
  await page.goto(`/advanced?${Q}`);
  const full = "Unhedged (same as Wait until deadline)";
  const chart = page.getByRole("group", { name: /^Range of SGD cost/ });
  await chart.getByText("Unhedged").hover();
  await expect(page.getByText(`${full}:`)).toBeVisible();
  await expect(page.getByRole("rowheader", { name: full })).toBeVisible();
});

test("the planner keeps its full names", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones put names above the bars");
  await page.goto(`/?${Q}`);
  const chart = page.getByRole("group", { name: /^Range of SGD cost/ });
  for (const name of [
    "All at once",
    "Equal tranches",
    "Wait until deadline",
    "Target rate",
  ])
    await expect(chart.getByText(name, { exact: true })).toBeVisible();
});
