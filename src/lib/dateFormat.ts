import { format, isValid } from "date-fns";
import { enUS } from "date-fns/locale/en-US";
import { ja } from "date-fns/locale/ja";

/** Format epoch milliseconds in the app's language, or "" when out of the valid date range. */
function formatTimestamp(timestamp: number, pattern: string, language: string) {
  // format() throws on an invalid date, which would break rendering
  if (!isValid(timestamp)) return "";
  return format(timestamp, pattern, {
    locale: language.startsWith("ja") ? ja : enUS,
  });
}

/** Date only, e.g. "Jan 2, 2027" / "2027/01/02". */
export function formatDate(timestamp: number, language: string): string {
  return formatTimestamp(timestamp, "PP", language);
}

/** Date and time, e.g. "Jan 2, 2027, 9:05:07 AM" / "2027/01/02 9:05:07". */
export function formatDateTime(timestamp: number, language: string): string {
  return formatTimestamp(timestamp, "PPpp", language);
}
