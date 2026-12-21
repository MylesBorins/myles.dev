/*
Copyright 2026 Myles Borins

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/
import { PITCH_NAMES } from './engines.mjs';
import { NUM_OCTAVES, shepardEnvelope } from './shepard-dsp.mjs';

const W = 78;
const H = 20;
const BLOCKS = ' ▁▂▃▄▅▆▇█';

function escapeHtml(ch) {
  if (ch === '&') return '&amp;';
  if (ch === '<') return '&lt;';
  if (ch === '>') return '&gt;';
  return ch;
}

function makeGrid(w = W, h = H) {
  return {
    w,
    h,
    chars: Array.from({ length: h }, () => Array(w).fill(' ')),
    colors: Array.from({ length: h }, () => Array(w).fill('green'))
  };
}

function setCell(grid, x, y, ch, color = 'green') {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (ry >= 0 && ry < grid.h && rx >= 0 && rx < grid.w) {
    grid.chars[ry][rx] = ch;
    grid.colors[ry][rx] = color;
  }
}

function putText(grid, x, y, text, color = 'green') {
  if (y < 0 || y >= grid.h) return;
  const maxLen = grid.w - x;
  if (maxLen <= 0) return;
  const clipped = text.length > maxLen ? text.slice(0, maxLen) : text;
  for (let i = 0; i < clipped.length; i++) {
    const cx = x + i;
    if (cx >= 0 && cx < grid.w) {
      grid.chars[y][cx] = clipped[i];
      grid.colors[y][cx] = color;
    }
  }
}

function drawBar(fraction, width = 16) {
  const clamped = Math.max(0, Math.min(1, fraction));
  const filled = Math.round(clamped * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

function gridToHtml(grid) {
  const lines = [];
  for (let y = 0; y < grid.h; y++) {
    let rowHtml = '';
    let curColor = null;
    let buf = '';
    for (let x = 0; x < grid.w; x++) {
      const c = grid.colors[y][x];
      const ch = escapeHtml(grid.chars[y][x]);
      if (c !== curColor) {
        if (buf) rowHtml += `<span class="c-${curColor}">${buf}</span>`;
        curColor = c;
        buf = ch;
      } else {
        buf += ch;
      }
    }
    if (buf) rowHtml += `<span class="c-${curColor}">${buf}</span>`;
    lines.push(rowHtml);
  }
  return lines.join('\n');
}

/* Subpixel 1x2 half-block canvas (strictly Menlo/Consolas native ▀ ▄ █) */
function createHalfBlock(charW, charH) {
  return {
    cw: charW,
    ch: charH,
    ph: charH * 2,
    top: new Uint8Array(charW * charH),
    bot: new Uint8Array(charW * charH),
    colors: Array(charW * charH).fill('green')
  };
}

function hbPlot(hb, x, py, color = 'green') {
  const ix = Math.round(x);
  const iy = Math.round(py);
  if (ix < 0 || ix >= hb.cw || iy < 0 || iy >= hb.ph) return;
  const cy = iy >> 1;
  const idx = cy * hb.cw + ix;
  if (iy & 1) hb.bot[idx] = 1;
  else hb.top[idx] = 1;
  hb.colors[idx] = color;
}

function hbLine(hb, x0, y0, x1, y1, color = 'green') {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    hbPlot(hb, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, color);
  }
}

function blitHalfBlock(grid, hb, offX, offY) {
  for (let cy = 0; cy < hb.ch; cy++) {
    for (let cx = 0; cx < hb.cw; cx++) {
      const idx = cy * hb.cw + cx;
      const t = hb.top[idx];
      const b = hb.bot[idx];
      if (t && b) setCell(grid, offX + cx, offY + cy, '█', hb.colors[idx]);
      else if (t) setCell(grid, offX + cx, offY + cy, '▀', hb.colors[idx]);
      else if (b) setCell(grid, offX + cx, offY + cy, '▄', hb.colors[idx]);
    }
  }
}

function drawFrameHeader(grid, left, right = '') {
  putText(grid, 0, 0, left, 'amber');
  if (right) {
    putText(grid, Math.max(left.length + 1, W - right.length), 0, right, 'cyan');
  }
  for (let x = 0; x < W; x++) {
    setCell(grid, x, 1, '─', 'dim');
  }
}

function findTriggerIndex(timeData) {
  const limit = Math.floor(timeData.length * 0.45);
  let armed = false;
  for (let i = 1; i < limit; i++) {
    if (timeData[i] < 118) armed = true;
    else if (armed && timeData[i - 1] < 128 && timeData[i] >= 128) return i;
  }
  for (let i = 1; i < limit; i++) {
    if (timeData[i - 1] < 128 && timeData[i] >= 128) return i;
  }
  return 0;
}

/* --------------------------------------------------------------------------
 * 1. Zeno's Pitch Paradox — Dual-Pane Scope + Live FFT Spectrum + 4/8/16/32 Zeno Scale
 * -------------------------------------------------------------------------- */
function renderZeno(state, timeData, freqData, sampleRate = 48000) {
  const grid = makeGrid(W, H);
  const clipTag = state.hardClip ? 'HARD CLIP [6.0x]' : 'CLEAN MIX [0.85x]';
  drawFrameHeader(grid, 'ZENO\'S PITCH PARADOX // SCOPE + SPECTRUM', clipTag);

  const divX = 43;
  putText(grid, 0, 2, 'OSCILLOSCOPE (+/-1.0 RAILS)', 'dim');
  setCell(grid, divX, 2, '│', 'dim');
  putText(grid, divX + 2, 2, 'LIVE HARMONIC SPECTRUM (FFT)', 'dim');

  for (let y = 3; y <= 12; y++) setCell(grid, divX, y, '│', 'dim');

  // --- LEFT PANE: Half-Block Oscilloscope (cols 5..41, rows 3..12) ---
  const scopeX = 5;
  const scopeY = 3;
  const scopeW = divX - scopeX - 1; // 37 cols
  const scopeH = 10;                // 20 subpixels tall
  const midRow = scopeY + Math.floor(scopeH / 2);

  putText(grid, 0, scopeY, '+1.0', state.hardClip ? 'red' : 'dim');
  putText(grid, 0, midRow, ' 0.0', 'dim');
  putText(grid, 0, scopeY + scopeH - 1, '-1.0', state.hardClip ? 'red' : 'dim');

  for (let x = scopeX; x < scopeX + scopeW; x++) {
    setCell(grid, x, scopeY, state.hardClip ? '═' : '-', state.hardClip ? 'red' : 'dim');
    setCell(grid, x, midRow, '.', 'dim');
    setCell(grid, x, scopeY + scopeH - 1, state.hardClip ? '═' : '-', state.hardClip ? 'red' : 'dim');
  }

  if (timeData) {
    const hb = createHalfBlock(scopeW, scopeH);
    const start = findTriggerIndex(timeData);
    // Lock window to ~2.5 cycles of the fundamental so the wave stays rock-steady instead of flickering
    const cycleSamples = sampleRate / Math.max(35, state.baseFreq || 40);
    const span = Math.min(timeData.length - start - 1, Math.max(180, Math.round(cycleSamples * 2.5)));
    const midPy = (hb.ph - 1) / 2;

    let prevPy = null;
    for (let x = 0; x < scopeW; x++) {
      const idx = start + Math.floor((x / scopeW) * span);
      const sample = (timeData[idx] - 128) / 128;
      const scaled = Math.max(-1, Math.min(1, sample * 1.85));
      const py = midPy - scaled * (midPy - 0.5);
      const col = state.hardClip && Math.abs(scaled) > 0.82
        ? 'red'
        : (Math.abs(scaled) > 0.42 ? 'cyan' : 'green');

      if (prevPy !== null) {
        hbLine(hb, x - 1, prevPy, x, py, col);
      } else {
        hbPlot(hb, x, py, col);
      }
      prevPy = py;
    }
    blitHalfBlock(grid, hb, scopeX, scopeY);
  }

  // --- RIGHT PANE: Real-Time Log-Frequency FFT Spectrum (cols 45..76, rows 3..11) ---
  const specX = divX + 2;
  const specY = 3;
  const specW = W - specX - 1; // 32 bars
  const specH = 9;             // 72 vertical sub-steps!
  const specBottom = specY + specH - 1;

  if (freqData && freqData.length) {
    const nyquist = sampleRate / 2;
    const minLog = Math.log2(35);
    const maxLog = Math.log2(Math.min(8000, nyquist));

    for (let b = 0; b < specW; b++) {
      const f0 = 2 ** (minLog + (b / specW) * (maxLog - minLog));
      const f1 = 2 ** (minLog + ((b + 1) / specW) * (maxLog - minLog));
      const i0 = Math.max(0, Math.floor((f0 / nyquist) * freqData.length));
      const i1 = Math.min(freqData.length - 1, Math.max(i0, Math.ceil((f1 / nyquist) * freqData.length)));
      let peak = 0;
      for (let k = i0; k <= i1; k++) {
        if (freqData[k] > peak) peak = freqData[k];
      }
      const norm = peak / 255;
      const totalEighths = Math.round(norm * specH * 8);
      const fullRows = Math.floor(totalEighths / 8);
      const rem = totalEighths % 8;

      for (let r = 0; r < fullRows; r++) {
        const y = specBottom - r;
        const col = r >= 7 ? 'red' : (r >= 5 ? 'amber' : (r >= 2 ? 'cyan' : 'green'));
        setCell(grid, specX + b, y, '█', col);
      }
      const capY = specBottom - fullRows;
      if (rem > 0 && capY >= specY) {
        const col = fullRows >= 7 ? 'red' : (fullRows >= 5 ? 'amber' : 'cyan');
        setCell(grid, specX + b, capY, BLOCKS[rem], col);
      }
    }
  }
  putText(grid, specX, 12, '35Hz    200Hz     1.2kHz    8kHz', 'dim');

  for (let x = 0; x < W; x++) setCell(grid, x, 13, x === divX ? '┴' : '─', 'dim');

  // --- BOTTOM: Exact 4 + 8 + 16 + 32 = 60-char Zeno Octave Doubling Ruler ---
  const barX = 15;
  const barW = 60;
  putText(grid, 0, 14, 'ZENO OCTAVES:', 'dim');
  putText(grid, barX, 14, '40  80Hz    160Hz           320Hz                          640', 'dim');

  const fillCols = Math.max(0, Math.min(barW, Math.round((state.pixels / 60000) * barW)));
  const ticks = new Set([4, 12, 28]); // 4k, 12k, 28k px -> widths 4, 8, 16, 32 (2x each!)
  putText(grid, 0, 15, 'SCROLL DEPTH: [', 'dim');
  for (let i = 0; i < barW; i++) {
    const isTick = ticks.has(i);
    if (isTick) {
      setCell(grid, barX + i, 15, '│', i < fillCols ? 'white' : 'dim');
    } else if (i < fillCols) {
      setCell(grid, barX + i, 15, '█', i >= 28 ? 'red' : (i >= 12 ? 'amber' : 'cyan'));
    } else {
      setCell(grid, barX + i, 15, '░', 'dim');
    }
  }
  setCell(grid, barX + barW, 15, ']', 'dim');
  setCell(grid, barX + Math.min(barW - 1, fillCols), 16, '^', 'white');
  putText(grid, 0, 16, 'WIDTHS 2x ->', 'dim');

  const nextOctFreq = 40 * (2 ** (Math.floor(state.octaves) + 1));
  const nextOctPx = Math.max(0, Math.round((nextOctFreq - 40) * 100 - state.pixels));

  putText(grid, 0, 17, `BASE: ${state.baseFreq.toFixed(2).padStart(6)} Hz (+${state.octaves.toFixed(2)} oct) | SCROLL: ${Math.round(state.pixels).toLocaleString().padStart(6)} px | NEXT OCT: ${nextOctPx.toLocaleString()} px`, 'white');
  putText(grid, 0, 18, `10 SQUARES @ +0.1111 Hz SPREAD | NYQUIST ETA: ${state.nyquistPixelsLeft.toLocaleString()} px`, 'green');
  putText(grid, 0, 19, 'SCROLL OVER STAGE TO CLIMB -- TOGGLE HARD CLIP TO COMPARE HARMONICS', 'dim');

  return gridToHtml(grid);
}

/* --------------------------------------------------------------------------
 * 2. Shepard-Risset — Gaussian Envelope Curve + 9 Gliding Octave Partials
 * -------------------------------------------------------------------------- */
function renderShepard(state) {
  const grid = makeGrid(W, H);
  const dirText = state.direction > 0 ? 'ASCENDING >>>' : '<<< DESCENDING';
  const modeText = state.mode === 'scale' ? '12-STEP SCALE' : 'CONTINUOUS GLISSANDO';
  drawFrameHeader(grid, `SHEPARD-RISSET // ${modeText}`, `${dirText} (${state.rate.toFixed(2)} oct/s)`);

  const plotX = 5;
  const plotY = 2;
  const plotW = W - plotX - 1; // 72 cols
  const plotH = 10;            // 10 rows for plot area (rows 2..11)
  const bottomRow = plotY + plotH; // row 12 = clean baseline

  putText(grid, 0, plotY, ' 0dB', 'dim');
  putText(grid, 0, plotY + 5, '-20 ', 'dim');
  putText(grid, 0, bottomRow, '-60 ', 'dim');

  for (let x = plotX; x < plotX + plotW; x++) {
    setCell(grid, x, bottomRow, '─', 'dim');
  }

  // Smooth, connected half-block Gaussian bell curve strictly above bottomRow
  const hb = createHalfBlock(plotW, plotH);
  let prevPy = null;
  for (let x = 0; x < plotW; x++) {
    const u = (x / (plotW - 1)) * NUM_OCTAVES;
    const env = shepardEnvelope(u);
    const py = (hb.ph - 1) - env * (hb.ph - 1);
    if (prevPy !== null) hbLine(hb, x - 1, prevPy, x, py, 'dim');
    else hbPlot(hb, x, py, 'dim');
    prevPy = py;
  }
  blitHalfBlock(grid, hb, plotX, plotY);

  // 9 bold 2-column octave partial towers gliding smoothly flush under the bell curve
  for (const p of state.partials) {
    const cx = plotX + Math.round((p.octave / NUM_OCTAVES) * (plotW - 2));
    const totalEighths = Math.round(p.amp * plotH * 8);
    if (totalEighths <= 0) continue;
    const fullRows = Math.floor(totalEighths / 8);
    const rem = totalEighths % 8;

    for (let dx = 0; dx < 2; dx++) {
      const x = cx + dx;
      if (x < plotX || x >= plotX + plotW) continue;
      for (let r = 0; r < fullRows; r++) {
        const y = bottomRow - 1 - r;
        if (y < plotY) continue;
        const col = r >= 7 ? 'amber' : (r >= 4 ? 'cyan' : 'green');
        setCell(grid, x, y, '█', col);
      }
      const capY = bottomRow - 1 - fullRows;
      if (rem > 0 && capY >= plotY) {
        const capCol = fullRows >= 7 ? 'amber' : (fullRows >= 4 ? 'cyan' : 'green');
        setCell(grid, x, capY, BLOCKS[rem], capCol);
      }
    }
  }

  putText(grid, plotX, bottomRow + 1, '14Hz', 'dim');
  putText(grid, plotX + Math.round(plotW * 0.22) - 2, bottomRow + 1, '55Hz', 'dim');
  putText(grid, plotX + Math.round(plotW * 0.5) - 3, bottomRow + 1, '311Hz', 'amber');
  putText(grid, plotX + Math.round(plotW * 0.78) - 3, bottomRow + 1, '1.8kHz', 'dim');
  putText(grid, plotX + plotW - 4, bottomRow + 1, '7kHz', 'dim');

  for (let x = 0; x < W; x++) setCell(grid, x, 15, '─', 'dim');

  const loudest = state.partials.reduce((best, cur) => (cur.amp > best.amp ? cur : best), state.partials[0]);
  let sumSq = 0;
  let logNum = 0;
  for (const p of state.partials) {
    const e = p.amp * p.amp;
    sumSq += e;
    logNum += e * Math.log2(p.freq);
  }
  const liveCentroid = sumSq > 0 ? 2 ** (logNum / sumSq) : 311.1;
  const liveRms = Math.sqrt(sumSq);

  putText(grid, 0, 16, `AUDIOWORKLET (${Math.round((state.sampleRate || 48000) / 1000)}kHz) | 9 OCTAVE SINES | PEAK PARTIAL: ${loudest.freq.toFixed(1)} Hz`, 'white');
  putText(grid, 0, 17, `LIVE LOG-CENTROID: ${liveCentroid.toFixed(1)} Hz | LIVE ENVELOPE RMS: ${liveRms.toFixed(3)}`, 'cyan');
  putText(grid, 0, 18, 'BELL: GAUSSIAN CENTER 311 Hz, sigma=1.25 oct (ZERO AT WRAP SEAM)', 'dim');

  return gridToHtml(grid);
}

/* --------------------------------------------------------------------------
 * 3. Rhythm -> Pitch Continuum (Polyrhythm fuses into a Musical Chord!)
 * -------------------------------------------------------------------------- */
function renderRhythmPitch(state, timeData) {
  const grid = makeGrid(W, H);
  const ratioStr = `${state.ratioNum}:${state.ratioDen}`;
  const chordNames = {
    '3:2': 'PERFECT 5TH',
    '5:4': 'MAJOR 3RD',
    '4:3': 'PERFECT 4TH',
    '6:5': 'MINOR 3RD',
    '1:1': 'SINGLE NOTE'
  };
  const chordName = chordNames[ratioStr] || ratioStr;
  const regime = state.fused ? `HARMONY (${chordName}!)` : `RHYTHM (${ratioStr} POLYRHYTHM)`;
  drawFrameHeader(grid, `RHYTHM -> PITCH // ${ratioStr} CONTINUUM`, regime);

  const plotX = 5;
  const plotW = W - plotX - 1;

  if (state.fused && timeData) {
    // Above ~22 Hz: live half-block oscilloscope of the fused musical chord!
    const scopeY = 2;
    const scopeH = 9;
    const midRow = scopeY + Math.floor(scopeH / 2);
    putText(grid, 0, scopeY, '+1.0', 'dim');
    putText(grid, 0, midRow, ' 0.0', 'dim');
    putText(grid, 0, scopeY + scopeH - 1, '-1.0', 'dim');
    for (let x = plotX; x < plotX + plotW; x++) setCell(grid, x, midRow, '.', 'dim');

    const hb = createHalfBlock(plotW, scopeH);
    const start = findTriggerIndex(timeData);
    const span = Math.min(480, timeData.length - start);
    const midPy = (hb.ph - 1) / 2;
    let prevPy = null;
    for (let x = 0; x < plotW; x++) {
      const idx = start + Math.floor((x / plotW) * span);
      const s = (timeData[idx] - 128) / 128;
      const py = midPy - Math.max(-1, Math.min(1, s * 1.9)) * (midPy - 0.5);
      const col = Math.abs(s) > 0.35 ? 'cyan' : 'green';
      if (prevPy !== null) hbLine(hb, x - 1, prevPy, x, py, col);
      else hbPlot(hb, x, py, col);
      prevPy = py;
    }
    blitHalfBlock(grid, hb, plotX, scopeY);
  } else {
    // Below ~22 Hz: draw both pulse trains packing closer together as speed climbs!
    const windowSec = 1.0;
    const drawLane = (yTop, rate, phase, label, color) => {
      putText(grid, 0, yTop + 1, label, color);
      for (let x = plotX; x < plotX + plotW; x++) setCell(grid, x, yTop + 2, '─', 'dim');

      const totalPulses = Math.max(1, Math.min(42, Math.ceil(rate * windowSec) + 1));
      const periodPx = plotW / (rate * windowSec);
      const offsetPx = ((1 - phase) % 1) * periodPx;
      for (let p = 0; p < totalPulses; p++) {
        const px = Math.round(plotX + offsetPx + p * periodPx);
        if (px >= plotX && px < plotX + plotW) {
          setCell(grid, px, yTop, '█', color);
          setCell(grid, px, yTop + 1, '█', color);
          setCell(grid, px, yTop + 2, '┴', color);
        }
      }
    };

    drawLane(3, state.rateHz, state.phaseA, 'A', 'cyan');
    if (!(state.ratioNum === 1 && state.ratioDen === 1)) {
      drawLane(7, state.rateBHz, state.phaseB, 'B', 'amber');
    } else {
      putText(grid, plotX, 8, '(SINGLE PULSE TRAIN -- PICK 3:2 OR 5:4 TO HEAR A CHORD!)', 'dim');
    }
  }

  // Log-frequency continuum bar (1.5 Hz -> 240 Hz, fusion threshold marked at 20 Hz)
  for (let x = 0; x < W; x++) setCell(grid, x, 12, '─', 'dim');

  const logMin = Math.log2(1.5);
  const logMax = Math.log2(240);
  const normPos = Math.max(0, Math.min(1, (Math.log2(Math.max(1.5, state.rateHz)) - logMin) / (logMax - logMin)));
  const threshPos = (Math.log2(20) - logMin) / (logMax - logMin);

  const barX = 8;
  const barW = 60;
  const curX = barX + Math.round(normPos * (barW - 1));
  const threshX = barX + Math.round(threshPos * (barW - 1));

  putText(grid, 0, 14, '1.5 Hz', 'dim');
  for (let x = barX; x < barX + barW; x++) {
    setCell(grid, x, 14, x <= curX ? '█' : '░', x >= threshX ? 'amber' : 'cyan');
  }
  setCell(grid, threshX, 13, 'v', 'red');
  setCell(grid, threshX, 14, '│', 'red');
  putText(grid, Math.max(0, threshX - 8), 13, '20Hz FUSION', 'red');
  putText(grid, barX + barW + 2, 14, '240 Hz', 'dim');
  setCell(grid, curX, 15, '^', 'white');

  const bpmA = Math.round(state.rateHz * 60);
  const statusLine = state.fused
    ? `A: ${state.rateHz.toFixed(1).padStart(5)} Hz  |  B: ${state.rateBHz.toFixed(1).padStart(5)} Hz  |  ${chordName}`
    : `A: ${state.rateHz.toFixed(1).padStart(4)} Hz (${bpmA} BPM)  |  B: ${state.rateBHz.toFixed(1)} Hz  |  ${ratioStr} RHYTHM`;
  putText(grid, 0, 17, statusLine, 'white');
  putText(grid, 0, 18, 'PURE 1.5ms IMPULSES -- ZERO SYNTH CHEAT: RHYTHM LITERALLY IS PITCH!', 'green');

  return gridToHtml(grid);
}

/* --------------------------------------------------------------------------
 * 4. Risset Rhythm — Half-Block Concentric Radar + 5 Sample-Locked Lanes
 * -------------------------------------------------------------------------- */
function renderRissetRhythm(state) {
  const grid = makeGrid(W, H);
  const patNames = {
    pulse: 'RUNAWAY PULSE',
    heartbeat: 'HEARTBEAT (ba-DUM)',
    groove: 'DRUM GROOVE'
  };
  const patName = patNames[state.pattern] || 'RUNAWAY PULSE';
  const dir = state.solo
    ? 'SOLO 1 LAYER (PEEK)'
    : (state.direction > 0 ? `ACCELERANDO >>> (${state.speed.toFixed(1)} oct/m)` : `<<< RITARDANDO (${state.speed.toFixed(1)} oct/m)`);
  drawFrameHeader(grid, `RISSET RHYTHM // ${patName}`, dir);

  const radarX = 1;
  const radarY = 3;
  const radarW = 34;
  const radarH = 14;
  const gcx = radarX + radarW / 2;
  const gcy = radarY + radarH / 2;
  const pPhase = state.tempoPhase ?? 0;
  const nLayers = state.layers.length || 5;
  // Clean sparse dotted orbits (zero merged white-blob clutter!) expanding smoothly with tempoPhase
  const ringRadius = (i) => 1.2 + ((i + pPhase) / nLayers) * 5.6;

  // 12 o'clock beat trigger line
  for (let y = radarY; y < gcy; y++) {
    setCell(grid, gcx, y, '│', 'dim');
  }

  for (let i = 0; i < state.layers.length; i++) {
    const l = state.layers[i];
    const ry = ringRadius(i);
    const rx = ry * 2.15;
    const steps = Math.max(12, Math.round(ry * 7));
    const ringCol = !l.active ? 'dim' : (l.weight > 0.55 ? 'green' : 'dim');
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      setCell(grid, gcx + Math.cos(a) * rx, gcy + Math.sin(a) * ry, '·', ringCol);
    }
  }

  // Bright orbiting beat markers synced to exact audio phase
  for (let i = 0; i < state.layers.length; i++) {
    const l = state.layers[i];
    const ry = ringRadius(i);
    const rx = ry * 2.15;
    const a = l.beatPhase * Math.PI * 2 - Math.PI / 2;
    const ch = !l.active ? '.' : (l.flash > 0.35 ? '█' : (l.weight > 0.35 ? 'O' : 'o'));
    const col = !l.active
      ? 'dim'
      : (l.flash > 0.35 ? (l.lastBeatType === 0 ? 'amber' : 'white') : (l.weight > 0.35 ? 'cyan' : 'dim'));
    setCell(grid, gcx + Math.cos(a) * rx, gcy + Math.sin(a) * ry, ch, col);
  }
  setCell(grid, gcx, gcy, '+', 'amber');

  putText(grid, 38, 3, 'LAYER   BPM   BELL WEIGHT    HIT', 'amber');
  putText(grid, 38, 4, '───────────────────────────────────────', 'dim');

  const hitLabels = state.pattern === 'heartbeat'
    ? ['DUM ', 'ba- ']
    : (state.pattern === 'groove' ? ['BOOM', 'chk ', 'TAK ', 'chk '] : ['TOK ', 'TOK ']);

  for (let i = 0; i < state.layers.length; i++) {
    const l = state.layers[i];
    const y = 6 + i * 2;
    const bpm = Math.round(l.bpm).toString().padStart(4);
    const bar = drawBar(l.weight, 10);
    const label = !l.active
      ? 'MUTE'
      : (l.flash > 0.25 ? (hitLabels[l.lastBeatType] || 'HIT ') : ' .  ');
    const col = !l.active
      ? 'dim'
      : (l.flash > 0.25 ? (l.lastBeatType === 0 ? 'amber' : 'white') : (l.weight > 0.4 ? 'cyan' : 'dim'));
    const tag = state.solo && l.active ? '>' : ' ';

    putText(grid, 37, y, `${tag}L${i + 1}    ${bpm}  `, l.active && l.weight > 0.25 ? 'white' : 'dim');
    putText(grid, 51, y, `[${bar}]`, l.active && l.weight > 0.4 ? 'green' : 'dim');
    putText(grid, 65, y, ` ${label}`, col);
  }

  const tip1 = state.solo
    ? 'FOLLOWING 1 SINGLE LAYER ACROSS WRAP:'
    : 'SAMPLE-LOCKED 1x/2x/4x/8x/16x BELL:';
  const tip2 = state.solo
    ? 'HEAR IT FADE OUT & RESTART SLOW!'
    : 'CLICK "SOLO 1 LAYER" TO SEE THE TRICK!';
  putText(grid, 38, 16, 'PEAK: 130 BPM  |  RIPPLE: <0.02 dB', 'cyan');
  putText(grid, 38, 17, tip1, 'dim');
  putText(grid, 38, 18, tip2, 'amber');

  return gridToHtml(grid);
}

/* --------------------------------------------------------------------------
 * 5. Tritone Paradox — Strictly Horizontal / Symmetric Display (Zero Bias!)
 *    No vertical clock or up/down arrows that could visually prime pitch direction.
 * -------------------------------------------------------------------------- */
function renderTritone(state, votes) {
  const grid = makeGrid(W, H);
  const pairText = `PAIR: ${state.note1Name} -> ${state.note2Name} (EXACT HALF-OCTAVE)`;
  drawFrameHeader(grid, 'TRITONE PARADOX // UNBIASED HORIZONTAL VIEW', pairText);

  const is1 = state.activeStep === 1;
  const is2 = state.activeStep === 2;
  const n1 = state.note1Name.padEnd(2);
  const n2 = state.note2Name.padEnd(2);

  // Symmetric acoustic pulse bars (radiate equally UP and DOWN around row 6)
  const drawToneBox = (x, label, title, active, color) => {
    const c = active ? 'white' : color;
    const border = active ? '═' : '─';
    const side = active ? '║' : '│';
    putText(grid, x, 3, active ? '  ▄█▀█▄  ' : '         ', color);
    putText(grid, x, 4, `┌${border.repeat(7)}┐`, c);
    putText(grid, x, 5, `${side} ${title} ${side}`, 'dim');
    putText(grid, x, 6, `${side}  ${label}   ${side}`, c);
    putText(grid, x, 7, `└${border.repeat(7)}┘`, c);
    putText(grid, x, 8, active ? '  ▀█▄█▀  ' : '         ', color);
  };

  drawToneBox(12, n1, 'TONE1', is1, 'cyan');
  drawToneBox(56, n2, 'TONE2', is2, 'amber');

  // Purely horizontal connector on the exact same row (zero vertical angle!)
  const arrowStr = is1
    ? '═══════════> · · · · · · · · · · '
    : (is2 ? ' · · · · · · · · · · ═══════════>' : '────────────────────────────────>');
  putText(grid, 22, 6, arrowStr, state.activeStep ? 'white' : 'dim');
  putText(grid, 29, 4, '6 SEMITONES (1/2 OCTAVE)', 'dim');
  putText(grid, 26, 8, 'IDENTICAL VERTICAL POSITION', 'dim');

  for (let x = 0; x < W; x++) setCell(grid, x, 10, '─', 'dim');

  const count = Object.keys(votes).length;
  putText(grid, 0, 11, `YOUR PERSONAL LOG (${count}/12 PAIRS MAPPED) -- NO VISUAL DIRECTION HINTS:`, 'amber');

  // Clean flat 3x4 table of all 12 tritone pairs
  for (let i = 0; i < 12; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const xPos = col * 19 + 1;
    const yPos = 13 + row;
    const a = PITCH_NAMES[i].padEnd(2);
    const b = PITCH_NAMES[(i + 6) % 12].padEnd(2);
    const v = votes[i];
    const mark = i === state.pitchClass ? '>' : ' ';
    const pairCol = i === state.pitchClass ? 'white' : 'dim';
    const voteCol = v === 'up' ? 'cyan' : (v === 'down' ? 'amber' : 'dim');

    putText(grid, xPos, yPos, `${mark}${a}->${b}:`, pairCol);
    putText(grid, xPos + 8, yPos, v === 'up' ? ' UP  ' : (v === 'down' ? ' DOWN' : '  .  '), voteCol);
  }

  for (let x = 0; x < W; x++) setCell(grid, x, 17, '─', 'dim');

  const curVote = votes[state.pitchClass];
  const foot = curVote
    ? `LOGGED ${state.note1Name} -> ${state.note2Name}: ${curVote.toUpperCase()}  |  HIT "NEXT KEY" TO TEST ALL 12 PAIRS`
    : 'LISTEN WITH EYES CLOSED OR ON THE FLAT BAR ABOVE, THEN LOG UP OR DOWN!';
  putText(grid, 0, 18, foot, curVote ? 'green' : 'white');

  return gridToHtml(grid);
}

/* --------------------------------------------------------------------------
 * 7. Auditory Streaming — Color Piano-Roll Waterfall
 * -------------------------------------------------------------------------- */
function renderStreaming(state) {
  const grid = makeGrid(W, H);
  const status = state.fission ? 'FISSION: 2 SEPARATE STREAMS!' : 'FUSED: 1 GALLOPING MELODY';
  drawFrameHeader(grid, `AUDITORY STREAMING // GAP ${state.semitones}st @ ${state.rate.toFixed(1)}/s`, status);

  const aRow = 12;
  const gapRows = Math.max(1, Math.min(8, Math.round((state.semitones / 18) * 8)));
  const bRow = aRow - gapRows;

  putText(grid, 0, bRow, 'B │', 'amber');
  putText(grid, 0, aRow, 'A │', 'cyan');

  const hist = state.history || [];
  const startX = 4;
  const maxCols = Math.floor((W - startX - 2) / 2);
  const visible = hist.slice(-maxCols);

  for (let i = 0; i < visible.length; i++) {
    const x = startX + i * 2;
    const item = visible[i];
    if (item.note === 'A') {
      setCell(grid, x, aRow, '█', 'cyan');
      if (state.fission) {
        setCell(grid, x + 1, aRow, '─', 'cyan');
      } else if (i + 1 < visible.length && visible[i + 1].note === 'B') {
        for (let r = aRow - 1; r > bRow; r--) setCell(grid, x + 1, r, '/', 'green');
      }
    } else if (item.note === 'B') {
      setCell(grid, x, bRow, '█', 'amber');
      if (state.fission) {
        setCell(grid, x + 1, bRow, '─', 'amber');
        setCell(grid, x + 2, bRow, '─', 'amber');
      } else if (i + 1 < visible.length && visible[i + 1].note === 'A') {
        for (let r = bRow + 1; r < aRow; r++) setCell(grid, x + 1, r, '\\', 'green');
      }
    } else {
      setCell(grid, x, aRow, '.', 'dim');
    }
  }

  for (let x = 0; x < W; x++) setCell(grid, x, 14, '─', 'dim');

  const frac = Math.min(1, state.fissionIndex / 1.5);
  putText(grid, 0, 15, 'APPROX FISSION [', 'dim');
  putText(grid, 16, 15, drawBar(frac, 26), state.fission ? 'red' : 'green');
  putText(grid, 42, 15, `] ${state.fission ? 'LIKELY 2 STREAMS (APPROX)' : 'LIKELY 1 GALLOP (APPROX)'}`, state.fission ? 'red' : 'cyan');
  putText(grid, 0, 17, 'PATTERN: A - B - A - (rest)  |  A=440Hz (CYAN), B=HIGH (AMBER)', 'dim');
  putText(grid, 0, 18, 'CRANK TEMPO OR PITCH GAP UNTIL THE MELODY SNAPS INTO TWO RHYTHMS', 'white');

  return gridToHtml(grid);
}
/* --------------------------------------------------------------------------
 * Standby / Idle Frame (100% exact 1-cell Menlo/Consolas characters)
 * -------------------------------------------------------------------------- */
function renderIdle(title, hint) {
  const grid = makeGrid(W, H);

  // Subtle decorative half-block sine waves behind the standby prompt
  const hb = createHalfBlock(W - 8, 5);
  for (let x = 0; x < hb.cw; x++) {
    const t = x / hb.cw;
    const y1 = 4.5 - Math.sin(t * Math.PI * 6) * 3.5;
    const y2 = 4.5 - Math.sin(t * Math.PI * 10 + 1.2) * 2.5;
    hbPlot(hb, x, y1, 'dim');
    hbPlot(hb, x, y2, 'dim');
  }
  blitHalfBlock(grid, hb, 4, 7);

  for (let x = 2; x < W - 2; x++) {
    setCell(grid, x, 2, '─', 'dim');
    setCell(grid, x, H - 3, '─', 'dim');
  }
  for (let y = 3; y < H - 3; y++) {
    setCell(grid, 2, y, '│', 'dim');
    setCell(grid, W - 3, y, '│', 'dim');
  }
  setCell(grid, 2, 2, '┌', 'amber');
  setCell(grid, W - 3, 2, '┐', 'amber');
  setCell(grid, 2, H - 3, '└', 'amber');
  setCell(grid, W - 3, H - 3, '┘', 'amber');

  const tStr = `[ ${title.toUpperCase()} ]`;
  putText(grid, Math.max(4, Math.floor((W - tStr.length) / 2)), 5, tStr, 'amber');

  const cta = '>> PRESS PLAY OR HIT SPACEBAR TO ACTIVATE SYNTH <<';
  putText(grid, Math.max(4, Math.floor((W - cta.length) / 2)), 10, cta, 'white');

  if (hint) {
    const clippedHint = hint.length > W - 8 ? hint.slice(0, W - 8) : hint;
    putText(grid, Math.max(4, Math.floor((W - clippedHint.length) / 2)), 13, clippedHint, 'cyan');
  }

  return gridToHtml(grid);
}

function renderAscii(state, analyser, extra = {}) {
  if (!state && extra.exhibitId === 'tritone' && extra.params) {
    const pc = extra.params.pitchClass % 12;
    const tc = (pc + 6) % 12;
    return renderTritone({
      pitchClass: pc,
      targetClass: tc,
      note1Name: PITCH_NAMES[pc],
      note2Name: PITCH_NAMES[tc],
      activeStep: 0,
      playing: false
    }, extra.tritoneVotes || {});
  }

  if (!state) {
    return renderIdle(extra.title || 'AUDIO ILLUSIONS WORKBENCH', extra.hint || '');
  }

  if (state.workletError) {
    return renderIdle(extra.title || 'AUDIO WORKLET ERROR', state.workletError);
  }

  let timeData = null;
  let freqData = null;
  let sampleRate = 48000;
  if (analyser) {
    timeData = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(timeData);
    freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(freqData);
    if (analyser.context && analyser.context.sampleRate) {
      sampleRate = analyser.context.sampleRate;
    }
  }

  switch (state.id) {
  case 'zeno':
    return renderZeno(state, timeData, freqData, sampleRate);
  case 'shepard':
    return renderShepard(state);
  case 'rhythm-to-pitch':
    return renderRhythmPitch(state, timeData);
  case 'risset-rhythm':
    return renderRissetRhythm(state);
  case 'tritone':
    return renderTritone({ ...state, playing: true }, extra.tritoneVotes || {});
  case 'streaming':
    return renderStreaming(state);
  default:
    return renderIdle('AUDIO ILLUSIONS WORKBENCH', '');
  }
}

export {
  renderAscii,
  renderIdle
};
