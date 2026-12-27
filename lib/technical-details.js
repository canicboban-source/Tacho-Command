// Allow-list for the optional details attached to a technical event.
// Never accept free text, a device name, a serial number or anything read from the card.
const DAY_MS = 24 * 60 * 60 * 1000;

const integer = (max) => (value) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
const flag = (value) => typeof value === "boolean" ? value : null;
const pattern = (expression) => (value) => typeof value === "string" && expression.test(value) ? value : null;
const oneOf = (allowed) => (value) => allowed.includes(value) ? value : null;

export const TACHOGRAPH_MODELS = Object.freeze([
  "VDO DTCO 4.0", "VDO DTCO 4.1", "VDO DTCO", "Stoneridge SE5000", "Intellic EFAS", "ACTIA SmarTach", "other",
]);

// Produced by the app while it works.
const OPERATIONAL = Object.freeze({
  appVersion: pattern(/^\d{4}\.\d{2}\.\d{2}(?:-(?:alpha|beta|rc)\.\d{1,3})?$/),
  buildSha: pattern(/^[a-f0-9]{7,40}$/),
  connectMs: integer(DAY_MS),
  firstPacketMs: integer(DAY_MS),
  transferMs: integer(DAY_MS),
  maxPacketGapMs: integer(DAY_MS),
  packetIdleMs: integer(DAY_MS),
  notificationIdleMs: integer(DAY_MS),
  notifications: integer(10_000_000),
  ignoredMessages: integer(1_000_000),
  pendingResponses: integer(1_000_000),
  serverCredits: integer(1_000_000),
  queuedWrites: integer(1_000_000),
  activeWrite: oneOf(["credit", "command"]),
  ackRequested: integer(1_000_000),
  ackWritten: integer(1_000_000),
  connected: flag,
  hiddenCount: integer(10_000),
  pageClosed: flag,
  screenLock: oneOf(["held", "released", "refused", "unsupported"]),
});

// Sent only while the driver's separate opt-in is active.
const CONSENTED = Object.freeze({
  phoneModel: pattern(/^[\p{L}\p{N}][\p{L}\p{N} ._()+/-]{0,39}$/u),
  androidVersion: pattern(/^\d{1,3}(?:\.\d{1,4}){0,3}$/),
  browser: pattern(/^(?:Chrome|Edge|Samsung Internet|Opera|Other) \d{1,4}$/),
  tachograph: oneOf(TACHOGRAPH_MODELS),
  daysRead: integer(3660),
  unreadableDays: integer(3660),
});

const pick = (rules, input) => {
  const output = {};
  for (const [key, accept] of Object.entries(rules)) {
    const value = Object.hasOwn(input, key) ? accept(input[key]) : null;
    if (value !== null) output[key] = value;
  }
  return output;
};
const plainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function sanitizeTechnicalDetails(input) {
  if (!plainObject(input)) return null;
  const output = { ...pick(OPERATIONAL, input), ...pick(CONSENTED, input) };
  return Object.keys(output).length ? Object.freeze(output) : null;
}

/** Remove everything that depends on the driver's opt-in. */
export function withoutConsentedDetails(input) {
  if (!plainObject(input)) return null;
  const output = pick(OPERATIONAL, input);
  return Object.keys(output).length ? Object.freeze(output) : null;
}

export function parseTechnicalDetails(value) {
  if (typeof value !== "string" || value.length > 4000) return null;
  try { return sanitizeTechnicalDetails(JSON.parse(value)); } catch { return null; }
}

/** The Bluetooth name can contain a serial number, so only a known model name leaves this function. */
export function classifyTachographModel(deviceName) {
  if (typeof deviceName !== "string" || !deviceName.trim()) return null;
  if (/DTCO/i.test(deviceName)) {
    const version = /DTCO\D{0,3}4\.([01])(?!\d)/i.exec(deviceName)?.[1];
    return version ? "VDO DTCO 4." + version : "VDO DTCO";
  }
  if (/SE\s?-?5000/i.test(deviceName)) return "Stoneridge SE5000";
  if (/EFAS/i.test(deviceName)) return "Intellic EFAS";
  if (/SMARTACH/i.test(deviceName)) return "ACTIA SmarTach";
  return "other";
}

const milestone = (diagnostic, name) => {
  const found = diagnostic?.milestones?.find?.((item) => item?.event === "stage:" + name);
  return Number.isFinite(found?.ms) ? found.ms : null;
};

/** Project the transport's own counters; fragments, bodies and events are not copied. */
export function transportTechnicalDetails(diagnostic) {
  if (!plainObject(diagnostic)) return {};
  const failure = diagnostic.failureState ?? diagnostic;
  const requested = milestone(diagnostic, "waiting_first_packet");
  const first = milestone(diagnostic, "receiving");
  const received = milestone(diagnostic, "transfer_received");
  return {
    connectMs: milestone(diagnostic, "connected"),
    firstPacketMs: first !== null && requested !== null ? first - requested : null,
    transferMs: received !== null && first !== null ? received - first : null,
    packetIdleMs: diagnostic.packetIdleMs,
    notificationIdleMs: diagnostic.notificationIdleMs,
    notifications: diagnostic.notificationCount,
    ignoredMessages: diagnostic.ignoredMessages,
    pendingResponses: diagnostic.pendingResponses,
    connected: failure.connected,
    serverCredits: failure.serverCredits,
    queuedWrites: failure.queuedWrites,
    activeWrite: typeof failure.activeWrite === "string" ? failure.activeWrite.split(":")[0] : null,
    ackRequested: failure.ackRequested,
    ackWritten: failure.ackWritten,
  };
}
