// Minimal tachograph double speaking the 0.32c download sequence with a synthetic card.
const checksum = (bytes) => bytes.reduce((sum, value) => (sum + value) & 0xff, 0);
const ddp = (data) => { const body = [0x80, 0xf0, 0xee, data.length, ...data]; return [...body, checksum(body)]; };

class Characteristic {
  constructor(uuid) { this.uuid = uuid; this.listeners = new Map(); this.properties = { write: true }; }
  addEventListener(name, handler) { this.listeners.set(name, handler); }
  removeEventListener(name) { this.listeners.delete(name); }
  async startNotifications() {}
  async writeValueWithResponse(value) { this.onWrite?.(Array.from(value)); }
  emit(bytes) {
    this.listeners.get("characteristicvaluechanged")?.({ target: { value: new DataView(Uint8Array.from(bytes).buffer) } });
  }
}

export function fakeCardTachograph(payload, { dropAtPacket = null, refuseStop = false, onPacket } = {}) {
  const fifo = new Characteristic("29d3a479-1592-47df-80a4-afa742d369bb");
  const credits = new Characteristic("db9c4128-bff3-41fe-a306-fb6f9a8aeb2d");
  const listeners = new Map();
  const reply = (data) => queueMicrotask(() => fifo.emit([1, 1, ...ddp(data)]));
  const device = {
    name: "DTCO TEST",
    addEventListener: (name, handler) => listeners.set(name, handler),
    removeEventListener: (name) => listeners.delete(name),
    gatt: {
      connected: true,
      connect: async () => ({ getPrimaryServices: async () => [{
        uuid: "eef90782-55dd-4388-b80b-695aba7a69b5", getCharacteristics: async () => [fifo, credits],
      }] }),
      disconnect() { this.connected = false; },
    },
  };
  const sendPacket = (counter) => {
    onPacket?.(counter);
    if (counter === dropAtPacket) {
      device.gatt.connected = false;
      queueMicrotask(() => listeners.get("gattserverdisconnected")?.());
      return;
    }
    const chunk = payload.slice((counter - 1) * 251, counter * 251);
    reply([0x76, 0x06, counter >> 8, counter & 0xff, ...chunk]);
  };
  credits.onWrite = (write) => { if (write[0] === 1) queueMicrotask(() => credits.emit([8])); };
  fifo.onWrite = (write) => {
    const message = write.slice(2);
    if (message[0] === 0x81) return reply([0xc1, 0xea, 0x8f]);
    const sid = message[4];
    if (sid === 0x83) return sendPacket((message[6] << 8) | message[7]);
    if (sid === 0x10) return reply([0x50, 0x81]);
    if (sid === 0x35) return reply([0x75, 0x00, 0xff]);
    if (sid === 0x36) return sendPacket(1);
    if (sid === 0x37) return reply([0x77]);
    if (sid === 0x82) return reply(refuseStop ? [0x7f, 0x82, 0x10] : [0xc2]);
  };
  return device;
}
