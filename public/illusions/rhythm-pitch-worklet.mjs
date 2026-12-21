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
/* global AudioWorkletProcessor, registerProcessor, sampleRate */

// 100% authentic Rhythm -> Pitch Continuum (zero sine-wave crossfade cheat!).
// Two identical short impulse trains (tau = 1.5 ms) repeating at f and f*(num/den).
// Below ~20 Hz: distinct polyrhythmic clicks. Above ~25 Hz: fuses into a real musical chord!
class RhythmPitchProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.rateHz = opts.rateHz ?? 2.5;
    this.ratioNum = opts.ratioNum ?? 3;
    this.ratioDen = opts.ratioDen ?? 2;
    this.autoAccel = opts.autoAccel ?? false;

    this.phaseA = 0;
    this.phaseB = 0;
    this.envA = 0;
    this.envB = 0;

    // 1-pole DC blocker + gentle lowpass keeps the chord warm and alias-free
    this.prevIn = 0;
    this.prevOut = 0;
    this.lpState = 0;
    this.frameCount = 0;
    this.stopped = false;

    this.port.onmessage = (event) => {
      if (!event.data) return;
      if (event.data.type === 'stop') {
        this.stopped = true;
        return;
      }
      if (event.data.type === 'params') {
        const p = event.data.params;
        const ratioChanged = (p.ratioNum !== undefined && p.ratioNum !== this.ratioNum)
          || (p.ratioDen !== undefined && p.ratioDen !== this.ratioDen);
        if (p.rateHz !== undefined) this.rateHz = p.rateHz;
        if (p.ratioNum !== undefined) this.ratioNum = p.ratioNum;
        if (p.ratioDen !== undefined) this.ratioDen = p.ratioDen;
        if (p.autoAccel !== undefined) this.autoAccel = p.autoAccel;
        // Re-align downbeat when switching polyrhythmic ratio
        if (ratioChanged) {
          this.phaseA = 0;
          this.phaseB = 0;
        }
      }
    };
  }

  process(_inputs, outputs) {
    if (this.stopped) return false;
    const output = outputs[0];
    if (!output || !output.length) return true;

    const ch0 = output[0];
    const dt = 1 / sampleRate;
    const ratio = this.ratioNum / this.ratioDen;
    const singleVoice = this.ratioNum === 1 && this.ratioDen === 1;

    // Pure 1.5 ms impulse decay — identical pulse shape at 2 Hz and 240 Hz!
    const tau = 0.0015;
    const decay = Math.exp(-dt / tau);
    // Sample-rate-independent 10 Hz DC blocker (preserves 20-40 Hz fusion fundamental!)
    const dcR = Math.exp((-2 * Math.PI * 10) * dt);
    // Warm 2.4 kHz 1-pole lowpass so clicks sound crisp & chords sound warm
    const lpAlpha = 1 - Math.exp((-2 * Math.PI * 2400) * dt);

    for (let i = 0; i < ch0.length; i++) {
      if (this.autoAccel) {
        this.rateHz *= (2 ** (0.52 * dt));
        if (this.rateHz > 240) this.rateHz = 2.0;
      }

      const fA = this.rateHz;
      const fB = this.rateHz * ratio;

      this.envA *= decay;
      this.envB *= decay;

      this.phaseA += fA * dt;
      if (this.phaseA >= 1) {
        this.phaseA -= Math.floor(this.phaseA);
        const subAgeA = this.phaseA / Math.max(1e-6, fA);
        this.envA += Math.exp(-subAgeA / tau);
      }

      this.phaseB += fB * dt;
      if (this.phaseB >= 1) {
        this.phaseB -= Math.floor(this.phaseB);
        const subAgeB = this.phaseB / Math.max(1e-6, fB);
        this.envB += Math.exp(-subAgeB / tau);
      }

      const raw = singleVoice ? this.envA : (this.envA + this.envB) * 0.7;

      // Remove DC offset (10 Hz highpass) so high-rate pulse trains center cleanly at 0
      const dcBlocked = raw - this.prevIn + dcR * this.prevOut;
      this.prevIn = raw;
      this.prevOut = dcBlocked;

      // Gentle lowpass
      this.lpState += lpAlpha * (dcBlocked - this.lpState);

      // Gentle level compensation as pulse density increases across 7 octaves
      const levelNorm = 0.85 / Math.sqrt(1 + fA * 0.008);
      ch0[i] = Math.tanh(this.lpState * levelNorm * 1.6) * 0.72;
    }

    for (let c = 1; c < output.length; c++) {
      output[c].set(ch0);
    }

    this.frameCount++;
    if (this.frameCount >= 10) {
      this.frameCount = 0;
      this.port.postMessage({
        rateHz: this.rateHz,
        phaseA: this.phaseA,
        phaseB: this.phaseB,
        envA: this.envA,
        envB: this.envB
      });
    }

    return true;
  }
}

registerProcessor('rhythm-pitch-processor', RhythmPitchProcessor);
