// Everything on the driver card besides activities: Reg. (EU) 2016/799, Annex 1C, Appendices 1 and 2.
// A damaged list never rejects the card: its section is reported as unreadable instead.
export const CARD_RECORD_SECTIONS = Object.freeze([
  "vehicles", "places", "conditions", "events", "faults", "controls", "positions", "borders", "loads",
]);
const MAX_RECORDS = 2000;

// Distinguishing signs for NationNumeric.
const NATIONS = ("A AL AND ARM AZ B BG BIH BY CH CY CZ D DK E EST F FIN FL FO UK GE GR H HR I IRL IS KZ L LT LV M MC MD MK "
  + "N NL P PL RO RSM RUS S SK SLO TM TR UA V").split(" ");
const LATER_NATIONS = Object.freeze({ 0x35: "SRB", 0x36: "MNE", 0x38: "KG", 0xfd: "EC", 0xfe: "WLD" });

function nation(code) {
  if (code === 0x00 || code === 0xff) return null;
  return NATIONS[code - 1] ?? LATER_NATIONS[code] ?? "#" + code.toString(16).padStart(2, "0").toUpperCase();
}

export function decodeCardText(bytes) {
  if (!bytes.length) return null;
  const codePage = bytes[0];
  const content = bytes.slice(1).filter((value) => value !== 0x00 && value !== 0xff);
  const label = codePage >= 1 && codePage <= 16 ? `iso-8859-${codePage}`
    : codePage === 80 ? "koi8-r" : codePage === 85 ? "koi8-u" : "windows-1252";
  let decoded;
  try {
    decoded = new TextDecoder(label).decode(Uint8Array.from(content));
  } catch {
    decoded = new TextDecoder("windows-1252").decode(Uint8Array.from(content));
  }
  const normalized = decoded.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return normalized || null;
}

const u24 = (bytes, at) => (bytes[at] << 16) | (bytes[at + 1] << 8) | bytes[at + 2];

function time(bytes, at) {
  const seconds = bytes[at] * 0x1000000 + u24(bytes, at + 1);
  return seconds === 0 || seconds === 0xffffffff ? null : new Date(seconds * 1000).toISOString();
}

function odometer(bytes, at) {
  const value = u24(bytes, at);
  return value === 0xffffff ? null : value;
}

function registration(bytes, at) {
  return { country: nation(bytes[at]), plate: decodeCardText(bytes.slice(at + 1, at + 15)) };
}

// Coordinates are ±DDMM.M (latitude) and ±DDDMM.M (longitude) times ten.
function coordinate(bytes, at, limit) {
  const raw = u24(bytes, at);
  if (raw === 0x7fffff) return null;
  const signed = raw & 0x800000 ? raw - 0x1000000 : raw;
  const minutes = (Math.abs(signed) % 1000) / 10;
  const degrees = Math.floor(Math.abs(signed) / 1000) + minutes / 60;
  // 60.0 is a real value: tachographs round 59.96 minutes up without carrying it over.
  if (minutes > 60 || degrees > limit) throw new Error("Position outside range");
  return Math.round(Math.sign(signed) * degrees * 10000) / 10000;
}

// GNSSPlaceRecord: time (4), accuracy (1), latitude (3), longitude (3). An unset record has no time.
function position(bytes, at) {
  const measuredAt = time(bytes, at);
  const lat = measuredAt ? coordinate(bytes, at + 5, 90) : null;
  const lon = measuredAt ? coordinate(bytes, at + 8, 180) : null;
  return lat === null || lon === null ? null : { measuredAt, lat, lon };
}

function vehicle(bytes) {
  const from = time(bytes, 6), to = time(bytes, 10);
  if (!from) return null;
  if (to && to < from) throw new Error("Vehicle use ends before it starts");
  return { from, to, ...registration(bytes, 14), kmFrom: odometer(bytes, 0), kmTo: odometer(bytes, 3) };
}

function place(bytes) {
  const at = time(bytes, 0);
  if (!at) return null;
  if (bytes[4] > 7) throw new Error("Unknown place entry type");
  return { at, kind: bytes[4] % 2 === 0 ? "begin" : "end", country: nation(bytes[5]), km: odometer(bytes, 7),
    position: bytes.length === 21 ? position(bytes, 10) : null };
}

const CONDITIONS = Object.freeze([null, "out-begin", "out-end", "ferry-begin", "ferry-end"]);
function condition(bytes) {
  const at = time(bytes, 0);
  if (!at) return null;
  const kind = CONDITIONS[bytes[4]];
  if (!kind) throw new Error("Unknown specific condition");
  return { at, kind };
}

function eventOrFault(bytes) {
  const from = time(bytes, 1), to = time(bytes, 5);
  if (!from && !to) return null;
  return { from: from ?? to, to, code: bytes[0], ...registration(bytes, 9) };
}

const CONTROL_BITS = Object.freeze([[0x80, "card"], [0x40, "vu"], [0x20, "print"], [0x10, "display"], [0x08, "calibration"]]);
// The officer's card number is deliberately not read.
function control(bytes) {
  const at = time(bytes, 1);
  if (!at) return null;
  return { at, checks: CONTROL_BITS.filter(([bit]) => bytes[0] & bit).map(([, name]) => name), ...registration(bytes, 23) };
}

function drivingPosition(bytes) {
  const at = time(bytes, 0);
  return at ? { at, position: position(bytes, 4), km: odometer(bytes, 15) } : null;
}

function border(bytes) {
  const found = position(bytes, 2);
  const at = time(bytes, 2);
  return at ? { at, left: nation(bytes[0]), entered: nation(bytes[1]), position: found, km: odometer(bytes, 14) } : null;
}

const LOADS = Object.freeze([null, "load", "unload", "both"]);
function load(bytes) {
  const at = time(bytes, 0);
  if (!at) return null;
  const kind = LOADS[bytes[4]];
  if (!kind) throw new Error("Unknown load operation");
  return { at, kind, position: position(bytes, 5), km: odometer(bytes, 17) };
}

// [section, file tag, header bytes before the records, record size, reader]. Second generation first.
const FILES = Object.freeze([
  ["vehicles", "050502", 2, 48, vehicle], ["vehicles", "050500", 2, 31, vehicle],
  ["places", "050602", 2, 21, place], ["places", "050600", 1, 10, place],
  ["conditions", "052202", 2, 5, condition], ["conditions", "052200", 0, 5, condition],
  ["events", "050202", 0, 24, eventOrFault], ["events", "050200", 0, 24, eventOrFault],
  ["faults", "050302", 0, 24, eventOrFault], ["faults", "050300", 0, 24, eventOrFault],
  ["controls", "050802", 0, 46, control], ["controls", "050800", 0, 46, control],
  ["positions", "052402", 2, 18, drivingPosition],
  ["borders", "052802", 2, 17, border],
  ["loads", "052902", 2, 20, load],
]);

const startOf = (record) => record.from ?? record.at;
const keyOf = (section, record) => [startOf(record), record.plate ?? "", record.kind ?? "", record.code ?? "",
  section === "borders" ? record.left + ">" + record.entered : "",
  section === "events" || section === "faults" ? record.to ?? "" : ""].join("|");

// objects: [{ tag, value }] as split by the card parser.
export function parseCardRecords(objects) {
  const result = Object.fromEntries(CARD_RECORD_SECTIONS.map((section) => [section, new Map()]));
  const found = new Set(), unreadable = new Set();
  for (const [section, tag, header, size, readRecord] of FILES) {
    const bytes = objects.find((object) => object.tag === tag)?.value;
    if (!bytes) continue;
    found.add(section);
    if (bytes.length < header || (bytes.length - header) % size !== 0) {
      unreadable.add(section);
      continue;
    }
    for (let offset = header; offset < bytes.length; offset += size) {
      let record;
      try {
        record = readRecord(bytes.subarray(offset, offset + size));
      } catch {
        unreadable.add(section);
        continue;
      }
      if (!record) continue;
      const key = keyOf(section, record);
      const known = result[section].get(key);
      // Newer tachographs write both lists. Keep one entry, with the later end of use.
      if (!known) result[section].set(key, record);
      else if (section === "vehicles" && record.to && (!known.to || record.to > known.to)) {
        result[section].set(key, { ...known, to: record.to, kmTo: record.kmTo ?? known.kmTo });
      }
    }
  }
  return normalizeCardRecords({
    ...Object.fromEntries(CARD_RECORD_SECTIONS.map((section) => [section, [...result[section].values()]])),
    unreadable: [...unreadable],
    absent: CARD_RECORD_SECTIONS.filter((section) => !found.has(section)),
  });
}

const instant = (value) => typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const text = (value, max) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
const whole = (value) => Number.isInteger(value) && value >= 0 && value < 0xffffff ? value : null;
const spot = (value) => value && Math.abs(value.lat) <= 90 && Math.abs(value.lon) <= 180
  ? Object.freeze({ measuredAt: instant(value.measuredAt), lat: value.lat, lon: value.lon }) : null;
const oneOf = (value, allowed) => allowed.includes(value) ? value : null;
const plate = (record) => ({ country: text(record.country, 4), plate: text(record.plate, 14) });

const NORMALIZERS = Object.freeze({
  vehicles: (r) => ({ from: instant(r.from), to: instant(r.to), ...plate(r), kmFrom: whole(r.kmFrom), kmTo: whole(r.kmTo) }),
  places: (r) => oneOf(r.kind, ["begin", "end"])
    && { at: instant(r.at), kind: r.kind, country: text(r.country, 4), km: whole(r.km), position: spot(r.position) },
  conditions: (r) => oneOf(r.kind, CONDITIONS.slice(1)) && { at: instant(r.at), kind: r.kind },
  events: (r) => whole(r.code) !== null && { from: instant(r.from), to: instant(r.to), code: r.code, ...plate(r) },
  faults: (r) => whole(r.code) !== null && { from: instant(r.from), to: instant(r.to), code: r.code, ...plate(r) },
  controls: (r) => ({ at: instant(r.at), checks: Object.freeze(CONTROL_BITS.map(([, name]) => name)
    .filter((name) => Array.isArray(r.checks) && r.checks.includes(name))), ...plate(r) }),
  positions: (r) => ({ at: instant(r.at), position: spot(r.position), km: whole(r.km) }),
  borders: (r) => ({ at: instant(r.at), left: text(r.left, 4), entered: text(r.entered, 4), position: spot(r.position), km: whole(r.km) }),
  loads: (r) => oneOf(r.kind, LOADS.slice(1)) && { at: instant(r.at), kind: r.kind, position: spot(r.position), km: whole(r.km) },
});

// Used both after parsing and when a saved overview is loaded. Newest records come first.
export function normalizeCardRecords(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const names = (value) => Object.freeze(CARD_RECORD_SECTIONS.filter((section) => Array.isArray(value) && value.includes(section)));
  const sections = CARD_RECORD_SECTIONS.map((section) => {
    const list = Array.isArray(input[section]) ? input[section] : [];
    const records = list.filter((record) => record && typeof record === "object").map(NORMALIZERS[section])
      .filter((record) => record && startOf(record)).map(Object.freeze);
    records.sort((left, right) => startOf(right).localeCompare(startOf(left)));
    return [section, Object.freeze(records.slice(0, MAX_RECORDS))];
  });
  return Object.freeze({ ...Object.fromEntries(sections), unreadable: names(input.unreadable), absent: names(input.absent) });
}
