import { analyzeCardBreaks } from './card-break-analysis.js';
import { calendarHistoryRows } from './card-history-calendar.js';

function localInstant(epochMs, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit',
    hourCycle:'h23', timeZoneName:'shortOffset',
  }).formatToParts(new Date(epochMs)).map(p => [p.type,p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minute: Number(parts.hour)*60+Number(parts.minute),
    label: `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${parts.timeZoneName}` };
}
const instant = (date, minute) => Date.parse(date+'T00:00:00Z')+minute*60000;

// Only labels are localized. Calculations always use the unprojected UTC card.
export function reviewUtcCardBreaks(card, timeZone = 'UTC') {
  const unreadableDates = card?.historyUnreadableDates ?? [], recordsLost = card?.historyRecordsLost === true;
  const analysis = analyzeCardBreaks(card?.historyDays ?? [], {
    cutoffIso: card?.lastCardReadAtIso, recordsMissing: recordsLost || unreadableDates.length > 0,
  });
  return { ...analysis, unreadableDates, recordsLost, findings: analysis.findings.map(f => {
    const start = localInstant(instant(f.startDate, f.startMinute),timeZone);
    const end = localInstant(instant(f.date,f.endMinute),timeZone);
    return {...f, startDate:start.date, startMinute:start.minute, date:end.date, endMinute:end.minute,
      startLabel:start.label, endLabel:end.label};
  }) };
}

export function exportUtcCardCsv(card, timeZone = 'UTC', saved = true) {
  const rows = [
    ['TachoCommand user overview — not official DDD'],
    ['Time zone',timeZone],
    ['Data cutoff (UTC)',card?.lastCardReadAtIso ?? ''],
    ['Stored on this device',saved ? 'yes' : 'no'],
    ['Activity','UTC start','UTC end','Local start (offset)','Local end (offset)','Elapsed minutes'],
  ];
  for (const day of card?.historyDays ?? []) for (const s of day.segments ?? []) {
    if (!Number.isInteger(s.startMinute) || !Number.isInteger(s.endMinute)) continue;
    const start = instant(day.dateIso,s.startMinute), end = instant(day.dateIso,s.endMinute);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    rows.push([s.kind,new Date(start).toISOString(),new Date(end).toISOString(),
      localInstant(start,timeZone).label,localInstant(end,timeZone).label,s.minutes]);
  }
  // Preserve all source rows, then append a separate evidence-only daily overview.
  // Never claim that missing dates are days off or that availability counts as paid work.
  rows.push([]);
  rows.push(['Daily activity overview — source records only, not verified paid working hours']);
  rows.push(['UTC date','Status','Driving minutes','Other work minutes',
    'Availability minutes','Rest minutes','Driving + other work minutes','Coverage']);
  let knownDrive = 0, knownWork = 0, knownAvailability = 0, knownRest = 0;
  let recorded = 0, missing = 0;
  const unreadable = new Set(card?.historyUnreadableDates ?? []);
  for (const dateIso of [...unreadable].sort().reverse()) {
    rows.push([dateIso,'Unreadable record','','','','','','unknown']);
  }
  if (card?.historyRecordsLost === true) rows.push(['','Damaged records, dates unknown','','','','','','unknown']);
  for (const {dateIso, day} of calendarHistoryRows(card?.historyDays ?? [])) {
    if (!day && unreadable.has(dateIso)) continue;
    if (!day) {
      missing++;
      rows.push([dateIso,'No data','','','','','','unknown']);
      continue;
    }
    recorded++;
    const totals = {drive:0,work:0,availability:0,rest:0};
    for (const segment of day.segments ?? []) {
      if (!(segment.kind in totals) || !Number.isInteger(segment.minutes) || segment.minutes < 0) continue;
      totals[segment.kind] += segment.minutes;
    }
    knownDrive += totals.drive; knownWork += totals.work;
    knownAvailability += totals.availability; knownRest += totals.rest;
    // A recorded day can still have unknown periods, even if its parsed segments are valid.
    const segments = (day.segments ?? []).filter(segment =>
      Number.isInteger(segment.startMinute) && Number.isInteger(segment.endMinute)
      && segment.endMinute > segment.startMinute
    ).sort((a,b)=>a.startMinute-b.startMinute);
    let at = 0, fullCoverage = segments.length > 0;
    for (const segment of segments) {
      if (segment.startMinute !== at) { fullCoverage = false; break; }
      at = segment.endMinute;
    }
    fullCoverage = fullCoverage && at === 1440 && segments.length === (day.segments ?? []).length;
    rows.push([dateIso,'Recorded',totals.drive,totals.work,totals.availability,
      totals.rest,totals.drive+totals.work,fullCoverage?'full UTC day':'partial/unknown']);
  }
  rows.push(['Recorded totals (not payroll)', recorded, knownDrive,knownWork,
    knownAvailability,knownRest,knownDrive+knownWork,'']);
  rows.push(['Days without records',missing]);
  const quote = value => '"'+String(value??'').replaceAll('"','""')+'"';
  return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n');
}
