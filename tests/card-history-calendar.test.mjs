import assert from "node:assert/strict";
import test from "node:test";
import { calendarHistoryRows } from "../lib/card-history-calendar.js";
import { exportUtcCardCsv } from "../lib/card-utc-review.js";
import { normalizeParserCardResult } from "../lib/app-v2-parser-card-adapter.js";
import { createLastGoodCardSnapshot, cardStateFromLastGoodCardSnapshot } from "../lib/last-good-card-snapshot.js";
import { createFieldProvenProductState } from "../lib/field-proven-product-state.js";
import { projectCardTimelineForPhone } from "../lib/app-v2-phone-timeline.js";

test("missing calendar dates are labelled no_data without invented rest or zero-hour evidence", () => {
  const days = [
    {dateIso:"2026-12-19",segments:[{kind:"work",startMinute:60,endMinute:120,minutes:60}]},
    {dateIso:"2026-12-22",segments:[{kind:"drive",startMinute:480,endMinute:540,minutes:60}]},
  ];
  const rows = calendarHistoryRows(days);
  assert.deepEqual(rows.map(x=>[x.dateIso,x.status]),[
    ["2026-12-22","recorded"],["2026-12-21","no_data"],["2026-12-20","no_data"],["2026-12-19","recorded"],
  ]);
  assert.equal(rows[1].day,null);
  assert.equal(rows[2].day,null);
});

test("CSV retains original timed activity rows and adds distinct work/drive daily summary with unknown days", () => {
  const card = {lastCardReadAtIso:"2026-12-23T12:00:00Z",historyDays:[
    {dateIso:"2026-12-19",segments:[
      {kind:"drive",startMinute:60,endMinute:180,minutes:120},
      {kind:"work",startMinute:180,endMinute:240,minutes:60},
      {kind:"availability",startMinute:240,endMinute:270,minutes:30},
    ]},
    {dateIso:"2026-12-22",segments:[{kind:"work",startMinute:60,endMinute:120,minutes:60}]},
  ]};
  const csv = exportUtcCardCsv(card,"Europe/Vienna");
  assert.match(csv,/2026-12-19T01:00:00\.000Z/);
  assert.match(csv,/"2026-12-21","No data","","","","","","unknown"/);
  assert.match(csv,/"2026-12-20","No data","","","","","","unknown"/);
  assert.match(csv,/"2026-12-19","Recorded","120","60","30","0","180","partial\/unknown"/);
  assert.match(csv,/"Recorded totals \(not payroll\)","2","120","120","30","0","240",""/);
  assert.doesNotMatch(csv,/"2026-12-20","Recorded"/);
});

test("full history retains more than 56 recorded days through normalization, snapshot, UI state and phone timezone", () => {
  const first = Date.parse("2026-07-01T00:00:00Z");
  const days = Array.from({length:70},(_,i)=>({
    date:new Date(first+i*86400000).toISOString().slice(0,10),
    segments:[{activity:"driving",startMinute:60,endMinute:120,cardStatus:"inserted"}],
  }));
  const normalized = normalizeParserCardResult({complete:true,days},{capturedAtIso:"2026-10-15T12:00:00.000Z"});
  assert.equal(normalized.historyDays.length,70);
  const snapshot = createLastGoodCardSnapshot(normalized,"2026-10-15T12:00:00.000Z");
  assert.ok(snapshot);
  const restored = cardStateFromLastGoodCardSnapshot(snapshot);
  assert.equal(restored.historyDays.length,70);
  const projected = projectCardTimelineForPhone(restored,"UTC",{now:new Date("2026-10-15T12:00:00Z")});
  assert.equal(projected.historyDays.length,70);
  const state = createFieldProvenProductState({card:projected});
  assert.equal(state.historyDaysAvailable,70);
  assert.equal(state.historyDays.length,70);
  assert.equal(state.historyDays[0].dateIso,days.at(-1).date);
  assert.equal(state.historyDays.at(-1).dateIso,days[0].date);
});

test("unrealistic calendar span does not invent an unbounded set of missing days", () => {
  const rows=calendarHistoryRows([
    {dateIso:"2000-01-01",segments:[]},
    {dateIso:"2026-12-25",segments:[]},
  ],{maxDays:365});
  assert.equal(rows.length,2);
  assert.ok(rows.every(row=>row.status==="recorded"));
});
