// Synthetic Driver_Activity_Data builder. No real card content is ever stored in the repository.
export const REST = 0x0000, AVAILABILITY = 0x0800, WORK = 0x1000, DRIVE = 0x1800;
export const CARD_OUT = 0x2000, CREW = 0x4000, CO_DRIVER = 0x8000;
export const GEN1 = 0x00, GEN2 = 0x02;

// records: [date, changeWords, { previous, length, epoch }?]; overrides forge damaged headers.
export function activityBlock(records, { spare = 0, oldest = 0 } = {}) {
  const bytes = [], positions = [];
  let previous = 0;
  for (const [date, changes, forged = {}] of records) {
    positions.push(bytes.length);
    const length = 12 + changes.length * 2;
    const record = new Uint8Array(length), view = new DataView(record.buffer);
    view.setUint16(0, forged.previous ?? previous);
    view.setUint16(2, forged.length ?? length);
    view.setUint32(4, Date.parse(date + 'T00:00:00Z') / 1000);
    changes.forEach((word, index) => view.setUint16(12 + index * 2, word));
    bytes.push(...record);
    previous = length;
  }
  const size = bytes.length + spare;
  const block = new Uint8Array(4 + size), view = new DataView(block.buffer);
  view.setUint16(0, oldest);
  view.setUint16(2, (oldest + (positions.at(-1) ?? 0)) % (size || 1));
  bytes.forEach((byte, index) => { block[4 + (oldest + index) % size] = byte; });
  return block;
}

export function tlv(generation, value) {
  const result = new Uint8Array(5 + value.length);
  result.set([5, 4, generation, value.length >> 8, value.length & 0xff]);
  result.set(value, 5);
  return result;
}

export const joinBytes = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]));
