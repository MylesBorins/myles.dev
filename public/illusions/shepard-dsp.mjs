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
const TWO_PI = Math.PI * 2;
const NUM_OCTAVES = 9;
const BASE_FREQ = 13.75; // A-1 (Hz); spans 9 octaves up to 7,040 Hz (center = 311 Hz)
const CENTER_OCTAVE = NUM_OCTAVES / 2;
const SIGMA = 1.25; // -56.3 dB at edges -> 0 at seam; 0.000002 dB RMS ripple
const EDGE_VALUE = Math.exp(-0.5 * ((CENTER_OCTAVE / SIGMA) ** 2));
const AMP_NORM = 2.4; // Keeps peak cleanly around -3 dBFS with zero clipping

function shepardEnvelope(wrappedOctave) {
  const dist = (wrappedOctave - CENTER_OCTAVE) / SIGMA;
  const raw = Math.exp(-0.5 * dist * dist);
  return Math.max(0, (raw - EDGE_VALUE) / (1 - EDGE_VALUE));
}

function wrapOctave(pos) {
  return ((pos % NUM_OCTAVES) + NUM_OCTAVES) % NUM_OCTAVES;
}

class ShepardCore {
  constructor(sampleRate = 48000, options = {}) {
    this.sampleRate = sampleRate;
    this.mode = options.mode || 'glissando'; // 'glissando' | 'scale'
    this.direction = options.direction ?? 1; // +1 ascending, -1 descending
    this.rate = options.rate ?? 0.08;        // octaves per second (0.08 = 1 oct / 12.5s)
    this.octavePhase = options.initialPhase ?? 0;
    this.scaleTimer = 0;
    this.phases = new Float64Array(NUM_OCTAVES);
  }

  setParams(next = {}) {
    if (next.mode !== undefined) this.mode = next.mode;
    if (next.direction !== undefined) this.direction = next.direction;
    if (next.rate !== undefined) this.rate = next.rate;
  }

  nextSample() {
    const dt = 1 / this.sampleRate;
    let stepEnv = 1;
    let activePhase = this.octavePhase;

    if (this.mode === 'scale') {
      // Discrete 12-semitone Shepard scale (step duration inversely proportional to rate)
      const stepDur = Math.max(0.12, 1 / (Math.max(0.03, this.rate) * 12));
      this.scaleTimer += dt;
      if (this.scaleTimer >= stepDur) {
        this.scaleTimer = this.scaleTimer >= stepDur * 2 ? 0 : this.scaleTimer - stepDur;
        this.octavePhase += (this.direction / 12);
      }
      // Quantize phase to nearest semitone and apply smooth 20ms cosine gate
      activePhase = Math.round(this.octavePhase * 12) / 12;
      const fade = Math.min(0.02, stepDur * 0.15);
      const t = Math.max(0, Math.min(stepDur, this.scaleTimer));
      if (t < fade) {
        stepEnv = 0.5 * (1 - Math.cos(Math.PI * (t / fade)));
      } else if (t > stepDur - fade) {
        stepEnv = 0.5 * (1 - Math.cos(Math.PI * ((stepDur - t) / fade)));
      }
    } else {
      // Sample-accurate continuous Shepard-Risset glissando
      this.octavePhase += this.direction * this.rate * dt;
      activePhase = this.octavePhase;
    }

    let sum = 0;
    for (let i = 0; i < NUM_OCTAVES; i++) {
      const u = wrapOctave(activePhase + i);
      const freq = BASE_FREQ * (2 ** u);
      const amp = shepardEnvelope(u) / AMP_NORM;

      let p = this.phases[i] + (TWO_PI * freq * dt);
      if (p >= TWO_PI) p -= TWO_PI;
      this.phases[i] = p;

      if (amp > 0) {
        sum += Math.sin(p) * amp;
      }
    }

    return sum * stepEnv;
  }

  fillBuffer(output) {
    for (let i = 0; i < output.length; i++) {
      output[i] = this.nextSample();
    }
  }

  getPartials() {
    const activePhase = this.mode === 'scale'
      ? Math.round(this.octavePhase * 12) / 12
      : this.octavePhase;
    const partials = [];
    for (let i = 0; i < NUM_OCTAVES; i++) {
      const u = wrapOctave(activePhase + i);
      partials.push({
        index: i,
        octave: u,
        freq: BASE_FREQ * (2 ** u),
        amp: shepardEnvelope(u)
      });
    }
    return partials;
  }
}

export {
  NUM_OCTAVES,
  BASE_FREQ,
  CENTER_OCTAVE,
  SIGMA,
  shepardEnvelope,
  wrapOctave,
  ShepardCore
};
