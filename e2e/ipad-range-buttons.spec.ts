import { expect, test } from "@playwright/test";

// Ticket 11: the timeline's 1Y / 5Y / 10Y / All buttons are 44px tall on a
// tablet, as on a phone. A phone held sideways and a laptop keep 36px.
const SCREENS = [
  { name: "iPad", width: 820, height: 1180, touch: true, tall: 44 },
  { name: "iPad sideways", width: 1180, height: 820, touch: true, tall: 44 },
  { name: "phone", width: 390, height: 844, touch: true, tall: 44 },
  { name: "phone sideways", width: 844, height: 390, touch: true, tall: 36 },
  { name: "laptop", width: 1180, height: 820, touch: false, tall: 36 },
];

test("the range buttons are 44px tall on iPad and unchanged elsewhere", async ({
  browser,
}) => {
  for (const { name, width, height, touch, tall } of SCREENS) {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
    });
    const page = await context.newPage();
    await page.goto("/?c=USD&a=9000&s=2026-10-17&d=2027-08-01");
    // The screen really counts as a touch screen, or the check means nothing.
    expect(
      await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
      name,
    ).toBe(touch);
    const buttons = page.getByTestId("ranges").getByRole("button");
    await expect(buttons).toHaveCount(4);
    for (const button of await buttons.all())
      expect((await button.boundingBox())!.height, name).toBe(tall);
    await context.close();
  }
});
