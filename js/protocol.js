// SPIKE Prime Protokoll (Bluetooth LE).
// Nach der offiziellen Doku: https://lego.github.io/spike-prime-docs/
// COBS und CRC sind aus den Python-Beispielen (Apache 2.0, The LEGO Group) portiert.

export const SERVICE_UUID = '0000fd02-0000-1000-8000-00805f9b34fb';
export const RX_UUID = '0000fd02-0001-1000-8000-00805f9b34fb'; // Hub empfängt
export const TX_UUID = '0000fd02-0002-1000-8000-00805f9b34fb'; // Hub sendet

const DELIMITER = 0x02;
const HIGH_PRIORITY = 0x01;
const NO_DELIMITER = 0xff;
const OFFSET = 2;
const MAX_BLOCK = 84;
const XOR = 3;

export function cobsEncode(data) {
  const out = [];
  let codeIndex = 0;
  let block = 0;
  const begin = () => {
    codeIndex = out.length;
    out.push(NO_DELIMITER);
    block = 1;
  };
  begin();
  for (const byte of data) {
    if (byte > DELIMITER) {
      out.push(byte);
      block++;
    }
    if (byte <= DELIMITER || block > MAX_BLOCK) {
      if (byte <= DELIMITER) out[codeIndex] = byte * MAX_BLOCK + block + OFFSET;
      begin();
    }
  }
  out[codeIndex] = block + OFFSET;
  return Uint8Array.from(out);
}

export function cobsDecode(data) {
  const out = [];
  const unescape = (code) => {
    if (code === NO_DELIMITER) return [null, MAX_BLOCK + 1];
    let value = Math.floor((code - OFFSET) / MAX_BLOCK);
    let block = (code - OFFSET) % MAX_BLOCK;
    if (block === 0) {
      block = MAX_BLOCK;
      value -= 1;
    }
    return [value, block];
  };
  let [value, block] = unescape(data[0]);
  for (let i = 1; i < data.length; i++) {
    block--;
    if (block > 0) {
      out.push(data[i]);
      continue;
    }
    if (value !== null) out.push(value);
    [value, block] = unescape(data[i]);
  }
  return Uint8Array.from(out);
}

export function pack(data) {
  const encoded = cobsEncode(data);
  const frame = new Uint8Array(encoded.length + 1);
  encoded.forEach((b, i) => (frame[i] = b ^ XOR));
  frame[encoded.length] = DELIMITER;
  return frame;
}

export function unpack(frame) {
  const start = frame[0] === HIGH_PRIORITY ? 1 : 0;
  return cobsDecode(frame.slice(start, -1).map((b) => b ^ XOR));
}

/** Setzt Bluetooth-Pakete wieder zu vollständigen Frames zusammen. */
export class FrameBuffer {
  constructor() {
    this.low = [];
    this.high = null;
  }
  push(bytes) {
    const frames = [];
    for (const b of bytes) {
      if (b === HIGH_PRIORITY) {
        this.high = [];
      } else if (b === DELIMITER) {
        const buf = this.high ?? this.low;
        if (buf.length) frames.push(Uint8Array.from([...buf, DELIMITER]));
        if (this.high) this.high = null;
        else this.low = [];
      } else {
        (this.high ?? this.low).push(b);
      }
    }
    return frames;
  }
}

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** CRC32 wie zlib, Daten vorher mit Nullen auf ein Vielfaches von 4 aufgefüllt. */
export function crc32(data, seed = 0) {
  let c = ~seed >>> 0;
  const padded = Math.ceil(data.length / 4) * 4;
  for (let i = 0; i < padded; i++) {
    const byte = i < data.length ? data[i] : 0;
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return ~c >>> 0;
}

export const MSG = {
  InfoRequest: 0x00,
  InfoResponse: 0x01,
  StartFileUploadRequest: 0x0c,
  StartFileUploadResponse: 0x0d,
  TransferChunkRequest: 0x10,
  TransferChunkResponse: 0x11,
  GetHubNameRequest: 0x18,
  GetHubNameResponse: 0x19,
  ProgramFlowRequest: 0x1e,
  ProgramFlowResponse: 0x1f,
  ProgramFlowNotification: 0x20,
  ConsoleNotification: 0x21,
  DeviceNotificationRequest: 0x28,
  DeviceNotificationResponse: 0x29,
  DeviceNotification: 0x3c,
  ClearSlotRequest: 0x46,
  ClearSlotResponse: 0x47,
};

const view = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export const build = {
  info: () => Uint8Array.of(MSG.InfoRequest),
  hubName: () => Uint8Array.of(MSG.GetHubNameRequest),
  clearSlot: (slot) => Uint8Array.of(MSG.ClearSlotRequest, slot),
  programFlow: (stop, slot) => Uint8Array.of(MSG.ProgramFlowRequest, stop ? 1 : 0, slot),
  deviceNotifications(intervalMs) {
    const m = Uint8Array.of(MSG.DeviceNotificationRequest, 0, 0);
    view(m).setUint16(1, intervalMs, true);
    return m;
  },
  startUpload(fileName, slot, crc) {
    const name = new TextEncoder().encode(fileName);
    if (name.length > 31) throw new Error('Dateiname ist zu lang');
    const m = new Uint8Array(1 + name.length + 1 + 1 + 4);
    m[0] = MSG.StartFileUploadRequest;
    m.set(name, 1);
    m[name.length + 2] = slot;
    view(m).setUint32(name.length + 3, crc, true);
    return m;
  },
  chunk(runningCrc, payload) {
    const m = new Uint8Array(7 + payload.length);
    m[0] = MSG.TransferChunkRequest;
    view(m).setUint32(1, runningCrc, true);
    view(m).setUint16(5, payload.length, true);
    m.set(payload, 7);
    return m;
  },
};

const cString = (bytes) => {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end === -1 ? bytes : bytes.slice(0, end));
};

export function parse(bytes) {
  const id = bytes[0];
  const v = view(bytes);
  switch (id) {
    case MSG.InfoResponse:
      return {
        id,
        firmware: `${bytes[5]}.${bytes[6]}.${v.getUint16(7, true)}`,
        maxPacketSize: v.getUint16(9, true),
        maxMessageSize: v.getUint16(11, true),
        maxChunkSize: v.getUint16(13, true),
      };
    case MSG.GetHubNameResponse:
      return { id, name: cString(bytes.slice(1)) };
    case MSG.ConsoleNotification:
      return { id, text: cString(bytes.slice(1)) };
    case MSG.ProgramFlowNotification:
      return { id, running: bytes[1] === 0 };
    case MSG.DeviceNotification:
      return { id, devices: parseDevices(bytes.slice(3, 3 + v.getUint16(1, true))) };
    case MSG.StartFileUploadResponse:
    case MSG.TransferChunkResponse:
    case MSG.ProgramFlowResponse:
    case MSG.DeviceNotificationResponse:
    case MSG.ClearSlotResponse:
      return { id, ok: bytes[1] === 0 };
    default:
      return { id };
  }
}

const DEVICE_SIZES = { 0x00: 2, 0x01: 21, 0x02: 26, 0x0a: 12, 0x0b: 4, 0x0c: 9, 0x0d: 4, 0x0e: 11 };

export function parseDevices(data) {
  const out = [];
  let o = 0;
  const v = view(data);
  while (o < data.length) {
    const type = data[o];
    const size = DEVICE_SIZES[type];
    if (!size || o + size > data.length) break;
    const i16 = (at) => v.getInt16(o + at, true);
    const u16 = (at) => v.getUint16(o + at, true);
    const port = data[o + 1];
    if (type === 0x00) out.push({ kind: 'battery', level: data[o + 1] });
    else if (type === 0x01)
      out.push({ kind: 'imu', yaw: i16(3), pitch: i16(5), roll: i16(7) });
    else if (type === 0x02) out.push({ kind: 'matrix', pixels: [...data.slice(o + 1, o + 26)] });
    else if (type === 0x0a)
      out.push({
        kind: 'motor', port, deviceType: data[o + 2], absolute: i16(3), power: i16(5),
        speed: v.getInt8(o + 7), position: v.getInt32(o + 8, true),
      });
    else if (type === 0x0b) out.push({ kind: 'force', port, value: data[o + 2], pressed: data[o + 3] === 1 });
    else if (type === 0x0c)
      out.push({ kind: 'color', port, color: v.getInt8(o + 2), r: u16(3), g: u16(5), b: u16(7) });
    else if (type === 0x0d) out.push({ kind: 'distance', port, mm: i16(2) });
    else if (type === 0x0e) out.push({ kind: 'colormatrix', port, pixels: [...data.slice(o + 2, o + 11)] });
    o += size;
  }
  return out;
}
