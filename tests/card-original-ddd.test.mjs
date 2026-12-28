import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createAppV2CardTelemetry } from "../lib/app-v2-card-telemetry.js";
import { runBrowserAppV2GoldenCardRead } from "../lib/app-v2-card-transport-controller-bridge.js";
import { createAppV2CardSession } from "../lib/app-v2-card-session.js";
import { cardOriginalDddCopy, originalDddFileName, saveOriginalDdd } from "../lib/card-original-ddd.js";
import { activityBlock, DRIVE, GEN1, GEN2, joinBytes, REST, tlv } from "./helpers/card-payload.mjs";
import { fakeCardTachograph } from "./helpers/fake-card-tachograph.mjs";

const signature = (generation) => tlv(generation, Uint8Array.from({ length: 64 }, (_, i) => (i * 37) & 0xff));
const activity = activityBlock([["2026-12-20", [REST, DRIVE | 300, REST | 480]]]);
// Synthetic card: both activity lists, signatures and an object the parser does not know.
const unknown = Uint8Array.from([0x05, 0x05, 0x02, 0x03, 0xe8, ...Array.from({ length: 1000 }, (_, i) => (i * 13 + 7) & 0xff)]);
const card = joinBytes(tlv(GEN1, activity), signature(0x01), tlv(GEN2, activity), signature(0x03), unknown);

function read(payload, { tachograph, storage, signal } = {}) {
  const batches = [];
  const stored = new Map();
  const telemetry = createAppV2CardTelemetry({ postTelemetry: async (events) => { batches.push(events); return { status: "accepted", accepted: events.length }; } });
  return runBrowserAppV2GoldenCardRead({
    telemetry, session: createAppV2CardSession(), capturedAtIso: "2026-12-21T10:00:00.000Z",
    storage: storage ?? { setItem: (key, value) => stored.set(key, String(value)) },
    transportOptions: { device: fakeCardTachograph(payload, tachograph), p3GuardMs: 0, requestTimeoutMs: 200, cardIdleTimeoutMs: 200, signal },
  }).then(async (result) => { await telemetry.finish(result); return { result, batches, stored }; });
}

test("a complete read hands over exactly the bytes the tachograph sent", async () => {
  const { result } = await read(card);
  assert.equal(result.status, "accepted");
  assert.ok(result.originalPayload instanceof Uint8Array);
  assert.equal(Buffer.compare(Buffer.from(result.originalPayload), Buffer.from(card)), 0);
});

test("the original stays out of telemetry, storage and the card state", async () => {
  const { result, batches, stored } = await read(card);
  const marker = Array.from(unknown.slice(5, 25));
  const leaks = (value) => {
    if (value instanceof Uint8Array || value instanceof ArrayBuffer) return true;
    if (Array.isArray(value) && marker.every((byte, i) => value[i] === byte)) return true;
    return Boolean(value) && typeof value === "object" && Object.values(value).some(leaks);
  };
  assert.ok(batches.length > 0 && stored.size === 1);
  assert.equal(leaks(batches), false);
  assert.equal(leaks(result.session), false);
  assert.equal(leaks(result.pipelineResult), false);
  for (const text of [JSON.stringify(batches), ...stored.values()]) {
    assert.equal(text.includes("originalPayload"), false);
    assert.equal(text.includes(marker.join(",")), false);
    assert.equal(text.includes(Buffer.from(marker).toString("base64").slice(0, 20)), false);
  }
});

test("telemetry receives the result without the original", async () => {
  let seen;
  await runBrowserAppV2GoldenCardRead({
    session: createAppV2CardSession(), storage: { setItem() {} }, capturedAtIso: "2026-12-21T10:00:00.000Z",
    telemetry: { attemptCode: "TC-TEST22", transportStart() {}, diagnostic() {}, progress() {}, transportComplete() {}, transportError() {}, finish(result) { seen = result; } },
    transportOptions: { device: fakeCardTachograph(card), p3GuardMs: 0 },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(seen.status, "accepted");
  assert.equal("originalPayload" in seen, false);
});

test("a read that could not be saved locally still offers the original", async () => {
  const { result } = await read(card, { storage: { setItem() { throw new Error("quota"); } } });
  assert.equal(result.status, "accepted_unsaved");
  assert.equal(Buffer.compare(Buffer.from(result.originalPayload), Buffer.from(card)), 0);
});

test("no original after a lost link, refused ending, cancellation or unreadable card", async () => {
  const lost = await read(card, { tachograph: { dropAtPacket: 3 } });
  assert.equal(lost.result.status, "read_error");
  assert.equal(lost.result.originalPayload, null);

  // All bytes arrived, but the tachograph did not confirm the end of the session.
  const refused = await read(card, { tachograph: { refuseStop: true } });
  assert.equal(refused.result.status, "read_error");
  assert.equal(refused.result.originalPayload, null);

  const controller = new AbortController();
  const cancelled = await read(card, { signal: controller.signal, tachograph: { onPacket: (n) => { if (n === 2) controller.abort(); } } });
  assert.equal(cancelled.result.status, "read_error");
  assert.equal(cancelled.result.originalPayload, null);

  const unreadable = await read(unknown);
  assert.equal(unreadable.result.status, "parser_error");
  assert.equal(unreadable.result.transportCompleted, true);
  assert.equal(unreadable.result.originalPayload, null);
});

test("saving writes the same bytes and names the file without personal data", async () => {
  const previous = { document: globalThis.document, create: URL.createObjectURL, setTimeout: globalThis.setTimeout };
  let blob, link, clicks = 0;
  URL.createObjectURL = (value) => { blob = value; return "blob:test"; };
  globalThis.setTimeout = () => 0;
  globalThis.document = { body: { appendChild() {} }, createElement: () => (link = { click() { clicks += 1; }, remove() {} }) };
  try {
    assert.equal(saveOriginalDdd(card, "2026-12-21T10:00:00.000Z"), true);
    assert.equal(saveOriginalDdd(null), false);
    assert.equal(saveOriginalDdd(new Uint8Array()), false);
  } finally {
    globalThis.document = previous.document; URL.createObjectURL = previous.create; globalThis.setTimeout = previous.setTimeout;
  }
  assert.equal(clicks, 1);
  assert.equal(Buffer.compare(Buffer.from(await blob.arrayBuffer()), Buffer.from(card)), 0);
  assert.match(link.download, /^TachoCommand-driver-card-\d{8}-\d{6}\.ddd$/);
  assert.match(originalDddFileName("not a date"), /^TachoCommand-driver-card-\d{8}-\d{6}\.ddd$/);
});

test("all seven languages call it the original card DDD and never officially recognised", () => {
  assert.deepEqual(Object.keys(cardOriginalDddCopy).sort(), ["bg", "de", "en", "hu", "ro", "ru", "sr"]);
  for (const copy of Object.values(cardOriginalDddCopy)) {
    for (const text of [copy.save, copy.ready, copy.missing]) assert.match(text, /DDD/);
    assert.doesNotMatch(JSON.stringify(copy), /zvanič|official|offiziell|официал|официал|hivatalos|oficial/i);
  }
  assert.match(cardOriginalDddCopy.sr.ready, /^Originalni DDD sa kartice/);
});

test("the app keeps the original in page memory and drops it on a new read or deletion", async () => {
  const client = await readFile(new URL("../app/app-v2/app-v2-client.tsx", import.meta.url), "utf8");
  const ui = await readFile(new URL("../app/app/field-proven-premium-ui.tsx", import.meta.url), "utf8");
  assert.equal(client.match(/setOriginalPayload\(null\)/g).length, 2);
  assert.equal(client.match(/setOriginalPayload\(result\.originalPayload\)/g).length, 1);
  assert.match(client, /if \(!controller\.signal\.aborted\) setOriginalPayload/);
  assert.match(ui, /disabled=\{busy \|\| !c\.originalPayload \|\| !filesAllowed\}/);
  const saver = await readFile(new URL("../lib/card-original-ddd.js", import.meta.url), "utf8");
  assert.doesNotMatch(client + saver, /(localStorage|sessionStorage|indexedDB|fetch|sendBeacon)[^\n]*originalPayload/i);
  assert.doesNotMatch(saver, /localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon/i);
});
