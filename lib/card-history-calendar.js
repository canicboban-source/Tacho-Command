// Display/report-only calendar index. Absence of a card entry is unknown, never REST.
const DAY_MS = 86400000;
export function calendarHistoryRows(days, { maxDays = 10000 } = {}) {
  const valid = new Map();
  for (const day of Array.isArray(days) ? days : []) {
    const dateIso = day?.dateIso;
    if (typeof dateIso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) continue;
    const time = Date.parse(dateIso + "T00:00:00.000Z");
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== dateIso) continue;
    if (!valid.has(dateIso)) valid.set(dateIso, day);
  }
  if (!valid.size) return Object.freeze([]);
  const dates = [...valid.keys()].sort();
  const first = Date.parse(dates[0] + "T00:00:00.000Z");
  const last = Date.parse(dates.at(-1) + "T00:00:00.000Z");
  const count = Math.floor((last - first) / DAY_MS) + 1;
  if (!Number.isSafeInteger(count) || count > maxDays) {
    // Unexpectedly broad time spans must never create a huge artificial calendar.
    return Object.freeze(dates.reverse().map(dateIso => Object.freeze({
      dateIso, status: "recorded", day: valid.get(dateIso),
    })));
  }
  const rows = [];
  for (let cursor = last; cursor >= first; cursor -= DAY_MS) {
    const dateIso = new Date(cursor).toISOString().slice(0, 10);
    const day = valid.get(dateIso) ?? null;
    rows.push(Object.freeze({ dateIso, status: day ? "recorded" : "no_data", day }));
  }
  return Object.freeze(rows);
}
