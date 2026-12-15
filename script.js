/**
 * SkyGlow — Romantic Drone Light Show Studio
 * Custom 3D Canvas particle engine, Web Worker image point-cloud sampler,
 * procedural sky/waterfront renderer, and Web Audio ambient soundscape.
 */

(function () {
  "use strict";

  /* -------------------------------------------------------------------------- */
  /*  Constants & Palettes                                                      */
  /* -------------------------------------------------------------------------- */

  const PALETTES = {
    romantic: [
      [251, 113, 133], // Rose Pink
      [251, 191, 36],  // Warm Gold
      [167, 139, 250], // Soft Violet
      [255, 226, 236], // Pearl Blush
    ],
    dubai: [
      [253, 230, 138], // Champagne Gold
      [245, 158, 11],  // Amber Gold
      [255, 255, 255], // Pure White
      [251, 146, 60],  // Sunset Copper
    ],
    aurora: [
      [192, 132, 252], // Violet
      [56, 189, 248],  // Sky Cyan
      [244, 114, 182], // Rose
      [110, 231, 183], // Aurora Mint
    ],
    celestial: [
      [248, 250, 252], // Star White
      [147, 197, 253], // Ice Blue
      [251, 207, 232], // Soft Pink
      [254, 240, 138], // Pale Gold
    ],
  };

  const ACTS = [
    { id: 0, code: "ACT I", name: "Celestial Sphere" },
    { id: 1, code: "ACT II", name: "Memory Portrait" },
    { id: 2, code: "ACT III", name: "Eternal Heart" },
    { id: 3, code: "ACT IV", name: "Sky Dedication" },
    { id: 4, code: "ACT V", name: "Grand Finale" },
  ];

  /* -------------------------------------------------------------------------- */
  /*  Web Audio Ambient Engine (Zero External Assets)                           */
  /* -------------------------------------------------------------------------- */

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.padGain = null;
      this.enabled = false;
      this.mode = "piano";
      this.volume = 0.75;
      this.nodes = [];
      this.melodyTimer = null;
      this.stepIdx = 0;
      this.customAudio = null;
      this.customObjectUrl = null;
      this.customLabel = "";
    }

    ensureCustomAudio() {
      if (this.customAudio || typeof Audio === "undefined") return this.customAudio;
      const a = new Audio();
      a.loop = true;
      a.preload = "auto";
      a.crossOrigin = "anonymous";
      a.volume = this.volume;
      this.customAudio = a;
      return a;
    }

    setVolume(vol01) {
      this.volume = Math.max(0, Math.min(1, Number(vol01) || 0));
      if (this.customAudio) {
        this.customAudio.volume = this.volume;
      }
      if (this.ctx && this.masterGain && this.enabled) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.24 * this.volume, now, 0.12);
      }
    }

    setPreset(preset) {
      if (preset !== "piano" && preset !== "strings" && preset !== "musicbox") return;
      this.mode = preset;
      if (this.customAudio) {
        try {
          this.customAudio.pause();
        } catch (_) {}
      }
      if (this.enabled) {
        this.applyPlaybackState(true);
      }
    }

    setCustomFile(file) {
      const a = this.ensureCustomAudio();
      if (!a || !file) return;
      if (this.customObjectUrl) {
        try {
          URL.revokeObjectURL(this.customObjectUrl);
        } catch (_) {}
      }
      this.customObjectUrl = URL.createObjectURL(file);
      this.customLabel = file.name || "Custom Audio";
      a.src = this.customObjectUrl;
      a.volume = this.volume;
      this.mode = "custom";
      this.setEnabled(true);
    }

    setCustomUrl(url) {
      const trimmed = (url || "").trim();
      if (!trimmed) return false;
      const a = this.ensureCustomAudio();
      if (!a) return false;
      this.customLabel = "Linked Track";
      a.src = trimmed;
      a.volume = this.volume;
      this.mode = "custom";
      if (this.enabled) {
        this.applyPlaybackState(true);
      }
      return true;
    }

    clearCustomUrlIfEmpty(url) {
      if ((url || "").trim()) return;
      if (this.mode === "custom" && !this.customObjectUrl) {
        this.mode = "piano";
        if (this.customAudio) {
          try {
            this.customAudio.pause();
          } catch (_) {}
        }
        if (this.enabled) this.applyPlaybackState(true);
      }
    }

    setEnabled(nextEnabled) {
      this.enabled = Boolean(nextEnabled);
      this.applyPlaybackState(this.enabled);
      return this.enabled;
    }

    toggle() {
      return this.setEnabled(!this.enabled);
    }

    syncPlaying(isShowPlaying) {
      if (!this.enabled) return;
      if (!isShowPlaying) {
        if (this.customAudio) {
          try {
            this.customAudio.pause();
          } catch (_) {}
        }
        this.stopMelodyLoop();
        if (this.ctx && this.padGain) {
          this.padGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.25);
        }
      } else {
        this.applyPlaybackState(true);
      }
    }

    applyPlaybackState(active) {
      if (this.mode === "custom" && this.customAudio && this.customAudio.src) {
        this.stopMelodyLoop();
        if (this.ctx && this.padGain) {
          this.padGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.2);
        }
        if (active) {
          this.customAudio.volume = this.volume;
          const p = this.customAudio.play();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } else {
          try {
            this.customAudio.pause();
          } catch (_) {}
        }
        if (this.ctx && this.masterGain) {
          this.masterGain.gain.setTargetAtTime(active ? 0.24 * this.volume : 0.0, this.ctx.currentTime, 0.25);
        }
        return;
      }

      if (this.customAudio) {
        try {
          this.customAudio.pause();
        } catch (_) {}
      }

      if (!this.ctx && active) {
        this.init();
      }
      if (!this.ctx) return;

      if (this.ctx.state === "suspended" && active) {
        this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(active ? 0.24 * this.volume : 0.0, now, 0.3);
      if (this.padGain) {
        const padLevel = this.mode === "strings" ? 0.85 : this.mode === "piano" ? 0.42 : 0.28;
        this.padGain.gain.setTargetAtTime(active ? padLevel : 0.0, now, 0.35);
      }
      if (active) {
        this.startMelodyLoop();
      } else {
        this.stopMelodyLoop();
      }
    }

    init() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0.45;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 640;
      filter.Q.value = 0.7;

      // Subtle filter breathing LFO
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.09;
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      filter.connect(this.padGain);
      this.padGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Warm Dmaj9 dreamy pad frequencies
      const freqs = [146.83, 220.0, 277.18, 329.63, 369.99];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const oscGain = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = (idx - 2) * 4.5;
        oscGain.gain.value = idx === 0 ? 0.26 : 0.11;
        osc.connect(oscGain);
        oscGain.connect(filter);
        osc.start();
        this.nodes.push(osc);
      });
    }

    startMelodyLoop() {
      if (this.melodyTimer) return;
      const playStep = () => {
        if (!this.enabled || !this.ctx || this.mode === "custom") return;
        // Romantic D major / B minor progression notes
        const pianoSeq = [293.66, 440.0, 554.37, 659.25, 587.33, 440.0, 369.99, 493.88, 293.66, 369.99, 440.0, 587.33];
        const boxSeq = [587.33, 739.99, 880.0, 1108.73, 880.0, 739.99, 659.25, 880.0, 987.77, 1174.66];
        const strSeq = [293.66, 369.99, 440.0, 493.88];

        const now = this.ctx.currentTime;
        if (this.mode === "piano") {
          const freq = pianoSeq[this.stepIdx % pianoSeq.length];
          this.playSoftNote(freq, now, 2.2, "triangle", 0.22);
          if (this.stepIdx % 4 === 0) {
            this.playSoftNote(freq * 0.5, now, 3.0, "sine", 0.18);
          }
        } else if (this.mode === "musicbox") {
          const freq = boxSeq[this.stepIdx % boxSeq.length];
          this.playSoftNote(freq, now, 1.85, "sine", 0.16);
          this.playSoftNote(freq * 2, now, 0.9, "sine", 0.04);
        } else if (this.mode === "strings") {
          const freq = strSeq[this.stepIdx % strSeq.length];
          this.playSoftNote(freq, now, 3.6, "sine", 0.12);
          this.playSoftNote(freq * 1.5, now + 0.15, 3.4, "triangle", 0.06);
        }
        this.stepIdx++;
      };

      playStep();
      const intervalMs = this.mode === "strings" ? 1800 : this.mode === "musicbox" ? 680 : 950;
      this.melodyTimer = setInterval(playStep, intervalMs);
    }

    stopMelodyLoop() {
      if (this.melodyTimer) {
        clearInterval(this.melodyTimer);
        this.melodyTimer = null;
      }
    }

    playSoftNote(freq, startTime, duration, oscType, peakGain) {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(freq, startTime);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(peakGain, startTime + (this.mode === "strings" ? 0.55 : 0.04));
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.05);
    }

    playTransitionChime(actIndex) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [587.33, 659.25, 739.99, 880.0, 1174.66];
      const baseFreq = notes[actIndex % notes.length];

      [baseFreq, baseFreq * 1.5].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.0001, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.08 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 1.8);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 1.9);
      });
    }

    playFireworkPop() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;

      // Soft distant mortar thump
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = "sine";
      thump.frequency.setValueAtTime(115, now);
      thump.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      thumpGain.gain.setValueAtTime(0.001, now);
      thumpGain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      thump.connect(thumpGain);
      thumpGain.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.3);

      // High-frequency sparkle shimmer
      const len = Math.floor(this.ctx.sampleRate * 0.45);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.26));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 2600;
      bp.Q.value = 0.8;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Single-Texture Sprite Atlas (60 FPS Zero-Texture-Swap LED Rendering)      */
  /* -------------------------------------------------------------------------- */

  class GlowSpriteCache {
    constructor() {
      this.levels = 9;
      this.gridCols = 27;
      this.tileSize = 20;
      this.atlasSize = this.gridCols * this.tileSize; // 540x540 single canvas

      this.glowAtlas = this.buildAtlas("glow");
      this.photoAtlas = this.buildAtlas("photo");
    }

    buildAtlas(kind) {
      const canvas = document.createElement("canvas");
      canvas.width = this.atlasSize;
      canvas.height = this.atlasSize;
      const ctx = canvas.getContext("2d");
      const ts = this.tileSize;
      const half = ts * 0.5;
      const step = 255 / (this.levels - 1);

      let idx = 0;
      for (let ri = 0; ri < this.levels; ri++) {
        const r = Math.round(ri * step);
        for (let gi = 0; gi < this.levels; gi++) {
          const g = Math.round(gi * step);
          for (let bi = 0; bi < this.levels; bi++) {
            const b = Math.round(bi * step);
            const col = idx % this.gridCols;
            const row = (idx / this.gridCols) | 0;
            const cx = col * ts + half;
            const cy = row * ts + half;

            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, half);
            if (kind === "glow") {
              const cr = Math.round(r + (255 - r) * 0.3);
              const cg = Math.round(g + (255 - g) * 0.3);
              const cb = Math.round(b + (255 - b) * 0.3);
              grad.addColorStop(0.0, `rgba(${cr}, ${cg}, ${cb}, 0.92)`);
              grad.addColorStop(0.2, `rgba(${Math.min(255, r + 20)}, ${Math.min(255, g + 20)}, ${Math.min(255, b + 20)}, 0.58)`);
              grad.addColorStop(0.46, `rgba(${r}, ${g}, ${b}, 0.22)`);
              grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
            } else {
              grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 1)`);
              grad.addColorStop(0.72, `rgba(${r}, ${g}, ${b}, 0.98)`);
              grad.addColorStop(0.88, `rgba(${r}, ${g}, ${b}, 0.28)`);
              grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
            }

            ctx.fillStyle = grad;
            ctx.fillRect(col * ts, row * ts, ts, ts);
            idx++;
          }
        }
      }
      return canvas;
    }

    drawGlow(ctx, r, g, b, dx, dy, dSize, dHeight = dSize) {
      const ri = Math.max(0, Math.min(8, (r * 0.03137 + 0.5) | 0));
      const gi = Math.max(0, Math.min(8, (g * 0.03137 + 0.5) | 0));
      const bi = Math.max(0, Math.min(8, (b * 0.03137 + 0.5) | 0));
      const idx = ri * 81 + gi * 9 + bi;
      const sx = (idx % 27) * 20;
      const sy = ((idx / 27) | 0) * 20;
      ctx.drawImage(this.glowAtlas, sx, sy, 20, 20, dx, dy, dSize, dHeight);
    }

    drawPhoto(ctx, r, g, b, dx, dy, dSize) {
      const ri = Math.max(0, Math.min(8, (r * 0.03137 + 0.5) | 0));
      const gi = Math.max(0, Math.min(8, (g * 0.03137 + 0.5) | 0));
      const bi = Math.max(0, Math.min(8, (b * 0.03137 + 0.5) | 0));
      const idx = ri * 81 + gi * 9 + bi;
      const sx = (idx % 27) * 20;
      const sy = ((idx / 27) | 0) * 20;
      ctx.drawImage(this.photoAtlas, sx, sy, 20, 20, dx, dy, dSize, dSize);
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Main-Thread Fallback Image Sampler (mirrors workers/image-processing)     */
  /* -------------------------------------------------------------------------- */

  function fallbackProcessImage(rgba, width, height, targetCount, options) {
    const {
      mode = "photo",
      threshold = 10,
      edgeBoost = 0.55,
      depthRelief = 10,
      invert = false,
      maxWidth = 460,
      maxHeight = 300,
      centerY = -36,
    } = options || {};

    if (mode === "sketch") {
      return fallbackSketchCloud(rgba, width, height, targetCount, {
        threshold,
        edgeBoost,
        depthRelief,
        invert,
        maxWidth,
        maxHeight,
        centerY,
      });
    }

    const totalPixels = width * height;
    let borderDarkOrTrans = 0;
    let borderTotal = 0;
    for (let x = 0; x < width; x++) {
      for (const y of [0, height - 1]) {
        const idx = (y * width + x) * 4;
        const a = rgba[idx + 3];
        const l = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
        if (a < 40 || (!invert && l < 18)) borderDarkOrTrans++;
        borderTotal++;
      }
    }
    for (let y = 1; y < height - 1; y++) {
      for (const x of [0, width - 1]) {
        const idx = (y * width + x) * 4;
        const a = rgba[idx + 3];
        const l = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
        if (a < 40 || (!invert && l < 18)) borderDarkOrTrans++;
        borderTotal++;
      }
    }
    const isCutout = borderTotal > 0 && borderDarkOrTrans / borderTotal > 0.35;
    const effectiveThreshold = isCutout ? Math.max(12, threshold) : threshold > 14 ? threshold : -1;

    let activePixels = 0;
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      if (rgba[idx + 3] < 40) continue;
      if (effectiveThreshold >= 0) {
        let r = rgba[idx];
        let g = rgba[idx + 1];
        let b = rgba[idx + 2];
        if (invert) {
          r = 255 - r;
          g = 255 - g;
          b = 255 - b;
        }
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        if (l <= effectiveThreshold) continue;
      }
      activePixels++;
    }

    const activeFraction = Math.max(0.08, activePixels / Math.max(1, totalPixels));
    const aspect = width / height;
    let worldW = maxWidth;
    let worldH = worldW / aspect;
    if (worldH > maxHeight) {
      worldH = maxHeight;
      worldW = worldH * aspect;
    }

    const sampleBilinear = (fx, fy) => {
      const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
      const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const tx = fx - x0;
      const ty = fy - y0;

      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;

      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      let r = rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11;
      let g = rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11;
      let b = rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11;
      const a = (rgba[i00 + 3] * w00 + rgba[i10 + 3] * w10 + rgba[i01 + 3] * w01 + rgba[i11 + 3] * w11) / 255;

      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      return { r, g, b, a };
    };

    const collectGrid = (multiplier) => {
      const virtualTotal = (targetCount / activeFraction) * multiplier;
      const rows = Math.max(12, Math.round(Math.sqrt(virtualTotal / (aspect * 1.1547))));
      const cols = Math.max(12, Math.round(virtualTotal / rows));
      const pts = [];
      const sharpenAmt = 0.14 + edgeBoost * 0.42;

      for (let r = 0; r < rows; r++) {
        const v = (r + 0.5) / rows;
        const fy = v * (height - 1);
        const py = Math.round(fy);
        const rowOffset = (r & 1) === 1 ? 0.5 : 0.0;

        for (let c = 0; c < cols; c++) {
          const u = (c + rowOffset + 0.25) / cols;
          if (u >= 1) continue;
          const fx = u * (width - 1);
          const px = Math.round(fx);

          const center = sampleBilinear(fx, fy);
          if (center.a < 0.15) continue;

          const lum = 0.299 * center.r + 0.587 * center.g + 0.114 * center.b;
          if (effectiveThreshold >= 0 && lum <= effectiveThreshold) continue;

          let sumR = 0, sumG = 0, sumB = 0, nCount = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = Math.max(0, Math.min(height - 1, py + dy));
            for (let dx = -1; dx <= 1; dx++) {
              const nx = Math.max(0, Math.min(width - 1, px + dx));
              const nIdx = (ny * width + nx) * 4;
              if (rgba[nIdx + 3] < 40) continue;
              let nr = rgba[nIdx];
              let ng = rgba[nIdx + 1];
              let nb = rgba[nIdx + 2];
              if (invert) {
                nr = 255 - nr;
                ng = 255 - ng;
                nb = 255 - nb;
              }
              sumR += nr;
              sumG += ng;
              sumB += nb;
              nCount++;
            }
          }

          let sr = center.r, sg = center.g, sb = center.b;
          if (nCount > 0) {
            sr = center.r + (center.r - sumR / nCount) * sharpenAmt;
            sg = center.g + (center.g - sumG / nCount) * sharpenAmt;
            sb = center.b + (center.b - sumB / nCount) * sharpenAmt;
          }

          const avg = (sr + sg + sb) / 3;
          sr = avg + (sr - avg) * 1.12;
          sg = avg + (sg - avg) * 1.12;
          sb = avg + (sb - avg) * 1.12;

          sr = Math.pow(Math.max(0, Math.min(255, sr)) / 255, 0.96) * 255;
          sg = Math.pow(Math.max(0, Math.min(255, sg)) / 255, 0.96) * 255;
          sb = Math.pow(Math.max(0, Math.min(255, sb)) / 255, 0.96) * 255;

          pts.push({
            x: (u - 0.5) * worldW,
            y: centerY + (v - 0.5) * worldH,
            z: (lum / 255 - 0.5) * depthRelief,
            r: Math.max(0, Math.min(255, Math.round(sr))),
            g: Math.max(0, Math.min(255, Math.round(sg))),
            b: Math.max(0, Math.min(255, Math.round(sb))),
          });
        }
      }
      return { pts, cols, rows };
    };

    let grid = collectGrid(1.04);
    if (grid.pts.length < targetCount * 0.92 && grid.pts.length > 0) {
      grid = collectGrid(1.04 * ((targetCount * 1.05) / grid.pts.length));
    }
    const pts = grid.pts;
    const cellPitch = worldW / Math.max(12, grid.cols);
    const photoDotSize = Math.max(2.2, Math.min(7.4, cellPitch * 0.96));

    const positions = new Float32Array(targetCount * 3);
    const colors = new Uint8Array(targetCount * 3);

    if (pts.length === 0) {
      for (let k = 0; k < targetCount; k++) {
        const angle = (k / targetCount) * Math.PI * 2;
        positions[k * 3] = Math.cos(angle) * 90;
        positions[k * 3 + 1] = centerY + Math.sin(angle) * 65;
        positions[k * 3 + 2] = 0;
        colors[k * 3] = 244;
        colors[k * 3 + 1] = 114;
        colors[k * 3 + 2] = 182;
      }
      return { positions, colors, count: targetCount, photoDotSize };
    }

    const ratio = pts.length / targetCount;
    for (let k = 0; k < targetCount; k++) {
      const p = pts[Math.min(pts.length - 1, Math.floor(k * ratio))];
      positions[k * 3] = p.x;
      positions[k * 3 + 1] = p.y;
      positions[k * 3 + 2] = p.z;
      colors[k * 3] = p.r;
      colors[k * 3 + 1] = p.g;
      colors[k * 3 + 2] = p.b;
    }

    return { positions, colors, count: targetCount, photoDotSize };
  }

  function fallbackSketchCloud(rgba, width, height, targetCount, options) {
    const {
      threshold = 10,
      edgeBoost = 0.55,
      depthRelief = 10,
      invert = false,
      maxWidth = 460,
      maxHeight = 300,
      centerY = -36,
    } = options;

    const totalPixels = width * height;
    const lum = new Float32Array(totalPixels);
    const alphaArr = new Float32Array(totalPixels);

    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const a = rgba[idx + 3] / 255;
      alphaArr[i] = a;
      if (a < 0.12) {
        lum[i] = 0;
        continue;
      }
      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];
      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      lum[i] = (0.299 * r + 0.587 * g + 0.114 * b) * a;
    }

    const weights = new Float32Array(totalPixels);
    let totalWeight = 0;

    for (let y = 0; y < height; y++) {
      const ym1 = y > 0 ? y - 1 : 0;
      const yp1 = y < height - 1 ? y + 1 : height - 1;
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const l = lum[i];
        if (l <= threshold || alphaArr[i] < 0.15) continue;

        const xm1 = x > 0 ? x - 1 : 0;
        const xp1 = x < width - 1 ? x + 1 : width - 1;

        const tl = lum[ym1 * width + xm1];
        const tc = lum[ym1 * width + x];
        const tr = lum[ym1 * width + xp1];
        const ml = lum[y * width + xm1];
        const mr = lum[y * width + xp1];
        const bl = lum[yp1 * width + xm1];
        const bc = lum[yp1 * width + x];
        const br = lum[yp1 * width + xp1];

        const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const edge = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.42);

        const normLum = (l - threshold) / Math.max(1, 255 - threshold);
        const normEdge = edge / 255;
        const w = Math.pow(normEdge, 0.78) * (0.45 + edgeBoost * 1.9) + Math.pow(normLum, 0.9) * (1 - edgeBoost) * 0.25;
        weights[i] = w;
        totalWeight += w;
      }
    }

    const positions = new Float32Array(targetCount * 3);
    const colors = new Uint8Array(targetCount * 3);

    if (totalWeight <= 0.0001) {
      for (let k = 0; k < targetCount; k++) {
        const angle = (k / targetCount) * Math.PI * 2;
        positions[k * 3] = Math.cos(angle) * 90;
        positions[k * 3 + 1] = centerY + Math.sin(angle) * 65;
        positions[k * 3 + 2] = 0;
        colors[k * 3] = 244;
        colors[k * 3 + 1] = 114;
        colors[k * 3 + 2] = 182;
      }
      return { positions, colors, count: targetCount };
    }

    const scale = targetCount / totalWeight;
    const chosenIndices = [];
    const candidatePool = [];
    let acc = 0;

    for (let y = 0; y < height; y++) {
      const reverse = (y & 1) === 1;
      for (let step = 0; step < width; step++) {
        const x = reverse ? width - 1 - step : step;
        const i = y * width + x;
        const w = weights[i];
        if (w <= 0) continue;

        candidatePool.push(i);
        acc += w * scale;
        if (acc >= 1) {
          chosenIndices.push(i);
          acc -= 1;
          if (acc > 2) acc = 1.25;
        }
      }
    }

    if (chosenIndices.length > targetCount) {
      const trimmed = new Array(targetCount);
      const ratio = chosenIndices.length / targetCount;
      for (let k = 0; k < targetCount; k++) {
        trimmed[k] = chosenIndices[Math.floor(k * ratio)];
      }
      chosenIndices.length = 0;
      for (let k = 0; k < targetCount; k++) chosenIndices.push(trimmed[k]);
    } else if (chosenIndices.length < targetCount && candidatePool.length > 0) {
      let seed = 1337;
      while (chosenIndices.length < targetCount) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        chosenIndices.push(candidatePool[seed % candidatePool.length]);
      }
    }

    const aspect = width / height;
    let worldW = maxWidth;
    let worldH = worldW / aspect;
    if (worldH > maxHeight) {
      worldH = maxHeight;
      worldW = worldH * aspect;
    }

    for (let k = 0; k < targetCount; k++) {
      const pxIndex = chosenIndices[k];
      const py = Math.floor(pxIndex / width);
      const px = pxIndex - py * width;
      const nx = (px + 0.5) / width - 0.5;
      const ny = (py + 0.5) / height - 0.5;
      const lNorm = lum[pxIndex] / 255;

      positions[k * 3] = nx * worldW;
      positions[k * 3 + 1] = centerY + ny * worldH;
      positions[k * 3 + 2] = (lNorm - 0.45) * depthRelief;

      const idx = pxIndex * 4;
      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];
      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      const avg = (r + g + b) / 3;
      r = avg + (r - avg) * 1.28;
      g = avg + (g - avg) * 1.28;
      b = avg + (b - avg) * 1.28;

      const maxC = Math.max(r, g, b, 1);
      if (maxC < 120) {
        const lift = 120 / maxC;
        r *= lift;
        g *= lift;
        b *= lift;
      }

      colors[k * 3] = Math.max(0, Math.min(255, Math.round(r)));
      colors[k * 3 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      colors[k * 3 + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }

    return { positions, colors, count: targetCount };
  }

  /* -------------------------------------------------------------------------- */
  /*  Formation & Curated Art Generator                                         */
  /* -------------------------------------------------------------------------- */

  class FormationGenerator {
    constructor() {
      this.worker = null;
      this.workerReqId = 0;
      this.pendingResolvers = new Map();
      this.initWorker();
    }

    initWorker() {
      try {
        // Browsers restrict file:// Workers; graceful fallback handles local file opens
        if (window.location.protocol !== "file:" && typeof Worker !== "undefined") {
          this.worker = new Worker("workers/image-processing-worker.js");
          this.worker.onmessage = (e) => {
            const { id, positions, colors, count, photoDotSize } = e.data;
            const resolve = this.pendingResolvers.get(id);
            if (resolve) {
              this.pendingResolvers.delete(id);
              resolve({
                positions: new Float32Array(positions),
                colors: new Uint8Array(colors),
                count,
                photoDotSize,
              });
            }
          };
          this.worker.onerror = () => {
            this.worker = null;
          };
        }
      } catch (_) {
        this.worker = null;
      }
    }

    generateLaunchpad(count, palette) {
      const positions = new Float32Array(count * 3);
      const colors = new Uint8Array(count * 3);
      const cols = Math.ceil(Math.sqrt(count * 1.6));
      const rows = Math.ceil(count / cols);

      for (let i = 0; i < count; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        positions[i * 3] = (c / Math.max(1, cols - 1) - 0.5) * 360;
        positions[i * 3 + 1] = 158 + (Math.random() - 0.5) * 4;
        positions[i * 3 + 2] = (r / Math.max(1, rows - 1) - 0.5) * 190;

        const col = palette[i % palette.length];
        colors[i * 3] = col[0];
        colors[i * 3 + 1] = col[1];
        colors[i * 3 + 2] = col[2];
      }
      return { positions, colors, count };
    }

    /**
     * Act 1: Rotating 3D Fibonacci Sphere + Dual Tilted Orbital Rings
     */
    generateSphere(count, palette) {
      const positions = new Float32Array(count * 3);
      const colors = new Uint8Array(count * 3);
      const sphereCount = Math.floor(count * 0.82);
      const ringCount = count - sphereCount;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const radius = 98;
      const centerY = -28;

      for (let i = 0; i < sphereCount; i++) {
        const yNorm = 1 - (i / Math.max(1, sphereCount - 1)) * 2;
        const rAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
        const theta = goldenAngle * i;

        const x = Math.cos(theta) * rAtY * radius;
        const y = yNorm * radius;
        const z = Math.sin(theta) * rAtY * radius;

        positions[i * 3] = x;
        positions[i * 3 + 1] = centerY + y;
        positions[i * 3 + 2] = z;

        // Latitude aurora color blending
        const t = (yNorm + 1) * 0.5;
        const cA = palette[0];
        const cB = palette[2 % palette.length];
        const cC = palette[1 % palette.length];
        let r, g, b;
        if (t < 0.5) {
          const f = t * 2;
          r = cA[0] + (cB[0] - cA[0]) * f;
          g = cA[1] + (cB[1] - cA[1]) * f;
          b = cA[2] + (cB[2] - cA[2]) * f;
        } else {
          const f = (t - 0.5) * 2;
          r = cB[0] + (cC[0] - cB[0]) * f;
          g = cB[1] + (cC[1] - cB[1]) * f;
          b = cB[2] + (cC[2] - cB[2]) * f;
        }
        colors[i * 3] = Math.round(r);
        colors[i * 3 + 1] = Math.round(g);
        colors[i * 3 + 2] = Math.round(b);
      }

      // Two tilted celestial rings around the sphere
      for (let j = 0; j < ringCount; j++) {
        const idx = sphereCount + j;
        const isSecondRing = j % 2 === 1;
        const angle = (j / ringCount) * Math.PI * 2 * 2.0;
        const rad = (isSecondRing ? 132 : 122) + (Math.sin(j * 1.7) * 3.5);

        const rx = Math.cos(angle) * rad;
        const rz = Math.sin(angle) * rad;
        const tilt = isSecondRing ? -0.44 : 0.36;

        const ty = rz * Math.sin(tilt);
        const tz = rz * Math.cos(tilt);

        positions[idx * 3] = rx;
        positions[idx * 3 + 1] = centerY + ty;
        positions[idx * 3 + 2] = tz;

        const accent = palette[1 % palette.length];
        const pearl = palette[3 % palette.length];
        const mix = isSecondRing ? pearl : accent;
        colors[idx * 3] = mix[0];
        colors[idx * 3 + 1] = mix[1];
        colors[idx * 3 + 2] = mix[2];
      }

      return { positions, colors, count };
    }

    /**
     * Act 3: Volumetric 3D Heart + Custom Casual Sky Note + Gentle Stardust Halo
     */
    generateHeart(count, palette, options = {}) {
      const topText = (options.topText !== undefined ? options.topText : "hey, just because").trim();
      const bottomText = (options.bottomText !== undefined ? options.bottomText : "THOUGHT OF YOU :)").trim();
      const brightness = Math.max(0.5, Math.min(1.5, Number(options.brightness) || 1.0));
      const hasNote = Boolean(topText || bottomText);

      const scaleRgb = (v) => Math.max(0, Math.min(255, Math.round(v * brightness)));

      const positions = new Float32Array(count * 3);
      const colors = new Uint8Array(count * 3);
      const heartCount = Math.floor(count * (hasNote ? 0.62 : 0.88));
      const noteCount = hasNote ? Math.floor(count * 0.28) : 0;
      const haloStart = heartCount + noteCount;
      const scale = 7.3;
      const centerY = -32;

      const cCore = palette[0];
      const cRim = palette[1 % palette.length];
      const cWarm = palette[3 % palette.length];

      // 1. Crisp 3D Volumetric Heart Frame
      for (let i = 0; i < heartCount; i++) {
        const t = (i * 2.399963) % (Math.PI * 2);
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t)
        );

        const u = ((i * 7919) % 1000) / 1000;
        const shell = 0.87 + 0.13 * Math.pow(u, 0.45);
        const zAngle = (((i * 104729) % 1000) / 1000) * Math.PI * 2;
        const depthProfile = Math.sqrt(Math.max(0, 1 - (shell - 0.87) * 3.4));
        const hz = Math.sin(zAngle) * 14 * depthProfile;

        positions[i * 3] = hx * scale * shell;
        positions[i * 3 + 1] = centerY + hy * scale * shell;
        positions[i * 3 + 2] = hz;

        const blend = (shell - 0.87) / 0.13;
        const pick = i % 9 === 0 ? cWarm : cCore;
        colors[i * 3] = scaleRgb(pick[0] * (1 - blend * 0.35) + cRim[0] * (blend * 0.35));
        colors[i * 3 + 1] = scaleRgb(pick[1] * (1 - blend * 0.35) + cRim[1] * (blend * 0.35));
        colors[i * 3 + 2] = scaleRgb(pick[2] * (1 - blend * 0.35) + cRim[2] * (blend * 0.35));
      }

      // 2. User-customizable casual, sweet inner sky note floating inside the heart
      if (hasNote && noteCount > 0) {
        const noteCanvas = document.createElement("canvas");
        noteCanvas.width = 360;
        noteCanvas.height = 150;
        const nCtx = noteCanvas.getContext("2d");
        nCtx.fillStyle = "#000";
        nCtx.fillRect(0, 0, noteCanvas.width, noteCanvas.height);
        nCtx.textAlign = "center";
        nCtx.textBaseline = "middle";

        const fitFont = (prefix, px, suffix, text, maxW, minPx) => {
          nCtx.font = `${prefix} ${px}px ${suffix}`;
          const mw = nCtx.measureText(text).width;
          if (mw > maxW) {
            const nextPx = Math.max(minPx, Math.floor((px * maxW) / mw));
            nCtx.font = `${prefix} ${nextPx}px ${suffix}`;
          }
        };

        if (topText) {
          fitFont("italic 600", 32, '"Cormorant Garamond", Georgia, serif', topText, 320, 18);
          nCtx.fillStyle = `rgb(${cRim[0]}, ${cRim[1]}, ${cRim[2]})`;
          nCtx.fillText(topText, 180, bottomText ? 50 : 75);
        }
        if (bottomText) {
          fitFont("600", 24, '"Space Grotesk", "Inter", sans-serif', bottomText, 325, 14);
          nCtx.fillStyle = `rgb(${cWarm[0]}, ${cWarm[1]}, ${cWarm[2]})`;
          nCtx.fillText(bottomText, 180, topText ? 98 : 75);
        }

        const noteData = nCtx.getImageData(0, 0, noteCanvas.width, noteCanvas.height);
        const noteCloud = fallbackProcessImage(noteData.data, noteCanvas.width, noteCanvas.height, noteCount, {
          threshold: 35,
          edgeBoost: 0.25,
          depthRelief: 0,
          invert: false,
          maxWidth: 152,
          maxHeight: 74,
          centerY: centerY - 6,
        });

        for (let i = 0; i < noteCount; i++) {
          const idx = heartCount + i;
          positions[idx * 3] = noteCloud.positions[i * 3];
          positions[idx * 3 + 1] = noteCloud.positions[i * 3 + 1];
          positions[idx * 3 + 2] = noteCloud.positions[i * 3 + 2];
          colors[idx * 3] = scaleRgb(noteCloud.colors[i * 3]);
          colors[idx * 3 + 1] = scaleRgb(noteCloud.colors[i * 3 + 1]);
          colors[idx * 3 + 2] = scaleRgb(noteCloud.colors[i * 3 + 2]);
        }
      }

      // 3. Playful floating stardust & tiny sparks hugging outside the heart
      const haloCount = count - haloStart;
      for (let j = 0; j < haloCount; j++) {
        const idx = haloStart + j;
        const angle = (j / Math.max(1, haloCount)) * Math.PI * 2;
        const wave = Math.sin(angle * 3) * 6;
        const rad = 158 + wave;
        positions[idx * 3] = Math.cos(angle) * rad;
        positions[idx * 3 + 1] = centerY + Math.sin(angle) * 66 + Math.cos(angle * 2) * 8;
        positions[idx * 3 + 2] = Math.sin(angle * 2) * 20;

        const c = palette[j % 2 === 0 ? 1 : 2 % palette.length];
        colors[idx * 3] = scaleRgb(c[0] * 0.65);
        colors[idx * 3 + 1] = scaleRgb(c[1] * 0.65);
        colors[idx * 3 + 2] = scaleRgb(c[2] * 0.65);
      }

      return { positions, colors, count };
    }

    /**
     * Act 4: Personalized Name & Message Curved 3D Typography + Framing Stars
     */
    generateTextFormation(nameText, msgText, fontStyle, count, palette) {
      const cleanName = (nameText || "ELENA").trim().toUpperCase();
      const cleanMsg = (msgText || "FOREVER UNDER THIS SKY").trim().toUpperCase();

      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 340;
      const ctx = canvas.getContext("2d");

      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw subtle decorative divider & framing stars into the canvas
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      let nameFont = '600 108px "Cormorant Garamond", Georgia, serif';
      let msgFont = '500 34px "Space Grotesk", "Inter", sans-serif';
      if (fontStyle === "modern") {
        nameFont = '600 96px "Space Grotesk", "Inter", sans-serif';
        msgFont = '400 32px "Inter", sans-serif';
      } else if (fontStyle === "script") {
        nameFont = 'italic 600 112px "Cormorant Garamond", Georgia, serif';
        msgFont = 'italic 500 36px "Cormorant Garamond", Georgia, serif';
      }

      // Auto-scale name font to fit width cleanly
      ctx.font = nameFont;
      let measured = ctx.measureText(cleanName).width;
      if (measured > 670) {
        const ratio = 670 / measured;
        const sizeMatch = nameFont.match(/(\d+)px/);
        const newSize = Math.max(46, Math.floor(Number(sizeMatch[1]) * ratio));
        nameFont = nameFont.replace(/\d+px/, `${newSize}px`);
        ctx.font = nameFont;
      }

      // Gradient fill for rich sky color sweep across the letters
      const c1 = palette[0];
      const c2 = palette[1 % palette.length];
      const c3 = palette[2 % palette.length];
      const grad = ctx.createLinearGradient(80, 70, 680, 260);
      grad.addColorStop(0, `rgb(${c1[0]}, ${c1[1]}, ${c1[2]})`);
      grad.addColorStop(0.5, `rgb(${c2[0]}, ${c2[1]}, ${c2[2]})`);
      grad.addColorStop(1, `rgb(${c3[0]}, ${c3[1]}, ${c3[2]})`);

      ctx.fillStyle = grad;
      ctx.fillText(cleanName, canvas.width / 2, cleanMsg ? 128 : 170);

      if (cleanMsg) {
        ctx.font = msgFont;
        let msgW = ctx.measureText(cleanMsg).width;
        if (msgW > 690) {
          const r = 690 / msgW;
          const mSize = msgFont.match(/(\d+)px/);
          const nextSize = Math.max(20, Math.floor(Number(mSize[1]) * r));
          msgFont = msgFont.replace(/\d+px/, `${nextSize}px`);
          ctx.font = msgFont;
        }
        const pearl = palette[3 % palette.length];
        ctx.fillStyle = `rgb(${pearl[0]}, ${pearl[1]}, ${pearl[2]})`;
        ctx.fillText(cleanMsg, canvas.width / 2, 238);
      }

      // Reserve ~10% of drones for twinkling celestial frame stars around the message
      const textDroneCount = Math.floor(count * 0.9);
      const starDroneCount = count - textDroneCount;

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const cloud = fallbackProcessImage(imgData.data, canvas.width, canvas.height, textDroneCount, {
        threshold: 35,
        edgeBoost: 0.25,
        depthRelief: 0,
        invert: false,
        maxWidth: 380,
        maxHeight: 170,
        centerY: -30,
      });

      const positions = new Float32Array(count * 3);
      const colors = new Uint8Array(count * 3);

      // Apply subtle majestic cylindrical arc to text in 3D space
      for (let i = 0; i < textDroneCount; i++) {
        const x = cloud.positions[i * 3];
        const y = cloud.positions[i * 3 + 1];
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = Math.pow(x / 190, 2) * 34 - 10;

        colors[i * 3] = cloud.colors[i * 3];
        colors[i * 3 + 1] = cloud.colors[i * 3 + 1];
        colors[i * 3 + 2] = cloud.colors[i * 3 + 2];
      }

      // Framing ambient stars
      for (let j = 0; j < starDroneCount; j++) {
        const idx = textDroneCount + j;
        const angle = (j / starDroneCount) * Math.PI * 2;
        const radX = 195 + ((j * 37) % 38);
        const radY = 92 + ((j * 53) % 24);
        positions[idx * 3] = Math.cos(angle) * radX;
        positions[idx * 3 + 1] = -30 + Math.sin(angle) * radY;
        positions[idx * 3 + 2] = Math.sin(angle * 3) * 35;

        const c = palette[1 % palette.length];
        colors[idx * 3] = c[0];
        colors[idx * 3 + 1] = c[1];
        colors[idx * 3 + 2] = c[2];
      }

      return { positions, colors, count };
    }

    /**
     * Act 5: Grand Finale — Royal Trio Flower Bouquet (Center Lily + Twin Layered Roses + Golden Ribbon Bow)
     * Uses crisp vector-contour petal outlines & veins so every flower is jewel-sharp in the sky.
     */
    generateFinaleCrown(count, palette) {
      const positions = new Float32Array(count * 3);
      const colors = new Uint8Array(count * 3);

      const cPetalA = palette[0];
      const cGold = palette[1 % palette.length];
      const cAccent = palette[2 % palette.length];
      const cPearl = palette[3 % palette.length];

      // 52% Centerpiece Royal Lily, 32% Twin Layered Rose Cups, 4% Golden Ribbon Bow, 12% Fireflies/Fireworks
      const lilyEnd = Math.floor(count * 0.52);
      const roseLeftEnd = lilyEnd + Math.floor(count * 0.16);
      const roseRightEnd = roseLeftEnd + Math.floor(count * 0.16);
      const bowEnd = roseRightEnd + Math.floor(count * 0.04);
      const bouquetCutoff = bowEnd;

      // 1. Centerpiece Royal Stargazer Lily with Crisp Petal Contours & Veins
      const buildLily = (start, end, ox, oy, oz, scale) => {
        const total = end - start;
        const tilt = 0.45;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        const petalCount = Math.floor(total * 0.74);
        const stamenCount = Math.floor(total * 0.13);
        const stemLeafCount = total - petalCount - stamenCount;

        for (let i = 0; i < petalCount; i++) {
          const idx = start + i;
          const petalIdx = i % 6;
          const isInner = (petalIdx & 1) === 0;
          const localIdx = Math.floor(i / 6);
          const perPetal = Math.max(1, Math.floor(petalCount / 6));
          const u = (localIdx + 0.5) / perPetal;

          let s, w;
          if (u < 0.52) {
            // Crisp double-edge outer petal silhouette outline (left & right rims)
            const edgeT = u / 0.52;
            const side = (localIdx & 1) === 0 ? -1 : 1;
            s = 0.05 + 0.95 * ((edgeT * 2) % 1);
            w = side * (0.94 + ((localIdx % 3) * 0.03));
          } else if (u < 0.74) {
            // Central midrib vein + delicate parallel inner ribs
            const veinT = (u - 0.52) / 0.22;
            const veinType = localIdx % 3;
            s = 0.06 + 0.88 * veinT;
            w = veinType === 0 ? 0 : (veinType === 1 ? -0.46 : 0.46);
          } else {
            // Soft glowing inner throat shading
            const fillT = (u - 0.74) / 0.26;
            const q1 = (localIdx * 0.61803398) % 1;
            s = 0.08 + 0.56 * Math.pow(fillT, 0.8);
            w = (q1 * 2 - 1) * 0.78;
          }

          const len = (isInner ? 122 : 114) * scale;
          const maxHalfW = (isInner ? 35 : 29) * scale;
          const halfW = maxHalfW * Math.sin(Math.pow(s, 0.72) * Math.PI) * Math.pow(1 - s * 0.18, 0.45);

          const r = s * len;
          const lat = w * halfW;
          const cupLift = (-Math.sin(s * Math.PI * 0.86) * (isInner ? 42 : 32) + Math.pow(s, 2.35) * 35) * scale;
          const crease = (Math.abs(w) * 7.5 * Math.sin(s * Math.PI) - (1 - Math.abs(w)) * 3.5) * scale;
          const ly = cupLift + crease;

          const theta = petalIdx * (Math.PI / 3);
          const lx = r * Math.cos(theta) - lat * Math.sin(theta);
          const lz = r * Math.sin(theta) + lat * Math.cos(theta);

          positions[idx * 3] = ox + lx;
          positions[idx * 3 + 1] = oy + (ly * cosT - lz * sinT);
          positions[idx * 3 + 2] = oz + (ly * sinT + lz * cosT);

          const isEdge = Math.abs(w) > 0.85 || s > 0.88;
          const isMidrib = Math.abs(w) < 0.08;
          let cr, cg, cb;
          if (s < 0.22) {
            const f = s / 0.22;
            cr = cGold[0] * (1 - f) + cPetalA[0] * f;
            cg = cGold[1] * (1 - f) + cPetalA[1] * f;
            cb = cGold[2] * (1 - f) + cPetalA[2] * f;
          } else if (isEdge) {
            cr = cPetalA[0] * 0.25 + cPearl[0] * 0.75;
            cg = cPetalA[1] * 0.25 + cPearl[1] * 0.75;
            cb = cPetalA[2] * 0.25 + cPearl[2] * 0.75;
          } else if (isMidrib) {
            cr = cPetalA[0] * 0.45 + cGold[0] * 0.55;
            cg = cPetalA[1] * 0.45 + cGold[1] * 0.55;
            cb = cPetalA[2] * 0.45 + cGold[2] * 0.55;
          } else {
            const base = isInner ? cPetalA : cAccent;
            cr = base[0] * 0.72 + cPetalA[0] * 0.28;
            cg = base[1] * 0.72 + cPetalA[1] * 0.28;
            cb = base[2] * 0.72 + cPetalA[2] * 0.28;
          }
          colors[idx * 3] = Math.round(cr);
          colors[idx * 3 + 1] = Math.round(cg);
          colors[idx * 3 + 2] = Math.round(cb);
        }

        // Six Sweeping Stamens + Golden Pollen Anthers + Central Pistil
        for (let j = 0; j < stamenCount; j++) {
          const idx = start + petalCount + j;
          const strand = j % 7;
          const localF = Math.floor(j / 7) / Math.max(1, Math.floor(stamenCount / 7));
          const isPistil = strand === 6;
          const theta = strand * (Math.PI / 3) + 0.52;
          const isAnther = localF > 0.80;
          const s = isAnther ? 0.95 : localF / 0.80;

          let lx, ly, lz;
          if (isPistil) {
            lx = Math.sin(s * 2.2) * 2.5 * scale;
            lz = Math.cos(s * 2.2) * 2.5 * scale;
            ly = -s * 74 * scale;
          } else {
            const rad = Math.pow(s, 0.85) * 36 * scale;
            lx = Math.cos(theta) * rad;
            lz = Math.sin(theta) * rad;
            ly = (-s * 64 + Math.pow(s, 2.2) * 14) * scale;
            if (isAnther) {
              const aAng = (j * 1.9) % (Math.PI * 2);
              lx += Math.cos(aAng) * 4.5 * scale;
              lz += Math.sin(aAng) * 2.8 * scale;
              ly += Math.sin(aAng) * 2.2 * scale;
            }
          }

          positions[idx * 3] = ox + lx;
          positions[idx * 3 + 1] = oy + (ly * cosT - lz * sinT);
          positions[idx * 3 + 2] = oz + (ly * sinT + lz * cosT);

          const col = isAnther ? (isPistil ? cPearl : cGold) : cPearl;
          colors[idx * 3] = isAnther ? Math.min(255, col[0] + 15) : Math.round(col[0] * 0.8);
          colors[idx * 3 + 1] = isAnther ? Math.min(255, col[1] + 10) : Math.round(col[1] * 0.8);
          colors[idx * 3 + 2] = col[2];
        }

        // Stem + Two Crisp Outlined Lily Leaves meeting at bouquet knot (0, +70)
        const stemShare = Math.floor(stemLeafCount * 0.34);
        for (let k = 0; k < stemLeafCount; k++) {
          const idx = start + petalCount + stamenCount + k;
          let x, y, z, col;
          if (k < stemShare) {
            const t = k / Math.max(1, stemShare - 1);
            x = ox + Math.sin(t * 2.2) * 5 * scale;
            y = oy + (14 + t * 100) * scale;
            z = oz + t * 6 * scale;
            col = [94, 234, 180];
          } else {
            const lk = k - stemShare;
            const isRight = (lk & 1) === 0;
            const side = isRight ? 1 : -1;
            const lf = Math.floor(lk / 2) / Math.max(1, Math.floor((stemLeafCount - stemShare) / 2));
            const s = 0.05 + 0.95 * lf;
            const edgeOrVein = lk % 3;
            const w = edgeOrVein === 0 ? -1 : edgeOrVein === 1 ? 1 : 0;
            const leafHalfW = 14 * Math.sin(Math.pow(s, 0.7) * Math.PI) * scale;

            const baseY = oy + (isRight ? 46 : 62) * scale;
            x = ox + side * (6 + s * 76) * scale;
            y = baseY + (-Math.sin(s * Math.PI * 0.85) * 20 + Math.pow(s, 2.1) * 24) * scale + w * leafHalfW * 0.45;
            z = oz + w * leafHalfW * 0.8 + s * 8 * scale;
            col = w === 0 ? [167, 243, 208] : [52, 211, 153];
          }
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = y;
          positions[idx * 3 + 2] = z;
          colors[idx * 3] = col[0];
          colors[idx * 3 + 1] = col[1];
          colors[idx * 3 + 2] = col[2];
        }
      };

      // 2. Sculpted Layered Cup Rose / Lotus Blossom (crisp layered petal arcs, zero fuzzy blobs)
      const buildLayeredRose = (start, end, ox, oy, oz, scale, leanAngle) => {
        const total = end - start;
        const headCount = Math.floor(total * 0.72);
        const stemCount = total - headCount;
        const cosLean = Math.cos(leanAngle);
        const sinLean = Math.sin(leanAngle);

        const tiers = [
          { count: 2, rMin: 6, rMax: 24, wMax: 13, lift: 28, tilt: 0.25, offset: 0.4 },
          { count: 3, rMin: 12, rMax: 42, wMax: 21, lift: 22, tilt: 0.48, offset: 0.9 },
          { count: 3, rMin: 18, rMax: 56, wMax: 26, lift: 14, tilt: 0.68, offset: 1.9 },
        ];
        const totalPetals = 8;

        for (let i = 0; i < headCount; i++) {
          const idx = start + i;
          const pGlobal = i % totalPetals;
          const localIdx = Math.floor(i / totalPetals);
          const perP = Math.max(1, Math.floor(headCount / totalPetals));
          const u = (localIdx + 0.5) / perP;

          let tier, subIdx;
          if (pGlobal < 2) {
            tier = tiers[0]; subIdx = pGlobal;
          } else if (pGlobal < 5) {
            tier = tiers[1]; subIdx = pGlobal - 2;
          } else {
            tier = tiers[2]; subIdx = pGlobal - 5;
          }

          const s = 0.08 + 0.92 * u;
          const archAngle = (localIdx % 2 === 0 ? -1 : 1) * (0.85 + (localIdx % 3) * 0.06);
          const halfW = tier.wMax * scale * Math.sin(s * Math.PI * 0.92);
          const r = (tier.rMin + s * (tier.rMax - tier.rMin)) * scale;

          const theta = tier.offset + (subIdx / tier.count) * Math.PI * 2;
          const lat = archAngle * halfW * (localIdx % 5 === 0 ? 0.25 : 1.0);
          const lx = r * Math.cos(theta) - lat * Math.sin(theta);
          const lz = r * Math.sin(theta) + lat * Math.cos(theta);
          const ly = (-Math.sin(s * Math.PI * 0.82) * tier.lift + Math.pow(s, 2) * 8) * scale;

          const fwdTilt = 0.52;
          const ty = ly * Math.cos(fwdTilt) - lz * Math.sin(fwdTilt);
          const tz = ly * Math.sin(fwdTilt) + lz * Math.cos(fwdTilt);

          const fx = lx * cosLean - ty * sinLean;
          const fy = lx * sinLean + ty * cosLean;

          positions[idx * 3] = ox + fx;
          positions[idx * 3 + 1] = oy + fy;
          positions[idx * 3 + 2] = oz + tz;

          const isRim = s > 0.75 || Math.abs(archAngle) > 0.8;
          const base = pGlobal < 2 ? cGold : (pGlobal < 5 ? cPetalA : cAccent);
          const cr = isRim ? base[0] * 0.4 + cPearl[0] * 0.6 : base[0];
          const cg = isRim ? base[1] * 0.4 + cPearl[1] * 0.6 : base[1];
          const cb = isRim ? base[2] * 0.4 + cPearl[2] * 0.6 : base[2];
          colors[idx * 3] = Math.round(cr);
          colors[idx * 3 + 1] = Math.round(cg);
          colors[idx * 3 + 2] = Math.round(cb);
        }

        // Curved Stem sweeping inward to Bouquet Knot (0, +74, 8) + Single Outlined Leaf
        const leafShare = Math.floor(stemCount * 0.42);
        const knotX = 0;
        const knotY = 74;
        for (let k = 0; k < stemCount; k++) {
          const idx = start + headCount + k;
          if (k < stemCount - leafShare) {
            const t = k / Math.max(1, stemCount - leafShare - 1);
            const sx = ox * (1 - t) + knotX * t - Math.sin(t * Math.PI) * ox * 0.14;
            const sy = (oy + 14) * (1 - t) + knotY * t;
            positions[idx * 3] = sx;
            positions[idx * 3 + 1] = sy;
            positions[idx * 3 + 2] = oz * (1 - t) + 8 * t;
            colors[idx * 3] = 94;
            colors[idx * 3 + 1] = 234;
            colors[idx * 3 + 2] = 180;
          } else {
            const lk = k - (stemCount - leafShare);
            const lf = lk / Math.max(1, leafShare - 1);
            const side = ox < 0 ? -1 : 1;
            const s = 0.08 + 0.92 * lf;
            const w = lk % 2 === 0 ? -1 : 1;
            const leafHalfW = 10 * Math.sin(s * Math.PI) * scale;
            positions[idx * 3] = ox * 0.65 + side * s * 46 * scale;
            positions[idx * 3 + 1] = oy + 46 * scale - Math.sin(s * Math.PI) * 14 + w * leafHalfW * 0.5;
            positions[idx * 3 + 2] = oz + w * leafHalfW * 0.7;
            colors[idx * 3] = 52;
            colors[idx * 3 + 1] = 211;
            colors[idx * 3 + 2] = 153;
          }
        }
      };

      // Assemble Hero Bouquet: Center Lily + Twin Flanking Roses + Golden Ribbon Bow
      buildLily(0, lilyEnd, 0, -34, 0, 1.06);
      buildLayeredRose(lilyEnd, roseLeftEnd, -148, -14, 16, 0.96, 0.24);
      buildLayeredRose(roseLeftEnd, roseRightEnd, 148, -14, 16, 0.96, -0.24);

      // 3. Golden Ribbon Bow tying the stems at (0, +70, 6)
      const bowCount = bowEnd - roseRightEnd;
      for (let b = 0; b < bowCount; b++) {
        const idx = roseRightEnd + b;
        const u = b / Math.max(1, bowCount - 1);
        let x, y, z;
        if (u < 0.66) {
          const t = (u / 0.66) * Math.PI * 2;
          x = Math.sin(t) * 30;
          y = 70 + Math.sin(2 * t) * 11;
          z = 6 + Math.cos(t) * 4;
        } else {
          const tailF = (u - 0.66) / 0.34;
          const side = (b & 1) === 0 ? -1 : 1;
          x = side * (6 + tailF * 22 + Math.sin(tailF * 4) * 3);
          y = 74 + tailF * 34;
          z = 6 + tailF * 4;
        }
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;
        colors[idx * 3] = cGold[0];
        colors[idx * 3 + 1] = cGold[1];
        colors[idx * 3 + 2] = cGold[2];
      }

      // 4. Floating Golden Fireflies & High Sky Canopy Stars (later burst into high fireworks)
      const archCount = count - bouquetCutoff;
      for (let k = 0; k < archCount; k++) {
        const idx = bouquetCutoff + k;
        const isArch = k % 3 !== 0;
        if (isArch) {
          const t = k / Math.max(1, archCount - 1);
          const ang = Math.PI * (0.08 + t * 0.84);
          positions[idx * 3] = Math.cos(ang) * 218;
          positions[idx * 3 + 1] = -36 - Math.sin(ang) * 124 + Math.sin(k * 1.7) * 4;
          positions[idx * 3 + 2] = Math.sin(ang * 3) * 26;
        } else {
          const a = (k * 2.39996) % (Math.PI * 2);
          const rad = 118 + ((k * 43) % 110);
          positions[idx * 3] = Math.cos(a) * rad;
          positions[idx * 3 + 1] = -46 + Math.sin(a * 1.7) * 74;
          positions[idx * 3 + 2] = Math.sin(a) * 40;
        }
        const col = k % 2 === 0 ? cGold : cPearl;
        colors[idx * 3] = col[0];
        colors[idx * 3 + 1] = col[1];
        colors[idx * 3 + 2] = col[2];
      }

      return { positions, colors, count, bouquetCutoff };
    }

    /**
     * Curated Procedural Sky Art Presets (for Act 2 before or alongside user photo uploads)
     */
    drawPresetArtCanvas(artName) {
      const canvas = document.createElement("canvas");
      canvas.width = 240;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");

      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, 240, 240);

      if (artName === "rose") {
        // Luminous layered rose blossom + golden stem
        ctx.save();
        ctx.translate(120, 95);
        for (let layer = 3; layer >= 0; layer--) {
          const count = 6 + layer * 2;
          const radius = 20 + layer * 14;
          const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, radius + 12);
          grad.addColorStop(0, "#fff1f2");
          grad.addColorStop(0.45, layer % 2 === 0 ? "#fb7185" : "#f43f5e");
          grad.addColorStop(1, "#fbbf24");
          ctx.fillStyle = grad;
          for (let p = 0; p < count; p++) {
            const ang = (p / count) * Math.PI * 2 + layer * 0.35;
            ctx.save();
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.ellipse(radius * 0.55, 0, radius * 0.52, radius * 0.36, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        // Center glow
        ctx.fillStyle = "#fde68a";
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Stem & leaves
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(120, 140);
        ctx.quadraticCurveTo(114, 182, 124, 218);
        ctx.stroke();

        ctx.fillStyle = "#a78bfa";
        ctx.beginPath();
        ctx.ellipse(98, 174, 22, 10, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(142, 186, 20, 9, 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (artName === "couple") {
        // Glowing crescent moon + silhouettes gazing together + floating heart
        const moonGrad = ctx.createRadialGradient(132, 96, 15, 122, 106, 86);
        moonGrad.addColorStop(0, "#fef3c7");
        moonGrad.addColorStop(0.6, "#fbbf24");
        moonGrad.addColorStop(1, "#f472b6");
        ctx.fillStyle = moonGrad;
        ctx.beginPath();
        ctx.arc(120, 108, 74, 0, Math.PI * 2);
        ctx.fill();

        // Cut crescent shadow
        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.arc(146, 94, 58, 0, Math.PI * 2);
        ctx.fill();

        // Couple silhouettes at base
        ctx.fillStyle = "#f9a8d4";
        // Figure 1
        ctx.beginPath();
        ctx.arc(103, 160, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(91, 212);
        ctx.lineTo(98, 171);
        ctx.lineTo(109, 171);
        ctx.lineTo(114, 212);
        ctx.closePath();
        ctx.fill();

        // Figure 2
        ctx.fillStyle = "#fde68a";
        ctx.beginPath();
        ctx.arc(129, 164, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(116, 212);
        ctx.lineTo(123, 174);
        ctx.lineTo(136, 174);
        ctx.lineTo(143, 212);
        ctx.closePath();
        ctx.fill();

        // Tiny floating heart above them
        ctx.fillStyle = "#fb7185";
        ctx.beginPath();
        ctx.arc(112, 134, 5, 0, Math.PI * 2);
        ctx.arc(120, 134, 5, 0, Math.PI * 2);
        ctx.moveTo(107, 136);
        ctx.lineTo(116, 146);
        ctx.lineTo(125, 136);
        ctx.fill();
      } else if (artName === "rings") {
        // Two interlocking glowing eternity rings + diamond glint
        ctx.lineWidth = 10;
        ctx.strokeStyle = "#fbbf24";
        ctx.beginPath();
        ctx.arc(96, 132, 46, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "#f472b6";
        ctx.beginPath();
        ctx.arc(144, 132, 46, 0, Math.PI * 2);
        ctx.stroke();

        // Diamond crest
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.moveTo(120, 50);
        ctx.lineTo(142, 74);
        ctx.lineTo(120, 96);
        ctx.lineTo(98, 74);
        ctx.closePath();
        ctx.fill();

        // Sparkle rays
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(120, 30);
        ctx.lineTo(120, 44);
        ctx.moveTo(76, 74);
        ctx.lineTo(90, 74);
        ctx.moveTo(150, 74);
        ctx.lineTo(164, 74);
        ctx.stroke();
      } else {
        // Crescent Crown emblem
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(52, 165);
        ctx.lineTo(66, 98);
        ctx.lineTo(95, 132);
        ctx.lineTo(120, 76);
        ctx.lineTo(145, 132);
        ctx.lineTo(174, 98);
        ctx.lineTo(188, 165);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = "#f472b6";
        [
          [66, 94],
          [120, 70],
          [174, 94],
        ].forEach(([x, y]) => {
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.fillStyle = "#a78bfa";
        ctx.fillRect(58, 176, 124, 10);
      }

      return canvas;
    }

    generatePortraitHalo(targetCount, palette, { worldW = 300, worldH = 220, centerY = -44 }) {
      const positions = new Float32Array(targetCount * 3);
      const colors = new Uint8Array(targetCount * 3);
      const rxBase = worldW * 0.51;
      const ryBase = worldH * 0.51;

      const c0 = palette[0] || [251, 113, 133];
      const c1 = palette[1 % palette.length] || [253, 224, 71];
      const c2 = palette[3 % palette.length] || [167, 139, 250];

      // Reserve 58% for the crisp double-ring luminous sky portal frame, 42% for outer constellation crown
      const frameCount = Math.floor(targetCount * 0.58);
      for (let i = 0; i < targetCount; i++) {
        let px, py, pz, col;
        if (i < frameCount) {
          const t = (i / Math.max(1, frameCount)) * Math.PI * 2;
          const ringBand = i % 3;
          const radialJ = ringBand === 0 ? 1.0 : ringBand === 1 ? 1.045 : 1.095;
          const wave = 1 + Math.sin(t * 16 + ringBand * 1.4) * 0.014;
          px = Math.cos(t) * rxBase * radialJ * wave;
          py = centerY + Math.sin(t) * ryBase * radialJ * wave;
          pz = Math.sin(t * 6 + ringBand) * 6;
          col = ringBand === 0 ? c1 : ringBand === 1 ? c0 : c2;
        } else {
          // Delicate drifting stardust & floral garland sparks hugging outside the oval
          const k = i - frameCount;
          const goldenAngle = k * 2.3999632;
          const u = (k + 0.5) / Math.max(1, targetCount - frameCount);
          const haloSpread = 1.12 + Math.pow(u, 0.72) * 0.34;
          px = Math.cos(goldenAngle) * rxBase * haloSpread;
          py = centerY + Math.sin(goldenAngle) * ryBase * haloSpread;
          pz = Math.sin(goldenAngle * 3.0) * 14;
          col = k % 3 === 0 ? c1 : k % 2 === 0 ? c0 : c2;
        }

        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;
        colors[i * 3] = col[0];
        colors[i * 3 + 1] = col[1];
        colors[i * 3 + 2] = col[2];
      }

      return { positions, colors, count: targetCount, photoDotSize: 4.0, worldW, worldH, centerY };
    }

    async sampleImageSource(sourceCanvasOrImg, targetCount, options) {
      const srcW = sourceCanvasOrImg.naturalWidth || sourceCanvasOrImg.width || 240;
      const srcH = sourceCanvasOrImg.naturalHeight || sourceCanvasOrImg.height || 240;
      const maxWidth = options.maxWidth || 420;
      const maxHeight = options.maxHeight || 265;
      const centerY = typeof options.centerY === "number" ? options.centerY : -44;
      const fitScale = Math.min(maxWidth / Math.max(1, srcW), maxHeight / Math.max(1, srcH));
      const worldW = srcW * fitScale;
      const worldH = srcH * fitScale;

      if (options.mode === "portrait") {
        const pal = options.palette || PALETTES.sunset;
        return this.generatePortraitHalo(targetCount, pal, { worldW, worldH, centerY });
      }

      const maxDim = 240;
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const w = Math.max(16, Math.round(srcW * scale));
      const h = Math.max(16, Math.round(srcH * scale));

      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const ctx = off.getContext("2d");
      ctx.drawImage(sourceCanvasOrImg, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);

      if (this.worker) {
        const id = ++this.workerReqId;
        const copyBuffer = imgData.data.buffer.slice(0);
        return new Promise((resolve) => {
          this.pendingResolvers.set(id, resolve);
          this.worker.postMessage(
            {
              id,
              buffer: copyBuffer,
              width: w,
              height: h,
              targetCount,
              options,
            },
            [copyBuffer]
          );
        });
      }

      return fallbackProcessImage(imgData.data, w, h, targetCount, options);
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Drone Swarm Physics & Spatial Assignment                                  */
  /* -------------------------------------------------------------------------- */

  class DroneSwarm {
    constructor(count, palette) {
      this.count = count;
      this.agility = 1.0;

      this.x = new Float32Array(count);
      this.y = new Float32Array(count);
      this.z = new Float32Array(count);

      this.vx = new Float32Array(count);
      this.vy = new Float32Array(count);
      this.vz = new Float32Array(count);

      this.tx = new Float32Array(count);
      this.ty = new Float32Array(count);
      this.tz = new Float32Array(count);

      // Base rotated formation coordinates (used for rotating 3D sphere or pulse)
      this.baseTx = new Float32Array(count);
      this.baseTy = new Float32Array(count);
      this.baseTz = new Float32Array(count);

      this.r = new Float32Array(count);
      this.g = new Float32Array(count);
      this.b = new Float32Array(count);

      this.tr = new Float32Array(count);
      this.tg = new Float32Array(count);
      this.tb = new Float32Array(count);

      this.phase = new Float32Array(count);
      this.size = new Float32Array(count);
      this.delay = new Float32Array(count);
      this.isFireworkSlot = new Uint8Array(count);
      this.fireworkIndices = [];

      // Screen projection cache (for fast reflection & finale trails)
      this.sx = new Float32Array(count);
      this.sy = new Float32Array(count);
      this.prevSx = new Float32Array(count);
      this.prevSy = new Float32Array(count);
      this.sScale = new Float32Array(count);
      this.sDepth = new Float32Array(count);
      this.visible = new Uint8Array(count);

      this.transitionTimer = 0;
      this.initDrones(palette);
    }

    initDrones(palette) {
      for (let i = 0; i < this.count; i++) {
        this.phase[i] = Math.random() * Math.PI * 2;
        this.size[i] = 0.8 + Math.random() * 0.55;
        const c = palette[i % palette.length];
        this.r[i] = c[0];
        this.g[i] = c[1];
        this.b[i] = c[2];
        this.tr[i] = c[0];
        this.tg[i] = c[1];
        this.tb[i] = c[2];
      }
    }

    placeImmediate(formation) {
      const n = Math.min(this.count, formation.count);
      for (let i = 0; i < n; i++) {
        const px = formation.positions[i * 3];
        const py = formation.positions[i * 3 + 1];
        const pz = formation.positions[i * 3 + 2];
        this.x[i] = px;
        this.y[i] = py;
        this.z[i] = pz;
        this.tx[i] = px;
        this.ty[i] = py;
        this.tz[i] = pz;
        this.baseTx[i] = px;
        this.baseTy[i] = py;
        this.baseTz[i] = pz;
        this.vx[i] = 0;
        this.vy[i] = 0;
        this.vz[i] = 0;

        this.r[i] = this.tr[i] = formation.colors[i * 3];
        this.g[i] = this.tg[i] = formation.colors[i * 3 + 1];
        this.b[i] = this.tb[i] = formation.colors[i * 3 + 2];
      }
    }

    /**
     * Spatially coherent assignment: pairs current drone sweep with target sweep
     * so formations morph in sweeping ribbons instead of tangled crossings.
     */
    setTargetFormation(formation, launchWave = false) {
      const n = this.count;
      const droneIndices = new Int32Array(n);
      const targetIndices = new Int32Array(n);

      for (let i = 0; i < n; i++) {
        droneIndices[i] = i;
        targetIndices[i] = i % formation.count;
      }

      droneIndices.sort((a, b) => (this.y[a] * 0.75 + this.x[a]) - (this.y[b] * 0.75 + this.x[b]));
      targetIndices.sort((a, b) => {
        const ya = formation.positions[a * 3 + 1];
        const xa = formation.positions[a * 3];
        const yb = formation.positions[b * 3 + 1];
        const xb = formation.positions[b * 3];
        return (ya * 0.75 + xa) - (yb * 0.75 + xb);
      });

      this.fireworkIndices = [];
      const hasCutoff = typeof formation.bouquetCutoff === "number";

      for (let k = 0; k < n; k++) {
        const di = droneIndices[k];
        const ti = targetIndices[k];

        const px = formation.positions[ti * 3];
        const py = formation.positions[ti * 3 + 1];
        const pz = formation.positions[ti * 3 + 2];

        this.baseTx[di] = px;
        this.baseTy[di] = py;
        this.baseTz[di] = pz;
        this.tx[di] = px;
        this.ty[di] = py;
        this.tz[di] = pz;

        this.tr[di] = formation.colors[ti * 3];
        this.tg[di] = formation.colors[ti * 3 + 1];
        this.tb[di] = formation.colors[ti * 3 + 2];

        const isFw = hasCutoff && ti >= formation.bouquetCutoff ? 1 : 0;
        this.isFireworkSlot[di] = isFw;
        if (isFw) this.fireworkIndices.push(di);

        if (launchWave) {
          const distFromCenter = Math.hypot(this.x[di], this.z[di]) / 220;
          this.delay[di] = Math.min(1.4, distFromCenter * 1.1 + Math.random() * 0.22);
        } else {
          // Gentle radial wave so shapes unfold smoothly without staggered gaps
          const radial = Math.min(1, Math.hypot(px, py + 36) / 230);
          this.delay[di] = radial * 0.14;
        }
      }

      this.transitionTimer = 0;
    }

    triggerFireworkCluster(clusters) {
      const pool = this.fireworkIndices;
      if (!pool.length) return;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const perCluster = Math.ceil(pool.length / clusters.length);

      clusters.forEach((cl, cIdx) => {
        const start = cIdx * perCluster;
        const end = Math.min(pool.length, start + perCluster);
        const span = Math.max(1, end - start);

        for (let p = start; p < end; p++) {
          const i = pool[p];
          const k = p - start;
          const yNorm = 1 - (k / Math.max(1, span - 1)) * 2;
          const rAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
          const theta = goldenAngle * k;
          const shell = 0.72 + ((k * 31) % 100) / 360;

          const dirX = Math.cos(theta) * rAtY;
          const dirY = yNorm;
          const dirZ = Math.sin(theta) * rAtY;

          this.tx[i] = cl.x + dirX * cl.radius * shell;
          this.ty[i] = cl.y + dirY * cl.radius * shell;
          this.tz[i] = cl.z + dirZ * cl.radius * shell;
          this.baseTx[i] = this.tx[i];
          this.baseTy[i] = this.ty[i];
          this.baseTz[i] = this.tz[i];

          this.vx[i] += dirX * 92 * shell;
          this.vy[i] += dirY * 92 * shell - 14;
          this.vz[i] += dirZ * 92 * shell;
          this.delay[i] = 0;

          this.tr[i] = cl.color[0];
          this.tg[i] = cl.color[1];
          this.tb[i] = cl.color[2];
        }
      });
    }

    update(dt, time, actId, actElapsed) {
      this.transitionTimer += dt;
      const isSphere = actId === 0;
      const isPortrait = actId === 1;
      const isHeart = actId === 2;
      const isFinale = actId === 4;

      // Critically damped spring prevents overshoot/jitter while keeping all transitions silky
      const activeStiffness = (isPortrait ? 7.4 : 5.6) * this.agility;
      const damping = Math.exp(-2.08 * Math.sqrt(activeStiffness) * dt);
      const colorRate = 1 - Math.exp(-3.0 * dt);

      // Smoothly taper hover micro-drift down on Act II arrival
      const driftBlend = Math.min(1, this.transitionTimer / 0.9);
      const targetDrift = isPortrait ? 0.08 : 0.78;
      const driftAmp = 0.78 + (targetDrift - 0.78) * driftBlend;

      const rotAngle = time * 0.34;
      const cosR = Math.cos(rotAngle);
      const sinR = Math.sin(rotAngle);

      const heartBeat = isHeart
        ? 1 + Math.pow(Math.max(0, Math.sin(time * 2.6)), 6) * 0.065
        : 1;
      const heartSway = isHeart ? Math.sin(time * 0.45) * 0.22 : 0;
      const cosH = Math.cos(heartSway);
      const sinH = Math.sin(heartSway);

      const lilySway = isFinale ? Math.sin(time * 0.42) * 0.22 : 0;
      const lilyBloom = isFinale ? 1 + Math.sin(time * 1.5) * 0.032 : 1;
      const cosL = Math.cos(lilySway);
      const sinL = Math.sin(lilySway);

      const swirlStrength = this.transitionTimer < 1.25
        ? Math.sin((this.transitionTimer / 1.25) * Math.PI) * (isPortrait ? 5.5 : 9.5)
        : 0;

      const willowGravity = isFinale && actElapsed > 5.0 ? 9.5 : 0;

      for (let i = 0; i < this.count; i++) {
        // Smooth activation ramp instead of an abrupt freeze at transition start
        const rawT = (this.transitionTimer - this.delay[i]) / 0.50;
        const ramp = rawT <= 0 ? 0.16 : rawT >= 1 ? 1 : 0.16 + 0.84 * (rawT * rawT * (3 - 2 * rawT));
        const kSpring = activeStiffness * ramp;

        let targetX = this.baseTx[i];
        let targetY = this.baseTy[i];
        let targetZ = this.baseTz[i];

        if (isSphere) {
          // Rotate entire 3D sphere smoothly around vertical axis
          targetX = this.baseTx[i] * cosR - this.baseTz[i] * sinR;
          targetZ = this.baseTx[i] * sinR + this.baseTz[i] * cosR;
        } else if (isHeart) {
          const cy = -30;
          const sx = this.baseTx[i] * heartBeat;
          const sz = this.baseTz[i] * heartBeat;
          targetX = sx * cosH - sz * sinH;
          targetY = cy + (this.baseTy[i] - cy) * heartBeat;
          targetZ = sx * sinH + sz * cosH;
        } else if (isFinale && !this.isFireworkSlot[i]) {
          // Keep the entire Multi-Flower Bouquet blooming & swaying gently throughout the Finale
          const cy = -40;
          const sx = this.baseTx[i] * lilyBloom;
          const sz = this.baseTz[i] * lilyBloom;
          targetX = sx * cosL - sz * sinL;
          targetY = cy + (this.baseTy[i] - cy) * lilyBloom;
          targetZ = sx * sinL + sz * cosL;
        }

        // Real-world hover micro-drift (gentle float for fireflies, ultra-steady for portraits)
        const p = this.phase[i];
        const fireflyBoost = isFinale && this.isFireworkSlot[i] && actElapsed < 4.5 ? 3.5 : 1;
        targetX += Math.sin(time * 1.15 + p) * driftAmp * fireflyBoost;
        targetY += Math.cos(time * 1.35 + p * 1.3) * driftAmp * fireflyBoost;
        targetZ += Math.sin(time * 0.9 + p * 0.7) * (driftAmp * 0.8 * fireflyBoost);

        const dx = targetX - this.x[i];
        const dy = targetY - this.y[i];
        const dz = targetZ - this.z[i];

        let ax = dx * kSpring;
        let ay = dy * kSpring + (this.isFireworkSlot[i] ? willowGravity : 0);
        let az = dz * kSpring;

        // Organic arc swirl during transitions
        if (swirlStrength > 0.1) {
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist > 8) {
            const swirlFade = Math.min(1, dist / 60) * ramp;
            ax += (-dz / dist) * swirlStrength * swirlFade;
            az += (dx / dist) * swirlStrength * swirlFade;
          }
        }

        this.vx[i] = (this.vx[i] + ax * dt) * damping;
        this.vy[i] = (this.vy[i] + ay * dt) * damping;
        this.vz[i] = (this.vz[i] + az * dt) * damping;

        this.x[i] += this.vx[i] * dt;
        this.y[i] += this.vy[i] * dt;
        this.z[i] += this.vz[i] * dt;

        // Smooth LED RGB interpolation
        this.r[i] += (this.tr[i] - this.r[i]) * colorRate;
        this.g[i] += (this.tg[i] - this.g[i]) * colorRate;
        this.b[i] += (this.tb[i] - this.b[i]) * colorRate;
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Pyrotechnic Sky Fireworks Engine (Act V Celebratory Finale)               */
  /* -------------------------------------------------------------------------- */

  class FireworkShow {
    constructor(audio) {
      this.audio = audio;
      this.rockets = [];
      this.sparks = [];
      this.maxSparks = 1100;
    }

    clear() {
      this.rockets.length = 0;
      this.sparks.length = 0;
    }

    launchRocket(nx, targetNy, color, style = "chrysanthemum") {
      this.rockets.push({
        nx,
        ny: 0.82,
        vx: (Math.random() - 0.5) * 0.04,
        vy: -(0.48 + Math.random() * 0.14),
        targetNy,
        color,
        style,
        trail: [],
      });
    }

    launchSalute(palette, count = 3) {
      const styles = ["chrysanthemum", "willow", "ring", "heart"];
      const xSlots = count === 1 ? [0.5] : count === 2 ? [0.22, 0.78] : [0.18, 0.5, 0.82];
      for (let i = 0; i < count; i++) {
        const nx = xSlots[i % xSlots.length] + (Math.random() - 0.5) * 0.08;
        const targetNy = 0.14 + Math.random() * 0.16;
        const color = palette[(i + Math.floor(Math.random() * palette.length)) % palette.length];
        const style = styles[(i + Math.floor(Math.random() * styles.length)) % styles.length];
        this.launchRocket(nx, targetNy, color, style);
      }
    }

    explode(rocket, width, height) {
      this.audio.playFireworkPop();
      const cx = rocket.nx * width;
      const cy = rocket.ny * height;
      const [r, g, b] = rocket.color;
      const isWillow = rocket.style === "willow";
      const isHeart = rocket.style === "heart";
      const isRing = rocket.style === "ring";
      const sparkCount = isWillow ? 95 : isHeart ? 85 : 105;

      for (let i = 0; i < sparkCount; i++) {
        if (this.sparks.length >= this.maxSparks) this.sparks.shift();
        let vx, vy;
        if (isHeart) {
          const t = (i / sparkCount) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const spd = 7.5 + Math.random() * 1.6;
          vx = hx * spd;
          vy = hy * spd;
        } else if (isRing) {
          const a = (i / sparkCount) * Math.PI * 2;
          const spd = 135 + Math.random() * 22;
          vx = Math.cos(a) * spd;
          vy = Math.sin(a) * spd * 0.88;
        } else {
          const a = Math.random() * Math.PI * 2;
          const spd = (isWillow ? 85 : 120) * (0.25 + Math.pow(Math.random(), 0.55) * 0.85);
          vx = Math.cos(a) * spd;
          vy = Math.sin(a) * spd;
        }

        this.sparks.push({
          x: cx,
          y: cy,
          px: cx,
          py: cy,
          vx,
          vy,
          life: 0,
          maxLife: isWillow ? 2.1 + Math.random() * 0.7 : 1.35 + Math.random() * 0.55,
          drag: isWillow ? 0.962 : 0.945,
          gravity: isWillow ? 62 : 46,
          r: isWillow ? 253 : r,
          g: isWillow ? 224 : g,
          b: isWillow ? 130 : b,
          size: isWillow ? 2.0 : 2.3,
          glitter: Math.random() > 0.45,
        });
      }
    }

    update(dt, width, height) {
      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const rk = this.rockets[i];
        rk.trail.push({ x: rk.nx * width, y: rk.ny * height });
        if (rk.trail.length > 8) rk.trail.shift();

        rk.nx += rk.vx * dt;
        rk.ny += rk.vy * dt;
        rk.vy += 0.24 * dt;

        if (rk.ny <= rk.targetNy || rk.vy >= -0.05) {
          this.explode(rk, width, height);
          this.rockets.splice(i, 1);
        }
      }

      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          this.sparks.splice(i, 1);
          continue;
        }
        sp.px = sp.x;
        sp.py = sp.y;
        const dragStep = Math.pow(sp.drag, dt * 60);
        sp.vx *= dragStep;
        sp.vy = sp.vy * dragStep + sp.gravity * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
    }

    render(ctx, sprites, width, height, horizonY, showWater, time) {
      if (!this.rockets.length && !this.sparks.length) return;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Rising mortar rockets
      for (let i = 0; i < this.rockets.length; i++) {
        const rk = this.rockets[i];
        const rx = rk.nx * width;
        const ry = rk.ny * height;
        if (rk.trail.length > 1) {
          ctx.strokeStyle = "rgba(254, 240, 138, 0.55)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rk.trail[0].x, rk.trail[0].y);
          for (let k = 1; k < rk.trail.length; k++) {
            ctx.lineTo(rk.trail[k].x, rk.trail[k].y);
          }
          ctx.lineTo(rx, ry);
          ctx.stroke();
        }
        sprites.drawGlow(ctx, 255, 230, 160, rx - 6, ry - 6, 12, 12);
      }

      // Exploded spark trails & glowing heads
      for (let i = 0; i < this.sparks.length; i++) {
        const sp = this.sparks[i];
        const fade = Math.max(0, 1 - sp.life / sp.maxLife);
        const flicker = sp.glitter && sp.life > 0.45 ? 0.55 + 0.45 * Math.sin(time * 28 + i) : 1;
        const alpha = fade * flicker;
        if (alpha < 0.04) continue;

        ctx.strokeStyle = `rgba(${sp.r}, ${sp.g}, ${sp.b}, ${(alpha * 0.62).toFixed(3)})`;
        ctx.lineWidth = sp.size * 0.72;
        ctx.beginPath();
        ctx.moveTo(sp.px, sp.py);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();

        const sz = sp.size * (3.6 + 2.2 * fade);
        ctx.globalAlpha = alpha * 0.85;
        sprites.drawGlow(ctx, sp.r, sp.g, sp.b, sp.x - sz * 0.5, sp.y - sz * 0.5, sz, sz);
      }

      // Shimmering firework reflections on harbor water
      if (showWater) {
        ctx.beginPath();
        ctx.rect(0, horizonY + 1, width, height - horizonY);
        ctx.clip();
        ctx.globalAlpha = 0.1;
        for (let i = 0; i < this.sparks.length; i += 3) {
          const sp = this.sparks[i];
          if (sp.y >= horizonY) continue;
          const ry = horizonY + (horizonY - sp.y) * 0.42;
          if (ry > height + 10) continue;
          sprites.drawGlow(ctx, sp.r, sp.g, sp.b, sp.x - 4, ry - 6, 8, 14);
        }
      }

      ctx.restore();
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Sky, Skyline, Water Reflection & Particle Renderer                        */
  /* -------------------------------------------------------------------------- */

  class SkyRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.sprites = new GlowSpriteCache();

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      this.showWater = true;
      this.showSkyline = true;
      this.glowIntensity = 1.0;

      this.bgCanvas = document.createElement("canvas");
      this.bgKey = "";

      this.stars = [];
      this.buildings = [];
      this.initAtmosphere();
      this.resize();
    }

    initAtmosphere() {
      this.stars = [];
      for (let i = 0; i < 230; i++) {
        this.stars.push({
          nx: Math.random(),
          ny: Math.random() * 0.81,
          size: 0.5 + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
          speed: 0.6 + Math.random() * 1.8,
          alpha: 0.18 + Math.random() * 0.62,
        });
      }

      // Procedural futuristic harbor skyline (Dubai / Marina Bay feel)
      this.buildings = [];
      let xCursor = 0;
      let seed = 42;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };

      while (xCursor < 1.05) {
        const w = 0.012 + rand() * 0.028;
        const h = 0.028 + Math.pow(rand(), 1.8) * 0.135;
        const spire = rand() > 0.72 ? 0.02 + rand() * 0.045 : 0;
        const windows = [];
        const winCount = Math.floor(rand() * 8);
        for (let k = 0; k < winCount; k++) {
          windows.push({ rx: 0.2 + rand() * 0.6, ry: 0.15 + rand() * 0.75 });
        }
        this.buildings.push({ x: xCursor, w, h, spire, windows });
        xCursor += w * (0.72 + rand() * 0.55);
      }
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.bgKey = "";
    }

    ensureBackdrop(palette) {
      const w = this.width;
      const h = this.height;
      const p0 = palette[0];
      const p2 = palette[2 % palette.length];
      const key = `${w}x${h}|${p0.join(",")}|${p2.join(",")}|${this.showWater}|${this.showSkyline}`;
      if (this.bgKey === key) return;
      this.bgKey = key;

      this.bgCanvas.width = w;
      this.bgCanvas.height = h;
      const bctx = this.bgCanvas.getContext("2d");
      const horizonY = h * 0.83;

      const skyGrad = bctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, "#03050d");
      skyGrad.addColorStop(0.55, "#070e23");
      skyGrad.addColorStop(1, "#0d1a38");
      bctx.fillStyle = skyGrad;
      bctx.fillRect(0, 0, w, horizonY + 2);

      const auraGrad = bctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, Math.max(w, h) * 0.52);
      auraGrad.addColorStop(0, `rgba(${p2[0]}, ${p2[1]}, ${p2[2]}, 0.075)`);
      auraGrad.addColorStop(0.5, `rgba(${p0[0]}, ${p0[1]}, ${p0[2]}, 0.03)`);
      auraGrad.addColorStop(1, "rgba(4, 6, 14, 0)");
      bctx.fillStyle = auraGrad;
      bctx.fillRect(0, 0, w, horizonY);

      // Static base stars
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        bctx.fillStyle = `rgba(226, 232, 255, ${(s.alpha * 0.72).toFixed(3)})`;
        bctx.fillRect(s.nx * w, s.ny * h, s.size, s.size);
      }

      // Water base gradient
      if (this.showWater) {
        const waterGrad = bctx.createLinearGradient(0, horizonY, 0, h);
        waterGrad.addColorStop(0, "#060c1d");
        waterGrad.addColorStop(1, "#02040a");
        bctx.fillStyle = waterGrad;
        bctx.fillRect(0, horizonY, w, h - horizonY);
        bctx.fillStyle = "rgba(148, 163, 184, 0.14)";
        bctx.fillRect(0, horizonY, w, 1);
      } else {
        bctx.fillStyle = "#03060f";
        bctx.fillRect(0, horizonY, w, h - horizonY);
      }

      // Harbor Skyline Silhouette
      if (this.showSkyline) {
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          const bx = b.x * w;
          const bw = b.w * w;
          const bh = b.h * h;
          const by = horizonY - bh;

          bctx.fillStyle = "#050915";
          bctx.fillRect(bx, by, bw, bh + 2);

          if (b.spire > 0) {
            bctx.beginPath();
            bctx.moveTo(bx + bw * 0.5, by - b.spire * h);
            bctx.lineTo(bx + bw * 0.42, by);
            bctx.lineTo(bx + bw * 0.58, by);
            bctx.closePath();
            bctx.fill();
          }

          bctx.fillStyle = "rgba(251, 191, 36, 0.22)";
          for (let k = 0; k < b.windows.length; k++) {
            const win = b.windows[k];
            bctx.fillRect(bx + win.rx * bw, by + win.ry * bh, 1.5, 1.5);
          }
        }
      }
    }

    render(swarm, camera, time, palette, isFinaleTrails, photoBlend = 0, photoDotSize = 4.2, fireworks = null, portraitOverlay = null) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const horizonY = h * 0.83;

      // 1. Blit pre-rendered night sky, skyline & water base in a single draw call
      this.ensureBackdrop(palette);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.drawImage(this.bgCanvas, 0, 0, w, h);

      // 2. Subtle twinkling subset of stars
      ctx.fillStyle = "rgba(235, 240, 255, 0.55)";
      for (let i = 0; i < this.stars.length; i += 4) {
        const s = this.stars[i];
        const tw = Math.sin(time * s.speed + s.phase);
        if (tw > 0.25) {
          ctx.fillRect(s.nx * w, s.ny * h, s.size + 0.4, s.size + 0.4);
        }
      }

      // 3. Project 3D Drones to 2D Screen Space
      const cosY = Math.cos(camera.yaw);
      const sinY = Math.sin(camera.yaw);
      const cosP = Math.cos(camera.pitch);
      const sinP = Math.sin(camera.pitch);
      const fov = Math.min(w, h) * 1.08 * camera.zoom;
      const camDist = 470;
      const centerX = w * 0.5;
      const centerY = h * 0.48;

      for (let i = 0; i < swarm.count; i++) {
        swarm.prevSx[i] = swarm.sx[i];
        swarm.prevSy[i] = swarm.sy[i];

        const wx = swarm.x[i];
        const wy = swarm.y[i];
        const wz = swarm.z[i];

        const x1 = wx * cosY - wz * sinY;
        const z1 = wx * sinY + wz * cosY;
        const y2 = wy * cosP - z1 * sinP;
        const z2 = wy * sinP + z1 * cosP;

        const zCam = camDist + z2;
        if (zCam < 45) {
          swarm.visible[i] = 0;
          continue;
        }

        const scale = fov / zCam;
        swarm.sx[i] = centerX + x1 * scale;
        swarm.sy[i] = centerY + y2 * scale;
        swarm.sScale[i] = scale;
        swarm.sDepth[i] = zCam;
        swarm.visible[i] = 1;
      }

      // 4. Shimmering Water Reflections (strided for 60 FPS)
      if (this.showWater) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, horizonY + 1, w, h - horizonY);
        ctx.clip();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.085;

        for (let i = 0; i < swarm.count; i += 4) {
          if (!swarm.visible[i]) continue;
          const py = swarm.sy[i];
          if (py >= horizonY) continue;

          const ry = horizonY + (horizonY - py) * 0.42;
          if (ry > h + 20) continue;

          const ripple = Math.sin(time * 2.8 + ry * 0.11 + i * 0.2) * 3.2;
          const rx = swarm.sx[i] + ripple;
          const rSize = Math.max(2.6, swarm.sScale[i] * 4.8 * this.glowIntensity);
          this.sprites.drawGlow(ctx, swarm.r[i], swarm.g[i], swarm.b[i], rx - rSize * 0.5, ry - rSize * 0.7, rSize, rSize * 1.85);
        }
        ctx.restore();
      }

      // 4.5 Sky Portrait Overlay (feathered HD portrait framed by animated drone halo)
      if (portraitOverlay && portraitOverlay.canvas && photoBlend > 0.02) {
        const pY = portraitOverlay.centerY * cosP;
        const pZ = portraitOverlay.centerY * sinP;
        const pZCam = camDist + pZ;
        if (pZCam >= 60) {
          const pScale = fov / pZCam;
          const pDrawW = portraitOverlay.worldW * pScale * Math.max(0.32, Math.abs(cosY));
          const pDrawH = portraitOverlay.worldH * pScale * Math.max(0.45, Math.abs(cosP));
          const pLeft = centerX - pDrawW * 0.5;
          const pTop = centerY + pY * pScale - pDrawH * 0.5;

          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = photoBlend * 0.22;
          const cGlow = palette[0] || [251, 113, 133];
          this.sprites.drawGlow(ctx, cGlow[0], cGlow[1], cGlow[2], pLeft - pDrawW * 0.14, pTop - pDrawH * 0.14, pDrawW * 1.28, pDrawH * 1.28);

          ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = Math.min(1, photoBlend * 0.97);
          ctx.drawImage(portraitOverlay.canvas, pLeft, pTop, pDrawW, pDrawH);

          if (this.showWater && pTop + pDrawH < horizonY) {
            ctx.beginPath();
            ctx.rect(0, horizonY + 1, w, h - horizonY);
            ctx.clip();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = photoBlend * 0.075;
            const reflY = horizonY + (horizonY - (pTop + pDrawH * 0.65)) * 0.42;
            this.sprites.drawGlow(ctx, cGlow[0], cGlow[1], cGlow[2], pLeft, reflY - 12, pDrawW, 38);
          }
          ctx.restore();
        }
      }

      // 5. Render Drones via Single-Atlas Draw Calls (60 FPS)
      ctx.save();

      if (photoBlend > 0.03 && !portraitOverlay) {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = photoBlend * 0.96;
        const photoBaseSize = photoDotSize * this.glowIntensity;
        for (let i = 0; i < swarm.count; i++) {
          if (!swarm.visible[i]) continue;
          const sx = swarm.sx[i];
          const sy = swarm.sy[i];
          if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

          const drawSize = Math.max(2.6, swarm.sScale[i] * photoBaseSize);
          this.sprites.drawPhoto(ctx, swarm.r[i], swarm.g[i], swarm.b[i], sx - drawSize * 0.5, sy - drawSize * 0.5, drawSize);
        }
      }

      if (photoBlend < 0.97 || portraitOverlay) {
        const glowWeight = portraitOverlay ? Math.max(0.58, 1 - photoBlend * 0.28) : 1 - photoBlend;
        ctx.globalCompositeOperation = "lighter";
        const baseSpriteSize = (6.8 + ((portraitOverlay ? 5.2 : photoDotSize * 0.98) - 6.8) * photoBlend) * this.glowIntensity;

        const isMorphRibbon = swarm.transitionTimer < 1.55 && photoBlend < 0.25;
        if (isFinaleTrails || isMorphRibbon) {
          ctx.lineWidth = isFinaleTrails ? 1.3 : 1.05;
          const step = isFinaleTrails ? 1 : 3;
          const trailAlpha = isFinaleTrails ? 0.34 : 0.14 * glowWeight;
          ctx.globalAlpha = 1;
          for (let i = 0; i < swarm.count; i += step) {
            if (!swarm.visible[i]) continue;
            const dx = swarm.sx[i] - swarm.prevSx[i];
            const dy = swarm.sy[i] - swarm.prevSy[i];
            const distSq = dx * dx + dy * dy;
            const minSq = isFinaleTrails ? 3.5 : 16;
            if (distSq > minSq && distSq < 3600) {
              ctx.strokeStyle = `rgba(${swarm.r[i] | 0}, ${swarm.g[i] | 0}, ${swarm.b[i] | 0}, ${trailAlpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(swarm.prevSx[i], swarm.prevSy[i]);
              ctx.lineTo(swarm.sx[i], swarm.sy[i]);
              ctx.stroke();
            }
          }
        }

        ctx.globalAlpha = glowWeight * 0.44;
        for (let i = 0; i < swarm.count; i++) {
          if (!swarm.visible[i]) continue;
          const sx = swarm.sx[i];
          const sy = swarm.sy[i];
          if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

          const twinkle = 0.88 + 0.12 * Math.sin(time * 3.4 + swarm.phase[i]);
          const drawSize = Math.max(2.8, swarm.sScale[i] * baseSpriteSize * swarm.size[i] * twinkle);
          this.sprites.drawGlow(ctx, swarm.r[i], swarm.g[i], swarm.b[i], sx - drawSize * 0.5, sy - drawSize * 0.5, drawSize, drawSize);
        }
      }

      ctx.restore();

      if (fireworks) {
        fireworks.render(ctx, this.sprites, w, h, horizonY, this.showWater, time);
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Show Director & Application Controller                                    */
  /* -------------------------------------------------------------------------- */

  class SkyGlowApp {
    constructor() {
      this.canvas = document.getElementById("skyCanvas");
      this.audio = new AudioEngine();
      this.generator = new FormationGenerator();
      this.renderer = new SkyRenderer(this.canvas);
      this.fireworks = new FireworkShow(this.audio);
      this.draftStorageKey = "skyglow_studio_draft_v2";

      this.state = this.getDefaultState();
      this.cachedPortraitOverlay = null;

      this.camera = {
        yaw: 0,
        pitch: 0.05,
        zoom: 1.0,
        targetYaw: 0,
        targetPitch: 0.05,
        targetZoom: 1.0,
        isDragging: false,
        manualOrbit: false,
        lastX: 0,
        lastY: 0,
      };

      this.embeddedImageDataUrl = null;
      this.isBundledDefaultImage = false;
      this.hasStudioDraft = false;
      this.urlShareToken = this.extractUrlShareToken();
      if (this.urlShareToken) {
        this.state.autoSequence = true;
        this.state.isLockedViewer = true;
        document.body.classList.add("viewer-mode");
        // Synchronous parse for #show= if present; #zshow= is hydrated async in initShow()
        this.tryParsePlainShareSync();
      } else {
        this.hasStudioDraft = this.loadStudioDraft();
      }

      this.cachedImageFormation = null;
      this.swarm = new DroneSwarm(this.state.droneCount, PALETTES[this.state.paletteKey]);

      this.bindUI();
      this.syncUIFromState();
      this.initShow();
      this.startLoop();
    }

    getDefaultState() {
      return {
        droneCount: 3600,
        paletteKey: "romantic",
        actIndex: 0,
        playing: true,
        autoSequence: true,
        holdDuration: 11,
        actElapsed: 0,
        totalTime: 0,
        heartTop: "hey, just because",
        heartBottom: "THOUGHT OF YOU :)",
        heartBrightness: 1.0,
        dedicationName: "ELENA",
        dedicationMessage: "FOREVER UNDER THIS SKY",
        fontStyle: "editorial",
        activePresetArt: "rose",
        customImageElement: null,
        imgOptions: {
          mode: "portrait",
          threshold: 10,
          edgeBoost: 0.55,
          depthRelief: 6,
          invert: false,
        },
        musicPreset: "piano",
        musicVolume: 0.75,
        audioUrl: "",
        cameraOrbit: true,
        finaleStage: 0,
        photoBlend: 0,
        isLockedViewer: false,
      };
    }

    get palette() {
      return PALETTES[this.state.paletteKey];
    }

    getCurrentActDuration() {
      return this.state.actIndex === 4
        ? Math.max(15, Math.round(this.state.holdDuration * 1.45))
        : this.state.holdDuration;
    }

    encodeBytesToBase64Url(bytes) {
      let bin = "";
      for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
      }
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    decodeBase64UrlToBytes(b64) {
      const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4);
      const bin = atob(padded);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes;
    }

    encodeBase64Url(str) {
      return this.encodeBytesToBase64Url(new TextEncoder().encode(str));
    }

    decodeBase64Url(b64) {
      return new TextDecoder().decode(this.decodeBase64UrlToBytes(b64));
    }

    extractUrlShareToken() {
      const hash = window.location.hash || "";
      const search = window.location.search || "";
      if (hash.startsWith("#zshow=")) return { type: "z", token: hash.slice(7) };
      if (hash.startsWith("#show=")) return { type: "p", token: hash.slice(6) };
      if (search.includes("zshow=")) {
        return { type: "z", token: new URLSearchParams(search).get("zshow") };
      }
      if (search.includes("show=")) {
        return { type: "p", token: new URLSearchParams(search).get("show") };
      }
      return null;
    }

    applyDecodedPayload(payload) {
      if (!payload || typeof payload !== "object") return;
      if (typeof payload.n === "string") this.state.dedicationName = payload.n;
      if (typeof payload.m === "string") this.state.dedicationMessage = payload.m;
      if (typeof payload.ht === "string") this.state.heartTop = payload.ht;
      if (typeof payload.hb === "string") this.state.heartBottom = payload.hb;
      if (typeof payload.hi === "number") {
        this.state.heartBrightness = Math.max(0.5, Math.min(1.5, payload.hi));
      }
      if (typeof payload.g === "number") {
        this.renderer.glowIntensity = Math.max(0.5, Math.min(1.6, payload.g));
      }
      if (typeof payload.f === "string") this.state.fontStyle = payload.f;
      if (payload.p && PALETTES[payload.p]) this.state.paletteKey = payload.p;
      if (typeof payload.d === "number") {
        this.state.droneCount = Math.max(1500, Math.min(10000, payload.d));
      }
      if (typeof payload.h === "number") {
        this.state.holdDuration = Math.max(5, Math.min(25, payload.h));
      }
      if (typeof payload.a === "string") this.state.activePresetArt = payload.a;
      if (typeof payload.di === "boolean") this.isBundledDefaultImage = payload.di;
      if (payload.o && typeof payload.o === "object") {
        Object.assign(this.state.imgOptions, payload.o);
      }
      if (typeof payload.w === "boolean") this.renderer.showWater = payload.w;
      if (typeof payload.s === "boolean") this.renderer.showSkyline = payload.s;
      if (typeof payload.c === "boolean") this.state.cameraOrbit = payload.c;
      if (typeof payload.mu === "string") this.state.musicPreset = payload.mu;
      if (typeof payload.mv === "number") {
        this.state.musicVolume = Math.max(0, Math.min(1, payload.mv));
      }
      if (typeof payload.au === "string") this.state.audioUrl = payload.au;
      if (typeof payload.img === "string" && payload.img.startsWith("data:image/")) {
        this.isBundledDefaultImage = false;
        this.embeddedImageDataUrl = payload.img;
      }

      this.audio.setVolume(this.state.musicVolume);
      if (this.state.audioUrl) {
        this.audio.setCustomUrl(this.state.audioUrl);
      } else {
        this.audio.setPreset(this.state.musicPreset);
      }
    }

    tryParsePlainShareSync() {
      if (!this.urlShareToken || this.urlShareToken.type !== "p") return;
      try {
        const payload = JSON.parse(this.decodeBase64Url(this.urlShareToken.token));
        this.applyDecodedPayload(payload);
      } catch (_) {}
    }

    async decodeSharedShowAsync() {
      if (!this.urlShareToken || this.urlShareToken.type !== "z") return;
      try {
        const compressed = this.decodeBase64UrlToBytes(this.urlShareToken.token);
        if (typeof DecompressionStream !== "undefined") {
          const ds = new DecompressionStream("deflate-raw");
          const writer = ds.writable.getWriter();
          writer.write(compressed);
          writer.close();
          const decompressed = await new Response(ds.readable).arrayBuffer();
          const jsonStr = new TextDecoder().decode(decompressed);
          this.applyDecodedPayload(JSON.parse(jsonStr));
        }
      } catch (_) {}
    }

    saveStudioDraft() {
      if (this.state.isLockedViewer) return;
      try {
        const draft = {
          n: this.state.dedicationName,
          m: this.state.dedicationMessage,
          ht: this.state.heartTop,
          hb: this.state.heartBottom,
          hi: this.state.heartBrightness,
          g: this.renderer.glowIntensity,
          f: this.state.fontStyle,
          p: this.state.paletteKey,
          d: this.state.droneCount,
          h: this.state.holdDuration,
          a: this.state.activePresetArt,
          o: this.state.imgOptions,
          w: this.renderer.showWater,
          s: this.renderer.showSkyline,
          c: this.state.cameraOrbit,
          mu: this.state.musicPreset,
          mv: this.state.musicVolume,
          au: this.state.audioUrl,
          di: this.isBundledDefaultImage,
          img: this.isBundledDefaultImage ? null : this.compressCustomImageForLink(1200, 0.88),
        };
        localStorage.setItem(this.draftStorageKey, JSON.stringify(draft));
      } catch (_) {}
    }

    loadStudioDraft() {
      try {
        const raw = localStorage.getItem(this.draftStorageKey);
        if (raw) {
          this.applyDecodedPayload(JSON.parse(raw));
          return true;
        }
        // Migrate saved photo & dedication from legacy v1 draft while upgrading to crisp Sky Portrait & 3,600 drones
        const legacyRaw = localStorage.getItem("skyglow_studio_draft_v1");
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw);
          if (legacy && typeof legacy === "object") {
            const migrated = { ...legacy };
            delete migrated.d;
            if (migrated.o && typeof migrated.o === "object") {
              migrated.o = { ...migrated.o, mode: "portrait" };
            }
            this.applyDecodedPayload(migrated);
            localStorage.setItem(this.draftStorageKey, JSON.stringify(migrated));
            return true;
          }
        }
      } catch (_) {}
      return false;
    }

    syncUIFromState() {
      document.getElementById("hudDroneCount").textContent = this.state.droneCount.toLocaleString();
      document.getElementById("droneCountVal").textContent = this.state.droneCount.toLocaleString();
      document.getElementById("droneCountSlider").value = String(this.state.droneCount);

      document.getElementById("holdDurationSlider").value = String(this.state.holdDuration);
      document.getElementById("holdDurationVal").textContent = `${this.state.holdDuration}s`;

      document.getElementById("heartLineTop").value = this.state.heartTop;
      document.getElementById("heartLineBottom").value = this.state.heartBottom;
      const hbPct = Math.round(this.state.heartBrightness * 100);
      document.getElementById("heartBrightnessSlider").value = String(hbPct);
      document.getElementById("heartBrightnessVal").textContent = `${hbPct}%`;

      document.getElementById("glowSlider").value = String(this.renderer.glowIntensity);
      document.getElementById("glowVal").textContent = `${this.renderer.glowIntensity.toFixed(1)}x`;
      if (this.swarm) {
        document.getElementById("agilitySlider").value = String(this.swarm.agility);
        document.getElementById("agilityVal").textContent = `${this.swarm.agility.toFixed(1)}x`;
      }

      document.getElementById("dedicationName").value = this.state.dedicationName;
      document.getElementById("dedicationMessage").value = this.state.dedicationMessage;
      document.getElementById("autoSequenceToggle").checked = this.state.autoSequence;
      document.getElementById("waterReflectionToggle").checked = this.renderer.showWater;
      document.getElementById("skylineToggle").checked = this.renderer.showSkyline;
      document.getElementById("cameraOrbitToggle").checked = this.state.cameraOrbit;

      document.querySelectorAll(".palette-swatch").forEach((b) => {
        b.classList.toggle("active", b.dataset.palette === this.state.paletteKey);
      });
      document.querySelectorAll("#artPresetGrid .art-chip").forEach((c) => {
        c.classList.toggle(
          "active",
          !this.state.customImageElement && !this.embeddedImageDataUrl && c.dataset.art === this.state.activePresetArt
        );
      });
      document.querySelectorAll("#musicPresetGrid .art-chip").forEach((c) => {
        c.classList.toggle("active", this.audio.mode !== "custom" && c.dataset.music === this.state.musicPreset);
      });
      document.querySelectorAll("#fontStyleControl .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.font === this.state.fontStyle);
      });
      document.querySelectorAll("#photoModeControl .seg-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.mode === this.state.imgOptions.mode);
      });

      const volPct = Math.round(this.state.musicVolume * 100);
      document.getElementById("musicVolumeSlider").value = String(volPct);
      document.getElementById("musicVolumeVal").textContent = `${volPct}%`;
      document.getElementById("audioUrlInput").value = this.state.audioUrl || "";
      if (typeof this.syncAudioUI === "function") {
        this.syncAudioUI();
      }

      document.getElementById("imgThresholdSlider").value = String(this.state.imgOptions.threshold);
      document.getElementById("imgThresholdVal").textContent = String(this.state.imgOptions.threshold);
      const edgePct = Math.round(this.state.imgOptions.edgeBoost * 100);
      document.getElementById("imgEdgeSlider").value = String(edgePct);
      document.getElementById("imgEdgeVal").textContent = `${edgePct}%`;
      document.getElementById("imgDepthSlider").value = String(this.state.imgOptions.depthRelief);
      document.getElementById("imgDepthVal").textContent = String(this.state.imgOptions.depthRelief);
      document.getElementById("imgInvertToggle").checked = Boolean(this.state.imgOptions.invert);

      this.updateViewerBadge();
    }

    updateViewerBadge() {
      const cleanName = (this.state.dedicationName || "YOU").trim().toUpperCase();
      document.getElementById("viewerDedicatedTo").textContent = `SKYGLOW · FOR ${cleanName}`;
    }

    compressCustomImageForLink(maxDim = 104, quality = 0.56) {
      const img = this.state.customImageElement;
      if (!img) return null;
      const sw = img.naturalWidth || img.width;
      const sh = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const w = Math.max(16, Math.round(sw * scale));
      const h = Math.max(16, Math.round(sh * scale));

      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const ctx = off.getContext("2d");
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const webp = off.toDataURL("image/webp", quality);
      if (webp.startsWith("data:image/webp")) return webp;
      return off.toDataURL("image/jpeg", quality);
    }

    async buildShareLink() {
      const basePayload = {
        n: (document.getElementById("dedicationName").value || this.state.dedicationName).trim(),
        m: (document.getElementById("dedicationMessage").value || this.state.dedicationMessage).trim(),
        ht: (document.getElementById("heartLineTop").value ?? this.state.heartTop).trim(),
        hb: (document.getElementById("heartLineBottom").value ?? this.state.heartBottom).trim(),
        hi: this.state.heartBrightness,
        g: this.renderer.glowIntensity,
        f: this.state.fontStyle,
        p: this.state.paletteKey,
        d: this.state.droneCount,
        h: this.state.holdDuration,
        a: this.state.activePresetArt,
        o: this.state.imgOptions,
        w: this.renderer.showWater,
        s: this.renderer.showSkyline,
        c: this.state.cameraOrbit,
        mu: this.state.musicPreset,
        mv: this.state.musicVolume,
        au: (document.getElementById("audioUrlInput").value || this.state.audioUrl || "").trim(),
        di: this.isBundledDefaultImage,
      };

      let compressedImg = this.isBundledDefaultImage ? null : this.compressCustomImageForLink(156, 0.62);
      if (compressedImg) {
        basePayload.img = compressedImg;
      }

      const encodePayload = async (obj) => {
        const jsonStr = JSON.stringify(obj);
        if (typeof CompressionStream !== "undefined") {
          try {
            const cs = new CompressionStream("deflate-raw");
            const writer = cs.writable.getWriter();
            writer.write(new TextEncoder().encode(jsonStr));
            writer.close();
            const buf = await new Response(cs.readable).arrayBuffer();
            return { prefix: "#zshow=", token: this.encodeBytesToBase64Url(new Uint8Array(buf)) };
          } catch (_) {}
        }
        return { prefix: "#show=", token: this.encodeBase64Url(jsonStr) };
      };

      let encoded = await encodePayload(basePayload);
      // Step down dimensions slightly if custom photo makes URL overly long for mobile chat apps
      if (compressedImg && encoded.token.length > 3200) {
        basePayload.img = this.compressCustomImageForLink(120, 0.52);
        encoded = await encodePayload(basePayload);
      }

      const base = `${window.location.origin === "null" ? "" : window.location.origin}${window.location.pathname}`;
      const url = `${base}${encoded.prefix}${encoded.token}`;
      this.saveStudioDraft();
      return {
        url,
        hasCustomPhoto: Boolean(compressedImg),
        usesDefaultPhoto: this.isBundledDefaultImage,
      };
    }

    async initShow() {
      await this.decodeSharedShowAsync();
      if (this.urlShareToken && this.urlShareToken.type === "z") {
        // Re-sync swarm & UI if #zshow= hydrated updated count/palette/settings
        if (this.state.droneCount !== this.swarm.count) {
          this.swarm = new DroneSwarm(this.state.droneCount, this.palette);
        }
        this.syncUIFromState();
      }

      if (this.embeddedImageDataUrl) {
        const loaded = await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            this.state.customImageElement = img;
            this.isBundledDefaultImage = false;
            resolve(true);
          };
          img.onerror = () => resolve(false);
          img.src = this.embeddedImageDataUrl;
        });
        if (loaded) {
          document.getElementById("imageStatusTag").textContent = "Custom Photo";
        } else {
          this.embeddedImageDataUrl = null;
          this.showToast("Saved photo couldn't be loaded");
        }
      }

      if (!this.state.customImageElement && (this.isBundledDefaultImage || !this.hasStudioDraft)) {
        await this.loadBundledDefaultImage();
      }

      this.syncUIFromState();
      await this.rebuildImageFormation(false);

      // Start on launchpad and launch into Act 1 Rotating 3D Sphere
      const launch = this.generator.generateLaunchpad(this.state.droneCount, this.palette);
      this.swarm.placeImmediate(launch);
      this.enterAct(0, true);
    }

    async loadBundledDefaultImage() {
      const img = new Image();
      const loaded = await new Promise((resolve) => {
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = new URL("assets/20261030_103945.jpg", window.location.href).href;
      });

      if (!loaded) {
        this.showToast("Default photo couldn't be loaded");
        return false;
      }

      this.state.customImageElement = img;
      this.isBundledDefaultImage = true;
      document.getElementById("imageStatusTag").textContent = "Default Photo";
      return true;
    }

    buildPortraitOverlay(source, worldW, worldH, centerY) {
      const cw = Math.max(80, Math.min(600, Math.round((worldW || 300) * 2.1)));
      const ch = Math.max(80, Math.min(440, Math.round((worldH || 220) * 2.1)));
      const off = document.createElement("canvas");
      off.width = cw;
      off.height = ch;
      const ctx = off.getContext("2d");

      ctx.save();
      if ("imageSmoothingQuality" in ctx) {
        ctx.imageSmoothingQuality = "high";
      }
      if ("filter" in ctx) {
        ctx.filter = "contrast(1.06) saturate(1.1) brightness(1.03)";
      }
      ctx.drawImage(source, 0, 0, cw, ch);
      if ("filter" in ctx) {
        ctx.filter = "none";
      }

      // Soft feathered oval vignette so photo blends seamlessly into starry sky without hard corners
      ctx.globalCompositeOperation = "destination-in";
      ctx.translate(cw * 0.5, ch * 0.5);
      ctx.scale(1, ch / Math.max(1, cw));
      const r = cw * 0.495;
      const grad = ctx.createRadialGradient(0, 0, r * 0.66, 0, 0, r);
      grad.addColorStop(0, "rgba(0, 0, 0, 1)");
      grad.addColorStop(0.86, "rgba(0, 0, 0, 0.88)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Delicate warm starlight hairline border along the portrait rim
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = "rgba(255, 236, 210, 0.34)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.90, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      return { canvas: off, worldW: worldW || 300, worldH: worldH || 220, centerY: centerY ?? -64 };
    }

    async rebuildImageFormation(applyImmediatelyIfActive = true) {
      const source =
        this.state.customImageElement ||
        this.generator.drawPresetArtCanvas(this.state.activePresetArt);

      // Update thumbnail preview canvas
      const previewCanvas = document.getElementById("imagePreviewCanvas");
      const pCtx = previewCanvas.getContext("2d");
      pCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
      const sw = source.naturalWidth || source.width;
      const sh = source.naturalHeight || source.height;
      const s = Math.min(previewCanvas.width / sw, previewCanvas.height / sh);
      const dw = sw * s;
      const dh = sh * s;
      pCtx.drawImage(source, (previewCanvas.width - dw) / 2, (previewCanvas.height - dh) / 2, dw, dh);

      this.cachedImageFormation = await this.generator.sampleImageSource(
        source,
        this.state.droneCount,
        {
          ...this.state.imgOptions,
          palette: this.palette,
          maxWidth: 360,
          maxHeight: 228,
          centerY: -64,
        }
      );

      if (this.state.imgOptions.mode === "portrait") {
        this.cachedPortraitOverlay = this.buildPortraitOverlay(
          source,
          this.cachedImageFormation.worldW,
          this.cachedImageFormation.worldH,
          this.cachedImageFormation.centerY
        );
      } else {
        this.cachedPortraitOverlay = null;
      }

      if (applyImmediatelyIfActive && this.state.actIndex === 1) {
        this.swarm.setTargetFormation(this.cachedImageFormation, false);
      }
    }

    async enterAct(actIndex, isLaunch = false) {
      this.state.actIndex = actIndex;
      this.state.actElapsed = 0;
      this.state.finaleStage = 0;
      if (actIndex !== 4) {
        this.fireworks.clear();
      }

      this.updateActUI();
      this.audio.playTransitionChime(actIndex);

      // Keep front-facing formations centered toward the viewer unless actively dragging
      if (!this.camera.isDragging && (actIndex === 1 || actIndex === 2 || actIndex === 3 || actIndex === 4)) {
        this.camera.targetYaw = 0;
        this.camera.targetPitch = actIndex === 4 ? 0.06 : 0.04;
      }

      let formation;
      if (actIndex === 0) {
        formation = this.generator.generateSphere(this.state.droneCount, this.palette);
      } else if (actIndex === 1) {
        if (!this.cachedImageFormation) {
          await this.rebuildImageFormation(false);
        }
        formation = this.cachedImageFormation;
      } else if (actIndex === 2) {
        formation = this.generator.generateHeart(this.state.droneCount, this.palette, {
          topText: this.state.heartTop,
          bottomText: this.state.heartBottom,
          brightness: this.state.heartBrightness,
        });
      } else if (actIndex === 3) {
        formation = this.generator.generateTextFormation(
          this.state.dedicationName,
          this.state.dedicationMessage,
          this.state.fontStyle,
          this.state.droneCount,
          this.palette
        );
      } else {
        formation = this.generator.generateFinaleCrown(this.state.droneCount, this.palette);
      }

      this.swarm.setTargetFormation(formation, isLaunch);
    }

    updateFinaleChoreography(elapsed) {
      // Staged real pyrotechnic sky fireworks + drone halo salutes surrounding the blooming bouquet
      const pal = this.palette;

      if (this.state.finaleStage === 0 && elapsed > 1.2) {
        this.state.finaleStage = 1;
        this.fireworks.launchSalute(pal, 2);
      } else if (this.state.finaleStage === 1 && elapsed > 3.2) {
        this.state.finaleStage = 2;
        this.fireworks.launchSalute(pal, 3);
      } else if (this.state.finaleStage === 2 && elapsed > 5.0) {
        this.state.finaleStage = 3;
        this.swarm.triggerFireworkCluster([
          { x: -138, y: -132, z: -12, radius: 52, color: pal[0] },
          { x: 0, y: -158, z: 0, radius: 60, color: pal[1 % pal.length] },
          { x: 138, y: -132, z: 12, radius: 52, color: pal[3 % pal.length] },
        ]);
        this.fireworks.launchSalute(pal, 3);
        this.audio.playTransitionChime(4);
      } else if (this.state.finaleStage === 3 && elapsed > 7.8) {
        this.state.finaleStage = 4;
        this.swarm.triggerFireworkCluster([
          { x: -195, y: -88, z: 18, radius: 48, color: pal[1 % pal.length] },
          { x: -72, y: -152, z: -16, radius: 54, color: pal[0] },
          { x: 72, y: -152, z: 16, radius: 54, color: pal[2 % pal.length] },
          { x: 195, y: -88, z: -18, radius: 48, color: pal[3 % pal.length] },
        ]);
        this.fireworks.launchSalute(pal, 3);
        this.audio.playTransitionChime(2);
      } else if (this.state.finaleStage === 4 && elapsed > 10.6) {
        this.state.finaleStage = 5;
        this.swarm.triggerFireworkCluster([
          { x: -110, y: -138, z: 0, radius: 46, color: pal[1 % pal.length] },
          { x: 110, y: -138, z: 0, radius: 46, color: pal[3 % pal.length] },
        ]);
        this.fireworks.launchSalute(pal, 4);
        this.audio.playTransitionChime(0);
      } else if (this.state.finaleStage === 5 && elapsed > 13.0) {
        this.state.finaleStage = 6;
        this.fireworks.launchSalute(pal, 3);
      }
    }

    rebuildFleetSize(newCount) {
      this.state.droneCount = newCount;
      document.getElementById("hudDroneCount").textContent = newCount.toLocaleString();
      this.swarm = new DroneSwarm(newCount, this.palette);
      const launch = this.generator.generateLaunchpad(newCount, this.palette);
      this.swarm.placeImmediate(launch);
      this.cachedImageFormation = null;
      this.rebuildImageFormation(false).then(() => {
        this.enterAct(this.state.actIndex, true);
      });
    }

    /* ---------------------------------------------------------------------- */
    /*  UI Bindings & Interactions                                            */
    /* ---------------------------------------------------------------------- */

    bindUI() {
      // Resize
      window.addEventListener("resize", () => this.renderer.resize());

      // Tabs
      document.querySelectorAll(".studio-tab").forEach((tab) => {
        tab.addEventListener("click", () => {
          document.querySelectorAll(".studio-tab").forEach((t) => {
            t.classList.remove("active");
            t.setAttribute("aria-selected", "false");
          });
          document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
          tab.classList.add("active");
          tab.setAttribute("aria-selected", "true");
          document.getElementById(`tab-${tab.dataset.tab}`).classList.add("active");
        });
      });

      // Toggle Studio Drawer
      const panel = document.getElementById("studioPanel");
      document.getElementById("togglePanelBtn").addEventListener("click", () => {
        panel.classList.toggle("collapsed");
      });

      // Act Cards & Bottom Timeline Steps
      document.querySelectorAll(".act-card, .timeline-step").forEach((el) => {
        el.addEventListener("click", () => {
          this.enterAct(Number(el.dataset.act), false);
        });
      });

      // Transport Controls
      const playPauseBtn = document.getElementById("playPauseBtn");
      const togglePlay = () => {
        this.state.playing = !this.state.playing;
        playPauseBtn.classList.toggle("is-paused", !this.state.playing);
        this.audio.syncPlaying(this.state.playing);
      };
      playPauseBtn.addEventListener("click", togglePlay);

      document.getElementById("prevActBtn").addEventListener("click", () => {
        const prev = (this.state.actIndex + ACTS.length - 1) % ACTS.length;
        this.enterAct(prev, false);
      });

      document.getElementById("nextActBtn").addEventListener("click", () => {
        const next = (this.state.actIndex + 1) % ACTS.length;
        this.enterAct(next, false);
      });

      document.getElementById("restartShowBtn").addEventListener("click", () => {
        const launch = this.generator.generateLaunchpad(this.state.droneCount, this.palette);
        this.swarm.placeImmediate(launch);
        this.state.playing = true;
        playPauseBtn.classList.remove("is-paused");
        this.enterAct(0, true);
        this.showToast("Show restarted from launchpad");
      });

      // Auto-sequence & Hold duration
      document.getElementById("autoSequenceToggle").addEventListener("change", (e) => {
        this.state.autoSequence = e.target.checked;
      });

      const holdSlider = document.getElementById("holdDurationSlider");
      const holdVal = document.getElementById("holdDurationVal");
      holdSlider.addEventListener("input", () => {
        this.state.holdDuration = Number(holdSlider.value);
        holdVal.textContent = `${holdSlider.value}s`;
      });

      // Palettes
      document.querySelectorAll(".palette-swatch").forEach((btn) => {
        btn.addEventListener("click", async () => {
          document.querySelectorAll(".palette-swatch").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.paletteKey = btn.dataset.palette;
          this.saveStudioDraft();
          if (this.state.imgOptions.mode === "portrait") {
            await this.rebuildImageFormation(false);
          }
          this.enterAct(this.state.actIndex, false);
        });
      });

      // Image Upload & Drag-and-Drop
      const fileInput = document.getElementById("imageFileInput");
      fileInput.addEventListener("change", (e) => {
        if (e.target.files && e.target.files[0]) {
          this.handleImageFile(e.target.files[0]);
        }
      });

      const dropOverlay = document.getElementById("dropOverlay");
      const uploadZone = document.getElementById("uploadZone");
      let dragDepth = 0;

      window.addEventListener("dragenter", (e) => {
        if (this.state.isLockedViewer) return;
        e.preventDefault();
        dragDepth++;
        dropOverlay.classList.add("visible");
      });
      window.addEventListener("dragleave", (e) => {
        if (this.state.isLockedViewer) return;
        e.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) dropOverlay.classList.remove("visible");
      });
      window.addEventListener("dragover", (e) => {
        if (this.state.isLockedViewer) return;
        e.preventDefault();
        uploadZone.classList.add("drag-over");
      });
      window.addEventListener("drop", (e) => {
        if (this.state.isLockedViewer) return;
        e.preventDefault();
        dragDepth = 0;
        dropOverlay.classList.remove("visible");
        uploadZone.classList.remove("drag-over");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          this.handleImageFile(e.dataTransfer.files[0]);
        }
      });

      // Curated Art Presets
      document.querySelectorAll("#artPresetGrid .art-chip").forEach((chip) => {
        chip.addEventListener("click", async () => {
          document.querySelectorAll("#artPresetGrid .art-chip").forEach((c) => c.classList.remove("active"));
          chip.classList.add("active");
          this.state.customImageElement = null;
          this.isBundledDefaultImage = false;
          this.state.activePresetArt = chip.dataset.art;
          document.getElementById("imageStatusTag").textContent = "Preset Active";
          this.saveStudioDraft();
          await this.rebuildImageFormation(false);
          this.enterAct(1, false);
        });
      });

      // Image Calibration Sliders
      const bindImgSlider = (id, valId, key, fmt, scale = 1) => {
        const el = document.getElementById(id);
        const label = document.getElementById(valId);
        el.addEventListener("input", () => {
          const v = Number(el.value);
          label.textContent = fmt(v);
          this.state.imgOptions[key] = v * scale;
          this.rebuildImageFormation(true);
        });
      };
      bindImgSlider("imgThresholdSlider", "imgThresholdVal", "threshold", (v) => `${v}`);
      bindImgSlider("imgEdgeSlider", "imgEdgeVal", "edgeBoost", (v) => `${v}%`, 0.01);
      bindImgSlider("imgDepthSlider", "imgDepthVal", "depthRelief", (v) => `${v}`);

      document.querySelectorAll("#photoModeControl .seg-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll("#photoModeControl .seg-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.imgOptions.mode = btn.dataset.mode;
          this.saveStudioDraft();
          this.rebuildImageFormation(true);
        });
      });

      document.getElementById("imgInvertToggle").addEventListener("change", (e) => {
        this.state.imgOptions.invert = e.target.checked;
        this.rebuildImageFormation(true);
      });

      // Eternal Heart Note & Brightness Controls (Act 3)
      const heartTopInput = document.getElementById("heartLineTop");
      const heartBottomInput = document.getElementById("heartLineBottom");
      const applyHeartNote = () => {
        this.state.heartTop = heartTopInput.value;
        this.state.heartBottom = heartBottomInput.value;
        this.saveStudioDraft();
        this.enterAct(2, false);
      };
      document.getElementById("applyHeartBtn").addEventListener("click", applyHeartNote);
      [heartTopInput, heartBottomInput].forEach((inp) => {
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") applyHeartNote();
        });
      });

      const heartBriSlider = document.getElementById("heartBrightnessSlider");
      const heartBriVal = document.getElementById("heartBrightnessVal");
      heartBriSlider.addEventListener("input", () => {
        const pct = Number(heartBriSlider.value);
        heartBriVal.textContent = `${pct}%`;
        this.state.heartBrightness = pct / 100;
        if (this.state.actIndex === 2) {
          const formation = this.generator.generateHeart(this.state.droneCount, this.palette, {
            topText: this.state.heartTop,
            bottomText: this.state.heartBottom,
            brightness: this.state.heartBrightness,
          });
          this.swarm.setTargetFormation(formation, false);
        }
      });
      heartBriSlider.addEventListener("change", () => this.saveStudioDraft());

      // Dedication Controls (Act 4)
      const nameInput = document.getElementById("dedicationName");
      const msgInput = document.getElementById("dedicationMessage");

      document.querySelectorAll("#fontStyleControl .seg-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll("#fontStyleControl .seg-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          this.state.fontStyle = btn.dataset.font;
          if (this.state.actIndex === 3) {
            this.enterAct(3, false);
          }
        });
      });

      const applyDedication = () => {
        this.state.dedicationName = nameInput.value;
        this.state.dedicationMessage = msgInput.value;
        this.updateViewerBadge();
        this.saveStudioDraft();
        this.enterAct(3, false);
      };
      document.getElementById("applyDedicationBtn").addEventListener("click", applyDedication);
      [nameInput, msgInput].forEach((inp) => {
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") applyDedication();
        });
      });

      document.querySelectorAll(".msg-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          nameInput.value = chip.dataset.name;
          msgInput.value = chip.dataset.msg;
          applyDedication();
        });
      });

      // Atmosphere & Swarm Controls
      const droneSlider = document.getElementById("droneCountSlider");
      const droneVal = document.getElementById("droneCountVal");
      droneSlider.addEventListener("input", () => {
        droneVal.textContent = Number(droneSlider.value).toLocaleString();
      });
      droneSlider.addEventListener("change", () => {
        this.rebuildFleetSize(Number(droneSlider.value));
      });

      const agilitySlider = document.getElementById("agilitySlider");
      const agilityVal = document.getElementById("agilityVal");
      agilitySlider.addEventListener("input", () => {
        const v = Number(agilitySlider.value);
        agilityVal.textContent = `${v.toFixed(1)}x`;
        this.swarm.agility = v;
      });

      const glowSlider = document.getElementById("glowSlider");
      const glowVal = document.getElementById("glowVal");
      glowSlider.addEventListener("input", () => {
        const v = Number(glowSlider.value);
        glowVal.textContent = `${v.toFixed(1)}x`;
        this.renderer.glowIntensity = v;
      });
      glowSlider.addEventListener("change", () => this.saveStudioDraft());

      document.getElementById("waterReflectionToggle").addEventListener("change", (e) => {
        this.renderer.showWater = e.target.checked;
      });
      document.getElementById("skylineToggle").addEventListener("change", (e) => {
        this.renderer.showSkyline = e.target.checked;
      });
      document.getElementById("cameraOrbitToggle").addEventListener("change", (e) => {
        this.state.cameraOrbit = e.target.checked;
      });
      document.getElementById("resetCameraBtn").addEventListener("click", () => this.resetCamera());

      // HUD Actions & Music Studio
      const audioBtn = document.getElementById("audioToggleBtn");
      const tabAudioPlayBtn = document.getElementById("tabAudioPlayBtn");
      const audioStatusTag = document.getElementById("audioStatusTag");
      const audioTrackName = document.getElementById("audioTrackName");

      this.syncAudioUI = () => {
        const on = this.audio.enabled;
        audioBtn.setAttribute("aria-pressed", String(on));
        const vAudioBtn = document.getElementById("viewerAudioBtn");
        vAudioBtn.setAttribute("aria-pressed", String(on));
        document.getElementById("viewerAudioLabel").textContent = on ? "Sound On" : "Enable Sound";
        tabAudioPlayBtn.textContent = on ? "Pause Music" : "Play Music";

        const presetNames = {
          piano: "Romantic Piano",
          strings: "Dreamy Strings",
          musicbox: "Starlight Box",
        };
        if (this.audio.mode === "custom" && this.audio.customLabel) {
          audioStatusTag.textContent = on ? "Playing Song" : "Custom Ready";
          audioTrackName.textContent = this.audio.customLabel;
        } else {
          const pName = presetNames[this.state.musicPreset] || "Romantic Piano";
          audioStatusTag.textContent = on ? "Playing" : "Built-in";
          audioTrackName.textContent = "Upload MP3, WAV, or M4A song";
          document.querySelectorAll("#musicPresetGrid .art-chip").forEach((c) => {
            c.classList.toggle("active", c.dataset.music === this.state.musicPreset);
          });
        }
      };

      const toggleAudio = () => {
        const on = this.audio.toggle();
        this.syncAudioUI();
        this.showToast(on ? "Sky music started" : "Music paused");
      };
      audioBtn.addEventListener("click", toggleAudio);
      tabAudioPlayBtn.addEventListener("click", toggleAudio);
      document.getElementById("viewerAudioBtn").addEventListener("click", toggleAudio);

      document.querySelectorAll("#musicPresetGrid .art-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          document.querySelectorAll("#musicPresetGrid .art-chip").forEach((c) => c.classList.remove("active"));
          chip.classList.add("active");
          this.state.musicPreset = chip.dataset.music;
          this.state.audioUrl = "";
          document.getElementById("audioUrlInput").value = "";
          this.audio.setPreset(this.state.musicPreset);
          if (!this.audio.enabled) this.audio.setEnabled(true);
          this.syncAudioUI();
          this.saveStudioDraft();
          this.showToast(`${chip.textContent.trim()} selected`);
        });
      });

      const musicVolSlider = document.getElementById("musicVolumeSlider");
      const musicVolVal = document.getElementById("musicVolumeVal");
      musicVolSlider.addEventListener("input", () => {
        const pct = Number(musicVolSlider.value);
        musicVolVal.textContent = `${pct}%`;
        this.state.musicVolume = pct / 100;
        this.audio.setVolume(this.state.musicVolume);
      });
      musicVolSlider.addEventListener("change", () => this.saveStudioDraft());

      const audioFileInput = document.getElementById("audioFileInput");
      audioFileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        document.querySelectorAll("#musicPresetGrid .art-chip").forEach((c) => c.classList.remove("active"));
        this.audio.setCustomFile(file);
        this.syncAudioUI();
        this.showToast(`Now playing "${file.name}"`);
      });

      const audioUrlInput = document.getElementById("audioUrlInput");
      audioUrlInput.addEventListener("change", () => {
        const url = audioUrlInput.value.trim();
        this.state.audioUrl = url;
        if (url) {
          document.querySelectorAll("#musicPresetGrid .art-chip").forEach((c) => c.classList.remove("active"));
          this.audio.setCustomUrl(url);
          if (!this.audio.enabled) this.audio.setEnabled(true);
          this.showToast("Linked song ready & included in Share Link");
        } else {
          this.audio.clearCustomUrlIfEmpty("");
        }
        this.syncAudioUI();
        this.saveStudioDraft();
      });

      // Explicit Save Show Button
      document.getElementById("saveShowBtn").addEventListener("click", () => {
        this.state.heartTop = heartTopInput.value;
        this.state.heartBottom = heartBottomInput.value;
        this.state.dedicationName = nameInput.value;
        this.state.dedicationMessage = msgInput.value;
        this.updateViewerBadge();
        this.saveStudioDraft();
        this.showToast("Show saved! Photo, heart note, message & music saved.");
      });

      // Reset All Settings to Factory Defaults
      document.getElementById("resetDefaultsBtn").addEventListener("click", async () => {
        try {
          localStorage.removeItem(this.draftStorageKey);
          localStorage.removeItem("skyglow_studio_draft_v1");
        } catch (_) {}

        const defaults = this.getDefaultState();
        const prevAct = this.state.actIndex;
        const countChanged = defaults.droneCount !== this.state.droneCount;
        this.state = { ...defaults, actIndex: prevAct, playing: true };
        this.embeddedImageDataUrl = null;
        this.isBundledDefaultImage = false;
        this.cachedPortraitOverlay = null;
        this.cachedImageFormation = null;

        this.renderer.showWater = true;
        this.renderer.showSkyline = true;
        this.renderer.glowIntensity = 1.0;

        this.audio.customLabel = "";
        this.audio.setVolume(defaults.musicVolume);
        this.audio.setPreset(defaults.musicPreset);

        if (countChanged) {
          this.swarm = new DroneSwarm(defaults.droneCount, this.palette);
          const launch = this.generator.generateLaunchpad(defaults.droneCount, this.palette);
          this.swarm.placeImmediate(launch);
        } else {
          this.swarm.agility = 1.0;
        }

        await this.loadBundledDefaultImage();
        this.resetCamera();
        this.syncUIFromState();
        await this.rebuildImageFormation(false);
        this.enterAct(prevAct, false);
        this.showToast("All settings reset to defaults");
      });

      const replayFromStart = () => {
        const launch = this.generator.generateLaunchpad(this.state.droneCount, this.palette);
        this.swarm.placeImmediate(launch);
        this.state.playing = true;
        playPauseBtn.classList.remove("is-paused");
        this.enterAct(0, true);
      };
      document.getElementById("viewerReplayBtn").addEventListener("click", () => {
        replayFromStart();
        this.showToast("Replaying show");
      });

      const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      };
      document.getElementById("fullscreenBtn").addEventListener("click", toggleFullscreen);
      document.getElementById("viewerFullscreenBtn").addEventListener("click", toggleFullscreen);

      // Share Show Link Modal & Creator Preview
      const shareModal = document.getElementById("shareModal");
      const shareUrlInput = document.getElementById("shareUrlInput");
      const shareSummary = document.getElementById("shareSummary");

      const openShareModal = async () => {
        this.state.dedicationName = nameInput.value;
        this.state.dedicationMessage = msgInput.value;
        this.updateViewerBadge();

        shareUrlInput.value = "Generating compact cross-device link...";
        document.getElementById("shareMetaNote").textContent = "";
        shareModal.classList.add("open");
        shareModal.setAttribute("aria-hidden", "false");

        const { url, hasCustomPhoto, usesDefaultPhoto } = await this.buildShareLink();
        shareUrlInput.value = url;

        let artLabel = this.state.activePresetArt.charAt(0).toUpperCase() + this.state.activePresetArt.slice(1);
        if (hasCustomPhoto) {
          artLabel = "Custom Photo (Embedded)";
        } else if (usesDefaultPhoto) {
          artLabel = "Default Portrait";
        }
        const palLabel = this.state.paletteKey.charAt(0).toUpperCase() + this.state.paletteKey.slice(1);

        shareSummary.innerHTML = "";
        const items = [
          ["Dedication", `${this.state.dedicationName || "ELENA"}`],
          ["Message", `${this.state.dedicationMessage || "FOREVER"}`],
          ["Portrait", artLabel],
          ["Palette & Fleet", `${palLabel} · ${this.state.droneCount.toLocaleString()}`],
        ];
        items.forEach(([k, v]) => {
          const div = document.createElement("div");
          div.className = "share-summary-item";
          const span = document.createElement("span");
          span.textContent = k;
          const strong = document.createElement("strong");
          strong.textContent = v;
          div.appendChild(span);
          div.appendChild(strong);
          shareSummary.appendChild(div);
        });

        document.getElementById("shareMetaNote").textContent =
          `Saved & ready (${url.length.toLocaleString()} chars) — works on any mobile or laptop with zero server.`;
      };

      const closeShareModal = () => {
        shareModal.classList.remove("open");
        shareModal.setAttribute("aria-hidden", "true");
      };

      document.getElementById("shareShowBtn").addEventListener("click", openShareModal);
      document.getElementById("tabShareBtn").addEventListener("click", openShareModal);
      document.getElementById("panelShareBtn").addEventListener("click", openShareModal);
      document.getElementById("closeShareModalBtn").addEventListener("click", closeShareModal);
      shareModal.addEventListener("click", (e) => {
        if (e.target === shareModal) closeShareModal();
      });

      document.getElementById("copyShareUrlBtn").addEventListener("click", async () => {
        const url = shareUrlInput.value;
        try {
          await navigator.clipboard.writeText(url);
        } catch (_) {
          shareUrlInput.select();
          document.execCommand("copy");
        }
        this.showToast("Shareable show link copied!");
      });

      document.getElementById("previewViewerBtn").addEventListener("click", () => {
        closeShareModal();
        this.state.autoSequence = true;
        document.getElementById("autoSequenceToggle").checked = true;
        document.body.classList.add("viewer-mode", "viewer-preview");
        replayFromStart();
        this.showToast("Previewing recipient view");
      });

      document.getElementById("exitViewerPreviewBtn").addEventListener("click", () => {
        document.body.classList.remove("viewer-mode", "viewer-preview");
      });

      document.getElementById("snapshotBtn").addEventListener("click", () => {
        const link = document.createElement("a");
        link.download = `skyglow-act-${this.state.actIndex + 1}.png`;
        link.href = this.canvas.toDataURL("image/png");
        link.click();
        this.showToast("Captured high-res sky frame");
      });

      const toggleCinema = () => {
        document.body.classList.toggle("cinema-mode");
      };
      document.getElementById("cinemaModeBtn").addEventListener("click", toggleCinema);
      document.getElementById("exitCinemaBtn").addEventListener("click", toggleCinema);

      // 3D Camera Orbit & Zoom on Canvas
      this.canvas.addEventListener("pointerdown", (e) => {
        this.camera.isDragging = true;
        this.camera.manualOrbit = true;
        this.camera.lastX = e.clientX;
        this.camera.lastY = e.clientY;
        this.canvas.setPointerCapture(e.pointerId);
      });
      window.addEventListener("pointermove", (e) => {
        if (!this.camera.isDragging) return;
        const dx = e.clientX - this.camera.lastX;
        const dy = e.clientY - this.camera.lastY;
        this.camera.lastX = e.clientX;
        this.camera.lastY = e.clientY;

        this.camera.targetYaw += dx * 0.0048;
        this.camera.targetPitch = Math.max(-0.42, Math.min(0.55, this.camera.targetPitch + dy * 0.0042));
      });
      window.addEventListener("pointerup", () => {
        this.camera.isDragging = false;
      });
      this.canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          this.camera.targetZoom = Math.max(0.55, Math.min(1.85, this.camera.targetZoom - e.deltaY * 0.0008));
        },
        { passive: false }
      );

      // Keyboard Shortcuts
      window.addEventListener("keydown", (e) => {
        if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
        if (this.state.isLockedViewer) {
          if (e.code === "Space") {
            e.preventDefault();
            togglePlay();
          }
          return;
        }
        if (e.code === "Space") {
          e.preventDefault();
          togglePlay();
        } else if (e.key === "h" || e.key === "H") {
          toggleCinema();
        } else if (e.key === "r" || e.key === "R") {
          this.resetCamera();
        } else if (e.key >= "1" && e.key <= "5") {
          this.enterAct(Number(e.key) - 1, false);
        } else if (e.key === "Escape") {
          closeShareModal();
        }
      });
    }

    handleImageFile(file) {
      if (!file.type.startsWith("image/")) {
        this.showToast("Please choose a valid image file");
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = async () => {
          this.state.customImageElement = img;
          this.isBundledDefaultImage = false;
          document.querySelectorAll("#artPresetGrid .art-chip").forEach((c) => c.classList.remove("active"));
          document.getElementById("imageStatusTag").textContent = "Custom Photo";
          this.saveStudioDraft();
          await this.rebuildImageFormation(false);
          this.enterAct(1, false);
          this.showToast("Image saved & transformed into drone formation");
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    }

    resetCamera() {
      this.camera.manualOrbit = false;
      this.camera.targetYaw = 0;
      this.camera.targetPitch = 0.05;
      this.camera.targetZoom = 1.0;
      this.showToast("Camera perspective reset");
    }

    updateActUI() {
      const act = ACTS[this.state.actIndex];
      document.getElementById("hudActLabel").textContent = act.code;
      document.getElementById("hudActName").textContent = act.name;

      document.querySelectorAll(".act-card").forEach((card, idx) => {
        card.classList.toggle("active", idx === this.state.actIndex);
      });

      document.querySelectorAll(".timeline-step").forEach((step, idx) => {
        step.classList.toggle("active", idx === this.state.actIndex);
        step.classList.toggle("completed", idx < this.state.actIndex);
        if (idx !== this.state.actIndex) {
          step.querySelector(".step-fill").style.width = idx < this.state.actIndex ? "100%" : "0%";
        }
      });
    }

    showToast(msg) {
      const toast = document.getElementById("toast");
      toast.textContent = msg;
      toast.classList.add("show");
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
    }

    /* ---------------------------------------------------------------------- */
    /*  Main Animation Loop                                                   */
    /* ---------------------------------------------------------------------- */

    startLoop() {
      let lastTime = performance.now();
      let fpsFrames = 0;
      let fpsTimer = 0;
      const fpsEl = document.getElementById("hudFps");

      const tick = (now) => {
        requestAnimationFrame(tick);

        const rawDt = (now - lastTime) / 1000;
        lastTime = now;
        const dt = Math.min(0.05, Math.max(0.001, rawDt));

        // FPS Telemetry
        fpsFrames++;
        fpsTimer += rawDt;
        if (fpsTimer >= 0.5) {
          fpsEl.textContent = Math.round(fpsFrames / fpsTimer);
          fpsFrames = 0;
          fpsTimer = 0;
        }

        // Camera smoothing + gentle bounded cinematic drift (paused on Act II so portraits stay front-facing)
        if (this.state.cameraOrbit && !this.camera.isDragging && !this.camera.manualOrbit && this.state.playing && this.state.actIndex !== 1) {
          this.camera.targetYaw = Math.sin(this.state.totalTime * 0.18) * 0.12;
        }
        const camLerp = 1 - Math.exp(-3.4 * dt);
        this.camera.yaw += (this.camera.targetYaw - this.camera.yaw) * camLerp;
        this.camera.pitch += (this.camera.targetPitch - this.camera.pitch) * camLerp;
        this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * camLerp;

        if (this.state.playing) {
          this.state.totalTime += dt;
          this.state.actElapsed += dt;

          if (this.state.actIndex === 4) {
            this.updateFinaleChoreography(this.state.actElapsed);
          }

          // Update timeline progress fill
          const actDuration = this.getCurrentActDuration();
          const activeStep = document.querySelector(`.timeline-step[data-act="${this.state.actIndex}"] .step-fill`);
          if (activeStep) {
            const pct = Math.min(100, (this.state.actElapsed / actDuration) * 100);
            activeStep.style.width = `${pct}%`;
          }

          // Auto-advance choreography
          if (this.state.autoSequence && this.state.actElapsed >= actDuration) {
            const next = (this.state.actIndex + 1) % ACTS.length;
            this.enterAct(next, false);
          }

          this.swarm.update(dt, this.state.totalTime, this.state.actIndex, this.state.actElapsed);
          this.fireworks.update(dt, this.renderer.width, this.renderer.height);
        }

        // Smoothly focus glowing flight stars into Sky Portrait / HD Photo LED matrix once drones arrive
        const wantsPhoto =
          this.state.actIndex === 1 &&
          (this.state.imgOptions.mode === "photo" || this.state.imgOptions.mode === "portrait");
        let targetPhotoBlend = 0;
        if (wantsPhoto) {
          const t = Math.max(0, Math.min(1, (this.state.actElapsed - 1.35) / 1.15));
          targetPhotoBlend = t * t * (3 - 2 * t);
        }
        const blendRate = wantsPhoto ? 4.8 : 7.0;
        this.state.photoBlend += (targetPhotoBlend - this.state.photoBlend) * (1 - Math.exp(-blendRate * dt));

        const isFinaleTrails = this.state.actIndex === 4 && this.state.actElapsed > 4.5;
        const dotSize = (this.cachedImageFormation && this.cachedImageFormation.photoDotSize) || 4.2;
        const portraitOverlay =
          this.state.actIndex === 1 && this.state.imgOptions.mode === "portrait"
            ? this.cachedPortraitOverlay
            : null;
        this.renderer.render(
          this.swarm,
          this.camera,
          this.state.totalTime,
          this.palette,
          isFinaleTrails,
          this.state.photoBlend,
          dotSize,
          this.fireworks,
          portraitOverlay
        );
      };

      requestAnimationFrame(tick);
    }
  }

  /* -------------------------------------------------------------------------- */
  /*  Bootstrap                                                                 */
  /* -------------------------------------------------------------------------- */

  window.addEventListener("DOMContentLoaded", () => {
    const start = () => new SkyGlowApp();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(start);
    } else {
      start();
    }
  });
})();
