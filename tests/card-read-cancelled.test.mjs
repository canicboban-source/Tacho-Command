import assert from "node:assert/strict";
import test from "node:test";
import { createAppV2CardTelemetry } from "../lib/app-v2-card-telemetry.js";
import { runBrowserAppV2GoldenCardRead } from "../lib/app-v2-card-transport-controller-bridge.js";
import { sanitizeTechnicalTelemetryBatch } from "../lib/technical-telemetry.js";
import { summarizeTechnicalAttempts } from "../lib/admin-card-attempts.js";
import { explainAttempt, summarizeCardHealth } from "../lib/admin-attempt-insight.js";

const DOWNLOAD = "eef90782-55dd-4388-b80b-695aba7a69b5";
const FIFO = "29d3a479-1592-47df-80a4-afa742d369bb";
const CREDITS = "db9c4128-bff3-41fe-a306-fb6f9a8aeb2d";
const checksum = (bytes) => bytes.reduce((sum, value) => (sum + value) & 0xff, 0);
const ddp = (data) => { const body = [0x80, 0xf0, 0xee, data.length, ...data]; return [1, 1, ...body, checksum(body)]; };

function characteristic(uuid, onWrite) {
  const listeners = new Map();
  return {
    uuid, properties: { write: true },
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: (name) => listeners.delete(name),
    startNotifications: async () => {},
    writeValueWithResponse: async (value) => onWrite?.(Array.from(value)),
    emit: (bytes) => listeners.get("characteristicvaluechanged")?.({ target: { value: new DataView(Uint8Array.from(bytes).buffer) } }),
  };
}

// A tachograph that answers up to the chosen point and then stays silent.
function tachograph({ connects = true, sendsPacket = false } = {}) {
  let disconnected = () => {};
  const credits = characteristic(CREDITS, () => { queueMicrotask(() => credits.emit([1])); });
  const fifo = characteristic(FIFO, (write) => {
    const sid = write[6];
    const answer = write[2] === 0x81 ? [0xc1, 0xea, 0x8f] : sid === 0x10 ? [0x50, 0x81] : sid === 0x35 ? [0x75, 0x00, 0xff]
      : sid === 0x36 && sendsPacket ? [0x76, 0x06, 0x00, 0x01, 0x05, 0x04, 0x02, 0x00, 0xfa, ...new Array(246).fill(0x11)] : null;
    queueMicrotask(() => { if (answer) fifo.emit(ddp(answer)); });
  });
  const service = { uuid: DOWNLOAD, getCharacteristics: async () => [fifo, credits] };
  const gatt = {
    connected: connects,
    connect: () => connects ? Promise.resolve({ getPrimaryServices: async () => [service] }) : new Promise(() => {}),
    disconnect() { gatt.connected = false; },
  };
  return {
    gatt,
    addEventListener: (_name, handler) => { disconnected = handler; },
    removeEventListener: () => {},
    dropLink: () => { gatt.connected = false; disconnected(); },
  };
}

async function stopRead({ device, stage, stop }) {
  let sent = [];
  const telemetry = createAppV2CardTelemetry({
    preparing: true, documentImpl: undefined, marker: { save() {}, clear() {} },
    postTelemetry: async (events) => { sent = events; return { status: "accepted" }; },
  });
  const controller = new AbortController();
  let stopped = false;
  const result = await runBrowserAppV2GoldenCardRead({
    telemetry,
    transportOptions: { device, disconnectOnFinish: true, signal: controller.signal, p3GuardMs: 0 },
    onDiagnostic: (diagnostic) => {
      if (stopped || diagnostic.stage !== stage) return;
      stopped = true;
      setTimeout(() => stop(controller, device), 5);
    },
  });
  assert.equal(result.status, "read_error");
  await telemetry.finish(result);
  // The same path as in production: allow-list, storage order, admin summary.
  const rows = sanitizeTechnicalTelemetryBatch(sent).map((row) => ({ ...row, createdAt: 1000 })).reverse();
  const [attempt] = summarizeTechnicalAttempts(rows, 2000);
  return { rows, attempt, terminal: rows[0] };
}
const cancel = (controller) => controller.abort();

for (const [name, stage, options, packets] of [
  ["while connecting", "connecting", { connects: false }, 0],
  ["while waiting for the first packet", "waiting_first_packet", {}, 0],
  ["while packets arrive", "receiving", { sendsPacket: true }, 1],
]) {
  test(`Cancel ${name} is recorded as cancelled, not as a failure`, async () => {
    const { attempt, terminal } = await stopRead({ device: tachograph(options), stage, stop: cancel });
    assert.equal(attempt.packetCount, packets);
    assert.equal(terminal.outcome, "cancelled");
    assert.equal(terminal.errorCode, "operation_cancelled");
    assert.equal(attempt.status, "cancelled");
    assert.equal(attempt.diagnostic.code, "032");
    const health = summarizeCardHealth([attempt]);
    assert.deepEqual([health.cancelled, health.failed, health.reasons.length, health.successRate], [1, 0, 0, null]);
    assert.match(explainAttempt(attempt).join(" "), /otkazano u aplikaciji/);
  });
}

test("a lost Bluetooth link during the read stays a failure", async () => {
  const { attempt } = await stopRead({ device: tachograph(), stage: "waiting_first_packet", stop: (_controller, device) => device.dropLink() });
  assert.equal(attempt.status, "failed");
  assert.equal(attempt.diagnostic.code, "016");
});

test("reports already stored by the affected versions are shown as cancelled, other unknown failures stay 099", () => {
  const row = (appVersion, event = "card_transfer_error") => ({ attemptCode: "TC-ABCDEF", event, phase: "card_transfer", outcome: "error",
    errorCode: "unknown", packetCount: 0, createdAt: 1000, details: appVersion ? { appVersion } : null });
  const codeOf = (item) => { const [attempt] = summarizeTechnicalAttempts([item], 2000); return [attempt.status, attempt.diagnostic.code]; };
  assert.deepEqual(codeOf(row("2026.12.28-beta.3")), ["cancelled", "032"]);
  assert.deepEqual(codeOf(row(null)), ["failed", "099"]);
  assert.deepEqual(codeOf(row("2027.01.01-beta.1")), ["failed", "099"]);
  assert.deepEqual(codeOf(row("2026.12.28-beta.3", "card_preparation_error")), ["failed", "099"]);
});
