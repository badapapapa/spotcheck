import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSora, parseMasCsv } from "../mas.ts";

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");

describe("parseMasCsv", () => {
  it("parses value dates, publication dates and percentages as decimals", () => {
    const rows = parseMasCsv(fixture("mas-sora-2020-08.csv"));
    expect(rows).toHaveLength(20);
    expect(rows[0]).toEqual([
      "2020-08-03",
      "2020-08-04",
      0.001313,
      0.000899,
      0.000816,
      0.003054,
    ]);
    // Month and year are blank on later rows and must carry forward.
    expect(rows.at(-1)?.[0]).toBe("2020-08-31");
    expect(rows.at(-1)?.[1]).toBe("2020-09-01");
  });

  it("maps '-' (not yet published) to null, not zero", () => {
    const rows = parseMasCsv(fixture("mas-sora-2005-07.csv"));
    expect(rows[0]).toEqual([
      "2005-07-01",
      "2005-07-04",
      0.017998,
      null,
      null,
      null,
    ]);
  });

  it("fails loudly if MAS changes the columns", () => {
    const csv = fixture("mas-sora-2020-08.csv").replace(
      "SORA,Compound",
      "SORA,Other",
    );
    expect(() => parseMasCsv(csv)).toThrow(/unexpected columns/);
  });
});

describe("fetchSora in the first days of a new year", () => {
  const CSV_2026 = fixture("mas-sora-2020-08.csv")
    .replaceAll("2020", "2026")
    .replace(/Aug/g, "Dec");
  const NO_RESULTS =
    '<div id="ContentPlaceHolder1_NoResultsFoundPanel" class="error">No Results Found</div>';
  const YEARS = ["2025", "2026", "2027"];

  /** The real form, offering `years`. */
  const form = (years: string[]) =>
    fixture("mas-form.html").replace(
      /(<select\s+name="[^"]*(?:Start|End)YearDropDownList"[^>]*>)[\s\S]*?<\/select>/g,
      (_, open: string) =>
        `${open}${years.map((y) => `<option value="${y}">${y}</option>`).join("")}</select>`,
    );

  /** Fakes MAS. `replies` maps a year to the page it gets, or null for CSV. */
  function fakeMas(replies: Record<string, string | null>, years = YEARS) {
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const html = { headers: { "content-type": "text/html" } };
        if (init?.method !== "POST") return new Response(form(years), html);
        const year = (init.body as URLSearchParams).get(
          "ctl00$ContentPlaceHolder1$EndYearDropDownList",
        )!;
        asked.push(year);
        const page = replies[year];
        return page == null
          ? new Response(CSV_2026, { headers: { "content-type": "text/csv" } })
          : new Response(page, html);
      }),
    );
    return asked;
  }
  const log = () => vi.spyOn(console, "log").mockImplementation(() => {});

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("skips the new year, with one log line, when MAS has no results yet", async () => {
    for (const today of ["2027-01-01", "2027-01-10"]) {
      const lines = log();
      fakeMas({ "2026": null, "2027": NO_RESULTS });
      expect(await fetchSora("2026-12-01", today)).toHaveLength(20);
      expect(lines.mock.calls).toEqual([
        [expect.stringMatching(/skipping 2027.*no results/)],
      ]);
      vi.restoreAllMocks();
    }
  });

  it("skips the new year when MAS doesn't offer it yet", async () => {
    const lines = log();
    const asked = fakeMas({ "2026": null }, ["2025", "2026"]);
    expect(await fetchSora("2026-12-01", "2027-01-02")).toHaveLength(20);
    expect(asked).toEqual(["2026"]);
    expect(lines).toHaveBeenCalledTimes(1);
  });

  it("still fails on a page it doesn't know", async () => {
    fakeMas({ "2026": null, "2027": "<html>Error</html>" });
    await expect(fetchSora("2026-12-01", "2027-01-02")).rejects.toThrow(
      /instead of CSV/,
    );
  });

  it("still fails from 11 January", async () => {
    fakeMas({ "2026": null, "2027": NO_RESULTS });
    await expect(fetchSora("2026-12-01", "2027-01-11")).rejects.toThrow(
      /no results/,
    );
    fakeMas({ "2026": null, "2027": "<html>Error</html>" });
    await expect(fetchSora("2026-12-01", "2027-01-11")).rejects.toThrow(
      /instead of CSV/,
    );
    fakeMas({ "2026": null }, ["2025", "2026"]);
    await expect(fetchSora("2026-12-01", "2027-01-11")).rejects.toThrow(
      /doesn't offer 2027/,
    );
  });

  it("still fails when the year before fails or isn't asked for", async () => {
    for (const page of [NO_RESULTS, "<html>Error</html>"]) {
      fakeMas({ "2026": page, "2027": NO_RESULTS });
      await expect(fetchSora("2026-12-01", "2027-01-02")).rejects.toThrow(
        /MAS/,
      );
    }
    fakeMas({ "2027": NO_RESULTS });
    await expect(fetchSora("2027-01-01", "2027-01-02")).rejects.toThrow(
      /no results/,
    );
  });
});
