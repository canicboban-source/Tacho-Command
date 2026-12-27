import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { classifyTachographModel, parseTechnicalDetails, sanitizeTechnicalDetails, TRANSFER_STEPS, transportTechnicalDetails } from "../lib/technical-details.js";
import { readDiagnosticsConsent, writeDiagnosticsConsent } from "../lib/diagnostics-consent.js";
import { diagnosticsConsentCopy } from "../lib/diagnostics-consent-copy.js";
import { createAppV2CardTelemetry } from "../lib/app-v2-card-telemetry.js";
import { sanitizeTechnicalTelemetryBatch } from "../lib/technical-telemetry.js";
import { clearReadMarker, dropReportsWithoutConsent, flushQueuedTechnicalTelemetry, postTechnicalTelemetry, recoverReadMarker, saveReadMarker } from "../lib/technical-telemetry-client.js";
import { summarizeTechnicalAttempts } from "../lib/admin-card-attempts.js";
import { dailyCardResults, describeCountries, explainAttempt, stepLabel, summarizeCardHealth } from "../lib/admin-attempt-insight.js";
import { readRequestCountry, withRequestCountry } from "../lib/request-country.js";
import { legalCopy } from "../lib/legal-copy.js";

const cryptoImpl = { randomUUID: () => "123e4567-e89b-42d3-a456-426614174000", getRandomValues: (bytes) => bytes.fill(1) };
const PHONE_FIELDS = ["phoneModel", "androidVersion", "browser", "battery", "charging", "network", "daysRead", "unreadableDays"];
const memoryStorage = () => {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
};
const fakeDocument = () => {
  const page = new EventTarget(); page.visibilityState = "visible"; page.defaultView = new EventTarget();
  return page;
};
const admin = (events, now = 5000) => summarizeTechnicalAttempts(
  events.slice().reverse().map((event) => ({ ...event, createdAt: 1000 })), now)[0];

test("details accept only bounded technical values and never free text", () => {
  assert.deepEqual(sanitizeTechnicalDetails({
    appVersion: "2026.12.27-beta.1", ackWritten: 54, connected: false, phoneModel: "SM-S911B", daysRead: 235,
    driverName: "PRIVATE", latitude: 48.2, activeWrite: "PRIVATE", tachograph: "VDO DTCO 4.1", deviceName: "DTCO serial 123456", androidVersion: "14; Vienna",
    packetIdleMs: -1, serverCredits: 1.5,
  }), { appVersion: "2026.12.27-beta.1", ackWritten: 54, connected: false, tachograph: "VDO DTCO 4.1" });
  assert.equal(sanitizeTechnicalDetails({ driverName: "PRIVATE" }), null);
  assert.equal(parseTechnicalDetails("{broken"), null);
  assert.equal(sanitizeTechnicalDetails({ tachograph: "DTCO serial 123456" }), null);
});

test("a Bluetooth name leaves the phone only as a known model, without its serial number", () => {
  assert.equal(classifyTachographModel("DTCO 4.1a 0012345678"), "VDO DTCO 4.1");
  assert.equal(classifyTachographModel("DTCO 0040199999"), "VDO DTCO");
  assert.equal(classifyTachographModel("SE5000-778899"), "Stoneridge SE5000");
  assert.equal(classifyTachographModel("Kamion Jovan W-123"), "other");
  assert.equal(classifyTachographModel(null), null);
});

test("transfer timing comes from stage milestones", () => {
  const values = transportTechnicalDetails({ milestones: [
    { ms: 900, event: "stage:connected" }, { ms: 2000, event: "stage:waiting_first_packet" },
    { ms: 5000, event: "stage:receiving" }, { ms: 65000, event: "stage:transfer_received" }] });
  assert.equal(values.connectMs, 900); assert.equal(values.firstPacketMs, 3000); assert.equal(values.transferMs, 60000);
});

async function stoppedRead({ documentImpl, screenLock, finish = true, hide = true } = {}) {
  let time = 0; const posted = [];
  const telemetry = createAppV2CardTelemetry({ cryptoImpl, now: () => time, documentImpl, screenLock, deviceName: "DTCO 4.1a 0012345678",
    postTelemetry: async (events) => { posted.push(sanitizeTechnicalTelemetryBatch(events)); return { status: "accepted", accepted: 1 }; } });
  time = 1000; telemetry.progress({ submessages: 54, byteLength: 13500 });
  time = 9000; telemetry.progress({ submessages: 55, byteLength: 13750 });
  if (documentImpl && hide) { documentImpl.visibilityState = "hidden"; documentImpl.dispatchEvent(new Event("visibilitychange")); }
  const base = { stage: "receiving", lastConfirmedStage: "receiving", packetIdleMs: 60000, notificationCount: 700,
    failureState: { connected: true, serverCredits: 2, queuedWrites: 0, activeWrite: null, ackRequested: 56, ackWritten: 56 } };
  if (finish) {
    telemetry.diagnostic({ ...base, errorCode: "packet_idle_timeout" });
    telemetry.diagnostic({ ...base, errorCode: "packet_idle_timeout", packetIdleMs: 66000 });
    telemetry.transportError(new Error("PACKET_IDLE_TIMEOUT"));
    await telemetry.finish({ status: "read_error" });
  }
  return posted;
}

test("a read that stops at packet 55 explains which side went silent and that the screen was off", async () => {
  const documentImpl = fakeDocument();
  const posted = await stoppedRead({ documentImpl });
  const attempt = admin(posted.at(-1));
  assert.equal(attempt.packetCount, 55); assert.equal(attempt.diagnostic.code, "015");
  assert.equal(attempt.details.packetIdleMs, 60000, "cleanup must not overwrite the failure snapshot");
  assert.equal(attempt.details.maxPacketGapMs, 8000); assert.equal(attempt.durationMs, 9000);
  const text = explainAttempt(attempt).join(" ");
  assert.match(text, /posle 55 paketa/); assert.match(text, /zatražio paket 56, ali on nije stigao/);
  assert.match(text, /1× otišla u pozadinu/); assert.match(text, /nije dokaz/); assert.doesNotMatch(text, /sve vreme bila na ekranu/); assert.match(text, /veza je još postojala/);
  const reports = posted.length;
  documentImpl.defaultView.dispatchEvent(new Event("pagehide"));
  assert.equal(posted.length, reports, "a finished read must not report the page later");
});

test("a stop while the app stayed on screen rules the screen out", async () => {
  const held = admin((await stoppedRead({ documentImpl: fakeDocument(), screenLock: () => "held", hide: false })).at(-1));
  assert.equal(held.details.screenLock, "held"); assert.equal(held.details.hiddenCount, 0);
  assert.match(explainAttempt(held).join(" "), /gašenje ekrana nije razlog prekida/);
  const refused = admin((await stoppedRead({ documentImpl: fakeDocument(), screenLock: () => "refused", hide: false })).at(-1));
  assert.match(explainAttempt(refused).join(" "), /nije dozvolio da aplikacija drži ekran/);
});

test("a report names only the tachograph type, never the phone, day counts or the serial number", async () => {
  const report = (await stoppedRead()).at(-1).at(-1);
  assert.equal(report.details.tachograph, "VDO DTCO 4.1");
  const text = JSON.stringify(await stoppedRead());
  for (const key of [...PHONE_FIELDS, "0012345678"]) assert.equal(text.includes(key), false, key);
});

test("a page closed during the read leaves its own explanation instead of an unknown end", async () => {
  const documentImpl = fakeDocument();
  const posted = await stoppedRead({ documentImpl, finish: false });
  documentImpl.defaultView.dispatchEvent(new Event("pagehide"));
  await Promise.resolve();
  const attempt = admin(posted.flat());
  assert.equal(attempt.status, "no_terminal_event"); assert.equal(attempt.diagnostic.code, "043"); assert.equal(attempt.packetCount, 55);
  assert.match(explainAttempt(attempt).join(" "), /Stranica je zatvorena/);
});

test("without permission nothing is sent or kept on the phone, not even the basic report", async () => {
  const pendingKey = "tachocommand.technical-telemetry-pending.v1";
  const [event] = (await stoppedRead()).at(-1).slice(-1);
  let calls = 0;
  const fetchImpl = async () => { calls += 1; return Response.json({ status: "accepted", accepted: 1 }, { status: 202 }); };
  const storage = memoryStorage();
  // Left behind by an older version that did not ask.
  storage.setItem("tachocommand.extended-diagnostics.v2", "granted");
  storage.setItem(pendingKey, JSON.stringify([{ id: "a-1", savedAt: Date.now(), event }]));
  assert.equal(readDiagnosticsConsent(storage), null);
  for (const answer of [null, "declined"]) {
    if (answer) assert.equal(writeDiagnosticsConsent(false, storage), answer);
    assert.equal(await flushQueuedTechnicalTelemetry({ storage, fetchImpl }), 0);
    dropReportsWithoutConsent(storage);
    assert.equal((await postTechnicalTelemetry([event], { storage, fetchImpl })).status, "not_consented");
    saveReadMarker(event, storage);
    assert.equal(recoverReadMarker(storage), false);
    assert.equal(storage.getItem(pendingKey), null);
  }
  assert.equal(storage.getItem("tachocommand.extended-diagnostics.v2"), null);
  assert.equal((await postTechnicalTelemetry([event], { storage: null, fetchImpl })).status, "not_consented");
  assert.equal(calls, 0);

  assert.equal(writeDiagnosticsConsent(true, storage), "granted");
  assert.equal((await postTechnicalTelemetry([event], { storage, fetchImpl })).status, "accepted"); assert.equal(calls, 1);
  await postTechnicalTelemetry([event], { storage, fetchImpl: async () => { throw new Error("offline"); } });
  assert.match(storage.getItem(pendingKey), /ackRequested/);
  writeDiagnosticsConsent(false, storage); dropReportsWithoutConsent(storage);
  assert.equal(storage.getItem(pendingKey), null, "a withdrawn permission also removes unsent reports");
  assert.equal(writeDiagnosticsConsent(true, { getItem: () => null, setItem() { throw new Error("blocked"); } }), null);
});

test("phone details in stored reports from older versions are not shown", () => {
  assert.deepEqual(parseTechnicalDetails(JSON.stringify({ connected: true, phoneModel: "SM-S911B", batteryPercent: 20, daysRead: 235 })), { connected: true });
});

test("the report keeps the last Bluetooth steps and shows when the transfer slowed down", async () => {
  const names = ["card:packet", "ack:requested", "fifo:fragment", "credit:write_start", "credit:write_failed", "gatt:disconnected"];
  const values = transportTechnicalDetails({ errorCode: "disconnected", partialMessages: 7, events: names.map((event, ms) => ({ ms, event })) });
  assert.deepEqual(sanitizeTechnicalDetails(values).lastSteps, ["card:packet", "ack:requested", "credit:write_start", "credit:write_failed", "gatt:disconnected"]);
  assert.equal(values.failedWrites, 1); assert.equal(values.partialMessages, 7);
  assert.equal(sanitizeTechnicalDetails({ lastSteps: ["PRIVATE"] }), null);
  assert.equal(transportTechnicalDetails({ errorCode: null, events: [{ ms: 1, event: "card:packet" }] }).lastSteps, null);
  for (const step of TRANSFER_STEPS) assert.notEqual(stepLabel(step), step, step);

  let time = 0; let last;
  const telemetry = createAppV2CardTelemetry({ cryptoImpl, now: () => time, documentImpl: null, marker: { save() {}, clear() {} },
    postTelemetry: async (events) => { last = sanitizeTechnicalTelemetryBatch(events); return { status: "accepted" }; } });
  for (let packet = 1; packet <= 55; packet += 1) { time += packet > 45 ? 1000 : 100; telemetry.progress({ submessages: packet, byteLength: packet * 250 }); }
  telemetry.transportError(new Error("PACKET_IDLE_TIMEOUT")); await telemetry.finish({ status: "read_error" });
  const attempt = admin(last);
  assert.equal(attempt.details.recentPacketMs, 1000); assert.equal(attempt.details.averagePacketMs, 267);
  assert.match(explainAttempt(attempt).join(" "), /pred kraj usporio/);
});

test("only Cloudflare decides the visit country and nothing more precise is kept", () => {
  const visit = () => new Request("https://tachocommand.com/api/product-analytics", { method: "POST", body: "{}", headers: { "x-tachocommand-country": "US" } });
  assert.equal(readRequestCountry(withRequestCountry(visit())), null);
  const request = visit();
  Object.defineProperty(request, "cf", { value: { country: "DE", city: "Berlin", latitude: "52.5" } });
  const forwarded = withRequestCountry(request);
  assert.equal(readRequestCountry(forwarded), "DE");
  assert.equal(JSON.stringify([...forwarded.headers]).includes("Berlin"), false);
  const result = describeCountries([{ country: "DE", sessions: 3, appSessions: 1 }, { country: "UA", sessions: 2, appSessions: 0 }, { country: null, sessions: 4, appSessions: 0 }]);
  assert.deepEqual([result.eu, result.outsideEu, result.unknown], [3, 2, 4]); assert.equal(result.rows[0].name, "Nemačka");
});

test("the attempt list is limited by attempts, so long reads cannot push out older ones", () => {
  const source = fs.readFileSync(new URL("../app/api/admin/overview/route.ts", import.meta.url), "utf8");
  const sql = /`(WITH latest AS[\s\S]*?)`/.exec(source)[1];
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE technical_telemetry_events (id INTEGER PRIMARY KEY, attempt_code TEXT, event TEXT, phase TEXT, outcome TEXT, error_code TEXT, packet_count INTEGER, byte_count INTEGER, duration_ms INTEGER, created_at INTEGER, stage TEXT, last_confirmed_stage TEXT, nrc INTEGER, details TEXT, event_sequence INTEGER)");
  const add = db.prepare("INSERT INTO technical_telemetry_events (attempt_code,event,packet_count,created_at,details) VALUES (?,?,?,?,?)");
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const code = "TC-AAAAA" + letters[attempt];
    add.run(code, "card_read_start", 0, 1000 + attempt, null);
    for (let packet = 10; packet <= 490; packet += 10) add.run(code, "card_transfer_progress", packet, 1000 + attempt, null);
    add.run(code, "card_pipeline_complete", 491, 1000 + attempt, null);
  }
  const rows = db.prepare(sql.replaceAll("?1", "0").replaceAll("?2", "500")).all();
  assert.equal(rows.length, 30 * 3);
  assert.equal(new Set(rows.map((row) => row.attempt_code)).size, 30);
  assert.equal(rows.filter((row) => row.event === "card_transfer_progress").every((row) => row.packet_count === 490), true);
  assert.equal(new Set(db.prepare(sql.replaceAll("?1", "0").replaceAll("?2", "5")).all().map((row) => row.attempt_code)).size, 5);
  db.close();
});

test("health numbers do not count cancelled or running reads as failures", () => {
  const make = (status, packetCount, extra = {}) => ({ kind: "card", status, packetCount, startedAt: 1000, lastAt: 1000, durationMs: 1000, details: null, diagnostic: { code: "015", label: "x" }, ...extra });
  const items = [make("complete", 491), make("failed", 55), make("no_terminal_event", 10), make("cancelled", 0), make("in_progress", 20)];
  const health = summarizeCardHealth(items);
  assert.equal(health.successRate, 33); assert.equal(health.reasons[0].count, 2);
  assert.equal(health.buckets.find((row) => row.label === "51–100").count, 1); assert.equal(health.buckets.find((row) => row.label === "1–10").count, 1);
  assert.equal(summarizeCardHealth([]).successRate, null);
  const today = dailyCardResults(items, 7, 1000).at(-1);
  assert.deepEqual([today.complete, today.stopped, today.other], [1, 2, 2]);
});

test("the question and the privacy text exist in every supported language", () => {
  for (const locale of Object.keys(legalCopy)) {
    assert.equal(Object.values(diagnosticsConsentCopy[locale]).filter(Boolean).length, 9, locale);
    assert.ok(JSON.stringify(legalCopy[locale].privacy).includes(diagnosticsConsentCopy[locale].yes), locale);
    const text = JSON.stringify(legalCopy[locale].privacy);
    assert.match(text, /Cloudflare/); assert.match(text, /GPS/); assert.match(text, /TC/); assert.match(text, /VDO DTCO/);
  }
});

test("the report tells a transfer closed by the tachograph from a lost link", () => {
  const events = [{ ms: 1, event: "server_credit:wait" }, { ms: 2, event: "ddp:response", sid: 127, nrc: 120 }];
  const report = (last, errorCode = "x") => transportTechnicalDetails({ errorCode, events: [...events, last] });
  const closed = report({ ms: 3, event: "server_credit:received", count: 255 });
  assert.equal(closed.endedBy, "tachograph"); assert.equal(closed.lastResponseSid, 127); assert.equal(closed.lastResponseNrc, 120); assert.equal(closed.creditWaits, 1);
  assert.equal(report({ ms: 3, event: "gatt:disconnected" }).endedBy, "link");
  assert.equal(report({ ms: 3, event: "gatt:disconnected" }, "cancelled").endedBy, null);
  assert.equal(report({ ms: 3, event: "server_credit:received", count: 4 }).endedBy, null);
});

test("a killed page still reports the exact last packet on the next visit, a finished read does not", async () => {
  const storage = memoryStorage(); const sent = [];
  writeDiagnosticsConsent(true, storage);
  const make = () => createAppV2CardTelemetry({ cryptoImpl, documentImpl: null, postTelemetry: async () => ({ status: "accepted" }),
    attemptInVisit: 2, previousAttempt: "TC-AAAAAA", marker: { save: (event) => saveReadMarker(event, storage), clear: () => clearReadMarker(storage) } });
  const killed = make();
  for (let packet = 1; packet <= 57; packet += 1) killed.progress({ submessages: packet, byteLength: packet * 250 });
  assert.equal(recoverReadMarker(storage), true); assert.equal(recoverReadMarker(storage), false);
  await flushQueuedTechnicalTelemetry({ storage, fetchImpl: async (_, init) => { sent.push(...JSON.parse(init.body).events); return Response.json({ status: "accepted", accepted: 1 }, { status: 202 }); } });
  assert.equal(sent.length, 1); assert.equal(sent[0].packetCount, 57); assert.equal(sent[0].details.previousAttempt, "TC-AAAAAA");
  const finished = make(); finished.progress({ submessages: 5, byteLength: 1250 }); finished.transportComplete(); await finished.finish({ status: "accepted" });
  assert.equal(recoverReadMarker(storage), false);
});
