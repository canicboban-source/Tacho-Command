import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readCardFile } from "../lib/app-v2-card-file.js";
import { parseAppV2CardPayload } from "../lib/app-v2-canonical-card-parser.js";
import { handoffCanonicalAppV2CardPayload } from "../lib/app-v2-card-payload-handoff.js";
import { cardOriginalDddCopy } from "../lib/card-original-ddd.js";
import { CARD_RECORD_SECTIONS } from "../lib/card-records.js";
import { cardEventLabel, cardRecordsCopy } from "../lib/card-records-copy.js";
import { cardStateFromLastGoodCardSnapshot, loadLastGoodCardSnapshot } from "../lib/last-good-card-snapshot.js";
import { condition, DAY, drivingPosition, file, fullCard, place, vehicle } from "./helpers/card-lists.mjs";
import { GEN2 } from "./helpers/card-payload.mjs";
import { component, render } from "./helpers/render-component.mjs";

const time = (clock) => `${DAY}T${clock}:00.000Z`;

test("reads every list of the card and joins what both generations wrote", () => {
  const { records } = parseAppV2CardPayload(fullCard());
  assert.deepEqual(records.vehicles, [{ from: time("05:00"), to: time("08:00"), country: "A", plate: "W TEST 1", kmFrom: 1000, kmTo: 1200 }]);
  assert.deepEqual(records.places.map(({ at, kind, country, km }) => [at, kind, country, km]),
    [[time("08:00"), "end", "A", 1200], [time("05:00"), "begin", "A", 1000]]);
  assert.deepEqual(records.places[1].position, { measuredAt: time("05:00"), lat: 48.2083, lon: 16.3733 });
  assert.equal(records.places[0].position, null);
  assert.deepEqual(records.conditions.map((r) => r.kind), ["ferry-end", "ferry-begin"]);
  assert.deepEqual(records.events.map((r) => [r.code, r.country, r.plate]), [[7, "D", "D-TEST 2"]]);
  assert.deepEqual(records.faults.map((r) => r.code), [0x32]);
  assert.deepEqual(records.controls.map((r) => r.checks), [["card", "print"]]);
  assert.deepEqual([records.positions[0].position.lat, records.positions[0].position.lon], [-33.8583, -70.6667]);
  assert.deepEqual([records.borders[0].left, records.borders[0].entered, records.borders[0].km], ["A", "H", 1100]);
  // 47°60.0' is how a tachograph rounds just below 48 degrees.
  assert.deepEqual([records.loads[0].kind, records.loads[0].position.lat], ["load", 48]);
  assert.deepEqual([records.unreadable, records.absent], [[], []]);
});

test("the officer's card number and the VIN are not kept", () => {
  const text = JSON.stringify(parseAppV2CardPayload(fullCard()));
  assert.doesNotMatch(text, /OFFICER|TESTVIN/);
});

test("a damaged list is named and never hides the days or the other lists", () => {
  const parsed = parseAppV2CardPayload(fullCard({ extra: [] }));
  const damaged = fullCard();
  // Replace the ferry list with one of an impossible length, and give one place an unknown type.
  const objects = [
    file([5, 0x22], GEN2, [0, 1, ...condition(time("06:00"), 3), 9]),
    file([5, 6], GEN2, [0, 1, ...place(time("05:00"), 0, 1000, null), ...place(time("08:00"), 77, 1200, null)]),
  ];
  const kept = [];
  for (let o = 0; o < damaged.length;) {
    const size = 5 + ((damaged[o + 3] << 8) | damaged[o + 4]);
    const replacement = objects.find((x) => x[1] === damaged[o + 1] && x[2] === damaged[o + 2]);
    kept.push(...(replacement ?? damaged.slice(o, o + size)));
    o += size;
  }
  const result = parseAppV2CardPayload(Uint8Array.from(kept));
  assert.deepEqual(result.days, parsed.days);
  assert.deepEqual(result.records.unreadable, ["places", "conditions"]);
  assert.equal(result.records.places.length, 1);
  assert.equal(result.records.vehicles.length, 1);
});

test("an impossible position marks only the GPS list", () => {
  const positions = [0, 1, ...drivingPosition(time("08:00"), 48125, 16224, 1200), ...drivingPosition(time("07:00"), 95000, 16224, 1100)];
  const card = fullCard();
  const start = card.findIndex((_, i) => card[i] === 5 && card[i + 1] === 0x24 && card[i + 2] === GEN2);
  const size = 5 + ((card[start + 3] << 8) | card[start + 4]);
  const { records } = parseAppV2CardPayload(Uint8Array.from([...card.slice(0, start), ...file([5, 0x24], GEN2, positions), ...card.slice(start + size)]));
  assert.deepEqual(records.unreadable, ["positions"]);
  assert.equal(records.positions.length, 1);
});

test("the lists survive saving and loading, and older saved cards still load without them", async () => {
  const stored = new Map();
  const storage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) };
  const result = await handoffCanonicalAppV2CardPayload({ payload: fullCard(), storage, capturedAtIso: "2026-12-21T10:00:00.000Z" });
  assert.equal(result.status, "accepted");
  const loaded = loadLastGoodCardSnapshot(storage);
  assert.deepEqual(loaded.card.cardRecords, parseAppV2CardPayload(fullCard()).records);

  const [[key, value]] = stored;
  const old = JSON.parse(value);
  delete old.card.cardRecords;
  stored.set(key, JSON.stringify(old));
  assert.equal("cardRecords" in cardStateFromLastGoodCardSnapshot(loadLastGoodCardSnapshot(storage)), false);

  old.card.cardRecords = { vehicles: [{ from: "x" }, null, 5], places: "no", unreadable: ["nonsense"] };
  stored.set(key, JSON.stringify(old));
  const repaired = loadLastGoodCardSnapshot(storage).card.cardRecords;
  assert.deepEqual([repaired.vehicles, repaired.places, repaired.unreadable], [[], [], []]);
});

test("a saved DDD opens with the same days and lists, only up to its last record", () => {
  const opened = readCardFile(fullCard());
  assert.equal(opened.capturedAtIso, time("08:00"));
  assert.deepEqual(opened.card.historyDays[0].segments.map((s) => [s.kind, s.startMinute, s.endMinute]), [["rest", 0, 300], ["drive", 300, 480]]);
  assert.equal(opened.card.cardRecords.vehicles.length, 1);
});

test("anything that is not a complete driver card file is refused", () => {
  const card = fullCard();
  const company = Uint8Array.from(card);
  company[5] = 4;
  for (const bad of [new Uint8Array(), card.slice(0, -1), Uint8Array.from([0x76, 0x31, 1, 2, 3, 4]), company,
    new TextEncoder().encode("Datum;Vožnja\n2026-12-20;180"), new Uint8Array(1024 * 1024 + 1)]) {
    assert.equal(readCardFile(bad), null);
  }
});

test("the day view shows only that day's lists; the card view shows all of them", async () => {
  const Records = await component("app/app/card-records.tsx");
  const { records } = parseAppV2CardPayload(fullCard());
  const props = { records, zone: "Europe/Vienna", locale: "sr" };
  const day = render(Records, { ...props, dateIso: DAY });
  assert.match(day, /A · W TEST 1/);
  assert.match(day, /1000 – 1200 km/);
  assert.match(day, /06:00 – 09:00/);
  assert.match(day, /Trajekt\/voz: početak/);
  assert.match(day, /Prekoračenje brzine \(kod 07\)/);
  assert.match(day, /kartica preuzeta, štampa/);
  assert.match(day, /A → H/);
  assert.doesNotMatch(day, /href=|<iframe|<img/);
  assert.equal(render(Records, { ...props, dateIso: "2026-12-19" }), "");
  const all = render(Records, props);
  assert.equal(all.match(/<details/g).length, CARD_RECORD_SECTIONS.length);
  assert.match(render(Records, { ...props, records: null }), /Očitaj karticu ponovo/);
});

test("all seven languages cover every list, event name and file text", () => {
  const locales = ["bg", "de", "en", "hu", "ro", "ru", "sr"];
  assert.deepEqual(Object.keys(cardRecordsCopy).sort(), locales);
  const keys = Object.keys(cardRecordsCopy.sr);
  for (const locale of locales) {
    const copy = cardRecordsCopy[locale];
    assert.deepEqual(Object.keys(copy), keys);
    for (const key of keys.filter((name) => name !== "commonEvents")) assert.ok(copy[key]?.length > 1, `${locale}.${key}`);
    assert.equal(copy.commonEvents.length, 15);
    for (const code of [0x00, 0x07, 0x15, 0x36, 0x40, 0x99]) assert.doesNotMatch(cardEventLabel(copy, code), /undefined/);
    for (const key of ["open", "openNote", "opened", "close", "invalid", "cutoff"]) assert.ok(cardOriginalDddCopy[locale][key]?.length > 5);
  }
});

test("an opened file is shown from memory only and never replaces the saved card", async () => {
  const client = await readFile(new URL("../app/app-v2/app-v2-client.tsx", import.meta.url), "utf8");
  const reader = await readFile(new URL("../lib/app-v2-card-file.js", import.meta.url), "utf8");
  assert.doesNotMatch(reader, /localStorage|saveLastGoodCardSnapshot|fetch\(|sendBeacon/);
  const open = client.slice(client.indexOf("const openFile ="), client.indexOf("const productPhase"));
  assert.doesNotMatch(open, /setCardState|localStorage|telemetry|trackGa4/i);
});
