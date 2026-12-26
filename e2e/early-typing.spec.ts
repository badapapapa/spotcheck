import { expect, test, type Page } from "@playwright/test";

// Ticket 07: a key pressed at the moment data arrives must be kept.
//
// The browser changes the box, then tells the page in two passes: down to the
// box, then back up. A redraw waiting for new data can run between the two,
// and it used to put the old text back before the app had read the new one.
// Waiting for that by chance took hundreds of page loads. Here the page's data
// is held back and let go exactly between the two passes.

const PLAN = "c=USD&a=9000&s=2026-10-17&d=2027-08-01";

type Held = { hold: boolean; waiting: (() => void)[]; released: number };
type HeldWindow = Window & { held: Held };

/** Holds rate files and the calculator's results until the next key press. */
async function holdData(page: Page, from: "start" | "later") {
  await page.addInitScript((startHeld) => {
    const held: Held = { hold: startHeld, waiting: [], released: 0 };
    (window as unknown as HeldWindow).held = held;
    const wait = () =>
      new Promise<void>((done) => {
        if (held.hold) held.waiting.push(done);
        else done();
      });

    const realFetch = window.fetch;
    window.fetch = async (...args) => {
      const res = await realFetch(...args);
      if (!String(args[0]).startsWith("/data/")) return res;
      // Read it now, so nothing slow is left once it is let go.
      const json: unknown = await res.json();
      await wait();
      return {
        ok: res.ok,
        status: res.status,
        json: async () => json,
      } as Response;
    };

    const real = Object.getOwnPropertyDescriptor(
      Worker.prototype,
      "onmessage",
    )!;
    Object.defineProperty(Worker.prototype, "onmessage", {
      ...real,
      set(this: Worker, handler: (e: MessageEvent) => void) {
        real.set!.call(this, (e: MessageEvent) => {
          if (held.hold) held.waiting.push(() => handler.call(this, e));
          else handler.call(this, e);
        });
      },
    });

    // React listens on the document, one step above <html>. So this runs
    // after the way down has reached the app and before the way back up.
    document.addEventListener("DOMContentLoaded", () =>
      document.documentElement.addEventListener(
        "input",
        () => {
          if (held.waiting.length === 0) return;
          held.hold = false;
          held.released += held.waiting.length;
          for (const go of held.waiting.splice(0)) go();
        },
        { capture: true },
      ),
    );
  }, from === "start");
}

const holdNow = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as HeldWindow).held.hold = true;
  });
const held = (page: Page) =>
  page.evaluate(() => {
    const h = (window as unknown as HeldWindow).held;
    return { waiting: h.waiting.length, released: h.released };
  });

/** The data was all waiting, and the key let it go: the race really happened. */
async function pressAsDataArrives(page: Page, key: string, count = 1) {
  await expect.poll(async () => (await held(page)).waiting).toBe(count);
  const before = (await held(page)).released;
  await page.keyboard.press(key);
  expect((await held(page)).released).toBeGreaterThan(before);
}

// Hedging waits for three files: the exchange rate and both interest rates.
for (const [name, path, files] of [
  ["Planner", "/", 1],
  ["Hedging", "/advanced", 3],
] as const)
  test.describe(`${name}: a key pressed as the rates arrive`, () => {
    test("stays in the amount and is used", async ({ page }) => {
      await holdData(page, "start");
      await page.goto(`${path}?${PLAN}`);
      const amount = page.getByLabel("Amount needed (USD)");
      await amount.focus();
      await expect(amount).toHaveValue("9000");
      await amount.press("ArrowRight");
      await pressAsDataArrives(page, "5", files);
      await expect(amount).toHaveValue("90005");
      await expect(page).toHaveURL(/[?&]a=90005(&|$)/);
      await amount.blur();
      await expect(amount).toHaveValue("90,005");
    });

    test("that makes a wrong amount shows the error", async ({ page }) => {
      await holdData(page, "start");
      await page.goto(`${path}?${PLAN}`);
      const amount = page.getByLabel("Amount needed (USD)");
      await amount.focus();
      await expect(amount).toHaveValue("9000");
      await amount.press("ArrowRight");
      await pressAsDataArrives(page, "x", files);
      await expect(amount).toHaveValue("9000x");
      await expect(page.getByTestId("error-amount")).toBeVisible();
    });

    const fields =
      path === "/"
        ? [
            ["Most conversions you'd make", "8", "n=8"],
            ["Exchange fee (spread, %)", "3", "f=3"],
            ["Rate you'd wait for (target)", "4", "t=4"],
          ]
        : [["Exchange fee (spread, %)", "3", "f=3"]];
    for (const [label, key] of fields)
      test(`stays in "${label}"`, async ({ page }) => {
        await holdData(page, "start");
        await page.goto(`${path}?${PLAN}`);
        await page.locator("summary", { hasText: "More options" }).click();
        const box = page.getByLabel(label!);
        await box.focus();
        await box.selectText();
        await pressAsDataArrives(page, key!, files);
        await expect(box).toHaveValue(key!);
      });
  });

test("Hedging: a key pressed as new results arrive stays in the volatility", async ({
  page,
}) => {
  await holdData(page, "later");
  await page.goto(`/advanced?${PLAN}`);
  await expect(page.getByTestId("results-status")).toContainText("updated");
  await holdNow(page);
  const vol = page.getByLabel("Volatility (% a year)");
  await vol.focus();
  await page.keyboard.press("1");
  await pressAsDataArrives(page, "2");
  await expect(vol).toHaveValue("12");
  await expect(page).toHaveURL(/[?&]v=12(&|$)/);
});

// The box must still be replaced when the plan itself changes.
test.describe("what was typed gives way to", () => {
  const typed = async (page: Page) => {
    await page.goto(`/?${PLAN}`);
    await expect(page.getByTestId("results-status")).toContainText("updated");
    const amount = page.getByLabel("Amount needed (USD)");
    await amount.fill("9000x");
    await expect(page.getByTestId("error-amount")).toBeVisible();
    return amount;
  };

  test("another plan in the address, then back", async ({ page }) => {
    const amount = await typed(page);
    await page.evaluate((plan) => {
      history.pushState(null, "", `/?${plan.replace("a=9000", "a=4000")}`);
    }, PLAN);
    await expect(amount).toHaveValue("4,000");
    await expect(page.getByTestId("error-amount")).toHaveCount(0);
    await page.goBack();
    await expect(amount).toHaveValue("9,000");
  });

  test("a new currency", async ({ page }) => {
    await typed(page);
    await page.getByLabel("Currency you need").click();
    await page.getByPlaceholder("Country, currency or code").fill("JPY");
    await page.keyboard.press("Enter");
    const yen = page.getByLabel("Amount needed (JPY)");
    await expect(yen).toHaveValue(/^1,\d{3},\d{3}$/);
    await expect(page.getByTestId("error-amount")).toHaveCount(0);
  });
});
