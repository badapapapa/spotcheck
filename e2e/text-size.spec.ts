import { expect, test, type Page } from "@playwright/test";

// Text follows the phone's text-size setting through one unit, --u
// (app/globals.css). Chromium on a computer can't change that setting, so
// these tests set the unit. The real settings are checked on simulators.

const Q = "c=USD&a=9000&s=2026-10-17&d=2027-08-01";
const PAGES = [`/?${Q}`, `/advanced?${Q}`, `/how-it-works?${Q}`];

async function open(page: Page, url: string, unit?: string) {
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  if (unit)
    await page.evaluate(
      (u) => document.documentElement.style.setProperty("--u", u),
      unit,
    );
  await page.waitForLoadState("networkidle");
}

test("at the default setting the sizes are the ones in DESIGN.md", async ({
  page,
  isMobile,
}) => {
  await open(page, PAGES[0]!);
  const size = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return `${s.fontSize} / ${s.lineHeight}`;
      });
  expect(await size("body")).toBe("16px / 25px");
  expect(await size("h1")).toBe(isMobile ? "30px / 34px" : "60px / 64px");
  expect(await size("footer .t-small")).toBe("14px / 20px");
});

// Phones upright and on their side, then an iPad both ways.
const SCREENS = [
  [320, 568],
  [375, 667],
  [390, 844],
  [411, 914],
  [568, 320],
  [667, 375],
  [844, 390],
  [914, 411],
  [820, 1180],
  [1180, 820],
] as const;

for (const [width, height] of SCREENS)
  for (const url of PAGES)
    test(`${width}×${height}, largest text: ${url.split("?")[0]} fits`, async ({
      browser,
    }, info) => {
      test.skip(
        !info.project.name.startsWith("mobile"),
        "sizes set by the test",
      );
      const context = await browser.newContext({
        viewport: { width, height },
        isMobile: true,
        hasTouch: true,
      });
      const page = await context.newPage();
      await open(page, url, "2px");
      await expect(page.locator(".skeleton")).toHaveCount(0);
      const body = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.body).fontSize),
      );
      expect(body).toBe(32);
      // The screen's own width: innerWidth grows with a page that is too wide.
      const found = await page.evaluate((screenWidth) => {
        const wide = document.documentElement.scrollWidth;
        const out: string[] = [];
        if (wide > screenWidth) out.push(`page is ${wide}px wide`);
        for (const el of document.querySelectorAll<HTMLElement>(
          "main *, nav *, header *, footer *",
        )) {
          const own = [...el.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent!.trim(),
          );
          if (!own || el.closest("svg, .sr-only, [aria-hidden=true]")) continue;
          const box = el.getBoundingClientRect();
          if (!box.width || !box.height || !el.checkVisibility()) continue;
          const name = `${el.tagName} "${el.textContent!.trim().slice(0, 40)}"`;
          if (box.right > screenWidth + 1 || box.left < -1)
            out.push(`${name} leaves the screen`);
          const s = getComputedStyle(el);
          if (
            s.overflow !== "visible" &&
            (el.scrollHeight > el.clientHeight + 2 ||
              el.scrollWidth > el.clientWidth + 2)
          )
            out.push(`${name} is cut off`);
        }
        // A hint inside an empty field shows whole.
        const pen = document.createElement("canvas").getContext("2d")!;
        for (const field of document.querySelectorAll<HTMLInputElement>(
          "input[placeholder]",
        )) {
          const s = getComputedStyle(field);
          pen.font = `${s.fontSize} ${s.fontFamily}`;
          const room =
            field.clientWidth -
            parseFloat(s.paddingLeft) -
            parseFloat(s.paddingRight);
          if (
            field.checkVisibility() &&
            pen.measureText(field.placeholder).width > room
          )
            out.push(`the hint "${field.placeholder}" is cut off`);
        }
        // A legend inside a chart leaves the chart its room.
        for (const plot of document.querySelectorAll(
          ".recharts-cartesian-grid",
        )) {
          const h = plot.getBoundingClientRect().height;
          if (h < 80) out.push(`a chart is squeezed to ${Math.round(h)}px`);
        }
        // Each conversion's rate starts in one column.
        for (const list of document.querySelectorAll("main ul")) {
          const starts = [...list.querySelectorAll("li.grid")]
            .filter((li) => li.checkVisibility())
            .map((li) =>
              Math.round(li.children[1]!.getBoundingClientRect().left),
            );
          if (new Set(starts).size > 1)
            out.push(`a list's second column starts at ${starts.join(", ")}`);
        }
        // No two pieces of text drawn over each other, charts included.
        const texts: { node: Node; text: string; r: DOMRect }[] = [];
        const walker = document.createTreeWalker(
          document.querySelector("main")!,
          NodeFilter.SHOW_TEXT,
        );
        while (walker.nextNode()) {
          const el = walker.currentNode.parentElement!;
          const text = walker.currentNode.textContent!.trim();
          if (
            !text ||
            el.closest(".sr-only") ||
            // Closed (.short-line, .full-lines): in the page, not drawn.
            !el.getBoundingClientRect().height ||
            !el.checkVisibility({ visibilityProperty: true })
          )
            continue;
          const range = document.createRange();
          range.selectNodeContents(walker.currentNode);
          for (const r of range.getClientRects())
            if (r.width > 2)
              texts.push({
                node: walker.currentNode,
                text: text.slice(0, 30),
                r,
              });
        }
        for (let i = 0; i < texts.length; i++)
          for (let j = i + 1; j < texts.length; j++) {
            const [a, b] = [texts[i]!, texts[j]!];
            if (a.node === b.node) continue;
            const w =
              Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const h =
              Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            // Line boxes of neighbouring lines may share a few pixels.
            if (w > 3 && h > 0.4 * Math.min(a.r.height, b.r.height))
              out.push(`"${a.text}" is drawn over "${b.text}"`);
          }
        // An amount stays in one piece. (At 320px a wide one breaks after its
        // comma, as it already did: see Breakable.)
        for (const f of screenWidth < 375
          ? []
          : document.querySelectorAll(".figure"))
          if (
            f.checkVisibility() &&
            f.getClientRects()[0]!.height >
              1.7 * parseFloat(getComputedStyle(f).lineHeight)
          )
            out.push(`the figure ${f.textContent} is split`);
        return out;
      }, width);
      expect(found).toEqual([]);
      // The disclaimer is on screen, whole.
      const said = page.getByTestId("header-disclaimer");
      await expect(said).toBeInViewport({ ratio: 1 });
      // The bars leave most of the screen to the page, and every tab is a
      // full-size target. (Wide screens have the tabs in the header.)
      const nav = page.getByRole("navigation", { name: "Sections" });
      const bar = page.locator(".tab-bar");
      if (width < 1024) {
        const header = (await page.locator(".header-bar").boundingBox())!;
        const tabs = (await bar.boundingBox())!;
        expect(tabs.height).toBeLessThanOrEqual(80);
        expect(header.height + tabs.height).toBeLessThanOrEqual(
          Math.max(160, height * 0.4),
        );
      }
      for (const link of await nav
        .filter({ visible: true })
        .getByRole("link")
        .all()) {
        const box = (await link.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      await context.close();
    });

for (const [width, height] of [
  [320, 568],
  [375, 667],
  [390, 844],
  [411, 914],
] as const)
  test(`${width}×${height}, largest text: the amount, Edit bar and tabs work`, async ({
    browser,
  }, info) => {
    test.skip(!info.project.name.startsWith("mobile"), "sizes set by the test");
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await open(page, PAGES[0]!, "2px");
    const amount = page.getByLabel("Amount needed (USD)");
    const whole = (name: string) =>
      page
        .getByLabel(name)
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);

    // Typing works, and a million shows whole in its field.
    await amount.tap();
    await amount.fill("1000000");
    await expect(page.getByTestId("results-status")).toHaveText(
      "Results updated for USD 1,000,000.",
    );
    expect(await whole("Amount needed (USD)")).toBe(true);
    expect(await whole("Needed by")).toBe(true);
    await amount.fill("15000");
    await amount.blur();
    await expect(page).toHaveURL(/a=15000/);

    // Scrolled down, the bar shows the whole plan, the disclaimer and Edit.
    await page.getByTestId("summary").scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy(0, innerHeight));
    const bar = page.locator(".summary-bar");
    await expect(bar).toBeVisible();
    await expect(page.getByTestId("bar-disclaimer")).toBeInViewport({
      ratio: 1,
    });
    const plan = bar.getByText("USD 15,000 by 1 Aug 2027");
    expect(await plan.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    const inBar = await bar.evaluate((el, screenWidth) => {
      const outer = el.getBoundingClientRect();
      return [...el.querySelectorAll("p, button")].every((child) => {
        const r = child.getBoundingClientRect();
        return (
          r.top >= outer.top - 1 &&
          r.bottom <= outer.bottom + 1 &&
          r.right <= screenWidth
        );
      });
    }, width);
    expect(inBar).toBe(true);
    // The header is behind it, and none of it shows below. (At 320px it
    // takes two lines at the default size too, so 6px of it does.)
    const bottom = async (selector: string) => {
      const box = (await page.locator(selector).boundingBox())!;
      return box.y + box.height;
    };
    if (width >= 375)
      expect(await bottom(".header-bar")).toBeLessThanOrEqual(
        await bottom(".summary-bar"),
      );
    const edit = bar.getByRole("button", { name: "Edit" });
    expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await edit.tap();
    await expect(amount).toBeInViewport({ ratio: 1 });
    await expect(bar).toBeHidden();

    // The tabs keep the plan.
    await page
      .locator(".tab-bar")
      .getByRole("link", { name: "Hedging (USD)" })
      .tap();
    await expect(page).toHaveURL(/\/advanced\?.*a=15000/);
    await context.close();
  });
