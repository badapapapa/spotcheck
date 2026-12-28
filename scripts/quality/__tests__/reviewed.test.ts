import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { QualityFlag } from "../../../lib/quality.ts";
import { DATA_DIR } from "../../fetch/io.ts";
import { KNOWN_ANOMALIES } from "../../fetch/known-anomalies.ts";
import {
  checkFx,
  dropUpstreamErrors,
  FxFileSchema,
  type KnownAnomaly,
} from "../../fetch/schemas.ts";
import { allFeatures } from "../detect.ts";
import type { Series } from "../features.ts";
import { nightly } from "../run.ts";

// "reviewed": someone checked the day, the data is right, and the flag
// closes. It must close that one flag and nothing else.

const DAY = "2026-12-03";
const review: KnownAnomaly = {
  series: "SGD-ISK",
  date: DAY,
  kind: "reviewed",
  flag: "stale",
  note: "test",
};
const flag = (over: Partial<QualityFlag> = {}): QualityFlag => ({
  currency: "ISK",
  date: DAY,
  kind: "stale",
  severity: "soft",
  move: 0,
  z: 0,
  peerZ: null,
  score: null,
  ...over,
});
const none = new Map();
const openAfter = (open: QualityFlag[], known: KnownAnomaly[]) =>
  nightly(none, { checkedThrough: "2026-12-28", open }, { known }).file.open;

/** Flat for three days ending on `DAY`, or 100 times too big that day. */
function isk(kind: "stale" | "unit") {
  const dates = ["2026-11-30", "2026-12-01", "2026-12-02", DAY];
  const s: Series = {
    code: "ISK",
    dates,
    values:
      kind === "stale" ? [0.0102, 0.0103, 0.0103, 0.0103] : [1, 1, 1, 100],
  };
  return allFeatures([s]);
}

describe("reviewed: the data is right", () => {
  it("closes the open flag it names", () => {
    expect(openAfter([flag()], [])).toHaveLength(1);
    expect(openAfter([flag()], [review])).toEqual([]);
  });

  it("doesn't raise that flag again", () => {
    const prev = { checkedThrough: DAY, open: [] };
    const raised = (known: KnownAnomaly[]) =>
      nightly(isk("stale"), prev, { known }).raised.map((f) => f.kind);
    expect(raised([])).toEqual(["stale"]);
    expect(raised([review])).toEqual([]);
  });

  it("leaves other days, currencies and kinds of flag open", () => {
    const others = [
      flag({ date: "2026-12-02" }),
      flag({ date: "2026-12-04" }),
      flag({ currency: "TWD" }),
    ];
    expect(openAfter([flag(), ...others], [review])).toHaveLength(3);
    for (const kind of ["spike", "move", "outlier"] as const)
      expect(openAfter([flag({ kind })], [review])).toHaveLength(1);
  });

  it("never hides a severe flag on the same day", () => {
    const severe = flag({ kind: "unit", severity: "severe" });
    expect(openAfter([severe], [review])).toEqual([severe]);
    const r = nightly(
      isk("unit"),
      { checkedThrough: DAY, open: [] },
      { known: [review] },
    );
    expect(r.severe.map((f) => [f.date, f.kind])).toEqual([[DAY, "unit"]]);
  });

  it("keeps the day, and relaxes no check on it", () => {
    const rows: [string, number, number][] = [
      ["2026-12-02", 97.48, 1 / 97.48],
      [DAY, 50, 1 / 50],
    ];
    expect(dropUpstreamErrors("SGD-ISK", rows, [review])).toEqual(rows);
    const file = FxFileSchema.parse({
      kind: "fx",
      quote: "ISK",
      unit: "SGD per 1 ISK",
      source: "test",
      rows,
    });
    expect(checkFx(file, [review])).toEqual(checkFx(file, []));
    expect(checkFx(file, [review]).errors).toHaveLength(1);
  });
});

describe("ISK 2026-12-03", () => {
  it("is listed once, for its stale flag, and its rate is still there", () => {
    const listed = KNOWN_ANOMALIES.filter((a) => a.series === "SGD-ISK");
    expect(listed).toMatchObject([
      { date: DAY, kind: "reviewed", flag: "stale" },
    ]);
    const file = FxFileSchema.parse(
      JSON.parse(readFileSync(join(DATA_DIR, "fx", "SGD-ISK.json"), "utf8")),
    );
    const i = file.rows.findIndex((r) => r[0] === DAY);
    expect(i).toBeGreaterThan(0);
    expect(file.rows[i]![1]).not.toBe(file.rows[i - 1]![1]);
  });
});
