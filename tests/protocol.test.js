import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, crc32, FrameBuffer, build, parse } from '../js/protocol.js';
import { hasImport, highlight } from '../js/editor.js';

test('pack/unpack entspricht dem Testvektor von LEGO', () => {
  const raw = [0, 1, 2, 3, 4, 5, 6, 0, 1, 2, 3, 4, 5, 84, 234, 54, 0, 45, 23, 12];
  const frame = [0, 84, 168, 4, 0, 7, 6, 5, 84, 168, 10, 0, 7, 6, 87, 233, 53, 5, 46, 20, 15, 2];
  assert.deepEqual([...pack(Uint8Array.from(raw))], frame);
  assert.deepEqual([...unpack(Uint8Array.from(frame))], raw);
});

test('Roundtrip für viele Längen und Bytewerte', () => {
  for (let length = 1; length < 600; length++) {
    const data = Uint8Array.from({ length }, (_, i) => (i * 31 + length) % (length % 2 ? 256 : 5));
    assert.deepEqual(unpack(pack(data)), data);
  }
});

test('CRC32 mit Auffüllen und Fortsetzen', () => {
  const text = new TextEncoder().encode('123456789');
  assert.equal(crc32(text), crc32(Uint8Array.from([...text, 0, 0, 0])));
  assert.equal(crc32(new TextEncoder().encode('1234')), 0x9be3e0a3);
  assert.equal(crc32(text.slice(8), crc32(text.slice(0, 8))), crc32(text));
});

test('FrameBuffer setzt Pakete zusammen, auch mit Prioritätsnachricht dazwischen', () => {
  const low = pack(Uint8Array.of(0x21, 65, 66, 67, 0));
  const high = pack(Uint8Array.of(0x20, 0));
  const buffer = new FrameBuffer();
  assert.equal(buffer.push(low.slice(0, 3)).length, 0);
  const frames = buffer.push([1, ...high, ...low.slice(3)]);
  assert.deepEqual(frames.map((f) => parse(unpack(f)).id), [0x20, 0x21]);
});

test('Upload-Anfrage ist richtig aufgebaut', () => {
  const m = build.startUpload('program.py', 3, 0x11223344);
  assert.deepEqual([...m], [0x0c, ...new TextEncoder().encode('program.py'), 0, 3, 0x44, 0x33, 0x22, 0x11]);
});

test('Importe werden erkannt', () => {
  assert.ok(hasImport('from hub import light_matrix, port\n', 'from hub import port'));
  assert.ok(!hasImport('import motor_pair\n', 'import motor'));
});

test('Hervorhebung maskiert HTML', () => {
  assert.ok(!highlight('x = "<img>"').includes('<img>'));
});
