import { deflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FED_BOARD_SOURCE,
  FED_BOARD_URL,
  fetchFedFunds,
  parseH15,
  unzipEntry,
} from "../fed-board.ts";
import { runPipeline, type PipelineDeps } from "../pipeline.ts";
import type { RateRow, SoraRow } from "../schemas.ts";
import {
  FAKE_TODAY,
  fakeFiles,
  fakeHomeDates,
  fakeReadJson,
  reserveFx,
} from "./fake-store.ts";

// The same shape as the Board's file, with a neighbouring weekly series that
// must not be picked up.
const obs = (date: string, value: string, status = "A") =>
  `      <frb:Obs OBS_STATUS="${status}" OBS_VALUE="${value}" TIME_PERIOD="${date}" />\n`;
const series = (name: string, rows: string, unit = "Percent:_Per_Year") =>
  `<kf:Series CURRENCY="NA" FREQ="8" INSTRUMENT="FF" MATURITY="O" SERIES_NAME="${name}" UNIT="${unit}" UNIT_MULT="1">\n<frb:Annotations></frb:Annotations>\n${rows}</kf:Series>\n`;
const file = (rows: string, unit?: string) =>
  `<?xml version="1.0"?>\n${series("RIFSPFF_N.WW", obs("2026-09-02", "9.99"))}${series("RIFSPFF_N.D", rows, unit)}${series("RIFSPFF_N.M", obs("2026-09-30", "8.88"))}`;

/** A zip with one deflated file, built the way unzipEntry reads it. */
function zip(name: string, text: string): Buffer {
  const data = Buffer.from(text);
  const packed = deflateRawSync(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  const directory = Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50, 0);
  directory.writeUInt16LE(8, 10);
  directory.writeUInt32LE(packed.length, 20);
  directory.writeUInt32LE(data.length, 24);
  directory.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + packed.length, 16);
  return Buffer.concat([
    local,
    Buffer.from(name),
    packed,
    directory,
    Buffer.from(name),
    end,
  ]);
}

const stubDownload = (body: Buffer | string, status = 200) => {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () =>
      new Response(typeof body === "string" ? body : new Uint8Array(body), {
        status,
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe("parseH15", () => {
  it("reads the daily series only, weekends included, as decimals", () => {
    const xml = file(
      obs("2026-09-04", "4.33") +
        obs("2026-09-05", "4.33") +
        obs("2026-09-06", "0.07"),
    );
    expect(parseH15(xml)).toEqual([
      ["2026-09-04", 0.0433],
      ["2026-09-05", 0.0433],
      ["2026-09-06", 0.0007],
    ]);
  });

  it("treats missing values as no observation, never zero", () => {
    const xml = file(
      obs("2026-09-01", "4.33") +
        obs("2026-09-02", "-9999", "ND") +
        obs("2026-09-03", "-9999", "NA") +
        obs("2026-09-04", "-9999", "NC") +
        obs("2026-09-05", "0.00"),
    );
    expect(parseH15(xml)).toEqual([
      ["2026-09-01", 0.0433],
      ["2026-09-05", 0],
    ]);
  });

  it.each([
    [
      "the series is gone",
      series("RIFSPFF_N.M", obs("2026-09-30", "4.33")),
      /RIFSPFF_N\.D is missing/,
    ],
    [
      "the unit changes",
      file(obs("2026-09-01", "433"), "Basis_Points"),
      /no longer in percent/,
    ],
    ["the series is empty", file(""), /has no rows/],
    [
      "the file is cut off",
      file(obs("2026-09-01", "4.33"))
        .split("</kf:Series>")
        .slice(0, 2)
        .join("</kf:Series>"),
      /has no end/,
    ],
    [
      "a value has a new name",
      file('<frb:Obs OBS_STATUS="A" RATE="4.33" TIME_PERIOD="2026-09-01" />'),
      /unreadable row/,
    ],
    ["dates change format", file(obs("01/09/2026", "4.33")), /unreadable row/],
    ["a value isn't a number", file(obs("2026-09-01", "n.a.")), /bad value/],
    ["a value is blank", file(obs("2026-09-01", "")), /bad value/],
    [
      "a new status appears",
      file(obs("2026-09-01", "4.33", "E")),
      /unknown status/,
    ],
  ])("fails loudly if %s", (_what, xml, message) => {
    expect(() => parseH15(xml)).toThrow(message);
  });
});

describe("unzipEntry", () => {
  const good = zip("H15_data.xml", "hello");

  it("reads the named file", () => {
    expect(unzipEntry(good, "H15_data.xml").toString()).toBe("hello");
  });

  it("fails loudly on anything else", () => {
    expect(() => unzipEntry(Buffer.from("<html>Error</html>"), "x")).toThrow(
      /not a zip file/,
    );
    expect(() => unzipEntry(good, "H15_new.xml")).toThrow(/missing from/);
    const short = Buffer.from(good);
    short.writeUInt32LE(99, good.length - 22 - 12 - 46 + 24);
    expect(() => unzipEntry(short, "H15_data.xml")).toThrow(/incomplete/);
  });
});

describe("fetchFedFunds", () => {
  it("asks the Board once, with no key, and keeps the days asked for", async () => {
    const fetch = stubDownload(
      zip(
        "H15_data.xml",
        file(
          obs("2026-09-01", "4.31") +
            obs("2026-09-02", "4.32") +
            obs("2026-09-03", "4.33"),
        ),
      ),
    );
    expect(await fetchFedFunds("2026-09-02", "2026-09-02")).toEqual([
      ["2026-09-02", 0.0432],
    ]);
    expect(fetch.mock.calls.map((c) => c[0])).toEqual([FED_BOARD_URL]);
  });
});

describe("the pipeline with the Board's file", () => {
  /** The real fetcher, with every other source served from the fixture. */
  function setup(source = FED_BOARD_SOURCE) {
    const files = fakeFiles();
    const dff = files.get("rates/USD-DFF.json") as {
      rows: RateRow[];
      source: string;
    };
    dff.source = source;
    const sora = (files.get("rates/SORA.json") as { rows: SoraRow[] }).rows;
    const written = new Map<string, string>();
    const d: PipelineDeps = {
      today: FAKE_TODAY,
      full: false,
      fetchFx: reserveFx(files),
      fetchEcbCrosses: reserveFx(files),
      fetchHomeDates: fakeHomeDates,
      fetchSora: async (from) => sora.filter((r) => r[0] >= from),
      fetchFedFunds,
      readJson: fakeReadJson(files),
      writeIfChanged: (path, content) => {
        written.set(path, content);
        return true;
      },
      log: () => {},
    };
    const rates = () =>
      JSON.parse(written.get("rates/USD-DFF.json")!) as {
        source: string;
        rows: RateRow[];
      };
    return { d, written, rates, committed: dff.rows };
  }
  const month = (value: string, days = 30) =>
    file(
      Array.from({ length: days }, (_, i) =>
        obs(`2026-09-${String(i + 1).padStart(2, "0")}`, value),
      ).join(""),
    );

  it("updates recent days and credits the Board", async () => {
    stubDownload(zip("H15_data.xml", month("4.34")));
    const { d, rates } = setup();
    await runPipeline(d);
    expect(rates().source).toBe(FED_BOARD_SOURCE);
    // 14 days before the last committed date are re-read; older rows stay.
    expect(rates().rows[0]).toEqual(["2026-09-01", 0.0433]);
    expect(rates().rows.at(-1)).toEqual(["2026-09-30", 0.0434]);
  });

  it("keeps no row that came from another source", async () => {
    stubDownload(zip("H15_data.xml", month("4.34")));
    const { d, rates } = setup("some other source");
    await runPipeline(d);
    expect(new Set(rates().rows.map((r) => r[1]))).toEqual(new Set([0.0434]));
  });

  it.each([
    [
      "the download fails",
      "",
      404,
      /HTTP 404 from https:\/\/www\.federalreserve\.gov/,
    ],
    ["a web page comes back", "<html>Error</html>", 200, /not a zip file/],
    ["the format changes", zip("H15_data.xml", "<new/>"), 200, /is missing/],
    [
      "the history is shorter",
      zip("H15_data.xml", month("4.33", 20)),
      200,
      /USD-DFF would end on 2026-09-20, before its committed last date 2026-09-30/,
    ],
  ])("writes nothing if %s", async (_what, body, status, message) => {
    stubDownload(body, status);
    const { d, written } = setup();
    await expect(runPipeline(d)).rejects.toThrow(message);
    expect(written.size).toBe(0);
  });

  it("holds the shorter-history guard on a rebuild from a new source too", async () => {
    stubDownload(zip("H15_data.xml", month("4.33", 20)));
    const { d, written } = setup("some other source");
    await expect(runPipeline(d)).rejects.toThrow(/USD-DFF would end on/);
    expect(written.size).toBe(0);
  });
});
