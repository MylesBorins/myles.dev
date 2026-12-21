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
import { init, stepOscillators, toggleMute, setMuted } from './audio.mjs';
import { initScroll, ensureScrollRunway, updateCrawl } from './infinite-scroll.mjs';

let audioContext = null;

const start = document.getElementById('start');
const audioToggle = document.getElementById('audio-toggle');

let lastY = 0;
let clicks = 0;

function updateMuteButton(muted) {
  audioToggle.textContent = muted ? '🔇 Unmute' : '🔊 Mute';
}

function firstClick() {
  document.body.classList.add('confirming');
  start.textContent = '⚠️ Are you sure? ⚠️';
  clicks++;
}

function secondClick() {
  document.body.classList.remove('confirming');
  start.hidden = true;
  initScroll();
  lastY = window.scrollY;
  audioContext = init();
  clicks++;

  audioToggle.hidden = false;
  updateMuteButton(false);
  audioToggle.focus();
}

start.addEventListener('click', () => {
  if (!clicks) firstClick();
  else if (clicks === 1) secondClick();
});

audioToggle.addEventListener('click', () => {
  const muted = toggleMute();
  updateMuteButton(muted);
});

window.addEventListener('scroll', () => {
  const currentY = window.scrollY;
  const diff = currentY - lastY;
  lastY = currentY;

  ensureScrollRunway();

  if (!audioContext) return;
  stepOscillators(diff);
}, { passive: true });

window.addEventListener('resize', updateCrawl, { passive: true });

window.addEventListener('pagehide', () => {
  if (!audioContext) return;
  setMuted(true);
  updateMuteButton(true);
});
