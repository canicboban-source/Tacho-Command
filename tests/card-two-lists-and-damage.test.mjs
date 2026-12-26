import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAppV2CardPayload } from '../lib/app-v2-canonical-card-parser.js';
import { handoffCanonicalAppV2CardPayload } from '../lib/app-v2-card-payload-handoff.js';
import { exportUtcCardCsv, reviewUtcCardBreaks } from '../lib/card-utc-review.js';
import { loadLastGoodCardSnapshot } from '../lib/last-good-card-snapshot.js';
import { REST, AVAILABILITY, WORK, DRIVE, CARD_OUT, CREW, CO_DRIVER, GEN1, GEN2,
  activityBlock, tlv, joinBytes } from './helpers/card-payload.mjs';

const list = (generation, records, options) => tlv(generation, activityBlock(records, options));
const dates = (result) => result.days.map((day) => day.date);
const spans = (day) => day.segments.map((s) => [s.activity, s.startMinute, s.endMinute]);
const normal = (drive = 480) => [REST, DRIVE | drive, REST | (drive + 60)];
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('days written only to the older list appear next to days from the newer list', () => {
  const result = parseAppV2CardPayload(joinBytes(
    list(GEN1, [['2026-12-01', normal()], ['2026-12-02', normal()], ['2026-12-03', normal()]]),
    list(GEN2, [['2026-12-02', normal()], ['2026-12-04', normal()]]),
  ));
  assert.deepEqual(dates(result), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.equal(result.generation, 'gen2');
  assert.deepEqual(result.unreadableDates, []);
  assert.equal(result.recordsLost, false);
});

test('a day split between an older and a newer vehicle is joined minute by minute', () => {
  const result = parseAppV2CardPayload(joinBytes(
    list(GEN1, [['2026-12-02', [CARD_OUT, DRIVE | 360, CARD_OUT | 600]]]),
    list(GEN2, [['2026-12-02', [CARD_OUT, WORK | 720, DRIVE | 730, CARD_OUT | 900]]]),
  ));
  assert.deepEqual(spans(result.days[0]), [['driving', 360, 600], ['work', 720, 730], ['driving', 730, 900]]);
  assert.deepEqual(result.days[0].events, [
    { kind: 'card-inserted', minute: 360 }, { kind: 'card-removed', minute: 600 },
    { kind: 'card-inserted', minute: 720 }, { kind: 'card-removed', minute: 900 },
  ]);
});

test('time recorded with the card inserted wins over a manual entry in the other list', () => {
  const manualRest = CARD_OUT | CREW | REST; // With the card out this bit means "known, entered manually".
  const result = parseAppV2CardPayload(joinBytes(
    list(GEN1, [['2026-12-02', [manualRest, DRIVE | 360, CARD_OUT | 600]]]),
    list(GEN2, [['2026-12-02', [manualRest, WORK | 720]]]),
  ));
  assert.deepEqual(spans(result.days[0]), [['rest', 0, 360], ['driving', 360, 600], ['rest', 600, 720], ['work', 720, 1440]]);
});

test('when both lists recorded the same minute differently the newer list wins', () => {
  const result = parseAppV2CardPayload(joinBytes(
    list(GEN1, [['2026-12-02', [REST, WORK | 200]]]),
    list(GEN2, [['2026-12-02', [REST, DRIVE | 600]]]),
  ));
  assert.deepEqual(spans(result.days[0]), [['rest', 0, 600], ['driving', 600, 1440]]);
});

for (const [name, changes] of [
  ['two changes in one minute', [REST, WORK | 300, DRIVE | 300]],
  ['minutes going backwards', [REST, WORK | 300, DRIVE | 200]],
  ['a minute outside the day', [REST, WORK | 1500]],
  ['no entry at midnight', [WORK | 10]],
]) {
  test(`${name} makes only that day unreadable`, () => {
    const result = parseAppV2CardPayload(list(GEN2, [['2026-12-01', normal()], ['2026-12-02', changes], ['2026-12-03', normal()]]));
    assert.deepEqual(dates(result), ['2026-12-01', '2026-12-03']);
    assert.deepEqual(result.unreadableDates, ['2026-12-02']);
    assert.equal(result.recordsLost, false);
  });
}

test('a day unreadable in one list is taken from the other list when it is valid there', () => {
  const result = parseAppV2CardPayload(joinBytes(
    list(GEN1, [['2026-12-01', normal()], ['2026-12-02', normal()]]),
    list(GEN2, [['2026-12-01', normal()], ['2026-12-02', [REST, WORK | 300, DRIVE | 300]]]),
  ));
  assert.deepEqual(dates(result), ['2026-12-01', '2026-12-02']);
  assert.deepEqual(result.unreadableDates, []);
});

test('the same date twice in one list is unreadable rather than guessed', () => {
  const result = parseAppV2CardPayload(list(GEN2, [['2026-12-01', normal()], ['2026-12-02', normal()], ['2026-12-02', normal(500)]]));
  assert.deepEqual(dates(result), ['2026-12-01']);
  assert.deepEqual(result.unreadableDates, ['2026-12-02']);
});

test('an unexpected back-link in the oldest or a middle record loses no day', () => {
  for (const damaged of [0, 1, 2]) {
    const records = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((date, index) =>
      [date, normal(), index === damaged ? { previous: 99 } : {}]);
    const result = parseAppV2CardPayload(list(GEN2, records, { spare: 20, oldest: 30 }));
    assert.equal(result.days.length, 4, `damaged record ${damaged}`);
    assert.equal(result.recordsLost, false);
  }
});

test('a wrong record length keeps confirmed days on both sides and reports the loss', () => {
  for (const length of [14, 16, 22, 3000]) {
    const result = parseAppV2CardPayload(list(GEN2, [['2026-12-01', normal()], ['2026-12-02', normal()],
      ['2026-12-03', normal(), { length }], ['2026-12-04', normal()], ['2026-12-05', normal()]]));
    assert.deepEqual(dates(result), ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'], `length ${length}`);
    assert.equal(result.recordsLost, true);
    assert.ok(!dates(result).includes('2026-12-03'));
  }
});

test('an empty or destroyed newer list does not hide the older list', () => {
  const older = list(GEN1, [['2026-12-01', normal()]]);
  for (const [value, lost] of [[new Uint8Array(0), false], [new Uint8Array(64), false], [new Uint8Array(64).fill(0xff), false],
    [Uint8Array.from([0, 0, 0, 0, ...Array(40).fill(7)]), true]]) {
    const result = parseAppV2CardPayload(joinBytes(older, tlv(GEN2, value)));
    assert.deepEqual(dates(result), ['2026-12-01']);
    assert.equal(result.generation, 'gen1');
    assert.equal(result.recordsLost, lost);
  }
});

test('a card with no readable day is still rejected, as is a truncated transfer', () => {
  assert.throws(() => parseAppV2CardPayload(tlv(GEN2, new Uint8Array(64))), /Invalid daily activity record length/);
  const whole = joinBytes(list(GEN1, [['2026-12-01', normal()]]), list(GEN2, [['2026-12-02', normal()]]));
  assert.throws(() => parseAppV2CardPayload(whole.slice(0, -3)), /Truncated DDD TLV value/);
});

test('an unreadable newest day stays visible as unknown through save, review and export', () => {
  const storage = memory();
  const start = Date.parse('2026-11-30T00:00:00Z');
  const records = Array.from({ length: 11 }, (_, index) => [new Date(start + index * 86400000).toISOString().slice(0, 10), normal()]);
  const read = (extra) => handoffCanonicalAppV2CardPayload({ payload: list(GEN2, [...records, ...extra]), storage, capturedAtIso: '2026-12-11T20:00:00Z' });
  return (async () => {
    const good = await read([]);
    assert.equal(good.status, 'accepted');
    assert.equal(good.card.fortnightDrivingMinutes, 11 * 60);
    const bad = await read([['2026-12-11', [REST, WORK | 300, DRIVE | 300]]]);
    assert.equal(bad.status, 'accepted');
    assert.equal(bad.card.historyDaysAvailable, 11);
    assert.equal(bad.card.fortnightDrivingMinutes, null, 'a total that skips an unreadable day is not confirmed');
    const saved = loadLastGoodCardSnapshot(storage).card;
    assert.deepEqual(saved.historyUnreadableDates, ['2026-12-11']);
    const review = reviewUtcCardBreaks({ ...saved, lastCardReadAtIso: '2026-12-11T20:00:00Z' });
    assert.equal(review.incomplete, true);
    assert.deepEqual(review.unreadableDates, ['2026-12-11']);
    assert.match(exportUtcCardCsv(saved), /"2026-12-11","Unreadable record"/);
  })();
});

test('crew passenger time is marked only for an inserted card in slot 2 with a crew', () => {
  const coDriver = CO_DRIVER | AVAILABILITY;
  const parsed = parseAppV2CardPayload(list(GEN2, [['2026-12-01',
    [REST, DRIVE | CREW | 300, coDriver | CREW | 540, coDriver | 600, AVAILABILITY | CREW | 660, CARD_OUT | CREW | coDriver | 720]]]));
  assert.deepEqual(parsed.days[0].segments.map((s) => s.crewPassenger === true), [false, false, true, false, false, false]);
});

test('crew case from the card is a possible exceedance, not a certain one, end to end', async () => {
  const payload = list(GEN2, [['2026-12-01',
    [REST, DRIVE | CREW | 300, CO_DRIVER | CREW | AVAILABILITY | 540, DRIVE | CREW | 600, REST | 720]]]);
  const { card } = await handoffCanonicalAppV2CardPayload({ payload, storage: memory(), capturedAtIso: '2026-12-02T00:00:00Z' });
  const [finding, ...others] = reviewUtcCardBreaks(card).findings;
  assert.equal(others.length, 0);
  assert.equal(finding.excessMinutes, 90);
  assert.equal(finding.status, 'review');
  assert.equal(finding.minimumExcessMinutes, 0);
});
