// Strict ISO-8601 parsing for machine-supplied dates (Push API).
// Date.parse() is far too forgiving: "1" becomes year 2001, "2027-02-30" becomes March 2,
// and "09/01/2027" depends on the server's timezone. CI pipelines need predictable behaviour.

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|([+-])(\d{2}):(\d{2}))$/;

export const MIN_YEAR = 1970;
export const MAX_YEAR = 2200;

function isRealCalendarDate(year, month, day) {
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Accepts only:
 *   YYYY-MM-DD                          (interpreted as 00:00:00 UTC)
 *   YYYY-MM-DDTHH:mm[:ss[.fff]](Z|±HH:mm) (an explicit timezone is mandatory)
 * Returns a Date, or null when the value is not a valid, unambiguous ISO-8601 date.
 */
export function parseStrictIsoDate(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();

  const dateOnly = DATE_ONLY.exec(input);
  if (dateOnly) {
    const [, y, m, d] = dateOnly.map(Number);
    if (!isRealCalendarDate(y, m, d)) return null;
    return new Date(Date.UTC(y, m - 1, d));
  }

  const dateTime = DATE_TIME.exec(input);
  if (dateTime) {
    const y = Number(dateTime[1]);
    const mo = Number(dateTime[2]);
    const d = Number(dateTime[3]);
    const h = Number(dateTime[4]);
    const mi = Number(dateTime[5]);
    const s = dateTime[6] === undefined ? 0 : Number(dateTime[6]);
    if (!isRealCalendarDate(y, mo, d) || h > 23 || mi > 59 || s > 59) return null;
    if (dateTime[8] !== undefined && (Number(dateTime[9]) > 23 || Number(dateTime[10]) > 59)) {
      return null;
    }
    const parsed = new Date(input);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
}
