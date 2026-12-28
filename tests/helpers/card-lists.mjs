// Synthetic builders for the other driver-card lists. No real card content is ever stored in the repository.
import { activityBlock, DRIVE, joinBytes, REST, tlv, GEN1, GEN2 } from "./card-payload.mjs";

const be = (value, size) => Array.from({ length: size }, (_, i) => Math.floor(value / 2 ** (8 * (size - 1 - i))) & 0xff);
const at = (iso) => iso ? be(Date.parse(iso) / 1000, 4) : [0, 0, 0, 0];
const ascii = (value, size) => Array.from({ length: size }, (_, i) => value.charCodeAt(i) || 0x20);
const plate = (nation, number) => [nation, 1, ...ascii(number, 13)];
export const coordinate = (value) => be(value < 0 ? 0x1000000 + value : value, 3);
const gnss = (iso, lat, lon) => iso ? [...at(iso), 10, ...coordinate(lat), ...coordinate(lon)] : new Array(11).fill(0);

export const file = (tag, generation, bytes) => Uint8Array.from([...tag, generation, ...be(bytes.length, 2), ...bytes]);
export const vehicle = (from, to, number, kmFrom, kmTo, gen2 = true) => [
  ...be(kmFrom, 3), ...be(kmTo, 3), ...at(from), ...at(to), ...plate(0x01, number), 0, 1, ...(gen2 ? ascii("TESTVIN0000000001", 17) : [])];
export const place = (iso, type, km, position) => [...at(iso), type, 0x01, 0, ...be(km, 3), ...(position === undefined ? [] : gnss(...(position ?? [])))];
export const condition = (iso, type) => [...at(iso), type];
export const event = (code, from, to, number) => [code, ...at(from), ...at(to), ...plate(0x0d, number)];
export const control = (bits, iso, number) => [bits, ...at(iso), 3, 0x0d, ...ascii("OFFICER-SECRET-1", 16), ...plate(0x0d, number), ...at(iso), ...at(iso)];
export const drivingPosition = (iso, lat, lon, km) => [...at(iso), ...gnss(iso, lat, lon), ...be(km, 3)];
export const border = (iso, left, entered, lat, lon, km) => [left, entered, ...gnss(iso, lat, lon), 1, ...be(km, 3)];
export const load = (iso, type, lat, lon, km) => [...at(iso), type, ...gnss(iso, lat, lon), 1, ...be(km, 3)];

export const DAY = "2026-12-20";
export function fullCard({ days = [[DAY, [REST, DRIVE | 300, REST | 480]]], extra = [] } = {}) {
  const activity = activityBlock(days);
  const start = `${DAY}T05:00:00Z`, end = `${DAY}T08:00:00Z`;
  return joinBytes(
    file([5, 1], GEN1, [1, 0, 0, 6, 12, 0, 0, 0, 0, 0]), tlv(GEN1, activity),
    file([5, 5], GEN1, [0, 0, ...vehicle(start, end, "W TEST 1", 1000, 1200, false), ...new Array(31).fill(0)]),
    file([5, 6], GEN1, [0, ...place(start, 0, 1000)]),
    file([5, 1], GEN2, [1, 1, 0, 11, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), tlv(GEN2, activity),
    file([5, 5], GEN2, [0, 0, ...vehicle(start, end, "W TEST 1", 1000, 1200), ...new Array(48).fill(0)]),
    file([5, 6], GEN2, [0, 1, ...place(start, 0, 1000, [start, 48125, 16224]), ...place(end, 1, 1200, null)]),
    file([5, 0x22], GEN2, [0, 1, ...condition(`${DAY}T06:00:00Z`, 3), ...condition(`${DAY}T07:00:00Z`, 4)]),
    file([5, 2], GEN2, [...event(0x07, `${DAY}T05:30:00Z`, `${DAY}T05:31:00Z`, "D-TEST 2"), ...new Array(24).fill(0)]),
    file([5, 3], GEN2, event(0x32, `${DAY}T06:10:00Z`, `${DAY}T06:11:00Z`, "D-TEST 2")),
    file([5, 8], GEN2, control(0xa0, `${DAY}T09:00:00Z`, "D-TEST 2")),
    file([5, 0x24], GEN2, [0, 0, ...drivingPosition(end, -33515, -70400, 1200)]),
    file([5, 0x28], GEN2, [0, 0, ...border(`${DAY}T06:30:00Z`, 0x01, 0x18, 47560, 17048, 1100)]),
    file([5, 0x29], GEN2, [0, 0, ...load(`${DAY}T07:30:00Z`, 1, 47600, 17048, 1150)]),
    ...extra,
  );
}
