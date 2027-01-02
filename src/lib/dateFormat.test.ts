import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./dateFormat";

// Local time, so the expectations hold in any time zone
const timestamp = new Date(2027, 0, 2, 9, 5, 7).getTime();

describe("dateFormat", () => {
  it.each([
    ["en", "Jan 2, 2027", "Jan 2, 2027, 9:05:07 AM"],
    ["ja", "2027/01/02", "2027/01/02 9:05:07"],
    ["fr", "Jan 2, 2027", "Jan 2, 2027, 9:05:07 AM"],
  ])("formats in %s", (language, date, dateTime) => {
    expect(formatDate(timestamp, language)).toBe(date);
    expect(formatDateTime(timestamp, language)).toBe(dateTime);
  });

  it.each([Number.NaN, 1e20])("returns an empty string for %s", (invalid) => {
    expect(formatDate(invalid, "en")).toBe("");
    expect(formatDateTime(invalid, "ja")).toBe("");
  });
});
