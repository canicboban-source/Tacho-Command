// Standard Article 7 screen: 45 minutes, or >=15 followed by >=30.
// Local discontinuities/gaps stop inference; this is not a full compliance verdict.
import { coversActivityRange } from './card-coverage.js';

// Article 7 also lets a crew member take the 45 minutes in a vehicle driven by a colleague.
// The card shows who was the passenger, not whether they were assisting, so such a break
// makes an exceedance "possible" (review) instead of certain.
export function analyzeCardBreaks(days = [], { cutoffIso, recordsMissing = false } = {}) {
  const strict = screenCardBreaks(days, cutoffIso, false);
  const withCrewBreaks = screenCardBreaks(days, cutoffIso, true).findings;
  const at = (date, minute) => Date.parse(date + 'T00:00:00Z') / 60000 + minute;
  const findings = strict.findings.map((finding) => {
    const from = at(finding.startDate, finding.startMinute), to = at(finding.date, finding.endMinute);
    const minimumExcessMinutes = withCrewBreaks
      .filter((other) => at(other.startDate, other.startMinute) < to && at(other.date, other.endMinute) > from)
      .reduce((sum, other) => sum + other.excessMinutes, 0);
    return { ...finding, minimumExcessMinutes, status: minimumExcessMinutes > 0 ? 'exceedance' : 'review' };
  });
  return { findings, incomplete: strict.incomplete || recordsMissing };
}

function screenCardBreaks(days, cutoffIso, crewBreaks) {
  const findings = [];
  let incomplete = false, previous = null, drive = 0, firstPart = false;
  let rest = 0, breakRun = 0, restApplied = false, start = null, finding = null;
  const reset = () => { drive = 0; firstPart = false; start = null; finding = null; };
  const countSplit = () => { if (!restApplied && rest >= 15 && drive > 0) firstPart = true; };
  for (const day of [...days].sort((a,b) => String(a.dateIso).localeCompare(String(b.dateIso)))) {
    const base = Date.parse(day.dateIso + 'T00:00:00Z') / 60000;
    const segments = day.segments ?? [];
    let end = -1;
    const invalid = !Number.isFinite(base) || segments.some(s => {
      const bad = !Number.isInteger(s.startMinute) || !Number.isInteger(s.endMinute)
        || s.startMinute < end || s.startMinute < 0 || s.endMinute > 1440
        || s.endMinute <= s.startMinute || s.minutes !== s.endMinute - s.startMinute;
      end = s.endMinute;
      return bad;
    });
    if (invalid) { incomplete = true; reset(); previous = null; rest = 0; breakRun = 0; restApplied = false; continue; }
    const cutoff = Date.parse(cutoffIso ?? '') / 60000;
    const expectedEnd = Number.isFinite(cutoff) ? Math.min(1440, Math.floor(cutoff - base)) : 1440;
    if (!coversActivityRange(segments, 0, expectedEnd)) incomplete = true;
    for (const s of segments) {
      const at = base + s.startMinute;
      if (previous !== at) {
        if (previous !== null) incomplete = true;
        reset(); rest = 0; breakRun = 0; restApplied = false;
      }
      previous = base + s.endMinute;
      const passenger = crewBreaks && s.crewPassenger === true && s.kind === 'availability';
      if (s.kind === 'rest' || passenger) {
        // Passenger time counts only toward one uninterrupted 45 min, never toward 15 + 30.
        if (passenger) { countSplit(); rest = 0; } else rest += s.minutes;
        breakRun += s.minutes;
        if (!restApplied && (breakRun >= 45 || (firstPart && rest >= 30))) {
          reset(); restApplied = true;
        }
        continue;
      }
      countSplit();
      rest = 0; breakRun = 0; restApplied = false;
      if (!['drive','work','availability'].includes(s.kind)) { incomplete = true; reset(); continue; }
      if (s.kind !== 'drive') continue;
      start ??= {date: day.dateIso, minute: s.startMinute};
      drive += s.minutes;
      if (drive > 270) {
        if (!finding) {
          finding = {startDate: start.date, startMinute: start.minute, date: day.dateIso,
            endMinute: s.endMinute, drivingMinutes: drive, excessMinutes: drive - 270};
          findings.push(finding);
        } else Object.assign(finding, {date: day.dateIso, endMinute: s.endMinute,
          drivingMinutes: drive, excessMinutes: drive - 270});
      }
    }
  }
  return {findings: findings.reverse(), incomplete};
}
