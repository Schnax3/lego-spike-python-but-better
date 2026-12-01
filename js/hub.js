import {
  SERVICE_UUID, RX_UUID, TX_UUID, MSG, build, parse, pack, unpack, crc32, FrameBuffer,
} from './protocol.js';

const TIMEOUT_MS = 5000;

/**
 * Verbindung zu einem Hub. Events:
 * "console" (Text), "program" (läuft ja/nein), "devices" (Sensorwerte), "disconnect"
 */
export class Hub extends EventTarget {
  device = null;
  info = null;
  name = '';
  #rx = null;
  #frames = new FrameBuffer();
  #pending = null;
  #queue = Promise.resolve();

  static get supported() {
    return !!navigator.bluetooth;
  }

  get connected() {
    return !!this.device?.gatt.connected && !!this.info;
  }

  async connect() {
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE_UUID] }],
    });
    this.device.addEventListener('gattserverdisconnected', this.#onDisconnect);
    try {
      const server = await this.device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_UUID);
      this.#rx = await service.getCharacteristic(RX_UUID);
      const tx = await service.getCharacteristic(TX_UUID);
      tx.addEventListener('characteristicvaluechanged', this.#onData);
      await tx.startNotifications();
      // Laut Protokoll immer zuerst InfoRequest
      this.info = await this.#request(build.info(), MSG.InfoResponse);
      this.name = (await this.#request(build.hubName(), MSG.GetHubNameResponse)).name;
      await this.#request(build.deviceNotifications(200), MSG.DeviceNotificationResponse);
    } catch (err) {
      this.disconnect();
      throw err;
    }
  }

  disconnect() {
    if (this.device?.gatt.connected) this.device.gatt.disconnect();
    else this.#onDisconnect();
  }

  /** Lädt Python-Code in einen Slot. onProgress bekommt Werte von 0 bis 1. */
  upload(code, slot, onProgress = () => {}) {
    return this.#serial(async () => {
      const data = new TextEncoder().encode(code);
      // Leerer Slot wird abgelehnt, das ist in Ordnung.
      await this.#request(build.clearSlot(slot), MSG.ClearSlotResponse);
      await this.#expectOk(
        build.startUpload('program.py', slot, crc32(data)),
        MSG.StartFileUploadResponse, 'Hub lehnt den Upload ab');
      // Auf Vielfaches von 4 abrunden, damit die laufende CRC zur Datei-CRC passt
      const size = this.info.maxChunkSize - (this.info.maxChunkSize % 4);
      let running = 0;
      for (let i = 0; i < data.length; i += size) {
        const chunk = data.slice(i, i + size);
        running = crc32(chunk, running);
        await this.#expectOk(build.chunk(running, chunk), MSG.TransferChunkResponse,
          'Übertragung fehlgeschlagen');
        onProgress(Math.min(1, (i + chunk.length) / data.length));
      }
    });
  }

  start(slot) {
    return this.#serial(() => this.#expectOk(build.programFlow(false, slot),
      MSG.ProgramFlowResponse, `Programm in Slot ${slot} konnte nicht starten`));
  }

  stop(slot) {
    return this.#serial(() => this.#expectOk(build.programFlow(true, slot),
      MSG.ProgramFlowResponse, 'Stoppen nicht möglich (läuft gerade ein Programm?)'));
  }

  /** Führt Abläufe nacheinander aus, damit sich Anfragen nicht überschneiden. */
  #serial(task) {
    const result = this.#queue.then(() => {
      if (!this.connected) throw new Error('Kein Hub verbunden');
      return task();
    });
    this.#queue = result.catch(() => {});
    return result;
  }

  async #expectOk(message, responseId, errorText) {
    const response = await this.#request(message, responseId);
    if (!response.ok) throw new Error(errorText);
  }

  async #request(message, responseId) {
    let timer;
    const response = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Der Hub antwortet nicht')), TIMEOUT_MS);
      this.#pending = { responseId, resolve, reject };
    });
    response.catch(() => {}); // wird unten behandelt
    try {
      const frame = pack(message);
      const packet = this.info?.maxPacketSize || frame.length;
      for (let i = 0; i < frame.length; i += packet) {
        await this.#rx.writeValueWithoutResponse(frame.slice(i, i + packet));
      }
      return await response;
    } finally {
      clearTimeout(timer);
      this.#pending = null;
    }
  }

  #onData = (event) => {
    const value = event.target.value;
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    for (const frame of this.#frames.push(bytes)) {
      let message;
      try {
        message = parse(unpack(frame));
      } catch (err) {
        console.warn('Unlesbare Nachricht vom Hub', err);
        continue;
      }
      if (this.#pending?.responseId === message.id) this.#pending.resolve(message);
      else if (message.id === MSG.ConsoleNotification) this.#emit('console', message.text);
      else if (message.id === MSG.ProgramFlowNotification) this.#emit('program', message.running);
      else if (message.id === MSG.DeviceNotification) this.#emit('devices', message.devices);
    }
  };

  #onDisconnect = () => {
    if (!this.device) return;
    this.device.removeEventListener('gattserverdisconnected', this.#onDisconnect);
    this.#pending?.reject(new Error('Verbindung getrennt'));
    this.device = this.info = this.#rx = null;
    this.#frames = new FrameBuffer();
    this.#emit('disconnect');
  };

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
