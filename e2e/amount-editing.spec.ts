import { expect, test, type Page } from "@playwright/test";

// Acceptance tests for docs/device-audit/tickets/01-amount-editing.md.
// Written before the fix; the ticket's builder may not edit this file.
//
// The field used to keep its own thousands comma while being edited, so
// adding a digit to "9,000" made "9,0000", which was refused as a decimal
// comma. While the field has focus it now shows the plain number.

const PLAN = "s=2026-10-17&d=2027-08-01";
const PAGES = [
  ["Planner", "/"],
  ["Hedging", "/advanced"],
] as const;

// Arrow keys, one more than "9000" needs. WebKit on a Mac ignores Home and End
// in every text box, so those would leave the caret where it was.
const TO_START = Array<string>(5).fill("ArrowLeft");
const TO_END = Array<string>(5).fill("ArrowRight");

const amountField = (page: Page) => page.getByLabel("Amount needed (USD)");
const error = (page: Page) => page.getByTestId("error-amount");
const inUrl = (page: Page) => new URL(page.url()).searchParams.get("a");

async function open(page: Page, path: string, amount: string) {
  await page.goto(`${path}?c=USD&a=${amount}&${PLAN}`);
  await settledAt(page, Number(amount));
}

/** The results on the page are for this amount ("USD 9,000" or "9,000 USD"). */
async function settledAt(page: Page, amount: number) {
  const text = amount.toLocaleString("en-SG");
  await expect(page.getByTestId("results-status")).toHaveText(
    new RegExp(`updated for (USD ${text}|${text} USD)\\.$`),
  );
}

for (const [name, path] of PAGES)
  test.describe(`${name}: editing the amount`, () => {
    test("focus shows the plain number, leaving puts the comma back, nothing moves", async ({
      page,
    }) => {
      await open(page, path, "9000");
      const amount = amountField(page);
      await expect(amount).toHaveValue("9,000");
      const boxes = () =>
        Promise.all([
          amount.boundingBox(),
          page.getByLabel("Currency you need").boundingBox(),
          page.getByLabel("Needed by").boundingBox(),
          page.getByTestId("deadline-text").boundingBox(),
        ]);
      await amount.scrollIntoViewIfNeeded();
      // The picker replaces its placeholder just after load.
      await expect(page.getByLabel("Currency you need")).toBeEnabled();
      const before = await boxes();
      const url = page.url();

      await amount.focus();
      await expect(amount).toHaveValue("9000");
      await expect(page.getByTestId("amount-echo")).toHaveCount(0);
      expect(await boxes()).toEqual(before);

      await amount.blur();
      await expect(amount).toHaveValue("9,000");
      await page.waitForTimeout(600);
      expect(page.url()).toBe(url);
      await expect(error(page)).toHaveCount(0);
    });

    for (const [where, keys, typed, result] of [
      ["at the start", TO_START, "1", 19000],
      ["in the middle", [...TO_START, "ArrowRight"], "5", 95000],
      ["at the end", TO_END, "0", 90000],
    ] as const)
      test(`a digit ${where} is accepted and the results update`, async ({
        page,
      }) => {
        await open(page, path, "9000");
        const amount = amountField(page);
        await amount.focus();
        await expect(amount).toHaveValue("9000");
        for (const key of keys) await page.keyboard.press(key);
        await page.keyboard.type(typed);
        await expect(amount).toHaveValue(String(result));
        await expect(error(page)).toHaveCount(0);
        await settledAt(page, result);
        await expect.poll(() => inUrl(page)).toBe(String(result));
        await amount.blur();
        await expect(amount).toHaveValue(result.toLocaleString("en-SG"));
      });

    test("tabbing in keeps the whole amount selected, so typing replaces it", async ({
      page,
    }) => {
      await open(page, path, "9000");
      const amount = amountField(page);
      await page.getByLabel("Currency you need").focus();
      await page.keyboard.press("Shift+Tab");
      await expect(amount).toBeFocused();
      await expect(amount).toHaveValue("9000");
      expect(
        await amount.evaluate((el: HTMLInputElement) =>
          el.value.slice(el.selectionStart!, el.selectionEnd!),
        ),
      ).toBe("9000");
      await page.keyboard.type("20000");
      await expect(amount).toHaveValue("20000");
      await settledAt(page, 20000);
    });

    test("digits deleted one at a time never give an error until none is left", async ({
      page,
    }) => {
      await open(page, path, "15000");
      const amount = amountField(page);
      await amount.focus();
      await page.keyboard.press("End");
      for (const left of ["1500", "150", "15", "1"]) {
        await page.keyboard.press("Backspace");
        await expect(amount).toHaveValue(left);
        await expect(error(page)).toHaveCount(0);
      }
      await settledAt(page, 1);
      await page.keyboard.press("Backspace");
      await expect(amount).toHaveValue("");
      await expect(error(page)).toHaveText(/^Enter an amount from 1 to /);
      // The results stay on the last valid entry.
      await page.waitForTimeout(600);
      expect(inUrl(page)).toBe("1");
    });
  });

test("clicking the end of the number types at the end", async ({ page }) => {
  await open(page, "/", "9000");
  const amount = amountField(page);
  const box = (await amount.boundingBox())!;
  await amount.click({ position: { x: box.width - 6, y: box.height / 2 } });
  await expect(amount).toHaveValue("9000");
  await page.keyboard.type("0");
  await expect(amount).toHaveValue("90000");
  await expect(error(page)).toHaveCount(0);
});

test("typing straight after focus works while the page is busy", async ({
  page,
}) => {
  // On a slow or busy phone a key can arrive before any timer runs.
  await page.addInitScript(() => {
    const original = window.setTimeout.bind(window);
    window.setTimeout = ((run: () => void, ms = 0) =>
      original(run, ms + 300)) as typeof window.setTimeout;
  });
  await open(page, "/", "9000");
  const amount = amountField(page);
  await amount.focus();
  await page.keyboard.press("End");
  await page.keyboard.type("0");
  await expect(amount).toHaveValue("90000");
  await expect(error(page)).toHaveCount(0);
  await settledAt(page, 90000);
});

test("text selected before the field gets focus stays selected", async ({
  page,
}) => {
  await open(page, "/", "9000");
  const amount = amountField(page);
  // What a script, an autofill tool or a screen reader may do.
  await amount.evaluate((el: HTMLInputElement) => {
    el.select();
    el.focus();
  });
  await expect(amount).toHaveValue("9000");
  await page.keyboard.insertText("20000");
  await expect(amount).toHaveValue("20000");
  await settledAt(page, 20000);
});

for (const pasted of ["90000", "90,000", " 9000 "])
  test(`pasting "${pasted}" over the amount works`, async ({ page }) => {
    await open(page, "/", "15000");
    const amount = amountField(page);
    await amount.focus();
    await amount.selectText();
    // Inserts the text in one go, as a paste does.
    await page.keyboard.insertText(pasted);
    const value = Number(pasted.replace(/[ ,]/g, ""));
    await expect(error(page)).toHaveCount(0);
    await settledAt(page, value);
    await amount.blur();
    await expect(amount).toHaveValue(value.toLocaleString("en-SG"));
  });

test("decimals and the maximum amount can be typed and edited", async ({
  page,
}) => {
  await open(page, "/", "9000");
  const amount = amountField(page);
  await amount.focus();
  await amount.selectText();
  await page.keyboard.type("1500.50");
  await expect(error(page)).toHaveCount(0);
  await expect.poll(() => inUrl(page)).toBe("1500.5");
  await amount.blur();
  await expect(amount).toHaveValue("1,500.5");
  await amount.focus();
  await expect(amount).toHaveValue("1500.5");

  await amount.selectText();
  await page.keyboard.type("1000000000000");
  await expect(error(page)).toHaveCount(0);
  await expect.poll(() => inUrl(page)).toBe("1000000000000");
  await amount.blur();
  await expect(amount).toHaveValue("1,000,000,000,000");
  await amount.focus();
  await page.keyboard.press("End");
  await page.keyboard.type("0");
  await expect(error(page)).toHaveText(/^Enter an amount from 1 to /);
});

for (const [typed, message] of [
  ["abc", /^Enter an amount from 1 to /],
  ["15,5", "Use a dot for decimals, e.g. 0.5."],
  ["15.000", "Write thousands without dots, e.g. 15000 or 15,000."],
] as const)
  test(`"${typed}" still gets its message, and coming back keeps the text`, async ({
    page,
  }) => {
    await open(page, "/", "9000");
    const amount = amountField(page);
    await amount.focus();
    await amount.selectText();
    await page.keyboard.type(typed);
    await expect(error(page)).toHaveText(message);
    await page.waitForTimeout(600);
    expect(inUrl(page)).toBe("9000");
    await amount.blur();
    await amount.focus();
    await expect(amount).toHaveValue(typed);
    await expect(error(page)).toHaveText(message);
  });

test("Edit in the sticky bar opens the plain number", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones");
  await open(page, "/", "9000");
  await page.evaluate(() => window.scrollTo(0, 1500));
  await page.getByRole("button", { name: /^Edit/ }).click();
  const amount = amountField(page);
  await expect(amount).toBeFocused();
  await expect(amount).toHaveValue("9000");
  await page.keyboard.press("End");
  await page.keyboard.type("0");
  await expect(error(page)).toHaveCount(0);
  await settledAt(page, 90000);
});
