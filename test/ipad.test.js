// Run: npx esbuild test/ipad.test.js --bundle --platform=node --format=esm --outfile=test/ipad.out.mjs && node --test test/ipad.out.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { encodeWav, toBase64 } from "../src/wav.js";
import { applyEntities } from "../src/ipad-connection.js";

test("writes a 16 kHz mono WAV that keeps length and pitch", () => {
  const rate = 44100;
  const blocks = [];
  for (let b = 0; b < 11; b++) blocks.push(Float32Array.from({ length: 4096 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * (b * 4096 + i)) / rate)));
  const wav = encodeWav(blocks, rate);
  const view = new DataView(wav);
  assert.equal(Buffer.from(wav).toString("latin1", 0, 4), "RIFF");
  assert.equal(view.getUint32(24, true), 16000);
  const samples = new Int16Array(wav, 44);
  const seconds = samples.length / 16000;
  assert.ok(Math.abs(seconds - (11 * 4096) / rate) < 0.001);
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  assert.ok(Math.abs(crossings / seconds - 440) < 3);
  assert.equal(toBase64(wav), Buffer.from(wav).toString("base64"));
});

test("clips loud input and accepts an empty recording", () => {
  assert.deepEqual([...new Int16Array(encodeWav([Float32Array.from([2, -2])], 16000), 44)], [32767, -32768]);
  assert.equal(encodeWav([], 48000).byteLength, 44);
});

test("applies added, changed and removed entities", () => {
  let s = applyEntities({}, { a: { "light.a": { s: "on", a: { brightness: 5, x: 1 } }, "light.b": { s: "off", a: {} } } });
  s = applyEntities(s, { c: { "light.a": { "+": { s: "off" }, "-": { a: ["brightness"] } } }, r: ["light.b"] });
  assert.deepEqual(s, { "light.a": { entity_id: "light.a", state: "off", attributes: { x: 1 } } });
});
