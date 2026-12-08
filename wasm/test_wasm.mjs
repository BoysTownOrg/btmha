import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const createBtmha = require("./btmha.js");

function rmsDb(arr) {
  let sum = 0;
  for (let i = 0; i < arr.length; i++) sum += arr[i] * arr[i];
  return 20 * Math.log10(Math.max(Math.sqrt(sum / Math.max(arr.length, 1)), 1e-20));
}

function frameDynamicRangeDb(arr, sr) {
  const win = Math.round(sr * 0.02);
  const levels = [];
  for (let i = 0; i + win <= arr.length; i += win) {
    let sum = 0;
    for (let j = 0; j < win; j++) sum += arr[i + j] * arr[i + j];
    levels.push(10 * Math.log10(Math.max(sum / win, 1e-20)));
  }
  levels.sort((a, b) => a - b);
  const active = levels.filter((v) => v > levels[levels.length - 1] - 40);
  const p20 = active[Math.floor(active.length * 0.2)];
  const p95 = active[Math.floor(active.length * 0.95)];
  return p95 - p20;
}

function readWavMono16(filePath) {
  const buf = fs.readFileSync(filePath);
  const sampleRate = buf.readUInt32LE(24);
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === "data") {
      const n = size / 2;
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        samples[i] = buf.readInt16LE(offset + 8 + i * 2) / 32768.0;
      }
      return { sampleRate, samples };
    }
    offset += 8 + size + (size % 2);
  }
  throw new Error("WAV data chunk not found");
}

function runScript(Module, samples, sr, script) {
  const n = samples.length;
  const inPtr = Module._malloc(n * 4);
  const outPtr = Module._malloc(n * 4);
  try {
    Module.HEAPF32.set(samples, inPtr >> 2);
    const t0 = performance.now();
    const count = Module.ccall(
      "wasm_process_buffer",
      "number",
      ["number", "number", "number", "number", "string"],
      [inPtr, outPtr, n, sr, script]
    );
    const elapsedMs = performance.now() - t0;
    if (count <= 0) throw new Error(`wasm_process_buffer failed with ${count}`);
    const out = new Float32Array(n);
    out.set(Module.HEAPF32.subarray(outPtr >> 2, (outPtr >> 2) + n));
    for (let i = 0; i < out.length; i++) {
      if (!Number.isFinite(out[i])) throw new Error(`Non-finite output sample at ${i}`);
    }
    const fwsnr = Module._wasm_calc_fwsnr(inPtr, outPtr, n, sr);
    return { out, elapsedMs, fwsnr };
  } finally {
    Module._free(inPtr);
    Module._free(outPtr);
  }
}

const logs = [];
const Module = await createBtmha({
  print: (line) => logs.push(line),
  printErr: (line) => logs.push(line),
});

Module._wasm_init();
const ver = Module.ccall("wasm_version", "string", [], []);
console.log("Wasm BTMHA version:", ver);
if (!ver.includes("BTMHA")) throw new Error("Unexpected wasm_version output");

const wavPath = path.resolve("carrots.wav");
const { sampleRate, samples } = readWavMono16(wavPath);
const drIn = frameDynamicRangeDb(samples, sampleRate);
const inDb = rmsDb(samples);

// 1. Passthrough mixer test
const mix = runScript(Module, samples, sampleRate, "process = mixer\nmixer = 1\n");
const mixGain = rmsDb(mix.out) - inDb;
console.log(`Mixer passthrough: gain=${mixGain.toFixed(2)} dB, fwSNR=${mix.fwsnr.toFixed(1)} dB, ${mix.elapsedMs.toFixed(1)} ms`);
if (Math.abs(mixGain) > 0.2) throw new Error(`Expected unity mixer gain, got ${mixGain} dB`);

// 2. GHA (IIR + WDRC + AFC) test
const ghaIir = runScript(Module, samples, sampleRate, "rms_lev = 65\nprocess = plugin\nplugin = gha\nfir = 0\nafc = 1\n");
const ghaGain = rmsDb(ghaIir.out) - inDb;
const ghaDr = frameDynamicRangeDb(ghaIir.out, sampleRate);
const ghaRt = (samples.length / sampleRate) / (ghaIir.elapsedMs / 1000);
console.log(`GHA (IIR+WDRC+AFC): gain=${ghaGain.toFixed(2)} dB, DR ${drIn.toFixed(1)} -> ${ghaDr.toFixed(1)} dB, fwSNR=${ghaIir.fwsnr.toFixed(1)} dB (${ghaRt.toFixed(1)}x RT)`);

// 3. GHA (FIR + WDRC) test
const ghaFir = runScript(Module, samples, sampleRate, "rms_lev = 65\nprocess = plugin\nplugin = gha\nfir = 1\nafc = 0\n");
const ghaFirGain = rmsDb(ghaFir.out) - inDb;
console.log(`GHA (FIR+WDRC): gain=${ghaFirGain.toFixed(2)} dB, fwSNR=${ghaFir.fwsnr.toFixed(1)} dB (${ghaFir.elapsedMs.toFixed(1)} ms)`);
if (Math.abs(ghaFirGain - ghaGain) < 0.05) {
  throw new Error(`Expected distinct output between GHA IIR+AFC and FIR (got ${ghaGain} vs ${ghaFirGain})`);
}

// 4. Instantaneous compression chain [p0.0 p1.0 p0.1] + icmp_gn tuning test
const icmp = runScript(Module, samples, sampleRate, "rms_lev = 65\nprocess = chain\nchain = [p0.0 p1.0 p0.1]\nplugin0 = ciirfb\nplugin1 = icmp\nicmp_gn = 20\n");
const icmpDr = frameDynamicRangeDb(icmp.out, sampleRate);
const icmpGain20 = rmsDb(icmp.out) - inDb;
console.log(`ICMP Chain (20 dB): gain=${icmpGain20.toFixed(2)} dB, DR ${drIn.toFixed(1)} -> ${icmpDr.toFixed(1)} dB, fwSNR=${icmp.fwsnr.toFixed(1)} dB (${icmp.elapsedMs.toFixed(1)} ms)`);
if (icmpDr >= drIn) throw new Error(`Expected dynamic range compression in ICMP chain: ${drIn} -> ${icmpDr}`);

const icmpLow = runScript(Module, samples, sampleRate, "rms_lev = 65\nprocess = chain\nchain = [p0.0 p1.0 p0.1]\nplugin0 = ciirfb\nplugin1 = icmp\nicmp_gn = 5\n");
const icmpGain5 = rmsDb(icmpLow.out) - inDb;
console.log(`ICMP Chain (5 dB):  gain=${icmpGain5.toFixed(2)} dB`);
if (icmpGain20 - icmpGain5 < 3.0) {
  throw new Error(`Expected icmp_gn parameter to change gain (${icmpGain5} vs ${icmpGain20})`);
}

// 5. Firmware export test in MEMFS
Module.ccall("wasm_exec", "number", ["string"], ["export_fw /test_fw"]);
const fwC = Module.FS.readFile("/test_fw.c", { encoding: "utf8" });
const fwH = Module.FS.readFile("/test_fw.h", { encoding: "utf8" });
if (!fwH.includes("void *cp_0[NPTR]") || !fwC.includes("firmware_process")) {
  throw new Error("Generated firmware missing expected CHAPRO symbols");
}
console.log(`Firmware export OK: test_fw.c (${fwC.length} bytes), test_fw.h (${fwH.length} bytes)`);

// 6. Multi-line tutorial CLI paste + readback test
Module.FS.writeFile("/carrots.wav", fs.readFileSync(wavPath));
Module.ccall("wasm_exec", "number", ["string"], [
  "reset\ninput = carrots.wav\noutput = /_btmha_out.wav\nprocess = plugin\nplugin = gha\nstart\n"
]);
const cliLen = Module._wasm_get_last_io_len();
if (cliLen !== samples.length) {
  throw new Error(`Expected CLI readback len ${samples.length}, got ${cliLen}`);
}
const pIn = Module._malloc(cliLen * 4);
const pOut = Module._malloc(cliLen * 4);
const copied = Module._wasm_copy_last_io(pIn, pOut, cliLen);
Module._free(pIn);
Module._free(pOut);
if (copied !== cliLen) {
  throw new Error(`wasm_copy_last_io returned ${copied}`);
}
console.log(`CLI multi-line tutorial readback OK: ${copied} samples @ ${Module._wasm_get_last_io_sr()} Hz`);

// 7. WDRC Input/Output compression sweep verification at 4 kHz (40 vs 85 dB SPL)
const probeSr = 24000;
const probeN = Math.round(probeSr * 0.35);
const settleN = Math.round(probeSr * 0.15);
const tone4k = new Float32Array(probeN);
for (let i = 0; i < probeN; i++) {
  tone4k[i] = 0.2 * Math.sin((2 * Math.PI * 4000 * i) / probeSr);
}
const probeInDb = rmsDb(tone4k.subarray(settleN));
const ioLow = runScript(Module, tone4k, probeSr, "rms_lev = 40\nprocess = plugin\nplugin = gha\nfir = 0\nafc = 0\n");
const ioHigh = runScript(Module, tone4k, probeSr, "rms_lev = 85\nprocess = plugin\nplugin = gha\nfir = 0\nafc = 0\n");
const gainLow = rmsDb(ioLow.out.subarray(settleN)) - probeInDb;
const gainHigh = rmsDb(ioHigh.out.subarray(settleN)) - probeInDb;
console.log(`WDRC 4 kHz I/O: 40 dB in -> ${(40 + gainLow).toFixed(1)} dB out (${gainLow.toFixed(1)} dB gain); 85 dB in -> ${(85 + gainHigh).toFixed(1)} dB out (${gainHigh.toFixed(1)} dB gain)`);
if (gainLow - gainHigh < 5.0) {
  throw new Error(`Expected WDRC compression at 4 kHz (40 dB gain ${gainLow} vs 85 dB gain ${gainHigh})`);
}

console.log("PASS: Wasm BTMHA verification succeeded.");
