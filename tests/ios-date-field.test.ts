import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Ticket 09. Only Safari on a real iPhone or iPad (or its simulator) has the
// bug, so this guards the rule itself: a browser test can't see it.
const css = readFileSync(
  new URL("../app/globals.css", import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

describe("date fields on iPhone and iPad", () => {
  // Only iPhones and iPads support -webkit-touch-callout.
  const block = css.match(
    /@supports \(-webkit-touch-callout: none\) \{([\s\S]*?\})\s*\}/,
  )?.[1];

  it("drop the system look, so they size like the boxes around them", () => {
    expect(block).toMatch(
      /\.field-input\[type="date"\] \{\s*appearance: none;/,
    );
  });

  it("keep it in every other browser", () => {
    const rest = css.replace(block ?? "", "");
    expect(rest).not.toMatch(/type="date"\][^:{]*\{[^}]*appearance/);
  });
});
