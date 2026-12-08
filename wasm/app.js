(() => {
  "use strict";

  const AUDIOGRAM_PRESETS = {
    default_dsl: {
      tkgain: [-13.5942, -16.5909, -3.7978, 6.6176, 11.3050, 23.7183, 35.8586, 37.3885],
      cr:     [0.7, 0.9, 1.0, 1.1, 1.2, 1.4, 1.6, 1.7],
      bolt:   [78.7667, 88.2, 90.7, 92.8333, 98.2, 103.3, 101.9, 99.8],
    },
    mild_hf: {
      tkgain: [0.0, 0.0, 2.0, 6.0, 12.0, 18.0, 24.0, 26.0],
      cr:     [1.0, 1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.7],
      bolt:   [90.0, 92.0, 95.0, 98.0, 100.0, 102.0, 102.0, 100.0],
    },
    steep_hf: {
      tkgain: [-6.0, -4.0, 0.0, 8.0, 20.0, 32.0, 40.0, 42.0],
      cr:     [1.0, 1.0, 1.0, 1.2, 1.5, 1.8, 2.0, 2.0],
      bolt:   [85.0, 88.0, 92.0, 96.0, 102.0, 105.0, 105.0, 103.0],
    },
    flat_mod: {
      tkgain: [18.0, 18.0, 20.0, 20.0, 22.0, 22.0, 24.0, 24.0],
      cr:     [1.4, 1.4, 1.5, 1.5, 1.6, 1.6, 1.7, 1.7],
      bolt:   [100.0, 100.0, 102.0, 102.0, 104.0, 104.0, 104.0, 102.0],
    },
    flat_unity: {
      tkgain: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
      cr:     [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
      bolt:   [110.0, 110.0, 110.0, 110.0, 110.0, 110.0, 110.0, 110.0],
    },
  };
  const CROSS_FREQS = [317.2, 503.0, 797.6, 1264.9, 2005.9, 3181.1, 5044.7];
  const BAND_LABELS = ["<317", "400", "630", "1.0k", "1.6k", "2.5k", "4.0k", ">5.0k"];

  // DOM elements
  const statusBadge = document.getElementById("statusBadge");
  const statusText = document.getElementById("statusText");
  const btnClear = document.getElementById("btnClear");
  const btnProc = document.getElementById("btnProc");
  const procModeTitle = document.getElementById("procModeTitle");
  const procModeSub = document.getElementById("procModeSub");
  const btnPlay = document.getElementById("btnPlay");
  const btnRestart = document.getElementById("btnRestart");
  const chkLevelMatch = document.getElementById("chkLevelMatch");
  const chkLoop = document.getElementById("chkLoop");
  const timeReadout = document.getElementById("timeReadout");
  const clipLabel = document.getElementById("clipLabel");
  const hoverReadout = document.getElementById("hoverReadout");
  const legendSeries = document.getElementById("legendSeries");
  const viewTabButtons = Array.from(document.querySelectorAll("#viewTabs .view-tab"));
  const canvas = document.getElementById("waveform");
  const ctx2d = canvas.getContext("2d");

  const presetButtons = Array.from(document.querySelectorAll("#presetBar .preset-btn"));
  const rngSpl = document.getElementById("rngSpl");
  const valSpl = document.getElementById("valSpl");
  const selChunk = document.getElementById("selChunk");
  const selAudiogram = document.getElementById("selAudiogram");
  const rngGainOffset = document.getElementById("rngGainOffset");
  const valGainOffset = document.getElementById("valGainOffset");
  const selAfc = document.getElementById("selAfc");
  const rngAttack = document.getElementById("rngAttack");
  const valAttack = document.getElementById("valAttack");
  const rngRelease = document.getElementById("rngRelease");
  const valRelease = document.getElementById("valRelease");
  const rngIcmpGain = document.getElementById("rngIcmpGain");
  const valIcmpGain = document.getElementById("valIcmpGain");
  const ghaControls = Array.from(document.querySelectorAll(".gha-only"));
  const icmpControls = Array.from(document.querySelectorAll(".icmp-only"));

  const metVersion = document.getElementById("metVersion");
  const metProc = document.getElementById("metProc");
  const metGain = document.getElementById("metGain");
  const metDr = document.getElementById("metDr");
  const metFwsnr = document.getElementById("metFwsnr");
  const metSpeed = document.getElementById("metSpeed");

  const wavInput = document.getElementById("wavInput");
  const selStimulus = document.getElementById("selStimulus");
  const btnUploadWav = document.getElementById("btnUploadWav");
  const btnDownloadWav = document.getElementById("btnDownloadWav");
  const btnExportVars = document.getElementById("btnExportVars");
  const btnExportFw = document.getElementById("btnExportFw");

  const lstInput = document.getElementById("lstInput");
  const btnUploadLst = document.getElementById("btnUploadLst");
  const btnDownloadLst = document.getElementById("btnDownloadLst");
  const btnShareLink = document.getElementById("btnShareLink");
  const btnRunScript = document.getElementById("btnRunScript");
  const bandEqGrid = document.getElementById("bandEqGrid");
  const btnResetBands = document.getElementById("btnResetBands");
  const scriptEditor = document.getElementById("scriptEditor");
  const cliOutput = document.getElementById("cliOutput");
  const cliInput = document.getElementById("cliInput");
  const btnClearConsole = document.getElementById("btnClearConsole");
  const btnGuide = document.getElementById("btnGuide");
  const btnCloseGuide = document.getElementById("btnCloseGuide");
  const guideModal = document.getElementById("guideModal");

  // Application state
  let wasmModule = null;
  let audioCtx = null;
  let sampleRate = 24000;
  let clearSamples = null;
  let procRawSamples = null;
  let clearPlayBuffer = null;
  let procPlayBuffer = null;
  let currentFileName = "carrots.wav";
  let carrotsCache = null;
  let activePreset = "gha_iir";

  // Synchronized A/B playback state
  let mode = "clear"; // "clear" | "proc"
  let isPlaying = false;
  let playbackOffset = 0;
  let playbackStartCtxTime = 0;
  let srcClear = null;
  let srcProc = null;
  let gainClear = null;
  let gainProc = null;
  let rafId = null;
  let reprocessTimer = null;

  let envClear = null;
  let envProc = null;
  let plotView = "waveform"; // "waveform" | "spectrum" | "gain" | "io"
  let specData = null;       // { freqs, inDb, outDb, gainDb }
  let ioData = null;         // { levels, series: [{ freq, label, color, outSpl, gainDb }] }
  let ioScriptKey = null;
  let suppressConsole = false;
  let hoverX = null;
  let currentBandGains = AUDIOGRAM_PRESETS.default_dsl.tkgain.slice();
  const bandSliderEls = [];
  const bandValEls = [];
  const cliHistory = [];
  let cliHistoryIdx = -1;

  function setStatus(kind, msg) {
    statusBadge.className = `badge ${kind}`;
    statusText.textContent = msg;
  }

  function appendConsole(text) {
    if (!text || suppressConsole) return;
    cliOutput.textContent += text + "\n";
    cliOutput.scrollTop = cliOutput.scrollHeight;
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    return `${m}:${r < 10 ? "0" : ""}${r.toFixed(1)}`;
  }

  function computeRms(arr) {
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i] * arr[i];
    return Math.sqrt(sum / Math.max(arr.length, 1));
  }

  function computePeak(arr) {
    let pk = 0;
    for (let i = 0; i < arr.length; i++) {
      const a = Math.abs(arr[i]);
      if (a > pk) pk = a;
    }
    return pk;
  }

  function frameDynamicRangeDb(arr, sr) {
    const win = Math.max(1, Math.round(sr * 0.02));
    const levels = [];
    for (let i = 0; i + win <= arr.length; i += win) {
      let sum = 0;
      for (let j = 0; j < win; j++) sum += arr[i + j] * arr[i + j];
      levels.push(10 * Math.log10(Math.max(sum / win, 1e-20)));
    }
    if (levels.length < 5) return 0;
    levels.sort((a, b) => a - b);
    const maxL = levels[levels.length - 1];
    const active = levels.filter((v) => v > maxL - 40);
    if (active.length < 5) return 0;
    const p20 = active[Math.floor(active.length * 0.2)];
    const p95 = active[Math.floor(active.length * 0.95)];
    return p95 - p20;
  }

  function parseWavArrayBuffer(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    if (view.byteLength < 44) throw new Error("WAV file too small");
    const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
    const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
    if (riff !== "RIFF" || wave !== "WAVE") {
      throw new Error("Unsupported file format (expected PCM WAV)");
    }

    let audioFormat = 1;
    let numChannels = 1;
    let sr = 24000;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataSize = 0;

    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const id = String.fromCharCode(
        view.getUint8(offset), view.getUint8(offset + 1),
        view.getUint8(offset + 2), view.getUint8(offset + 3)
      );
      const size = view.getUint32(offset + 4, true);
      if (id === "fmt ") {
        audioFormat = view.getUint16(offset + 8, true);
        numChannels = view.getUint16(offset + 10, true);
        sr = view.getUint32(offset + 12, true);
        bitsPerSample = view.getUint16(offset + 22, true);
      } else if (id === "data") {
        dataOffset = offset + 8;
        dataSize = Math.min(size, view.byteLength - dataOffset);
        break;
      }
      offset += 8 + size + (size % 2);
    }

    if (dataOffset < 0) throw new Error("WAV data chunk not found");
    const bytesPerSample = bitsPerSample / 8;
    const numFrames = Math.floor(dataSize / (bytesPerSample * numChannels));
    const out = new Float32Array(numFrames);

    for (let i = 0; i < numFrames; i++) {
      let sum = 0;
      for (let ch = 0; ch < numChannels; ch++) {
        const pos = dataOffset + (i * numChannels + ch) * bytesPerSample;
        if (audioFormat === 3 && bitsPerSample === 32) {
          sum += view.getFloat32(pos, true);
        } else if (audioFormat === 1 && bitsPerSample === 16) {
          sum += view.getInt16(pos, true) / 32768.0;
        } else if (audioFormat === 1 && bitsPerSample === 24) {
          let val = view.getUint8(pos) | (view.getUint8(pos + 1) << 8) | (view.getUint8(pos + 2) << 16);
          if (val & 0x800000) val |= ~0xffffff;
          sum += val / 8388608.0;
        } else if (audioFormat === 1 && bitsPerSample === 32) {
          sum += view.getInt32(pos, true) / 2147483648.0;
        } else {
          throw new Error(`Unsupported WAV encoding (format=${audioFormat}, bits=${bitsPerSample})`);
        }
      }
      out[i] = sum / numChannels;
    }

    return { sampleRate: sr, samples: out };
  }

  function encodeWav16(samples, sr) {
    const n = samples.length;
    const buffer = new ArrayBuffer(44 + n * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + n * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, n * 2, true);

    for (let i = 0; i < n; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function encodeScriptToHash(scriptText, view) {
    const bytes = new TextEncoder().encode(scriptText);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const params = new URLSearchParams();
    params.set("script", b64);
    if (view && view !== "waveform") params.set("view", view);
    return `#${params.toString()}`;
  }

  function decodeScriptFromHash(hashStr) {
    if (!hashStr || hashStr.length < 2) return null;
    const params = new URLSearchParams(hashStr.slice(1));
    const b64 = params.get("script");
    if (!b64) return null;
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const std = b64.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const bin = atob(std);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return {
      script: new TextDecoder().decode(bytes),
      view: params.get("view") || null,
    };
  }

  function initBandSliders() {
    bandEqGrid.innerHTML = "";
    bandSliderEls.length = 0;
    bandValEls.length = 0;
    for (let i = 0; i < 8; i++) {
      const cell = document.createElement("div");
      cell.className = "band-cell";
      const freqEl = document.createElement("div");
      freqEl.className = "band-freq";
      freqEl.textContent = `${BAND_LABELS[i]} Hz`;
      const valEl = document.createElement("div");
      valEl.className = "band-val";
      const slider = document.createElement("input");
      slider.type = "range";
      slider.min = "-20";
      slider.max = "50";
      slider.step = "0.5";
      slider.value = String(currentBandGains[i]);
      slider.setAttribute("aria-label", `Band ${i + 1} (${BAND_LABELS[i]} Hz) gain in dB`);
      slider.addEventListener("input", () => {
        currentBandGains[i] = Number(slider.value);
        updateBandLabels();
        schedulePresetReprocess();
      });
      cell.appendChild(freqEl);
      cell.appendChild(valEl);
      cell.appendChild(slider);
      bandEqGrid.appendChild(cell);
      bandSliderEls.push(slider);
      bandValEls.push(valEl);
    }
    updateBandLabels();
  }

  function updateBandLabels() {
    const off = Number(rngGainOffset.value);
    for (let i = 0; i < bandSliderEls.length; i++) {
      const eff = currentBandGains[i] + off;
      bandSliderEls[i].value = String(currentBandGains[i]);
      bandValEls[i].textContent = `${eff >= 0 ? "+" : ""}${eff.toFixed(1)}`;
    }
  }

  function loadAudiogramIntoBands(key) {
    const ag = AUDIOGRAM_PRESETS[key] || AUDIOGRAM_PRESETS.default_dsl;
    currentBandGains = ag.tkgain.slice();
    updateBandLabels();
  }

  function buildPresetScript(preset) {
    const spl = Number(rngSpl.value);
    const chunk = Number(selChunk.value);
    const gainOff = Number(rngGainOffset.value);
    const afc = Number(selAfc.value);
    const atk = Number(rngAttack.value);
    const rel = Number(rngRelease.value);
    const icmpGn = Number(rngIcmpGain.value);
    const ag = AUDIOGRAM_PRESETS[selAudiogram.value] || AUDIOGRAM_PRESETS.default_dsl;

    const shiftedGain = currentBandGains.map((g) => (g + gainOff).toFixed(2)).join(" ");
    const crStr = ag.cr.map((c) => c.toFixed(2)).join(" ");
    const boltStr = ag.bolt.map((b) => b.toFixed(1)).join(" ");

    if (preset === "gha_iir") {
      return [
        "# Generic Hearing Aid (IIR filterbank + 8-band WDRC + AFC)",
        `rms_lev     = ${spl}`,
        `chunk       = ${chunk}`,
        "process     = plugin",
        "plugin      = gha",
        "fir         = 0",
        `afc         = ${afc}`,
        `dsl_attack  = ${atk}`,
        `dsl_release = ${rel}`,
        `dsl_tkgain  = [${shiftedGain}]`,
        `dsl_cr      = [${crStr}]`,
        `dsl_bolt    = [${boltStr}]`,
      ].join("\n");
    }
    if (preset === "gha_fir") {
      return [
        "# Generic Hearing Aid (FIR filterbank + 8-band WDRC)",
        `rms_lev     = ${spl}`,
        `chunk       = ${chunk}`,
        "process     = plugin",
        "plugin      = gha",
        "fir         = 1",
        `afc         = ${afc}`,
        `dsl_attack  = ${atk}`,
        `dsl_release = ${rel}`,
        `dsl_tkgain  = [${shiftedGain}]`,
        `dsl_cr      = [${crStr}]`,
        `dsl_bolt    = [${boltStr}]`,
      ].join("\n");
    }
    if (preset === "icmp_chain") {
      return [
        "# Instantaneous Compression Chain (Complex IIR Gammatone + ICMP)",
        `rms_lev     = ${spl}`,
        `chunk       = ${chunk}`,
        "process     = chain",
        "chain       = [p0.0 p1.0 p0.1]",
        "plugin0     = ciirfb",
        "plugin1     = icmp",
        `icmp_gn     = ${icmpGn}`,
      ].join("\n");
    }
    return [
      "# Passthrough Mixer (Unity gain reference)",
      `rms_lev     = ${spl}`,
      `chunk       = ${chunk}`,
      "process     = mixer",
      "mixer       = 1",
    ].join("\n");
  }

  function updatePresetUI(preset) {
    activePreset = preset;
    presetButtons.forEach((b) => b.classList.toggle("active", b.dataset.preset === preset));
    const isGha = preset === "gha_iir" || preset === "gha_fir";
    const isIcmp = preset === "icmp_chain";
    ghaControls.forEach((el) => el.classList.toggle("hidden", !isGha));
    icmpControls.forEach((el) => el.classList.toggle("hidden", !isIcmp));

    if (preset === "gha_iir") {
      procModeTitle.textContent = "GHA (IIR + WDRC + AFC)";
      procModeSub.textContent = "8-band IIR filterbank, DSL WDRC, and adaptive feedback cancellation";
      metProc.textContent = "gha (IIR)";
    } else if (preset === "gha_fir") {
      procModeTitle.textContent = "GHA (FIR + WDRC)";
      procModeSub.textContent = "8-band linear-phase FIR filterbank + DSL WDRC";
      metProc.textContent = "gha (FIR)";
    } else if (preset === "icmp_chain") {
      procModeTitle.textContent = "ICMP Chain (ciirfb + icmp)";
      procModeSub.textContent = "Multi-stage chain: [p0.0 p1.0 p0.1] complex gammatone + ICMP";
      metProc.textContent = "ciirfb + icmp";
    } else if (preset === "mixer") {
      procModeTitle.textContent = "Passthrough Mixer";
      procModeSub.textContent = "Unity-gain reference mixer (mixer = 1)";
      metProc.textContent = "mixer";
    } else {
      procModeTitle.textContent = "Custom BTMHA Script";
      procModeSub.textContent = "User-edited .lst script running in BTMHA";
      metProc.textContent = "custom .lst";
    }
  }

  function syncSliderLabels() {
    valSpl.textContent = `${rngSpl.value} dB SPL`;
    const g = Number(rngGainOffset.value);
    valGainOffset.textContent = `${g >= 0 ? "+" : ""}${g} dB`;
    valAttack.textContent = `${rngAttack.value} ms`;
    valRelease.textContent = `${rngRelease.value} ms`;
    valIcmpGain.textContent = `${rngIcmpGain.value} dB`;
    updateBandLabels();
  }

  function ensureAudioCtx() {
    if (!audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function getScaledPlaybackArrays() {
    const clear = new Float32Array(clearSamples.length);
    const proc = new Float32Array(procRawSamples.length);

    if (chkLevelMatch.checked) {
      const rmsClear = computeRms(clearSamples);
      const rmsProc = computeRms(procRawSamples);
      const matchScale = rmsProc > 1e-12 ? rmsClear / rmsProc : 1.0;
      const maxPeak = Math.max(computePeak(clearSamples), computePeak(procRawSamples) * matchScale);
      const headroom = maxPeak > 0.95 ? 0.95 / maxPeak : 1.0;
      for (let i = 0; i < clear.length; i++) {
        clear[i] = clearSamples[i] * headroom;
        proc[i] = procRawSamples[i] * matchScale * headroom;
      }
    } else {
      const maxPeak = Math.max(computePeak(clearSamples), computePeak(procRawSamples));
      const headroom = maxPeak > 0.95 ? 0.95 / maxPeak : 1.0;
      for (let i = 0; i < clear.length; i++) {
        clear[i] = clearSamples[i] * headroom;
        proc[i] = procRawSamples[i] * headroom;
      }
    }
    return { clear, proc };
  }

  function buildEnvelopes(clearArr, procArr) {
    const bins = canvas.width;
    const step = clearArr.length / bins;
    const eC = new Float32Array(bins);
    const eP = new Float32Array(bins);
    let maxVal = 1e-6;

    for (let b = 0; b < bins; b++) {
      const s0 = Math.floor(b * step);
      const s1 = Math.min(clearArr.length, Math.floor((b + 1) * step));
      let pC = 0;
      let pP = 0;
      for (let i = s0; i < s1; i++) {
        const aC = Math.abs(clearArr[i]);
        const aP = Math.abs(procArr[i]);
        if (aC > pC) pC = aC;
        if (aP > pP) pP = aP;
      }
      eC[b] = pC;
      eP[b] = pP;
      if (pC > maxVal) maxVal = pC;
      if (pP > maxVal) maxVal = pP;
    }

    for (let b = 0; b < bins; b++) {
      eC[b] /= maxVal;
      eP[b] /= maxVal;
    }
    envClear = eC;
    envProc = eP;
  }

  function getDuration() {
    return clearSamples ? clearSamples.length / sampleRate : 0;
  }

  function getCurrentTime() {
    if (!isPlaying || !audioCtx) return playbackOffset;
    const dur = getDuration();
    if (dur <= 0) return 0;
    const elapsed = audioCtx.currentTime - playbackStartCtxTime;
    const t = playbackOffset + elapsed;
    return chkLoop.checked ? t % dur : Math.min(t, dur);
  }

  function fftRadix2(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let tr = re[i]; re[i] = re[j]; re[j] = tr;
        let ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wlenRe = Math.cos(ang);
      const wlenIm = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let wRe = 1.0, wIm = 0.0;
        for (let j = 0; j < half; j++) {
          const uRe = re[i + j], uIm = im[i + j];
          const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
          const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
          re[i + j] = uRe + vRe;
          im[i + j] = uIm + vIm;
          re[i + j + half] = uRe - vRe;
          im[i + j + half] = uIm - vIm;
          const nextWRe = wRe * wlenRe - wIm * wlenIm;
          wIm = wRe * wlenIm + wIm * wlenRe;
          wRe = nextWRe;
        }
      }
    }
  }

  function computeWelchPsd(samples, nfft = 1024) {
    const bins = (nfft >> 1) + 1;
    const psd = new Float64Array(bins);
    const win = new Float32Array(nfft);
    let winPow = 0;
    for (let i = 0; i < nfft; i++) {
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (nfft - 1)));
      win[i] = w;
      winPow += w * w;
    }
    const step = nfft >> 1;
    const nFrames = Math.max(1, Math.floor((samples.length - step) / step));
    const re = new Float64Array(nfft);
    const im = new Float64Array(nfft);

    for (let f = 0; f < nFrames; f++) {
      const off = f * step;
      const len = Math.min(nfft, samples.length - off);
      re.fill(0);
      im.fill(0);
      for (let i = 0; i < len; i++) {
        re[i] = samples[off + i] * win[i];
      }
      fftRadix2(re, im);
      for (let k = 0; k < bins; k++) {
        psd[k] += re[k] * re[k] + im[k] * im[k];
      }
    }
    const norm = Math.max(nFrames * winPow, 1e-20);
    for (let k = 0; k < bins; k++) {
      psd[k] /= norm;
    }
    return psd;
  }

  function buildSpectrumData(inArr, outArr, sr) {
    const nfft = 1024;
    const psdIn = computeWelchPsd(inArr, nfft);
    const psdOut = computeWelchPsd(outArr, nfft);
    const fMin = 125;
    const fMax = Math.min(sr * 0.48, 10000);
    const nPts = 220;
    const freqs = new Float64Array(nPts);
    const inDb = new Float64Array(nPts);
    const outDb = new Float64Array(nPts);
    const gainDb = new Float64Array(nPts);
    const logMin = Math.log10(fMin);
    const logMax = Math.log10(fMax);
    const binHz = sr / nfft;
    const maxBin = psdIn.length - 1;
    const smoothFactor = Math.pow(2, 1 / 12); // +/- 1/12 oct smoothing (1/6 oct window)

    for (let p = 0; p < nPts; p++) {
      const f = Math.pow(10, logMin + (p / (nPts - 1)) * (logMax - logMin));
      freqs[p] = f;
      const k0 = Math.max(1, Math.floor((f / smoothFactor) / binHz));
      const k1 = Math.min(maxBin, Math.ceil((f * smoothFactor) / binHz));
      let sIn = 0, sOut = 0, cnt = 0;
      for (let k = k0; k <= k1; k++) {
        sIn += psdIn[k];
        sOut += psdOut[k];
        cnt++;
      }
      const pIn = Math.max(sIn / Math.max(cnt, 1), 1e-20);
      const pOut = Math.max(sOut / Math.max(cnt, 1), 1e-20);
      inDb[p] = 10 * Math.log10(pIn);
      outDb[p] = 10 * Math.log10(pOut);
      gainDb[p] = outDb[p] - inDb[p];
    }
    return { freqs, inDb, outDb, gainDb, fMin, fMax };
  }

  function drawPlot() {
    if (plotView === "spectrum") drawSpectrum();
    else if (plotView === "gain") drawInsertionGain();
    else if (plotView === "io") drawIoCurve();
    else drawWaveform();
  }

  function drawFreqGrid(padL, padR, padT, padB, fMin, fMax, yMin, yMax, yStep, unitSuffix) {
    const w = canvas.width;
    const h = canvas.height;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const logMin = Math.log10(fMin);
    const logMax = Math.log10(fMax);
    const xOfF = (f) => padL + ((Math.log10(f) - logMin) / (logMax - logMin)) * plotW;
    const yOfV = (v) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

    ctx2d.fillStyle = "#0f172a";
    ctx2d.fillRect(0, 0, w, h);

    ctx2d.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx2d.textAlign = "right";
    ctx2d.textBaseline = "middle";
    for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) {
      const y = yOfV(v);
      ctx2d.strokeStyle = v === 0 ? "rgba(226, 232, 240, 0.45)" : "rgba(148, 163, 184, 0.16)";
      ctx2d.lineWidth = v === 0 ? 1.2 : 1;
      ctx2d.setLineDash(v === 0 ? [4, 4] : []);
      ctx2d.beginPath();
      ctx2d.moveTo(padL, y);
      ctx2d.lineTo(w - padR, y);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
      ctx2d.fillStyle = "#94a3b8";
      ctx2d.fillText(`${v}${unitSuffix}`, padL - 6, y);
    }

    const fTicks = [125, 250, 500, 1000, 2000, 4000, 8000];
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "top";
    for (const f of fTicks) {
      if (f < fMin || f > fMax) continue;
      const x = xOfF(f);
      ctx2d.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x, padT);
      ctx2d.lineTo(x, h - padB);
      ctx2d.stroke();
      ctx2d.fillStyle = "#94a3b8";
      ctx2d.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x, h - padB + 4);
    }

    ctx2d.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx2d.strokeRect(padL, padT, plotW, plotH);
    return { xOfF, yOfV, plotW, plotH };
  }

  function drawSpectrum() {
    const padL = 48, padR = 14, padT = 12, padB = 22;
    if (!specData) {
      drawFreqGrid(padL, padR, padT, padB, 125, 10000, -80, 0, 20, " dB");
      return;
    }
    const { freqs, inDb, outDb, gainDb, fMin, fMax } = specData;
    let maxDb = -120;
    for (let i = 0; i < freqs.length; i++) {
      if (inDb[i] > maxDb) maxDb = inDb[i];
      if (outDb[i] > maxDb) maxDb = outDb[i];
    }
    const yMax = Math.ceil(maxDb / 10) * 10 + 5;
    const yMin = yMax - 70;
    const { xOfF, yOfV } = drawFreqGrid(padL, padR, padT, padB, fMin, fMax, yMin, yMax, 10, "");

    const plotCurve = (vals, color, width) => {
      ctx2d.strokeStyle = color;
      ctx2d.lineWidth = width;
      ctx2d.beginPath();
      for (let i = 0; i < freqs.length; i++) {
        const x = xOfF(freqs[i]);
        const y = Math.max(padT, Math.min(canvas.height - padB, yOfV(vals[i])));
        if (i === 0) ctx2d.moveTo(x, y);
        else ctx2d.lineTo(x, y);
      }
      ctx2d.stroke();
    };
    plotCurve(inDb, "#60a5fa", 2);
    plotCurve(outDb, "#2dd4bf", 2.2);

    if (hoverX !== null && hoverX >= padL && hoverX <= canvas.width - padR) {
      const frac = (hoverX - padL) / (canvas.width - padL - padR);
      const idx = Math.max(0, Math.min(freqs.length - 1, Math.round(frac * (freqs.length - 1))));
      const x = xOfF(freqs[idx]);
      ctx2d.strokeStyle = "rgba(251, 191, 36, 0.7)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x, padT);
      ctx2d.lineTo(x, canvas.height - padB);
      ctx2d.stroke();
      const fLabel = freqs[idx] >= 1000 ? `${(freqs[idx] / 1000).toFixed(2)} kHz` : `${Math.round(freqs[idx])} Hz`;
      const g = gainDb[idx];
      hoverReadout.textContent = `${fLabel} | In ${inDb[idx].toFixed(1)} dB | Out ${outDb[idx].toFixed(1)} dB (${g >= 0 ? "+" : ""}${g.toFixed(1)} dB)`;
    }
  }

  function drawInsertionGain() {
    const padL = 48, padR = 14, padT = 12, padB = 22;
    if (!specData) {
      drawFreqGrid(padL, padR, padT, padB, 125, 10000, -20, 40, 10, " dB");
      return;
    }
    const { freqs, gainDb, fMin, fMax } = specData;
    let minG = 0, maxG = 10;
    for (let i = 0; i < freqs.length; i++) {
      if (gainDb[i] < minG) minG = gainDb[i];
      if (gainDb[i] > maxG) maxG = gainDb[i];
    }
    const yMin = Math.min(-20, Math.floor((minG - 5) / 10) * 10);
    const yMax = Math.max(30, Math.ceil((maxG + 5) / 10) * 10);
    const { xOfF, yOfV } = drawFreqGrid(padL, padR, padT, padB, fMin, fMax, yMin, yMax, 10, " dB");

    // Subtle DSL crossover markers when using GHA presets
    if (activePreset === "gha_iir" || activePreset === "gha_fir") {
      ctx2d.strokeStyle = "rgba(251, 191, 36, 0.18)";
      ctx2d.lineWidth = 1;
      ctx2d.setLineDash([2, 3]);
      for (const cf of CROSS_FREQS) {
        if (cf >= fMin && cf <= fMax) {
          const cx = xOfF(cf);
          ctx2d.beginPath();
          ctx2d.moveTo(cx, padT);
          ctx2d.lineTo(cx, canvas.height - padB);
          ctx2d.stroke();
        }
      }
      ctx2d.setLineDash([]);
    }

    const yZero = Math.max(padT, Math.min(canvas.height - padB, yOfV(0)));
    ctx2d.fillStyle = "rgba(45, 212, 191, 0.18)";
    ctx2d.beginPath();
    ctx2d.moveTo(xOfF(freqs[0]), yZero);
    for (let i = 0; i < freqs.length; i++) {
      const x = xOfF(freqs[i]);
      const y = Math.max(padT, Math.min(canvas.height - padB, yOfV(gainDb[i])));
      ctx2d.lineTo(x, y);
    }
    ctx2d.lineTo(xOfF(freqs[freqs.length - 1]), yZero);
    ctx2d.closePath();
    ctx2d.fill();

    ctx2d.strokeStyle = "#2dd4bf";
    ctx2d.lineWidth = 2.4;
    ctx2d.beginPath();
    for (let i = 0; i < freqs.length; i++) {
      const x = xOfF(freqs[i]);
      const y = Math.max(padT, Math.min(canvas.height - padB, yOfV(gainDb[i])));
      if (i === 0) ctx2d.moveTo(x, y);
      else ctx2d.lineTo(x, y);
    }
    ctx2d.stroke();

    if (hoverX !== null && hoverX >= padL && hoverX <= canvas.width - padR) {
      const frac = (hoverX - padL) / (canvas.width - padL - padR);
      const idx = Math.max(0, Math.min(freqs.length - 1, Math.round(frac * (freqs.length - 1))));
      const x = xOfF(freqs[idx]);
      const y = Math.max(padT, Math.min(canvas.height - padB, yOfV(gainDb[idx])));
      ctx2d.strokeStyle = "rgba(251, 191, 36, 0.7)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x, padT);
      ctx2d.lineTo(x, canvas.height - padB);
      ctx2d.stroke();
      ctx2d.fillStyle = "#fbbf24";
      ctx2d.beginPath();
      ctx2d.arc(x, y, 4, 0, Math.PI * 2);
      ctx2d.fill();
      const fLabel = freqs[idx] >= 1000 ? `${(freqs[idx] / 1000).toFixed(2)} kHz` : `${Math.round(freqs[idx])} Hz`;
      const g = gainDb[idx];
      hoverReadout.textContent = `${fLabel} | Insertion Gain: ${g >= 0 ? "+" : ""}${g.toFixed(1)} dB`;
    }
  }

  const IO_LEVELS = [30, 40, 50, 60, 70, 80, 90, 95];
  const IO_PROBES = [
    { freq: 500,  label: "500 Hz",  color: "#60a5fa" },
    { freq: 1600, label: "1.6 kHz", color: "#2dd4bf" },
    { freq: 4000, label: "4.0 kHz", color: "#fbbf24" },
  ];

  function sanitizeScriptForProbe(scriptText) {
    return scriptText
      .split(/\r?\n/)
      .filter((line) => {
        const t = line.trim();
        if (!t) return false;
        if (/^(start|play|plot|export|export_fw|quit|exit)\b/i.test(t)) return false;
        if (/^(input|output|rms_lev)\s*=/i.test(t)) return false;
        return true;
      })
      .join("\n");
  }

  function computeIoCurveData(scriptText) {
    if (!wasmModule || !scriptText) return null;
    const sr = 24000;
    const n = Math.round(sr * 0.35); // 350 ms probe
    const settle = Math.round(sr * 0.15); // discard first 150 ms so AGC/filterbank settles
    const baseScript = sanitizeScriptForProbe(scriptText);
    const inPtr = wasmModule._malloc(n * 4);
    const outPtr = wasmModule._malloc(n * 4);
    const probe = new Float32Array(n);
    const out = new Float32Array(n);
    const prevSuppress = suppressConsole;
    suppressConsole = true;

    try {
      const series = IO_PROBES.map((p) => ({
        freq: p.freq,
        label: p.label,
        color: p.color,
        outSpl: new Float64Array(IO_LEVELS.length),
        gainDb: new Float64Array(IO_LEVELS.length),
      }));

      for (let sIdx = 0; sIdx < IO_PROBES.length; sIdx++) {
        const f = IO_PROBES[sIdx].freq;
        const fadeN = Math.round(sr * 0.01);
        for (let i = 0; i < n; i++) {
          const env = i < fadeN ? 0.5 * (1 - Math.cos((Math.PI * i) / fadeN)) : 1.0;
          probe[i] = 0.2 * env * Math.sin((2 * Math.PI * f * i) / sr);
        }
        let sumIn = 0;
        for (let i = settle; i < n; i++) sumIn += probe[i] * probe[i];
        const rmsIn = Math.sqrt(sumIn / Math.max(n - settle, 1));

        wasmModule.HEAPF32.set(probe, inPtr >> 2);

        for (let lIdx = 0; lIdx < IO_LEVELS.length; lIdx++) {
          const lev = IO_LEVELS[lIdx];
          const sweepScript = `${baseScript}\nrms_lev = ${lev}`;
          const count = wasmModule.ccall(
            "wasm_process_buffer",
            "number",
            ["number", "number", "number", "number", "string"],
            [inPtr, outPtr, n, sr, sweepScript]
          );
          if (count <= settle) {
            return null;
          }
          out.set(wasmModule.HEAPF32.subarray(outPtr >> 2, (outPtr >> 2) + n));
          let sumOut = 0;
          for (let i = settle; i < n; i++) sumOut += out[i] * out[i];
          const rmsOut = Math.sqrt(sumOut / Math.max(n - settle, 1));
          const gain = 20 * Math.log10(Math.max(rmsOut, 1e-20) / Math.max(rmsIn, 1e-20));
          series[sIdx].gainDb[lIdx] = gain;
          series[sIdx].outSpl[lIdx] = lev + gain;
        }
      }

      // Restore active user script variables & prepared plugin state for CLI/export commands
      wasmModule._wasm_reset();
      wasmModule.ccall("wasm_exec", "number", ["string"], [
        `srate = ${sampleRate}\ninput = /_btmha_in.wav\noutput = /_btmha_out.wav\n${scriptText}\nprepare`
      ]);
      return { levels: IO_LEVELS, series };
    } catch (_) {
      return null;
    } finally {
      suppressConsole = prevSuppress;
      wasmModule._free(inPtr);
      wasmModule._free(outPtr);
    }
  }

  function ensureIoData() {
    if (!wasmModule) return;
    const key = sanitizeScriptForProbe(scriptEditor.value);
    if (ioData && ioScriptKey === key) return;
    ioData = computeIoCurveData(scriptEditor.value);
    ioScriptKey = key;
  }

  function drawIoCurve() {
    const padL = 52, padR = 16, padT = 12, padB = 22;
    const w = canvas.width;
    const h = canvas.height;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const xMin = 30, xMax = 95;

    ctx2d.fillStyle = "#0f172a";
    ctx2d.fillRect(0, 0, w, h);

    if (!ioData) {
      ctx2d.fillStyle = "#94a3b8";
      ctx2d.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText("Run a valid processor script to compute Input/Output curves", w / 2, h / 2);
      return;
    }

    const { levels, series } = ioData;
    let minY = 30, maxY = 100;
    for (const s of series) {
      for (let i = 0; i < levels.length; i++) {
        if (s.outSpl[i] < minY) minY = s.outSpl[i];
        if (s.outSpl[i] > maxY) maxY = s.outSpl[i];
      }
    }
    const yMin = Math.floor(Math.min(30, minY - 4) / 10) * 10;
    const yMax = Math.ceil(Math.max(100, maxY + 4) / 10) * 10;
    const yStep = (yMax - yMin) > 90 ? 20 : 10;

    const xOfL = (v) => padL + ((v - xMin) / (xMax - xMin)) * plotW;
    const yOfO = (v) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

    // Grid
    ctx2d.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx2d.textAlign = "right";
    ctx2d.textBaseline = "middle";
    for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) {
      const y = yOfO(v);
      ctx2d.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(padL, y);
      ctx2d.lineTo(w - padR, y);
      ctx2d.stroke();
      ctx2d.fillStyle = "#94a3b8";
      ctx2d.fillText(`${v} dB`, padL - 6, y);
    }

    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "top";
    for (let v = 30; v <= 90; v += 10) {
      const x = xOfL(v);
      ctx2d.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x, padT);
      ctx2d.lineTo(x, h - padB);
      ctx2d.stroke();
      ctx2d.fillStyle = "#94a3b8";
      ctx2d.fillText(`${v}`, x, h - padB + 4);
    }

    ctx2d.strokeStyle = "rgba(148, 163, 184, 0.3)";
    ctx2d.strokeRect(padL, padT, plotW, plotH);

    // 1:1 Unity Gain reference diagonal (Out == In)
    ctx2d.save();
    ctx2d.beginPath();
    ctx2d.rect(padL, padT, plotW, plotH);
    ctx2d.clip();

    ctx2d.strokeStyle = "rgba(226, 232, 240, 0.38)";
    ctx2d.lineWidth = 1.2;
    ctx2d.setLineDash([4, 4]);
    ctx2d.beginPath();
    ctx2d.moveTo(xOfL(xMin), yOfO(xMin));
    ctx2d.lineTo(xOfL(xMax), yOfO(xMax));
    ctx2d.stroke();
    ctx2d.setLineDash([]);

    // Active rms_lev operating-level marker
    const curSpl = Number(rngSpl.value);
    if (curSpl >= xMin && curSpl <= xMax) {
      const cx = xOfL(curSpl);
      ctx2d.strokeStyle = "rgba(148, 163, 184, 0.35)";
      ctx2d.lineWidth = 1;
      ctx2d.setLineDash([2, 3]);
      ctx2d.beginPath();
      ctx2d.moveTo(cx, padT);
      ctx2d.lineTo(cx, h - padB);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
    }

    // Series curves + markers
    for (const s of series) {
      ctx2d.strokeStyle = s.color;
      ctx2d.lineWidth = 2.2;
      ctx2d.beginPath();
      for (let i = 0; i < levels.length; i++) {
        const x = xOfL(levels[i]);
        const y = yOfO(s.outSpl[i]);
        if (i === 0) ctx2d.moveTo(x, y);
        else ctx2d.lineTo(x, y);
      }
      ctx2d.stroke();

      ctx2d.fillStyle = s.color;
      for (let i = 0; i < levels.length; i++) {
        ctx2d.beginPath();
        ctx2d.arc(xOfL(levels[i]), yOfO(s.outSpl[i]), 3, 0, Math.PI * 2);
        ctx2d.fill();
      }
    }
    ctx2d.restore();

    // Hover crosshair snapped to nearest tested input level
    if (hoverX !== null && hoverX >= padL && hoverX <= w - padR) {
      const hoverSpl = xMin + ((hoverX - padL) / plotW) * (xMax - xMin);
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < levels.length; i++) {
        const d = Math.abs(levels[i] - hoverSpl);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      const x = xOfL(levels[bestIdx]);
      ctx2d.strokeStyle = "rgba(251, 191, 36, 0.7)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x, padT);
      ctx2d.lineTo(x, h - padB);
      ctx2d.stroke();

      const parts = series.map((s) => {
        const o = s.outSpl[bestIdx];
        const g = s.gainDb[bestIdx];
        return `${s.label}: ${o.toFixed(1)} (${g >= 0 ? "+" : ""}${g.toFixed(1)})`;
      });
      hoverReadout.textContent = `In ${levels[bestIdx]} dB SPL | ${parts.join(" | ")}`;
    }
  }

  function setPlotView(nextView) {
    plotView = nextView;
    hoverX = null;
    hoverReadout.textContent = "";
    viewTabButtons.forEach((b) => b.classList.toggle("active", b.dataset.view === nextView));
    if (nextView === "gain") {
      legendSeries.innerHTML = '<span><span class="legend-swatch" style="background:#2dd4bf;"></span>Out &minus; In (dB)</span>';
    } else if (nextView === "io") {
      legendSeries.innerHTML =
        '<span><span class="legend-swatch" style="background:#60a5fa;"></span>500 Hz</span>' +
        '<span style="margin-left:8px;"><span class="legend-swatch" style="background:#2dd4bf;"></span>1.6 kHz</span>' +
        '<span style="margin-left:8px;"><span class="legend-swatch" style="background:#fbbf24;"></span>4.0 kHz</span>' +
        '<span style="margin-left:8px;color:#94a3b8;">-- 1:1</span>';
      ensureIoData();
    } else {
      legendSeries.innerHTML = '<span><span class="legend-swatch" style="background:#60a5fa;"></span>Input</span><span style="margin-left:10px;"><span class="legend-swatch" style="background:#2dd4bf;"></span>BTMHA Output</span>';
    }
    canvas.style.cursor = nextView === "waveform" ? "pointer" : "crosshair";
    drawPlot();
  }

  function drawWaveform() {
    const w = canvas.width;
    const h = canvas.height;
    const mid = h / 2;
    ctx2d.fillStyle = "#0f172a";
    ctx2d.fillRect(0, 0, w, h);

    ctx2d.strokeStyle = "rgba(148, 163, 184, 0.2)";
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    ctx2d.moveTo(0, mid);
    ctx2d.lineTo(w, mid);
    ctx2d.stroke();

    if (envClear && envProc) {
      const amp = h * 0.44;
      const drawEnv = (env, color) => {
        ctx2d.fillStyle = color;
        for (let x = 0; x < w; x++) {
          const v = env[x] * amp;
          if (v > 0.5) ctx2d.fillRect(x, mid - v, 1, v * 2);
        }
      };
      if (mode === "clear") {
        drawEnv(envProc, "rgba(45, 212, 191, 0.28)");
        drawEnv(envClear, "rgba(96, 165, 250, 0.88)");
      } else {
        drawEnv(envClear, "rgba(96, 165, 250, 0.28)");
        drawEnv(envProc, "rgba(45, 212, 191, 0.90)");
      }
    }

    const dur = getDuration();
    if (dur > 0) {
      const px = Math.max(0, Math.min(w - 1, (getCurrentTime() / dur) * w));
      ctx2d.strokeStyle = "#f87171";
      ctx2d.lineWidth = 2;
      ctx2d.beginPath();
      ctx2d.moveTo(px, 0);
      ctx2d.lineTo(px, h);
      ctx2d.stroke();
    }
  }

  function updateTimeDisplay() {
    timeReadout.textContent = `${formatTime(getCurrentTime())} / ${formatTime(getDuration())}`;
  }

  function stopSourcesOnly() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (srcClear) {
      srcClear.onended = null;
      try { srcClear.stop(); } catch (_) {}
      srcClear.disconnect();
      srcClear = null;
    }
    if (srcProc) {
      srcProc.onended = null;
      try { srcProc.stop(); } catch (_) {}
      srcProc.disconnect();
      srcProc = null;
    }
    if (gainClear) { gainClear.disconnect(); gainClear = null; }
    if (gainProc) { gainProc.disconnect(); gainProc = null; }
  }

  function pausePlayback() {
    if (!isPlaying) return;
    playbackOffset = getCurrentTime();
    stopSourcesOnly();
    isPlaying = false;
    btnPlay.textContent = "Play";
    drawPlot();
    updateTimeDisplay();
  }

  function startPlayback(offsetSec = playbackOffset) {
    if (!clearSamples || !procRawSamples) return;
    const ctx = ensureAudioCtx();
    if (!clearPlayBuffer || !procPlayBuffer) {
      const { clear, proc } = getScaledPlaybackArrays();
      clearPlayBuffer = ctx.createBuffer(1, clear.length, sampleRate);
      clearPlayBuffer.copyToChannel(clear, 0);
      procPlayBuffer = ctx.createBuffer(1, proc.length, sampleRate);
      procPlayBuffer.copyToChannel(proc, 0);
    }

    stopSourcesOnly();
    const dur = getDuration();
    const startOff = dur > 0 ? Math.max(0, offsetSec % dur) : 0;

    srcClear = ctx.createBufferSource();
    srcProc = ctx.createBufferSource();
    srcClear.buffer = clearPlayBuffer;
    srcProc.buffer = procPlayBuffer;
    srcClear.loop = chkLoop.checked;
    srcProc.loop = chkLoop.checked;

    gainClear = ctx.createGain();
    gainProc = ctx.createGain();
    gainClear.gain.value = mode === "clear" ? 1.0 : 0.0;
    gainProc.gain.value = mode === "proc" ? 1.0 : 0.0;

    srcClear.connect(gainClear).connect(ctx.destination);
    srcProc.connect(gainProc).connect(ctx.destination);

    const now = ctx.currentTime + 0.015;
    srcClear.start(now, startOff);
    srcProc.start(now, startOff);

    playbackOffset = startOff;
    playbackStartCtxTime = now;
    isPlaying = true;
    btnPlay.textContent = "Pause";

    srcClear.onended = () => {
      if (isPlaying && !chkLoop.checked) {
        isPlaying = false;
        playbackOffset = 0;
        stopSourcesOnly();
        btnPlay.textContent = "Play";
        drawPlot();
        updateTimeDisplay();
      }
    };

    const tick = () => {
      if (!isPlaying) return;
      if (plotView === "waveform") drawWaveform();
      updateTimeDisplay();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function setMode(nextMode) {
    mode = nextMode;
    btnClear.classList.toggle("active-clear", mode === "clear");
    btnProc.classList.toggle("active-proc", mode === "proc");
    if (isPlaying && audioCtx && gainClear && gainProc) {
      const now = audioCtx.currentTime;
      const ramp = 0.025;
      gainClear.gain.cancelScheduledValues(now);
      gainProc.gain.cancelScheduledValues(now);
      gainClear.gain.setValueAtTime(gainClear.gain.value, now);
      gainProc.gain.setValueAtTime(gainProc.gain.value, now);
      gainClear.gain.linearRampToValueAtTime(mode === "clear" ? 1.0 : 0.0, now + ramp);
      gainProc.gain.linearRampToValueAtTime(mode === "proc" ? 1.0 : 0.0, now + ramp);
    }
    drawPlot();
  }

  function rebuildAudioBuffers(preservePlayback = true) {
    if (!clearSamples || !procRawSamples) return;
    const wasPlaying = isPlaying;
    const savedOffset = getCurrentTime();
    if (wasPlaying) stopSourcesOnly();

    const { clear, proc } = getScaledPlaybackArrays();
    buildEnvelopes(clear, proc);

    if (audioCtx) {
      clearPlayBuffer = audioCtx.createBuffer(1, clear.length, sampleRate);
      clearPlayBuffer.copyToChannel(clear, 0);
      procPlayBuffer = audioCtx.createBuffer(1, proc.length, sampleRate);
      procPlayBuffer.copyToChannel(proc, 0);
    } else {
      clearPlayBuffer = null;
      procPlayBuffer = null;
    }

    drawPlot();
    updateTimeDisplay();
    if (preservePlayback && wasPlaying) {
      startPlayback(savedOffset);
    }
  }

  function runBtmhaScript(scriptText) {
    if (!wasmModule || !clearSamples) return;
    setStatus("working", "Processing in BTMHA Wasm...");
    const n = clearSamples.length;
    const inPtr = wasmModule._malloc(n * 4);
    const outPtr = wasmModule._malloc(n * 4);

    try {
      wasmModule.HEAPF32.set(clearSamples, inPtr >> 2);
      const t0 = performance.now();
      const count = wasmModule.ccall(
        "wasm_process_buffer",
        "number",
        ["number", "number", "number", "number", "string"],
        [inPtr, outPtr, n, sampleRate, scriptText]
      );
      const elapsedMs = performance.now() - t0;

      if (count <= 0) {
        throw new Error(`BTMHA script failed (code ${count}) — check CLI console output.`);
      }

      const out = new Float32Array(n);
      out.set(wasmModule.HEAPF32.subarray(outPtr >> 2, (outPtr >> 2) + n));

      // Compute delay-aligned fwSNR inside Wasm
      const fwsnr = wasmModule._wasm_calc_fwsnr(inPtr, outPtr, n, sampleRate);

      procRawSamples = out;
      specData = buildSpectrumData(clearSamples, procRawSamples, sampleRate);
      const nextIoKey = sanitizeScriptForProbe(scriptEditor.value);
      if (ioScriptKey !== nextIoKey) {
        ioData = null;
        ioScriptKey = null;
      }
      if (plotView === "io") {
        ensureIoData();
      }
      const rmsIn = computeRms(clearSamples);
      const rmsOut = computeRms(procRawSamples);
      const gainDb = 20 * Math.log10(Math.max(rmsOut, 1e-20) / Math.max(rmsIn, 1e-20));
      const drIn = frameDynamicRangeDb(clearSamples, sampleRate);
      const drOut = frameDynamicRangeDb(procRawSamples, sampleRate);
      const speedRt = (n / sampleRate) / Math.max(elapsedMs / 1000, 1e-6);

      metGain.textContent = `${gainDb >= 0 ? "+" : ""}${gainDb.toFixed(1)} dB`;
      metDr.textContent = `${drIn.toFixed(1)} \u2192 ${drOut.toFixed(1)} dB`;
      metFwsnr.textContent = Number.isFinite(fwsnr) ? `${fwsnr.toFixed(1)} dB` : "—";
      metSpeed.textContent = `${speedRt.toFixed(1)}x RT`;

      rebuildAudioBuffers(true);
      setStatus("ready", "Ready");
    } catch (err) {
      appendConsole(`ERROR: ${err.message}`);
      setStatus("error", "Script error");
    } finally {
      wasmModule._free(inPtr);
      wasmModule._free(outPtr);
    }
  }

  function schedulePresetReprocess() {
    syncSliderLabels();
    if (activePreset !== "custom") {
      scriptEditor.value = buildPresetScript(activePreset);
    }
    clearTimeout(reprocessTimer);
    reprocessTimer = setTimeout(() => {
      runBtmhaScript(scriptEditor.value);
    }, 60);
  }

  function autoResizeCliInput() {
    cliInput.style.height = "auto";
    cliInput.style.height = `${Math.min(cliInput.scrollHeight, 96)}px`;
  }

  function syncAudioFromLastCliStart(elapsedMs) {
    if (!wasmModule) return false;
    const n = wasmModule._wasm_get_last_io_len();
    if (n <= 0) return false;
    const sr = wasmModule._wasm_get_last_io_sr() || 24000;
    const inPtr = wasmModule._malloc(n * 4);
    const outPtr = wasmModule._malloc(n * 4);
    try {
      const copied = wasmModule._wasm_copy_last_io(inPtr, outPtr, n);
      if (copied <= 0) return false;
      const inArr = new Float32Array(copied);
      const outArr = new Float32Array(copied);
      inArr.set(wasmModule.HEAPF32.subarray(inPtr >> 2, (inPtr >> 2) + copied));
      outArr.set(wasmModule.HEAPF32.subarray(outPtr >> 2, (outPtr >> 2) + copied));
      const fwsnr = wasmModule._wasm_calc_fwsnr(inPtr, outPtr, copied, sr);

      clearSamples = inArr;
      procRawSamples = outArr;
      sampleRate = sr;
      specData = buildSpectrumData(clearSamples, procRawSamples, sampleRate);
      ioData = null;
      ioScriptKey = null;

      const rmsIn = computeRms(clearSamples);
      const rmsOut = computeRms(procRawSamples);
      const gainDb = 20 * Math.log10(Math.max(rmsOut, 1e-20) / Math.max(rmsIn, 1e-20));
      const drIn = frameDynamicRangeDb(clearSamples, sampleRate);
      const drOut = frameDynamicRangeDb(procRawSamples, sampleRate);
      const speedRt = (copied / sampleRate) / Math.max(elapsedMs / 1000, 1e-6);

      metGain.textContent = `${gainDb >= 0 ? "+" : ""}${gainDb.toFixed(1)} dB`;
      metDr.textContent = `${drIn.toFixed(1)} \u2192 ${drOut.toFixed(1)} dB`;
      metFwsnr.textContent = Number.isFinite(fwsnr) ? `${fwsnr.toFixed(1)} dB` : "—";
      metSpeed.textContent = `${speedRt.toFixed(1)}x RT`;
      updatePresetUI("custom");
      rebuildAudioBuffers(false);
      setMode("proc");
      startPlayback(0);
      setStatus("ready", "Ready");
      return true;
    } finally {
      wasmModule._free(inPtr);
      wasmModule._free(outPtr);
    }
  }

  function runCliCommand(rawText) {
    if (!wasmModule || !rawText) return;
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^>>?\s*/, ""))
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;

    const historyEntry = lines.join("\n");
    if (cliHistory[cliHistory.length - 1] !== historyEntry) {
      cliHistory.push(historyEntry);
    }
    cliHistoryIdx = -1;

    let sawExplicitOutput = false;
    for (const line of lines) {
      appendConsole(`>> ${line}`);
      const parts = line.split(/\s+/);
      const cmd = parts[0];

      if (/^output\s*=/.test(line)) {
        sawExplicitOutput = true;
      }

      if (cmd === "start") {
        // Ensure offline full-buffer processing so WebAudio receives the full output
        if (!sawExplicitOutput) {
          wasmModule.ccall("wasm_exec", "number", ["string"], ["output = /_btmha_out.wav"]);
        }
        setStatus("working", "Running CLI start...");
        const t0 = performance.now();
        wasmModule.ccall("wasm_exec", "number", ["string"], ["start"]);
        const elapsedMs = performance.now() - t0;
        syncAudioFromLastCliStart(elapsedMs);
      } else if (cmd === "play") {
        const playOut = parts[1] === "@";
        setMode(playOut ? "proc" : "clear");
        startPlayback(0);
      } else if (cmd === "export" || cmd === "export_fw") {
        const name = parts[1] || (cmd === "export_fw" ? "btmha_firmware" : "btmha_export");
        wasmModule.ccall("wasm_exec", "number", ["string"], [line]);
        try {
          const cBytes = wasmModule.FS.readFile(`${name}.c`);
          const hBytes = wasmModule.FS.readFile(`${name}.h`);
          const base = name.split("/").pop();
          triggerDownloadBlob(new Blob([cBytes], { type: "text/plain" }), `${base}.c`);
          setTimeout(() => {
            triggerDownloadBlob(new Blob([hBytes], { type: "text/plain" }), `${base}.h`);
          }, 150);
        } catch (err) {
          appendConsole(`Export download note: ${err.message}`);
        }
      } else {
        wasmModule.ccall("wasm_exec", "number", ["string"], [line]);
      }
    }
  }

  function exportMemfsPair(cmd, basePath, downloadBase) {
    if (!wasmModule) return;
    appendConsole(`>> ${cmd} ${downloadBase}`);
    wasmModule.ccall("wasm_exec", "number", ["string"], [`${cmd} ${basePath}`]);
    try {
      const cBytes = wasmModule.FS.readFile(`${basePath}.c`);
      const hBytes = wasmModule.FS.readFile(`${basePath}.h`);
      triggerDownloadBlob(new Blob([cBytes], { type: "text/plain" }), `${downloadBase}.c`);
      setTimeout(() => {
        triggerDownloadBlob(new Blob([hBytes], { type: "text/plain" }), `${downloadBase}.h`);
      }, 150);
    } catch (err) {
      appendConsole(`Export error: ${err.message}`);
    }
  }

  function setInputSignal(samples, sr, label) {
    pausePlayback();
    clearSamples = samples;
    sampleRate = sr;
    playbackOffset = 0;
    currentFileName = label;
    clipLabel.textContent = `Input: ${label} (${(samples.length / sr).toFixed(1)}s @ ${sr} Hz)`;
    runBtmhaScript(scriptEditor.value);
  }

  function createSeededRng(seed = 0x13579bdf) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function applyFadeAndNormalize(buf, sr, targetRms = 0.08, fadeSec = 0.02) {
    const fadeN = Math.min(Math.floor(buf.length / 4), Math.round(sr * fadeSec));
    for (let i = 0; i < fadeN; i++) {
      const w = 0.5 * (1 - Math.cos((Math.PI * i) / fadeN));
      buf[i] *= w;
      buf[buf.length - 1 - i] *= w;
    }
    const rms = computeRms(buf);
    if (rms > 1e-12) {
      const scale = targetRms / rms;
      for (let i = 0; i < buf.length; i++) {
        buf[i] = Math.max(-0.98, Math.min(0.98, buf[i] * scale));
      }
    }
    return buf;
  }

  function generateSyntheticStimulus(kind) {
    const sr = 24000;
    if (kind === "tone1k") {
      const n = sr * 2;
      const buf = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const env = 0.25 + 0.75 * 0.5 * (1 - Math.cos((2 * Math.PI * 1.5 * i) / sr));
        buf[i] = 0.35 * env * Math.sin((2 * Math.PI * 1000 * i) / sr);
      }
      return { samples: buf, sampleRate: sr, label: "1 kHz modulated tone" };
    }
    if (kind === "chirp") {
      const dur = 4.0;
      const n = Math.round(sr * dur);
      const buf = new Float32Array(n);
      const f0 = 125.0;
      const f1 = 8000.0;
      const k = Math.log(f1 / f0);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const phase = (2 * Math.PI * f0 * dur / k) * (Math.exp((k * t) / dur) - 1);
        buf[i] = Math.sin(phase);
      }
      applyFadeAndNormalize(buf, sr, 0.12, 0.03);
      return { samples: buf, sampleRate: sr, label: "log sweep 125 Hz-8 kHz" };
    }
    if (kind === "pink") {
      const n = sr * 4;
      const buf = new Float32Array(n);
      const rng = createSeededRng(0x2468ace1);
      // Paul Kellet pinking filter (-3 dB/oct)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const white = rng() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        buf[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
      }
      applyFadeAndNormalize(buf, sr, 0.08, 0.02);
      return { samples: buf, sampleRate: sr, label: "pink noise" };
    }
    // Speech-shaped noise (LTASS-like: HP ~180 Hz + 2-pole LP ~600 Hz rolloff)
    const n = sr * 4;
    const buf = new Float32Array(n);
    const rng = createSeededRng(0x9e3779b9);
    const aHp = Math.exp((-2 * Math.PI * 180) / sr);
    const aLp = Math.exp((-2 * Math.PI * 650) / sr);
    let hpPrevIn = 0, hpPrevOut = 0, lp1 = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const white = rng() * 2 - 1;
      const hp = aHp * (hpPrevOut + white - hpPrevIn);
      hpPrevIn = white;
      hpPrevOut = hp;
      lp1 = (1 - aLp) * hp + aLp * lp1;
      lp2 = (1 - aLp) * lp1 + aLp * lp2;
      buf[i] = lp2;
    }
    applyFadeAndNormalize(buf, sr, 0.08, 0.02);
    return { samples: buf, sampleRate: sr, label: "speech-shaped noise" };
  }

  function enableControls() {
    [
      btnClear, btnProc, btnPlay, btnRestart,
      selStimulus, btnUploadWav,
      btnDownloadWav, btnExportVars, btnExportFw,
      btnUploadLst, btnDownloadLst, btnShareLink, btnRunScript, cliInput
    ].forEach((el) => { el.disabled = false; });
  }

  // Event bindings
  btnClear.addEventListener("click", () => setMode("clear"));
  btnProc.addEventListener("click", () => setMode("proc"));
  btnPlay.addEventListener("click", () => (isPlaying ? pausePlayback() : startPlayback()));
  btnRestart.addEventListener("click", () => {
    playbackOffset = 0;
    if (isPlaying) startPlayback(0);
    else { drawPlot(); updateTimeDisplay(); }
  });
  chkLevelMatch.addEventListener("change", () => rebuildAudioBuffers(true));
  chkLoop.addEventListener("change", () => {
    if (srcClear) srcClear.loop = chkLoop.checked;
    if (srcProc) srcProc.loop = chkLoop.checked;
  });

  viewTabButtons.forEach((btn) => {
    btn.addEventListener("click", () => setPlotView(btn.dataset.view));
  });

  canvas.addEventListener("click", (ev) => {
    if (plotView !== "waveform") return;
    const dur = getDuration();
    if (dur <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const target = frac * dur;
    if (isPlaying) startPlayback(target);
    else { playbackOffset = target; drawPlot(); updateTimeDisplay(); }
  });

  canvas.addEventListener("mousemove", (ev) => {
    if (plotView === "waveform") return;
    const rect = canvas.getBoundingClientRect();
    hoverX = ((ev.clientX - rect.left) / rect.width) * canvas.width;
    drawPlot();
  });

  canvas.addEventListener("mouseleave", () => {
    if (hoverX !== null) {
      hoverX = null;
      hoverReadout.textContent = "";
      drawPlot();
    }
  });

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      updatePresetUI(btn.dataset.preset);
      scriptEditor.value = buildPresetScript(btn.dataset.preset);
      runBtmhaScript(scriptEditor.value);
    });
  });

  selAudiogram.addEventListener("change", () => {
    loadAudiogramIntoBands(selAudiogram.value);
    schedulePresetReprocess();
  });

  btnResetBands.addEventListener("click", () => {
    rngGainOffset.value = "0";
    loadAudiogramIntoBands(selAudiogram.value);
    schedulePresetReprocess();
  });

  [rngSpl, selChunk, rngGainOffset, selAfc, rngAttack, rngRelease, rngIcmpGain].forEach((el) => {
    el.addEventListener("input", schedulePresetReprocess);
    el.addEventListener("change", schedulePresetReprocess);
  });

  btnRunScript.addEventListener("click", () => {
    updatePresetUI("custom");
    runBtmhaScript(scriptEditor.value);
  });

  btnUploadWav.addEventListener("click", () => wavInput.click());
  wavInput.addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      if (wasmModule) {
        try {
          wasmModule.FS.writeFile(`/${file.name}`, new Uint8Array(buf));
        } catch (_) {}
      }
      const parsed = parseWavArrayBuffer(buf);
      let customOpt = selStimulus.querySelector('option[value="custom"]');
      if (!customOpt) {
        customOpt = document.createElement("option");
        customOpt.value = "custom";
        selStimulus.appendChild(customOpt);
      }
      customOpt.textContent = `Uploaded: ${file.name}`;
      selStimulus.value = "custom";
      setInputSignal(parsed.samples, parsed.sampleRate, file.name);
    } catch (err) {
      appendConsole(`WAV load error: ${err.message}`);
      setStatus("error", "WAV load failed");
    } finally {
      wavInput.value = "";
    }
  });

  selStimulus.addEventListener("change", () => {
    const kind = selStimulus.value;
    if (kind === "carrots") {
      if (carrotsCache) {
        setInputSignal(carrotsCache.samples, carrotsCache.sampleRate, "carrots.wav");
      }
      return;
    }
    if (kind === "custom") return;
    const stim = generateSyntheticStimulus(kind);
    setInputSignal(stim.samples, stim.sampleRate, stim.label);
  });

  btnDownloadWav.addEventListener("click", () => {
    if (!procRawSamples) return;
    const { proc } = getScaledPlaybackArrays();
    const blob = encodeWav16(proc, sampleRate);
    const stem = currentFileName.replace(/\.[^.]+$/, "");
    triggerDownloadBlob(blob, `${stem}_btmha.wav`);
  });

  btnExportVars.addEventListener("click", () => {
    exportMemfsPair("export", "/_btmha_vars", "btmha_vars");
  });

  btnExportFw.addEventListener("click", () => {
    exportMemfsPair("export_fw", "/_btmha_fw", "btmha_firmware");
  });

  btnUploadLst.addEventListener("click", () => lstInput.click());
  lstInput.addEventListener("change", async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      scriptEditor.value = text;
      appendConsole(`Loaded script: ${file.name}`);
      updatePresetUI("custom");
      runBtmhaScript(text);
    } finally {
      lstInput.value = "";
    }
  });

  btnDownloadLst.addEventListener("click", () => {
    const blob = new Blob([scriptEditor.value + "\n"], { type: "text/plain" });
    triggerDownloadBlob(blob, `btmha_${activePreset}.lst`);
  });

  btnShareLink.addEventListener("click", async () => {
    const hash = encodeScriptToHash(scriptEditor.value, plotView);
    const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      window.history.replaceState(null, "", hash);
    } catch (_) {}
    try {
      await navigator.clipboard.writeText(shareUrl);
      btnShareLink.textContent = "Copied Link!";
      setTimeout(() => { btnShareLink.textContent = "Copy Share Link"; }, 1600);
      appendConsole(`Share URL copied (${shareUrl.length} chars)`);
    } catch (_) {
      appendConsole(`Share URL: ${shareUrl}`);
    }
  });

  btnClearConsole.addEventListener("click", () => {
    cliOutput.textContent = "";
  });

  cliInput.addEventListener("input", autoResizeCliInput);

  cliInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      const cmd = cliInput.value;
      cliInput.value = "";
      autoResizeCliInput();
      runCliCommand(cmd);
    } else if (ev.key === "ArrowUp" && !cliInput.value.includes("\n")) {
      ev.preventDefault();
      if (cliHistoryIdx < cliHistory.length - 1) {
        cliHistoryIdx++;
        cliInput.value = cliHistory[cliHistory.length - 1 - cliHistoryIdx];
        autoResizeCliInput();
      }
    } else if (ev.key === "ArrowDown" && !cliInput.value.includes("\n")) {
      ev.preventDefault();
      if (cliHistoryIdx > 0) {
        cliHistoryIdx--;
        cliInput.value = cliHistory[cliHistory.length - 1 - cliHistoryIdx];
      } else {
        cliHistoryIdx = -1;
        cliInput.value = "";
      }
      autoResizeCliInput();
    }
  });

  function closeGuideModal() {
    guideModal.classList.remove("open");
  }

  btnGuide.addEventListener("click", () => guideModal.classList.add("open"));
  btnCloseGuide.addEventListener("click", closeGuideModal);
  guideModal.addEventListener("click", (ev) => {
    if (ev.target === guideModal) closeGuideModal();
  });

  guideModal.querySelectorAll(".snippet-box").forEach((box) => {
    const codeEl = box.querySelector("code");
    const copyBtn = box.querySelector(".snippet-btn.copy");
    const runBtn = box.querySelector(".snippet-btn.run");
    if (copyBtn && codeEl) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(codeEl.textContent);
          copyBtn.textContent = "Copied!";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 1200);
        } catch (_) {
          cliInput.value = codeEl.textContent;
          autoResizeCliInput();
          closeGuideModal();
          cliInput.focus();
        }
      });
    }
    if (runBtn && codeEl) {
      runBtn.addEventListener("click", () => {
        const snippet = codeEl.textContent;
        closeGuideModal();
        runCliCommand(snippet);
      });
    }
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && guideModal.classList.contains("open")) {
      closeGuideModal();
      return;
    }
    const tag = ev.target && ev.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (ev.key === "a" || ev.key === "A") setMode("clear");
    else if (ev.key === "b" || ev.key === "B") setMode("proc");
    else if (ev.key === " ") {
      ev.preventDefault();
      if (isPlaying) pausePlayback();
      else startPlayback();
    }
  });

  async function init() {
    initBandSliders();
    syncSliderLabels();

    let shared = null;
    try {
      shared = decodeScriptFromHash(window.location.hash);
    } catch (_) {}

    if (shared && shared.script) {
      updatePresetUI("custom");
      scriptEditor.value = shared.script;
      if (shared.view && ["waveform", "spectrum", "gain", "io"].includes(shared.view)) {
        setPlotView(shared.view);
      }
    } else {
      updatePresetUI("gha_iir");
      scriptEditor.value = buildPresetScript("gha_iir");
    }

    try {
      setStatus("working", "Loading Wasm & audio...");
      const [mod, wavResp] = await Promise.all([
        window.createBtmha({
          locateFile: (p) => (p.endsWith(".wasm") && window.BTMHA_ASSET_VER) ? `${p}?v=${window.BTMHA_ASSET_VER}` : p,
          print: (txt) => appendConsole(txt),
          printErr: (txt) => appendConsole(txt),
        }),
        fetch("carrots.wav"),
      ]);
      if (!wavResp.ok) throw new Error(`Failed to fetch carrots.wav (${wavResp.status})`);
      const wavBuf = await wavResp.arrayBuffer();
      const parsed = parseWavArrayBuffer(wavBuf);

      wasmModule = mod;
      wasmModule._wasm_init();
      // Preload carrots.wav into Emscripten MEMFS so CLI commands like `input = carrots.wav` work verbatim
      try {
        const rawWavBytes = new Uint8Array(wavBuf);
        wasmModule.FS.writeFile("/carrots.wav", rawWavBytes);
        try { wasmModule.FS.mkdir("/test"); } catch (_) {}
        wasmModule.FS.writeFile("/test/carrots.wav", rawWavBytes);
      } catch (_) {}
      const fullVer = wasmModule.ccall("wasm_version", "string", [], []);
      metVersion.textContent = fullVer.split("|")[0].trim();
      appendConsole(`Initialized: ${fullVer}`);

      carrotsCache = parsed;
      clearSamples = parsed.samples;
      sampleRate = parsed.sampleRate;
      clipLabel.textContent = `Input: carrots.wav (${(parsed.samples.length / parsed.sampleRate).toFixed(1)}s @ ${parsed.sampleRate} Hz)`;

      enableControls();
      runBtmhaScript(scriptEditor.value);
    } catch (err) {
      appendConsole(`Startup error: ${err.message}`);
      setStatus("error", "Initialization failed");
    }
  }

  init();
})();
