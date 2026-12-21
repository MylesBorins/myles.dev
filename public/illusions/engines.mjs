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
import { NUM_OCTAVES, BASE_FREQ, shepardEnvelope, wrapOctave } from './shepard-dsp.mjs';

const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
let shepardWorkletPromise = null;
let rhythmWorkletPromise = null;

function makeHardClipCurve() {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.max(-1, Math.min(1, x));
  }
  return curve;
}

function makePinkNoiseBuffer(ctx, seconds = 3) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Paul Kellet's pink noise filter for warm, natural masking noise
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, pink));
  }
  return buffer;
}

/* --------------------------------------------------------------------------
 * 1. The Accidental Riser (myles.dev Zeno Riser)
 * -------------------------------------------------------------------------- */
function createZenoEngine(ctx, output, initialParams) {
  const params = {
    pixels: 0,
    autoClimb: true,
    hardClip: true,
    ...initialParams
  };

  const sumGain = ctx.createGain();
  const clipper = ctx.createWaveShaper();
  clipper.curve = makeHardClipCurve();

  const trimGain = ctx.createGain();
  const oscillators = [];
  const now = ctx.currentTime;

  for (let i = 0; i < 10; i++) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(40 + params.pixels * 0.01 + i * 0.1111, now);
    osc.connect(sumGain);
    osc.start(now);
    oscillators.push(osc);
  }

  sumGain.connect(clipper);
  clipper.connect(trimGain);
  trimGain.connect(output);

  function applyGainMode() {
    const t = ctx.currentTime;
    if (params.hardClip) {
      // Exact original 0.6 x 10 = 6.0 overdrive slammed into hard clip
      sumGain.gain.setTargetAtTime(0.6, t, 0.02);
      trimGain.gain.setTargetAtTime(0.45, t, 0.02);
    } else {
      // Clean unclipped mix at matched loudness
      sumGain.gain.setTargetAtTime(0.085, t, 0.02);
      trimGain.gain.setTargetAtTime(0.6, t, 0.02);
    }
  }

  function applyFreq() {
    const t = ctx.currentTime;
    const base = Math.max(10, 40 + params.pixels * 0.01);
    oscillators.forEach((osc, i) => {
      osc.frequency.setValueAtTime(base + i * 0.1111, t);
    });
  }

  applyGainMode();

  let lastTick = performance.now();
  const timer = setInterval(() => {
    const tNow = performance.now();
    const dt = Math.min(0.1, Math.max(0, (tNow - lastTick) / 1000));
    lastTick = tNow;
    if (params.autoClimb) {
      params.pixels = Math.min(60000, params.pixels + dt * 420);
      applyFreq();
    }
  }, 40);

  return {
    update(next) {
      const clipChanged = next.hardClip !== undefined && next.hardClip !== params.hardClip;
      Object.assign(params, next);
      applyFreq();
      if (clipChanged) applyGainMode();
    },
    trigger(action, value) {
      if (action === 'scroll') {
        params.pixels = Math.max(0, Math.min(60000, params.pixels + value));
        applyFreq();
      } else if (action === 'reset') {
        params.pixels = 0;
        applyFreq();
      }
    },
    getState() {
      const baseFreq = 40 + params.pixels * 0.01;
      const octaves = Math.log2(baseFreq / 40);
      return {
        baseFreq,
        octaves,
        pixels: params.pixels,
        hardClip: params.hardClip,
        autoClimb: params.autoClimb,
        nyquistPixelsLeft: Math.max(0, Math.round((ctx.sampleRate / 2 - baseFreq) / 0.01))
      };
    },
    stop() {
      clearInterval(timer);
      const t = ctx.currentTime;
      trimGain.gain.setTargetAtTime(0, t, 0.015);
      setTimeout(() => {
        oscillators.forEach((osc) => {
          try { osc.stop(); } catch { /* ignore */ }
        });
        sumGain.disconnect();
        clipper.disconnect();
        trimGain.disconnect();
      }, 60);
    }
  };
}

/* --------------------------------------------------------------------------
 * 2. Shepard-Risset Glissando & Scale (Sample-Accurate AudioWorklet)
 * -------------------------------------------------------------------------- */
function createShepardEngine(ctx, output, initialParams) {
  const params = {
    mode: 'glissando', // 'glissando' | 'scale'
    direction: 1,      // +1 ascending, -1 descending
    rate: 0.08,        // octaves per second
    ...initialParams
  };

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.connect(output);

  let node = null;
  let stopped = false;
  let octavePhase = 0;
  let workletError = null;

  if (ctx.audioWorklet) {
    if (!shepardWorkletPromise) {
      const workletUrl = new URL('./shepard-worklet.mjs', import.meta.url);
      shepardWorkletPromise = ctx.audioWorklet.addModule(workletUrl);
    }

    shepardWorkletPromise.then(() => {
      if (stopped) return;
      node = new AudioWorkletNode(ctx, 'shepard-risset-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { ...params }
      });
      node.port.onmessage = (event) => {
        if (event.data && typeof event.data.octavePhase === 'number') {
          octavePhase = event.data.octavePhase;
        }
      };
      node.connect(gain);
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.95, t + 0.04);
    }).catch(() => {
      shepardWorkletPromise = null;
      workletError = 'AUDIO WORKLET FAILED TO LOAD. TRY RELOADING OVER HTTPS/LOCALHOST';
    });
  } else {
    workletError = 'AUDIO WORKLET REQUIRES HTTPS OR LOCALHOST';
  }

  return {
    update(next) {
      Object.assign(params, next);
      if (node) {
        node.port.postMessage({ type: 'params', params: { ...next } });
      }
    },
    trigger() {},
    getState() {
      const activePhase = params.mode === 'scale'
        ? Math.round(octavePhase * 12) / 12
        : octavePhase;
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
      return {
        mode: params.mode,
        direction: params.direction,
        rate: params.rate,
        octavePhase: activePhase,
        sampleRate: ctx.sampleRate,
        workletError,
        partials
      };
    },
    stop() {
      stopped = true;
      const t = ctx.currentTime;
      gain.gain.setTargetAtTime(0, t, 0.015);
      setTimeout(() => {
        if (node) {
          node.port.postMessage({ type: 'stop' });
          node.port.onmessage = null;
          node.disconnect();
          node = null;
        }
        gain.disconnect();
      }, 60);
    }
  };
}

/* --------------------------------------------------------------------------
 * 3. Rhythm -> Pitch Continuum (Polyrhythm becomes a Musical Chord!)
 *    Sample-accurate AudioWorklet impulse train: 2 Hz clicks -> 220 Hz chord!
 * -------------------------------------------------------------------------- */
function createRhythmPitchEngine(ctx, output, initialParams) {
  const params = {
    rateHz: 2.5,     // Base pulse rate (1.5 Hz -> 240 Hz)
    ratioNum: 3,     // Polyrhythm / interval numerator (3:2 = fifth, 5:4 = maj3, 4:3 = 4th)
    ratioDen: 2,
    autoAccel: true, // Smoothly accelerates from rhythm into chord on start!
    ...initialParams
  };

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.connect(output);

  let node = null;
  let stopped = false;
  let workletError = null;
  let liveState = {
    rateHz: params.rateHz,
    phaseA: 0,
    phaseB: 0,
    envA: 0,
    envB: 0
  };

  if (ctx.audioWorklet) {
    if (!rhythmWorkletPromise) {
      const url = new URL('./rhythm-pitch-worklet.mjs', import.meta.url);
      rhythmWorkletPromise = ctx.audioWorklet.addModule(url);
    }

    rhythmWorkletPromise.then(() => {
      if (stopped) return;
      node = new AudioWorkletNode(ctx, 'rhythm-pitch-processor', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { ...params }
      });
      node.port.onmessage = (event) => {
        if (event.data) {
          liveState = event.data;
          if (params.autoAccel) {
            params.rateHz = event.data.rateHz;
          }
        }
      };
      node.connect(gain);
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.95, t + 0.03);
    }).catch(() => {
      rhythmWorkletPromise = null;
      workletError = 'AUDIO WORKLET FAILED TO LOAD. TRY RELOADING OVER HTTPS/LOCALHOST';
    });
  } else {
    workletError = 'AUDIO WORKLET REQUIRES HTTPS OR LOCALHOST';
  }

  return {
    update(next) {
      Object.assign(params, next);
      if (next.rateHz !== undefined) liveState.rateHz = next.rateHz;
      if (node) {
        node.port.postMessage({ type: 'params', params: { ...next } });
      }
    },
    trigger() {},
    getState() {
      const fA = liveState.rateHz;
      const ratio = params.ratioNum / params.ratioDen;
      return {
        rateHz: fA,
        rateBHz: fA * ratio,
        ratioNum: params.ratioNum,
        ratioDen: params.ratioDen,
        autoAccel: params.autoAccel,
        phaseA: liveState.phaseA,
        phaseB: liveState.phaseB,
        envA: liveState.envA,
        envB: liveState.envB,
        workletError,
        fused: fA >= 22
      };
    },
    stop() {
      stopped = true;
      const t = ctx.currentTime;
      gain.gain.setTargetAtTime(0, t, 0.015);
      setTimeout(() => {
        if (node) {
          node.port.postMessage({ type: 'stop' });
          node.port.onmessage = null;
          node.disconnect();
          node = null;
        }
        gain.disconnect();
      }, 60);
    }
  };
}

/* --------------------------------------------------------------------------
 * 4. Risset Rhythm (Sample-Accurate Endless Accelerando / Ritardando)
 *    Exact analytical exponential-tempo lookahead scheduler (zero jitter!)
 *    with zero-clamped Gaussian bell (< 0.02 dB RMS ripple across wrap).
 * -------------------------------------------------------------------------- */
function createRissetRhythmEngine(ctx, output, initialParams) {
  const params = {
    direction: 1,     // +1 accelerate, -1 decelerate
    speed: 4.0,       // octaves per minute (4.0 = doubles every 15s — felt in 2-3s!)
    pattern: 'pulse', // 'pulse' | 'heartbeat' | 'groove'
    solo: false,      // true = follow 1 single layer to reveal the trick
    ...initialParams
  };

  const NUM_LAYERS = 5;
  const CENTER_U = NUM_LAYERS / 2; // 2.5
  const SIGMA_U = 0.82;            // Tight Gaussian bell (< 0.02 dB RMS ripple!)
  const EDGE_ENV = Math.exp(-0.5 * ((CENTER_U / SIGMA_U) ** 2));
  // Center (u=2.5) = 130 BPM -> BASE_RATE at u=0 is 130 / (60 * 2^2.5) ~= 0.383 beats/sec
  const BASE_RATE = 130 / (60 * (2 ** CENTER_U));

  function rissetEnvelope(u) {
    if (u <= 0 || u >= NUM_LAYERS) return 0;
    const raw = Math.exp(-0.5 * (((u - CENTER_U) / SIGMA_U) ** 2));
    return Math.max(0, (raw - EDGE_ENV) / (1 - EDGE_ENV));
  }

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.95, ctx.currentTime);
  master.connect(output);

  const noiseBuf = makePinkNoiseBuffer(ctx, 1);

  // Master analytical clock at `cursorTime` (lookahead) and synced display snapshot
  let tempoPhase = 0.25; // Start with a strong foreground layer right near peak
  let basePhase = 0;     // Layer k phase = basePhase * 2^k (exact binary lock!)
  let soloLayerIdx = 2;  // Tracks one physical layer across wraps when solo=true
  let cursorTime = ctx.currentTime + 0.02;

  // Audio-timestamped hit log so visual flashes fire at exact acoustic onset
  const recentHits = Array.from({ length: NUM_LAYERS }, () => []);

  function triggerHit(time, weight, rateHz, pattern, hitType) {
    if (weight < 0.015) return;
    // Scale hit decay inversely with tempo so fast layers stay razor-sharp
    const durScale = Math.min(1, Math.max(0.32, 2.2 / Math.max(0.5, rateHz)));

    if (pattern === 'pulse') {
      // Crisp studio woodblock / rim-tom pop (clear on laptop speakers & headphones)
      const body = ctx.createOscillator();
      const bodyEnv = ctx.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(420, time);
      body.frequency.exponentialRampToValueAtTime(205, time + 0.018 * durScale);

      bodyEnv.gain.setValueAtTime(0.0001, time);
      bodyEnv.gain.linearRampToValueAtTime(weight * 0.52, time + 0.002);
      bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.052 * durScale);

      body.connect(bodyEnv);
      bodyEnv.connect(master);
      body.start(time);
      body.stop(time + 0.06 * durScale + 0.005);

      // Sharp woody knock transient for unmistakable rhythmic attack
      const knock = ctx.createOscillator();
      const knockEnv = ctx.createGain();
      knock.type = 'triangle';
      knock.frequency.setValueAtTime(1180, time);
      knock.frequency.exponentialRampToValueAtTime(760, time + 0.009 * durScale);

      knockEnv.gain.setValueAtTime(0.0001, time);
      knockEnv.gain.linearRampToValueAtTime(weight * 0.30, time + 0.001);
      knockEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.017 * durScale);

      knock.connect(knockEnv);
      knockEnv.connect(master);
      knock.start(time);
      knock.stop(time + 0.022 * durScale + 0.005);
      return;
    }

    if (pattern === 'heartbeat') {
      if (hitType === 0) {
        // Strong DUM: warm punchy conga/tom with clear mid-bass slap
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(215, time);
        osc.frequency.exponentialRampToValueAtTime(98, time + 0.045 * durScale);

        env.gain.setValueAtTime(0.0001, time);
        env.gain.linearRampToValueAtTime(weight * 0.62, time + 0.002);
        env.gain.exponentialRampToValueAtTime(0.0001, time + 0.072 * durScale);

        osc.connect(env);
        env.connect(master);
        osc.start(time);
        osc.stop(time + 0.08 * durScale + 0.005);

        const slap = ctx.createOscillator();
        const slapEnv = ctx.createGain();
        slap.type = 'triangle';
        slap.frequency.setValueAtTime(720, time);
        slap.frequency.exponentialRampToValueAtTime(340, time + 0.01 * durScale);

        slapEnv.gain.setValueAtTime(0.0001, time);
        slapEnv.gain.linearRampToValueAtTime(weight * 0.24, time + 0.001);
        slapEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.016 * durScale);

        slap.connect(slapEnv);
        slapEnv.connect(master);
        slap.start(time);
        slap.stop(time + 0.022 * durScale + 0.005);
      } else {
        // Pickup ba-: lighter, tighter high conga tap
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(350, time);
        osc.frequency.exponentialRampToValueAtTime(220, time + 0.025 * durScale);

        env.gain.setValueAtTime(0.0001, time);
        env.gain.linearRampToValueAtTime(weight * 0.36, time + 0.002);
        env.gain.exponentialRampToValueAtTime(0.0001, time + 0.042 * durScale);

        osc.connect(env);
        env.connect(master);
        osc.start(time);
        osc.stop(time + 0.05 * durScale + 0.005);
      }
      return;
    }

    // pattern === 'groove': tight 4-step club break (BOOM - chk - TAK - chk)
    if (hitType === 0) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, time);
      osc.frequency.exponentialRampToValueAtTime(52, time + 0.055 * durScale);

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(weight * 0.64, time + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.082 * durScale);

      osc.connect(env);
      env.connect(master);
      osc.start(time);
      osc.stop(time + 0.092 * durScale + 0.005);

      // Tight beater click so the kick cuts through small speakers
      const click = ctx.createOscillator();
      const clickEnv = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(880, time);
      click.frequency.exponentialRampToValueAtTime(220, time + 0.007 * durScale);
      clickEnv.gain.setValueAtTime(0.0001, time);
      clickEnv.gain.linearRampToValueAtTime(weight * 0.22, time + 0.001);
      clickEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.011 * durScale);
      click.connect(clickEnv);
      clickEnv.connect(master);
      click.start(time);
      click.stop(time + 0.016 * durScale + 0.005);
    } else if (hitType === 2) {
      // Snappy clap/snare sitting cleanly above the kick
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, time);
      bp.Q.setValueAtTime(1.3, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(weight * 0.44, time + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055 * durScale);

      src.connect(bp);
      bp.connect(env);
      env.connect(master);
      src.start(time, Math.random() * 0.5, 0.065 * durScale + 0.005);

      const tone = ctx.createOscillator();
      const toneEnv = ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(420, time);
      tone.frequency.exponentialRampToValueAtTime(230, time + 0.02 * durScale);
      toneEnv.gain.setValueAtTime(0.0001, time);
      toneEnv.gain.linearRampToValueAtTime(weight * 0.26, time + 0.001);
      toneEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.032 * durScale);
      tone.connect(toneEnv);
      toneEnv.connect(master);
      tone.start(time);
      tone.stop(time + 0.04 * durScale + 0.005);
    } else {
      // Crisp hi-hat tick
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4600, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(weight * 0.22, time + 0.001);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.024 * durScale);

      src.connect(hp);
      hp.connect(env);
      env.connect(master);
      src.start(time, Math.random() * 0.5, 0.03 * durScale + 0.005);
    }
  }

  function scheduleSlice(t0, dt, r) {
    const ln2 = Math.LN2;
    const rate0 = BASE_RATE * (2 ** tempoPhase);
    const dPhase0 = Math.abs(r) < 1e-6
      ? rate0 * dt
      : (rate0 / (r * ln2)) * ((2 ** (r * dt)) - 1);

    const pat = params.pattern;
    const subPerBeat = pat === 'heartbeat' ? 4 : (pat === 'groove' ? 2 : 1);

    for (let k = 0; k < NUM_LAYERS; k++) {
      if (params.solo && k !== soloLayerIdx) continue;
      const mult = 2 ** k;
      const subStart = basePhase * mult * subPerBeat;
      const subEnd = (basePhase + dPhase0) * mult * subPerBeat;

      const firstInt = Math.floor(subStart) + 1;
      const lastInt = Math.floor(subEnd);

      for (let m = firstInt; m <= lastInt; m++) {
        let hitType = 0;
        if (pat === 'heartbeat') {
          const step = ((m % 4) + 4) % 4;
          if (step !== 0 && step !== 3) continue;
          hitType = step === 0 ? 0 : 1;
        } else if (pat === 'groove') {
          hitType = ((m % 4) + 4) % 4;
        }

        const d0 = (m / (subPerBeat * mult)) - basePhase;
        const hitDt = Math.abs(r) < 1e-6
          ? d0 / rate0
          : Math.log2(Math.max(1e-9, 1 + (d0 * r * ln2) / rate0)) / r;
        if (hitDt < -1e-6 || hitDt > dt + 1e-6) continue;

        const hitTime = t0 + Math.max(0, hitDt);
        const hitU = k + tempoPhase + r * Math.max(0, hitDt);
        const weight = rissetEnvelope(hitU);
        const hitRateHz = BASE_RATE * (2 ** hitU);

        triggerHit(hitTime, weight, hitRateHz, pat, hitType);
        recentHits[k].push({ time: hitTime, type: hitType });
        if (recentHits[k].length > 16) recentHits[k].shift();
      }
    }

    basePhase += dPhase0;
    tempoPhase += r * dt;
  }

  function pumpScheduler() {
    const now = ctx.currentTime;
    const horizon = now + 0.12;
    if (cursorTime < now - 0.05) {
      cursorTime = now;
    }

    const r = (params.direction * params.speed) / 60;

    let guard = 0;
    while (cursorTime < horizon && guard++ < 8) {
      let dt = horizon - cursorTime;
      let wrapDir = 0;

      if (r > 1e-6) {
        const dtWrap = (1 - tempoPhase) / r;
        if (dtWrap <= dt) {
          dt = Math.max(0, dtWrap);
          wrapDir = 1;
        }
      } else if (r < -1e-6) {
        const dtWrap = tempoPhase / (-r);
        if (dtWrap <= dt) {
          dt = Math.max(0, dtWrap);
          wrapDir = -1;
        }
      }

      if (dt > 1e-7) {
        scheduleSlice(cursorTime, dt, r);
        cursorTime += dt;
      }

      if (wrapDir === 1) {
        tempoPhase = 0;
        basePhase *= 0.5;
        soloLayerIdx = (soloLayerIdx + 1) % NUM_LAYERS;
        recentHits.pop();
        recentHits.unshift([]);
      } else if (wrapDir === -1) {
        tempoPhase = 1 - 1e-9;
        basePhase *= 2;
        soloLayerIdx = (soloLayerIdx - 1 + NUM_LAYERS) % NUM_LAYERS;
        recentHits.shift();
        recentHits.push([]);
      }

      while (basePhase >= 4096) {
        basePhase -= 4096;
      }
    }
  }

  // Prime first 120ms immediately so playback starts with zero delay
  pumpScheduler();
  const timer = setInterval(pumpScheduler, 25);

  return {
    update(next) {
      const enablingSolo = next.solo === true && !params.solo;
      Object.assign(params, next);
      if (enablingSolo) {
        // Lock onto whichever layer is currently loudest near the bell peak
        let bestK = 2;
        let bestW = -1;
        for (let k = 0; k < NUM_LAYERS; k++) {
          const w = rissetEnvelope(k + tempoPhase);
          if (w > bestW) {
            bestW = w;
            bestK = k;
          }
        }
        soloLayerIdx = bestK;
      }
    },
    trigger() {},
    getState() {
      const now = ctx.currentTime;
      const lookaheadLag = Math.max(0, cursorTime - now);
      const r = (params.direction * params.speed) / 60;
      // Compute display phase at exact acoustic `now` rather than future cursorTime
      const rawP = tempoPhase - r * lookaheadLag;
      let pNow = rawP;
      let baseNow = basePhase;
      let soloNow = soloLayerIdx;
      const ln2 = Math.LN2;
      const rateAtCursor = BASE_RATE * (2 ** tempoPhase);
      const lagPhase = Math.abs(r) < 1e-6
        ? rateAtCursor * lookaheadLag
        : (rateAtCursor / (r * ln2)) * (1 - (2 ** (-r * lookaheadLag)));
      baseNow = Math.max(0, basePhase - lagPhase);

      let hitShift = 0;
      if (pNow < 0) {
        pNow += 1;
        baseNow *= 2;
        soloNow = (soloNow - 1 + NUM_LAYERS) % NUM_LAYERS;
        hitShift = 1;
      } else if (pNow >= 1) {
        pNow -= 1;
        baseNow *= 0.5;
        soloNow = (soloNow + 1) % NUM_LAYERS;
        hitShift = -1;
      }

      const layersState = [];
      for (let k = 0; k < NUM_LAYERS; k++) {
        const u = k + pNow;
        const rateHz = BASE_RATE * (2 ** u);
        const weight = rissetEnvelope(u);
        const active = !params.solo || k === soloNow;

        let flash = 0;
        let lastBeatType = 0;
        const slot = k + hitShift;
        const hits = (slot >= 0 && slot < NUM_LAYERS) ? recentHits[slot] : [];
        for (let j = hits.length - 1; j >= 0; j--) {
          const age = now - hits[j].time;
          if (age >= 0) {
            flash = Math.max(0, 1 - age / 0.13);
            lastBeatType = hits[j].type;
            break;
          }
        }

        const layerPhase = baseNow * (2 ** k);
        layersState.push({
          index: k,
          beatPhase: layerPhase % 1,
          barPhase: layerPhase % 4,
          lastBeatType,
          weight: active ? weight : 0,
          rawWeight: weight,
          active,
          bpm: rateHz * 60,
          flash: active ? flash : 0
        });
      }

      return {
        direction: params.direction,
        speed: params.speed,
        pattern: params.pattern,
        solo: params.solo,
        soloLayerIdx: soloNow,
        tempoPhase: pNow,
        layers: layersState
      };
    },
    stop() {
      clearInterval(timer);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      setTimeout(() => master.disconnect(), 60);
    }
  };
}

/* --------------------------------------------------------------------------
 * 5. The Tritone Paradox (Diana Deutsch)
 * -------------------------------------------------------------------------- */
function createTritoneEngine(ctx, output, initialParams) {
  const params = {
    pitchClass: 9, // A -> D#
    loop: true,
    ...initialParams
  };

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.75, ctx.currentTime);
  master.connect(output);

  let activeStep = 0; // 0 = rest, 1 = note 1, 2 = note 2
  const timeouts = [];
  let activeNodes = [];

  function stopActiveNodes() {
    const t = ctx.currentTime;
    for (const item of activeNodes) {
      if (item.endTime <= t) continue;
      try {
        item.env.gain.cancelScheduledValues(t);
        item.env.gain.setTargetAtTime(0.0001, t, 0.008);
        item.osc.stop(t + 0.035);
      } catch { /* already stopped */ }
    }
    activeNodes = [];
  }

  function playShepardTone(pitchClass, startTime, duration) {
    // Symmetric 9-octave Shepard tone centered at fixed spectral envelope (500 Hz)
    // Exact RMS normalization guarantees identical loudness & centroid for all 12 pitch classes
    const centerLog = Math.log2(500);
    const sigma = 1.05;
    const baseC1 = 32.7032; // C1

    const partials = [];
    let sumSq = 0;
    for (let octave = 0; octave < 9; octave++) {
      const midiOffset = octave * 12 + pitchClass;
      const freq = baseC1 * (2 ** (midiOffset / 12));
      const dist = (Math.log2(freq) - centerLog) / sigma;
      const w = Math.exp(-0.5 * dist * dist);
      if (w < 0.004) continue;
      partials.push({ freq, w });
      sumSq += w * w;
    }

    const rms = Math.sqrt(sumSq) || 1;
    const targetGain = 0.36 / rms;

    for (const p of partials) {
      const amp = p.w * targetGain;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(amp, startTime + 0.025);
      env.gain.setValueAtTime(amp, startTime + duration - 0.035);
      env.gain.linearRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(env);
      env.connect(master);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
      activeNodes.push({ osc, env, endTime: startTime + duration + 0.02 });
    }
  }

  function clearPending() {
    while (timeouts.length) clearTimeout(timeouts.pop());
  }

  function playPair() {
    clearPending();
    stopActiveNodes();
    const now = ctx.currentTime + 0.02;
    const note1 = params.pitchClass % 12;
    const note2 = (params.pitchClass + 6) % 12;

    playShepardTone(note1, now, 0.48);
    playShepardTone(note2, now + 0.56, 0.48);

    activeStep = 1;
    timeouts.push(setTimeout(() => { activeStep = 2; }, 560));
    timeouts.push(setTimeout(() => { activeStep = 0; }, 1060));

    if (params.loop) {
      timeouts.push(setTimeout(playPair, 2100));
    }
  }

  playPair();

  return {
    update(next) {
      const changed = next.pitchClass !== undefined && next.pitchClass !== params.pitchClass;
      Object.assign(params, next);
      if (changed) playPair();
    },
    trigger(action) {
      if (action === 'replay') playPair();
    },
    getState() {
      return {
        pitchClass: params.pitchClass,
        targetClass: (params.pitchClass + 6) % 12,
        note1Name: PITCH_NAMES[params.pitchClass % 12],
        note2Name: PITCH_NAMES[(params.pitchClass + 6) % 12],
        activeStep,
        loop: params.loop
      };
    },
    stop() {
      clearPending();
      stopActiveNodes();
      activeStep = 0;
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      setTimeout(() => master.disconnect(), 60);
    }
  };
}

/* --------------------------------------------------------------------------
 * 6. Auditory Streaming / Fission (Galloping Illusion)
 *    Sample-accurate lookahead Web Audio clock (zero setTimeout jitter!)
 * -------------------------------------------------------------------------- */
function createStreamingEngine(ctx, output, initialParams) {
  const params = {
    rate: 5.5,      // notes/sec
    semitones: 4,   // interval between A and B
    ...initialParams
  };

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.7, ctx.currentTime);
  master.connect(output);

  const PATTERN = ['A', 'B', 'A', null];
  let stepIdx = 0;
  let nextNoteTime = ctx.currentTime + 0.02;
  const scheduledHistory = [];

  function pumpStreaming() {
    const now = ctx.currentTime;
    const horizon = now + 0.12;
    if (nextNoteTime < now - 0.05) {
      nextNoteTime = now;
    }

    while (nextNoteTime < horizon) {
      const note = PATTERN[stepIdx % PATTERN.length];
      stepIdx++;

      const stepDur = 1 / params.rate;
      const toneDur = Math.min(0.085, stepDur * 0.72);
      const t = nextNoteTime;

      if (note) {
        const freqA = 440;
        const freq = note === 'A' ? freqA : freqA * (2 ** (params.semitones / 12));
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.4, t + 0.008);
        env.gain.setValueAtTime(0.4, t + Math.max(0.01, toneDur - 0.01));
        env.gain.linearRampToValueAtTime(0.0001, t + toneDur);

        osc.connect(env);
        env.connect(master);
        osc.start(t);
        osc.stop(t + toneDur + 0.015);
      }

      scheduledHistory.push({ time: t, note, semitones: params.semitones });
      if (scheduledHistory.length > 60) scheduledHistory.shift();

      nextNoteTime += stepDur;
    }
  }

  pumpStreaming();
  const timer = setInterval(pumpStreaming, 25);

  return {
    update(next) {
      Object.assign(params, next);
    },
    trigger() {},
    getState() {
      const now = ctx.currentTime;
      const history = scheduledHistory.filter((item) => item.time <= now).slice(-44);
      const fissionIndex = (params.semitones * params.rate) / 70;
      return {
        rate: params.rate,
        semitones: params.semitones,
        fission: fissionIndex >= 1,
        fissionIndex,
        history
      };
    },
    stop() {
      clearInterval(timer);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      setTimeout(() => master.disconnect(), 60);
    }
  };
}

/* --------------------------------------------------------------------------
 * Shared Workbench Audio Host
 * -------------------------------------------------------------------------- */
const ENGINE_FACTORIES = {
  zeno: createZenoEngine,
  shepard: createShepardEngine,
  'rhythm-to-pitch': createRhythmPitchEngine,
  'risset-rhythm': createRissetRhythmEngine,
  tritone: createTritoneEngine,
  streaming: createStreamingEngine
};

let audioCtx = null;
let masterGain = null;
let analyser = null;
let activeId = null;
let activeInstance = null;
let volume = 0.7;

function ensureContext() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(volume, audioCtx.currentTime);

    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.minDecibels = -85;
    analyser.maxDecibels = -5;
    analyser.smoothingTimeConstant = 0.82;

    masterGain.connect(analyser);
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state !== 'running') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function startIllusion(id, params) {
  stopIllusion();
  const factory = ENGINE_FACTORIES[id];
  if (!factory) return null;
  const ctx = ensureContext();
  activeId = id;
  activeInstance = factory(ctx, masterGain, params);
  return activeInstance;
}

function stopIllusion() {
  if (activeInstance) {
    activeInstance.stop();
    activeInstance = null;
  }
  activeId = null;
}

function updateIllusion(params) {
  if (activeInstance) {
    activeInstance.update(params);
  }
}

function triggerIllusion(action, value) {
  if (activeInstance) {
    activeInstance.trigger(action, value);
  }
}

function setMasterVolume(nextVol) {
  volume = Math.max(0, Math.min(1, nextVol));
  if (audioCtx && masterGain) {
    masterGain.gain.setTargetAtTime(volume, audioCtx.currentTime, 0.02);
  }
}

function getAnalyser() {
  return analyser;
}

function getActiveState() {
  if (!activeInstance) return null;
  return {
    id: activeId,
    ...activeInstance.getState()
  };
}

function isPlaying() {
  return Boolean(activeInstance);
}

export {
  PITCH_NAMES,
  startIllusion,
  stopIllusion,
  updateIllusion,
  triggerIllusion,
  setMasterVolume,
  getAnalyser,
  getActiveState,
  isPlaying
};
