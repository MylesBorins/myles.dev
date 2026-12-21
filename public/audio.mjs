/*
Copyright 2019 Myles Borins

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
const oscillators = [];
const step = 0.01;
const GAIN_LEVEL = 0.6;

let context = null;
let gain = null;
let muted = false;

function makeOscillators(ctx, dest) {
  for (let i = 0; i < 10; i++) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 40 + i * 0.1111; // value in hertz
    osc.connect(dest);
    osc.start();
    oscillators.push(osc);
  }
}

function stepOscillators(steps = 1) {
  if (!context || !oscillators.length) return;
  if (!muted && context.state !== 'running') {
    context.resume().catch(() => {});
  }
  oscillators.forEach((osc, i) => {
    const next = osc.frequency.value + (step * steps);
    osc.frequency.value = Math.max(10 + i * 0.1111, next);
  });
}

function setMuted(shouldMute) {
  if (!context || !gain) return false;
  muted = Boolean(shouldMute);
  if (muted) {
    gain.gain.value = 0;
    if (context.state === 'running') {
      context.suspend();
    }
  } else {
    gain.gain.value = GAIN_LEVEL;
    if (context.state !== 'running') {
      context.resume();
    }
  }
  return muted;
}

function toggleMute() {
  return setMuted(!muted);
}

function init() {
  if (context) {
    if (!muted && context.state !== 'running') {
      context.resume().catch(() => {});
    }
    return context;
  }

  context = new AudioContext();
  if (context.state !== 'running') {
    context.resume().catch(() => {});
  }
  gain = context.createGain();
  gain.gain.value = GAIN_LEVEL;
  gain.connect(context.destination);
  makeOscillators(context, gain);
  return context;
}

export {
  init,
  stepOscillators,
  toggleMute,
  setMuted
};
