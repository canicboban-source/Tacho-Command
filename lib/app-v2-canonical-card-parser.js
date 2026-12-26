const ACTIVITY_NAMES = Object.freeze(["rest", "availability", "work", "driving"]);

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError("Expected byte-like card payload");
}

function u16(bytes, offset = 0) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function u32(bytes, offset = 0) {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  ) >>> 0;
}

function hexTag(bytes) {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function decodeCardText(input) {
  const bytes = toBytes(input);
  if (!bytes.length) return null;
  const codePage = bytes[0];
  const content = bytes.slice(1).filter((value) => value !== 0x00 && value !== 0xff);
  let decoded;
  try {
    decoded = new TextDecoder(codePage >= 1 && codePage <= 16 ? `iso-8859-${codePage}` : "windows-1252")
      .decode(Uint8Array.from(content));
  } catch {
    decoded = new TextDecoder("windows-1252").decode(Uint8Array.from(content));
  }
  const normalized = decoded.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return normalized || null;
}

function decodeCardNumber(input) {
  const decoded = new TextDecoder("windows-1252")
    .decode(toBytes(input))
    .replace(/[\u0000-\u001f\u007f-\u00ff]/g, "")
    .trim();
  const digits = decoded.replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : null;
}

function parseDriverIdentity(value) {
  const bytes = toBytes(value);
  // CardIdentification (65 B) + holder surname/name (2 x 36 B).
  if (bytes.length < 137) return null;
  const surname = decodeCardText(bytes.slice(65, 101));
  const firstNames = decodeCardText(bytes.slice(101, 137));
  const driverName = [firstNames, surname].filter(Boolean).join(" ") || null;
  const cardLast4 = decodeCardNumber(bytes.slice(1, 17));
  return Object.freeze({ driverName, cardLast4 });
}

function parseTopLevelTlv(input) {
  const bytes = toBytes(input);
  const objects = [];
  let offset = 0;

  while (offset < bytes.length) {
    if (bytes.length - offset < 5) throw new Error("Truncated DDD TLV header");
    const tag = hexTag(bytes.subarray(offset, offset + 3));
    const length = u16(bytes, offset + 3);
    if (length === 0xffff) throw new Error("Reserved DDD TLV length");
    const valueStart = offset + 5;
    const valueEnd = valueStart + length;
    if (valueEnd > bytes.length) throw new Error("Truncated DDD TLV value");
    objects.push(Object.freeze({ tag, value: bytes.slice(valueStart, valueEnd) }));
    offset = valueEnd;
  }

  return Object.freeze(objects);
}

function parseActivityChange(word) {
  const slotBit = (word >>> 15) & 1;
  const statusBit = (word >>> 14) & 1;
  const cardStatusBit = (word >>> 13) & 1;
  const activityCode = (word >>> 11) & 0x03;
  const timeMinutes = word & 0x07ff;
  if (timeMinutes > 1439) throw new Error("Activity minute outside 0..1439");

  const inserted = cardStatusBit === 0;
  const followingKnown = inserted ? null : statusBit === 1;
  const activityRelevant = inserted || followingKnown;

  return Object.freeze({
    slot: slotBit === 0 ? "driver" : "co-driver",
    crew: inserted && statusBit === 1,
    cardStatus: inserted ? "inserted" : "not-inserted",
    activity: activityRelevant ? ACTIVITY_NAMES[activityCode] : null,
    timeMinutes,
  });
}

function readCircular(buffer, offset, length) {
  if (!Number.isInteger(offset) || offset < 0 || offset >= buffer.length) {
    throw new Error("Circular pointer outside buffer");
  }
  if (!Number.isInteger(length) || length < 0 || length > buffer.length) {
    throw new Error("Circular length invalid");
  }
  if (offset + length <= buffer.length) return buffer.slice(offset, offset + length);

  const first = buffer.slice(offset);
  const second = buffer.slice(0, length - first.length);
  const result = new Uint8Array(length);
  result.set(first, 0);
  result.set(second, first.length);
  return result;
}

function parseDailyChanges(bytes) {
  const changes = [];
  let previousMinute = -1;

  for (let offset = 12; offset < bytes.length; offset += 2) {
    const change = parseActivityChange(u16(bytes, offset));
    if (change.timeMinutes <= previousMinute) {
      throw new Error("Duplicate or non-monotonic activity minute");
    }
    previousMinute = change.timeMinutes;
    changes.push(change);
  }

  if (!changes.length || changes[0].timeMinutes !== 0) {
    throw new Error("Daily activity record must begin at 00:00");
  }
  return Object.freeze(changes);
}

const isBlank = (bytes) => bytes.every((value) => value === 0x00) || bytes.every((value) => value === 0xff);

function readRecordFrame(buffer, pointer) {
  const header = readCircular(buffer, pointer, 12);
  const recordLength = u16(header, 2);
  if (recordLength < 14 || recordLength > buffer.length || (recordLength - 12) % 2 !== 0) {
    throw new Error("Invalid daily activity record length");
  }
  return Object.freeze({ pointer, previousRecordLength: u16(header, 0), recordLength });
}

// Daily records form a chain that can be followed from both ends. Damage in one
// link must not hide the days on either side of it, but a day is kept only when
// a neighbouring link or the newest pointer confirms where it ends.
function locateDailyRecords(buffer, oldest, newest) {
  const older = [];
  const seen = new Set();
  let failure = null;
  let pointer = oldest;

  while (true) {
    try {
      if (seen.has(pointer)) throw new Error("Circular activity traversal loop");
      const frame = readRecordFrame(buffer, pointer);
      // A non-zero back-link in the oldest record is harmless: nothing precedes it.
      if (older.length && frame.previousRecordLength !== older.at(-1).recordLength) {
        throw new Error("Broken previous-record-length chain");
      }
      seen.add(pointer);
      older.push(frame);
    } catch (error) {
      failure = error;
      break;
    }
    if (pointer === newest) return { frames: older, unconfirmed: null, lost: false, failure: null };
    pointer = (pointer + older.at(-1).recordLength) % buffer.length;
  }

  const newer = [];
  let cursor = newest;
  let expectedLength = null;
  let coveredBytes = 0;
  while (!seen.has(cursor)) {
    let frame;
    try { frame = readRecordFrame(buffer, cursor); } catch { break; }
    if (expectedLength !== null && frame.recordLength !== expectedLength) break;
    coveredBytes += frame.recordLength;
    if (coveredBytes > buffer.length) break;
    seen.add(cursor);
    newer.unshift(frame);
    if (cursor === oldest || frame.previousRecordLength === 0) break;
    expectedLength = frame.previousRecordLength;
    cursor = (cursor + buffer.length - expectedLength % buffer.length) % buffer.length;
  }

  const joined = newer[0]?.pointer === pointer;
  // The damaged record can still confirm its predecessor through an intact back-link.
  const confirmed = joined || pointer === newest || !older.length
    || u16(readCircular(buffer, pointer, 12), 0) === older.at(-1).recordLength;
  const unconfirmed = confirmed ? null : older.pop();
  return { frames: [...older, ...newer], unconfirmed, lost: !joined, failure };
}

function parseDriverActivityBlock(value) {
  const bytes = toBytes(value);
  const result = { records: new Map(), unreadable: new Set(), lost: false, failure: null };
  if (bytes.length < 18) {
    result.lost = !isBlank(bytes);
    result.failure = new Error("Driver activity block too short");
    return result;
  }

  const oldest = u16(bytes, 0);
  const newest = u16(bytes, 2);
  const buffer = bytes.slice(4);
  if (oldest >= buffer.length || newest >= buffer.length) {
    result.lost = !isBlank(bytes);
    result.failure = new Error("Activity pointer outside buffer");
    return result;
  }

  const located = locateDailyRecords(buffer, oldest, newest);
  result.failure = located.failure;
  // A list that was never written is empty, not damaged.
  result.lost = located.lost && !(oldest === newest && isBlank(readCircular(buffer, oldest, 12)));

  const dateOf = (frame) => new Date(u32(readCircular(buffer, frame.pointer, 12), 4) * 1000).toISOString().slice(0, 10);
  if (located.unconfirmed) result.unreadable.add(dateOf(located.unconfirmed));
  for (const frame of located.frames) {
    const date = dateOf(frame);
    if (result.records.has(date) || result.unreadable.has(date)) {
      result.records.delete(date);
      result.unreadable.add(date);
      result.failure ??= new Error("Invalid activity date repeated");
      continue;
    }
    try {
      result.records.set(date, parseDailyChanges(readCircular(buffer, frame.pointer, frame.recordLength)));
    } catch (error) {
      result.unreadable.add(date);
      result.failure ??= error;
    }
  }
  return result;
}

function preferredState(newer, older) {
  // Known activity beats unknown, and time recorded with the card inserted beats
  // a manual entry. If both lists still disagree, the newer list wins.
  if ((newer.activity === null) !== (older.activity === null)) return newer.activity === null ? older : newer;
  if (newer.cardStatus !== older.cardStatus) return newer.cardStatus === "inserted" ? newer : older;
  return newer;
}

// First-generation vehicles write only the older list, so one day can be spread over both.
function mergeDailyChanges(newer, older) {
  if (!newer || !older) return newer ?? older;
  const minutes = [...new Set([...newer, ...older].map((change) => change.timeMinutes))].sort((a, b) => a - b);
  const stateAt = (changes, minute) => changes.findLast((change) => change.timeMinutes <= minute);
  const merged = [];
  for (const minute of minutes) {
    const state = preferredState(stateAt(newer, minute), stateAt(older, minute));
    const last = merged.at(-1);
    if (last && ["slot", "crew", "cardStatus", "activity"].every((key) => last[key] === state[key])) continue;
    merged.push(Object.freeze({ ...state, timeMinutes: minute }));
  }
  return Object.freeze(merged);
}

function buildStrictSegments(record) {
  const segments = [];
  for (let index = 0; index < record.changes.length; index += 1) {
    const current = record.changes[index];
    const nextMinute = index + 1 < record.changes.length
      ? record.changes[index + 1].timeMinutes
      : 1440;

    if (nextMinute <= current.timeMinutes) throw new Error("Invalid activity segment boundary");
    if (current.activity === null) continue;

    segments.push(Object.freeze({
      activity: current.activity,
      startMinute: current.timeMinutes,
      endMinute: nextMinute,
      cardStatus: current.cardStatus,
      // Second driver of a crew: this time can be a valid break while a colleague drives.
      ...(current.crew && current.slot === "co-driver" ? { crewPassenger: true } : {}),
    }));
  }
  return Object.freeze(segments);
}

export function parseAppV2CardPayload(input) {
  const objects = parseTopLevelTlv(input);
  const gen2 = objects.find((object) => object.tag === "050402");
  const gen1 = objects.find((object) => object.tag === "050400");
  if (!gen1 && !gen2) throw new Error("Driver_Activity_Data TLV not found");

  const identityObject = objects.find((object) => object.tag === "052002")
    ?? objects.find((object) => object.tag === "052001")
    ?? objects.find((object) => object.tag === "052000");
  const identity = identityObject ? parseDriverIdentity(identityObject.value) : null;

  const newer = gen2 ? parseDriverActivityBlock(gen2.value) : null;
  const older = gen1 ? parseDriverActivityBlock(gen1.value) : null;
  const recordDates = [...new Set([...(newer?.records.keys() ?? []), ...(older?.records.keys() ?? [])])].sort();
  // Nothing readable at all is still a failed read; the saved good card stays in place.
  if (!recordDates.length) throw newer?.failure ?? older?.failure ?? new Error("Invalid activity history");
  const records = recordDates.map((recordDate) => ({
    recordDate,
    changes: mergeDailyChanges(newer?.records.get(recordDate), older?.records.get(recordDate)),
  }));
  const unreadableDates = [...new Set([...(newer?.unreadable ?? []), ...(older?.unreadable ?? [])])]
    .filter((date) => !recordDates.includes(date)).sort();
  const days = records.map((record, recordIndex) => {
    const previous = records[recordIndex - 1];
    let status = previous && Date.parse(record.recordDate) - Date.parse(previous.recordDate) === 86400000
      ? previous.changes.at(-1).cardStatus : null;
    const events = [];
    for (const change of record.changes) {
      if (status !== null && status !== change.cardStatus) {
        events.push(Object.freeze({
          kind: change.cardStatus === "inserted" ? "card-inserted" : "card-removed",
          minute: change.timeMinutes,
        }));
      }
      status = change.cardStatus;
    }
    return Object.freeze({ date: record.recordDate, segments: buildStrictSegments(record), events: Object.freeze(events) });
  });

  return Object.freeze({
    complete: true,
    generation: newer?.records.size ? "gen2" : "gen1",
    sourceTag: newer?.records.size ? gen2.tag : gen1.tag,
    driverName: identity?.driverName ?? null,
    cardLast4: identity?.cardLast4 ?? null,
    days: Object.freeze(days),
    unreadableDates: Object.freeze(unreadableDates),
    recordsLost: Boolean(newer?.lost || older?.lost),
  });
}
