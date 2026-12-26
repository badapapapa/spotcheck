// USD overnight rate: the federal funds effective rate, from the Federal
// Reserve Board's H.15 release (Selected Interest Rates). No key is needed.
//
// The Board publishes the whole release as one zip on the release page, so
// every run downloads all history (about 4 MB) and keeps one series. The
// address is the release page's own, not the Data Download Program's, which
// the Board is retiring in 2027.

import { inflateRawSync } from "node:zlib";
import { fetchWithRetry } from "./http.ts";
import type { RateRow } from "./schemas.ts";

export const FED_BOARD_URL =
  "https://www.federalreserve.gov/releases/h15/data/FRB_h15_xml.zip";
export const FED_BOARD_SOURCE =
  "Board of Governors of the Federal Reserve System, H.15 Selected Interest Rates, federal funds effective rate (RIFSPFF_N.D), https://www.federalreserve.gov/releases/h15/";

const XML_NAME = "H15_data.xml";
// The daily series, which has a value for every calendar day.
const SERIES = "RIFSPFF_N.D";
// The file is about 71 MB unzipped; refuse anything far larger.
const MAX_XML_BYTES = 300_000_000;

const changed = (what: string) =>
  new Error(`Federal Reserve Board H.15 file has changed: ${what}`);

/**
 * Reads one file out of a zip, using only Node's own zlib. A zip ends with a
 * directory that lists each file's name, sizes and position.
 */
export function unzipEntry(zip: Buffer, name: string): Buffer {
  // The end record is 22 bytes, plus an optional comment of up to 65,535.
  const end = zip.lastIndexOf("PK\u0005\u0006", undefined, "latin1");
  if (end < 0 || end + 22 > zip.length) throw changed("not a zip file");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50)
      throw changed("the zip's directory is damaged");
    const method = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    if (zip.toString("utf8", at + 46, at + 46 + nameLength) !== name) {
      at +=
        46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
      continue;
    }
    if (method !== 8 || local + 30 > zip.length)
      throw changed(`${name} is stored in an unexpected way`);
    // The file's own header repeats the name and has its own extra field.
    const start =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = inflateRawSync(zip.subarray(start, start + packed), {
      maxOutputLength: MAX_XML_BYTES,
    });
    // A cut-off or damaged file must not pass as a shorter history.
    if (data.length !== size) throw changed(`${name} is incomplete`);
    return data;
  }
  throw changed(`${name} is missing from the zip`);
}

const attribute = (tag: string, name: string) =>
  new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];

/** Every published day of the series, as decimals (4.14 → 0.0414). */
export function parseH15(xml: string): RateRow[] {
  const nameAt = xml.indexOf(`SERIES_NAME="${SERIES}"`);
  if (nameAt < 0) throw changed(`series ${SERIES} is missing`);
  const tag = xml.slice(xml.lastIndexOf("<", nameAt), xml.indexOf(">", nameAt));
  if (
    attribute(tag, "UNIT") !== "Percent:_Per_Year" ||
    attribute(tag, "UNIT_MULT") !== "1"
  )
    throw changed(`${SERIES} is no longer in percent per year`);
  const close = xml.indexOf("</kf:Series>", nameAt);
  if (close < 0) throw changed(`${SERIES} has no end`);

  const observations = xml.slice(nameAt, close).split("<frb:Obs ").slice(1);
  if (observations.length === 0) throw changed(`${SERIES} has no rows`);
  return observations.flatMap((text): RateRow[] => {
    const date = attribute(text, "TIME_PERIOD");
    const value = attribute(text, "OBS_VALUE");
    const status = attribute(text, "OBS_STATUS");
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || value === undefined)
      throw changed(`unreadable row "${text.trim().slice(0, 80)}"`);
    // Not calculated, not available, no data: no observation, never zero.
    if (status === "NC" || status === "NA" || status === "ND") return [];
    if (status !== "A") throw changed(`unknown status "${status}" on ${date}`);
    if (!/^-?\d+(\.\d+)?$/.test(value))
      throw changed(`bad value "${value}" on ${date}`);
    return [[date, Number((Number(value) / 100).toFixed(8))]];
  });
}

export async function fetchFedFunds(
  from: string,
  to: string,
): Promise<RateRow[]> {
  const res = await fetchWithRetry(FED_BOARD_URL);
  const zip = Buffer.from(await res.arrayBuffer());
  const rows = parseH15(unzipEntry(zip, XML_NAME).toString("utf8"));
  return rows.filter(([date]) => date >= from && date <= to);
}
