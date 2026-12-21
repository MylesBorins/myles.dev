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
import { EXHIBITS } from './exhibits.mjs';
import {
  PITCH_NAMES,
  startIllusion,
  stopIllusion,
  updateIllusion,
  triggerIllusion,
  setMasterVolume,
  getAnalyser,
  getActiveState,
  isPlaying
} from './engines.mjs';
import { renderAscii } from './ascii.mjs';

const BASE_URL = new URL('./', import.meta.url);
const BASE_PATH = BASE_URL.pathname;
const ROOT_PATH = new URL('../', BASE_URL).pathname;

// Normalize static relative links so SPA pushState changes never break relative hrefs
const backToRoot = document.getElementById('back-to-root');
if (backToRoot) backToRoot.href = ROOT_PATH;
document.querySelectorAll('a[data-route]').forEach((a) => {
  a.href = a.dataset.route ? `${BASE_PATH}${a.dataset.route}/` : BASE_PATH;
});

const hubView = document.getElementById('hub-view');
const workbenchView = document.getElementById('workbench-view');
const backToHubLink = document.getElementById('back-to-hub');
const masterControlsEl = document.getElementById('master-controls');
const exhibitListEl = document.getElementById('exhibit-list');
const titleEl = document.getElementById('exhibit-title');
const taglineEl = document.getElementById('exhibit-tagline');
const scienceEl = document.getElementById('exhibit-science');
const creatorEl = document.getElementById('exhibit-creator');
const historyEl = document.getElementById('exhibit-history');
const refsEl = document.getElementById('exhibit-refs');
const playBtn = document.getElementById('play-btn');
const asciiStage = document.getElementById('ascii-stage');
const crtFrame = document.getElementById('crt-frame');
const controlsMount = document.getElementById('controls-mount');
const srStatus = document.getElementById('sr-status');
const volumeSlider = document.getElementById('master-volume');
const volumeReadout = document.getElementById('volume-readout');
const pagerEl = document.getElementById('pager');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const tritoneVotes = {};
const exhibitParams = Object.fromEntries(
  EXHIBITS.map((ex) => [ex.id, { ...ex.defaults }])
);

let selectedExhibit = null;
let rafId = null;
let lastFrameAt = 0;
let zenoSliderRef = null;
let zenoReadoutRef = null;
let rhythmSpeedSliderRef = null;
let rhythmSpeedReadoutRef = null;

function announce(msg) {
  if (srStatus) srStatus.textContent = msg;
}

function slugFromLocation() {
  const path = window.location.pathname;
  if (!path.startsWith(BASE_PATH)) return null;
  const rel = path.slice(BASE_PATH.length).replace(/^\/+|\/+$/g, '');
  if (!rel || rel === 'index.html') return null;
  return rel.replace(/\/index\.html$/, '');
}

function updatePlayButton() {
  const playing = isPlaying();
  playBtn.textContent = playing ? '■ STOP' : '▶ PLAY';
  playBtn.classList.toggle('playing', playing);
}

function renderOnce() {
  if (!selectedExhibit) return;
  const state = getActiveState();
  asciiStage.innerHTML = renderAscii(state, getAnalyser(), {
    exhibitId: selectedExhibit.id,
    params: exhibitParams[selectedExhibit.id],
    title: selectedExhibit.title,
    hint: selectedExhibit.hint,
    tritoneVotes
  });
}

function makeRangeControl({ id, label, min, max, step, value, format, onInput }) {
  const wrap = document.createElement('div');
  wrap.className = 'control-item';

  const lbl = document.createElement('label');
  lbl.htmlFor = id;
  const textSpan = document.createElement('span');
  textSpan.textContent = label;
  const valSpan = document.createElement('span');
  valSpan.textContent = format(value);
  lbl.append(textSpan, valSpan);

  const input = document.createElement('input');
  input.type = 'range';
  input.id = id;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  input.addEventListener('input', () => {
    const num = Number(input.value);
    valSpan.textContent = format(num);
    onInput(num);
  });

  wrap.append(lbl, input);
  return { wrap, input, valSpan };
}

function makeButtonGroup(buttons) {
  const group = document.createElement('div');
  group.className = 'btn-group';
  for (const cfg of buttons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ctrl-btn${cfg.active ? ' active' : ''}`;
    btn.textContent = cfg.label;
    btn.addEventListener('click', () => cfg.onClick(btn, group));
    group.appendChild(btn);
  }
  return group;
}

function renderControls() {
  controlsMount.replaceChildren();
  zenoSliderRef = null;
  zenoReadoutRef = null;
  rhythmSpeedSliderRef = null;
  rhythmSpeedReadoutRef = null;

  const id = selectedExhibit.id;
  const params = exhibitParams[id];

  const setParam = (patch) => {
    Object.assign(params, patch);
    if (isPlaying()) updateIllusion(patch);
    else renderOnce();
  };

  if (id === 'zeno') {
    const slider = makeRangeControl({
      id: 'ctrl-zeno-px',
      label: 'Scroll Depth',
      min: 0,
      max: 60000,
      step: 50,
      value: params.pixels,
      format: (v) => `${Math.round(v).toLocaleString()} px`,
      onInput: (v) => setParam({ pixels: v })
    });
    zenoSliderRef = slider.input;
    zenoReadoutRef = slider.valSpan;
    controlsMount.appendChild(slider.wrap);

    controlsMount.appendChild(makeButtonGroup([
      {
        label: params.hardClip ? 'Hard Clip: ON (6.0x)' : 'Hard Clip: OFF (Clean)',
        active: params.hardClip,
        onClick: (btn) => {
          const next = !params.hardClip;
          setParam({ hardClip: next });
          btn.textContent = next ? 'Hard Clip: ON (6.0x)' : 'Hard Clip: OFF (Clean)';
          btn.classList.toggle('active', next);
        }
      },
      {
        label: params.autoClimb ? 'Auto-Climb: ON' : 'Auto-Climb: OFF',
        active: params.autoClimb,
        onClick: (btn) => {
          const next = !params.autoClimb;
          setParam({ autoClimb: next });
          btn.textContent = next ? 'Auto-Climb: ON' : 'Auto-Climb: OFF';
          btn.classList.toggle('active', next);
        }
      },
      {
        label: 'Reset to 40 Hz',
        active: false,
        onClick: () => {
          params.pixels = 0;
          triggerIllusion('reset');
          if (zenoSliderRef) zenoSliderRef.value = '0';
          if (zenoReadoutRef) zenoReadoutRef.textContent = '0 px';
        }
      }
    ]));
  } else if (id === 'shepard') {
    controlsMount.appendChild(makeButtonGroup([
      {
        label: 'Continuous Glissando',
        active: params.mode === 'glissando',
        onClick: (btn, group) => {
          setParam({ mode: 'glissando' });
          group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        }
      },
      {
        label: '12-Step Shepard Scale',
        active: params.mode === 'scale',
        onClick: (btn, group) => {
          setParam({ mode: 'scale' });
          group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        }
      }
    ]));

    controlsMount.appendChild(makeButtonGroup([
      {
        label: 'Ascending >>>',
        active: params.direction > 0,
        onClick: (btn, group) => {
          setParam({ direction: 1 });
          group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        }
      },
      {
        label: '<<< Descending',
        active: params.direction < 0,
        onClick: (btn, group) => {
          setParam({ direction: -1 });
          group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        }
      }
    ]));

    controlsMount.appendChild(makeRangeControl({
      id: 'ctrl-shepard-rate',
      label: 'Glide Speed',
      min: 0.03,
      max: 0.3,
      step: 0.01,
      value: params.rate,
      format: (v) => `${v.toFixed(2)} oct/s`,
      onInput: (v) => setParam({ rate: v })
    }).wrap);
  } else if (id === 'rhythm-to-pitch') {
    // Log-mapped slider (0..100 -> 1.5 Hz .. 240 Hz) so rhythm and pitch ranges both feel smooth!
    const hzToSlider = (hz) => Math.round(((Math.log2(Math.max(1.5, hz)) - Math.log2(1.5)) / (Math.log2(240) - Math.log2(1.5))) * 100);
    const sliderToHz = (v) => 1.5 * (2 ** ((v / 100) * (Math.log2(240) - Math.log2(1.5))));
    const fmtSpeed = (v) => {
      const hz = sliderToHz(v);
      return hz < 20 ? `${hz.toFixed(1)} Hz (${Math.round(hz * 60)} BPM)` : `${Math.round(hz)} Hz (PITCH)`;
    };

    let autoAccelBtn = null;

    const speedSlider = makeRangeControl({
      id: 'ctrl-rp-speed',
      label: 'Pulse Speed',
      min: 0,
      max: 100,
      step: 0.5,
      value: hzToSlider(params.rateHz),
      format: fmtSpeed,
      onInput: (v) => {
        const hz = sliderToHz(v);
        setParam({ rateHz: hz, autoAccel: false });
        if (autoAccelBtn) {
          autoAccelBtn.textContent = 'Auto-Accelerate: OFF';
          autoAccelBtn.classList.remove('active');
        }
      }
    });
    rhythmSpeedSliderRef = speedSlider.input;
    rhythmSpeedReadoutRef = speedSlider.valSpan;
    controlsMount.appendChild(speedSlider.wrap);

    const ratios = [
      { num: 3, den: 2, label: '3:2 (5th)' },
      { num: 5, den: 4, label: '5:4 (Maj 3rd)' },
      { num: 4, den: 3, label: '4:3 (4th)' },
      { num: 6, den: 5, label: '6:5 (Min 3rd)' },
      { num: 1, den: 1, label: '1:1 (Single)' }
    ];
    controlsMount.appendChild(makeButtonGroup(ratios.map((r) => ({
      label: r.label,
      active: params.ratioNum === r.num && params.ratioDen === r.den,
      onClick: (btn, group) => {
        setParam({ ratioNum: r.num, ratioDen: r.den });
        group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      }
    }))));

    const actionGroup = makeButtonGroup([
      {
        label: params.autoAccel ? 'Auto-Accelerate: ON' : 'Auto-Accelerate: OFF',
        active: params.autoAccel,
        onClick: (btn) => {
          const next = !params.autoAccel;
          setParam({ autoAccel: next });
          btn.textContent = next ? 'Auto-Accelerate: ON' : 'Auto-Accelerate: OFF';
          btn.classList.toggle('active', next);
        }
      },
      {
        label: 'Slow: Rhythm',
        active: false,
        onClick: () => {
          setParam({ rateHz: 2.5, autoAccel: false });
          renderControls();
        }
      },
      {
        label: 'Threshold: 20 Hz',
        active: false,
        onClick: () => {
          setParam({ rateHz: 20, autoAccel: false });
          renderControls();
        }
      },
      {
        label: 'Fast: Chord',
        active: false,
        onClick: () => {
          setParam({ rateHz: 180, autoAccel: false });
          renderControls();
        }
      }
    ]);
    autoAccelBtn = actionGroup.querySelector('.ctrl-btn');
    controlsMount.appendChild(actionGroup);
  } else if (id === 'risset-rhythm') {
    controlsMount.appendChild(makeButtonGroup([
      {
        label: 'Accelerando >>>',
        active: params.direction > 0,
        onClick: (btn, group) => {
          setParam({ direction: 1 });
          group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        }
      },
      {
        label: '<<< Ritardando',
        active: params.direction < 0,
        onClick: (btn, group) => {
          setParam({ direction: -1 });
          group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        }
      }
    ]));

    const patterns = [
      { id: 'pulse', label: 'Runaway Pulse' },
      { id: 'heartbeat', label: 'Heartbeat (ba-DUM)' },
      { id: 'groove', label: 'Drum Groove' }
    ];
    controlsMount.appendChild(makeButtonGroup(patterns.map((p) => ({
      label: p.label,
      active: params.pattern === p.id,
      onClick: (btn, group) => {
        setParam({ pattern: p.id });
        group.querySelectorAll('.ctrl-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      }
    }))));

    controlsMount.appendChild(makeButtonGroup([
      {
        label: params.solo ? 'Solo 1 Layer (Peek)' : 'All 5 Layers (Illusion)',
        active: params.solo,
        onClick: (btn) => {
          const next = !params.solo;
          setParam({ solo: next });
          btn.textContent = next ? 'Solo 1 Layer (Peek)' : 'All 5 Layers (Illusion)';
          btn.classList.toggle('active', next);
        }
      }
    ]));

    controlsMount.appendChild(makeRangeControl({
      id: 'ctrl-risset-speed',
      label: 'Acceleration Rate',
      min: 1.5,
      max: 7.0,
      step: 0.25,
      value: params.speed,
      format: (v) => `${v.toFixed(2)} oct/min`,
      onInput: (v) => setParam({ speed: v })
    }).wrap);
  } else if (id === 'tritone') {
    let upBtn = null;
    let downBtn = null;
    let noteEl = null;

    const syncTritoneUi = () => {
      const pc = params.pitchClass;
      const curVote = tritoneVotes[pc];
      const pairLabel = `${PITCH_NAMES[pc]} → ${PITCH_NAMES[(pc + 6) % 12]}`;
      const logged = Object.keys(tritoneVotes).length;
      if (upBtn) upBtn.classList.toggle('active', curVote === 'up');
      if (downBtn) downBtn.classList.toggle('active', curVote === 'down');
      if (noteEl) {
        noteEl.textContent = curVote
          ? `Logged ${pairLabel}: ${curVote === 'up' ? '↑ UP' : '↓ DOWN'} (${logged}/12 pairs logged — click "Next Key →" to test another!)`
          : `Listen to ${pairLabel}, then click "I heard ↑ UP" or "I heard ↓ DOWN" to log your perception (${logged}/12 pairs logged).`;
      }
    };

    const keySlider = makeRangeControl({
      id: 'ctrl-tri-key',
      label: 'Starting Pitch Class',
      min: 0,
      max: 11,
      step: 1,
      value: params.pitchClass,
      format: (v) => `${PITCH_NAMES[v]} → ${PITCH_NAMES[(v + 6) % 12]}`,
      onInput: (v) => {
        setParam({ pitchClass: v });
        syncTritoneUi();
      }
    });
    controlsMount.appendChild(keySlider.wrap);

    const recordVote = (dir) => {
      const pc = params.pitchClass;
      const pairLabel = `${PITCH_NAMES[pc]} → ${PITCH_NAMES[(pc + 6) % 12]}`;
      tritoneVotes[pc] = dir;
      announce(`Logged ${pairLabel} as ${dir.toUpperCase()}`);
      syncTritoneUi();
      renderOnce();
    };

    const voteGroup = makeButtonGroup([
      {
        label: 'I heard ↑ UP',
        active: tritoneVotes[params.pitchClass] === 'up',
        onClick: () => recordVote('up')
      },
      {
        label: 'I heard ↓ DOWN',
        active: tritoneVotes[params.pitchClass] === 'down',
        onClick: () => recordVote('down')
      },
      {
        label: 'Next Key →',
        active: false,
        onClick: () => {
          const nextKey = (params.pitchClass + 1) % 12;
          keySlider.input.value = String(nextKey);
          keySlider.valSpan.textContent = `${PITCH_NAMES[nextKey]} → ${PITCH_NAMES[(nextKey + 6) % 12]}`;
          setParam({ pitchClass: nextKey });
          syncTritoneUi();
        }
      }
    ]);
    const btns = voteGroup.querySelectorAll('.ctrl-btn');
    upBtn = btns[0];
    downBtn = btns[1];
    controlsMount.appendChild(voteGroup);

    noteEl = document.createElement('div');
    noteEl.className = 'vote-note';
    controlsMount.appendChild(noteEl);
    syncTritoneUi();
  } else if (id === 'streaming') {
    controlsMount.appendChild(makeRangeControl({
      id: 'ctrl-stream-gap',
      label: 'Pitch Gap (A → B)',
      min: 1,
      max: 18,
      step: 1,
      value: params.semitones,
      format: (v) => `${v} semitones`,
      onInput: (v) => setParam({ semitones: v })
    }).wrap);

    controlsMount.appendChild(makeRangeControl({
      id: 'ctrl-stream-rate',
      label: 'Tempo (Notes/sec)',
      min: 3,
      max: 14,
      step: 0.5,
      value: params.rate,
      format: (v) => `${v.toFixed(1)} / s`,
      onInput: (v) => setParam({ rate: v })
    }).wrap);
  }
}

function drawFrame(now) {
  const minInterval = reducedMotion.matches ? 125 : 33;
  if (now - lastFrameAt >= minInterval) {
    lastFrameAt = now;
    renderOnce();

    const state = getActiveState();
    if (state && state.id === 'zeno' && zenoSliderRef && state.autoClimb) {
      zenoSliderRef.value = String(Math.round(state.pixels));
      zenoReadoutRef.textContent = `${Math.round(state.pixels).toLocaleString()} px`;
      exhibitParams.zeno.pixels = state.pixels;
    } else if (state && state.id === 'rhythm-to-pitch' && rhythmSpeedSliderRef && state.autoAccel) {
      const sliderPos = ((Math.log2(Math.max(1.5, state.rateHz)) - Math.log2(1.5)) / (Math.log2(240) - Math.log2(1.5))) * 100;
      rhythmSpeedSliderRef.value = String(Math.min(100, Math.max(0, sliderPos)).toFixed(1));
      rhythmSpeedReadoutRef.textContent = state.rateHz < 20
        ? `${state.rateHz.toFixed(1)} Hz (${Math.round(state.rateHz * 60)} BPM)`
        : `${Math.round(state.rateHz)} Hz (PITCH)`;
    }
  }

  if (isPlaying()) {
    rafId = requestAnimationFrame(drawFrame);
  } else {
    rafId = null;
  }
}

function startCurrent() {
  if (!selectedExhibit) return;
  startIllusion(selectedExhibit.id, exhibitParams[selectedExhibit.id]);
  updatePlayButton();
  announce(`Playing ${selectedExhibit.title}`);
  if (!rafId) {
    lastFrameAt = 0;
    rafId = requestAnimationFrame(drawFrame);
  }
}

function stopCurrent() {
  stopIllusion();
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  updatePlayButton();
  renderOnce();
  if (selectedExhibit) announce(`Stopped ${selectedExhibit.title}`);
}

function renderNavAndPager() {
  exhibitListEl.replaceChildren();
  let activeNavEl = null;
  for (const ex of EXHIBITS) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'exhibit-btn';
    a.href = `${BASE_PATH}${ex.slug}/`;
    a.dataset.route = ex.slug;
    a.textContent = ex.short;
    if (selectedExhibit && ex.id === selectedExhibit.id) {
      a.setAttribute('aria-current', 'page');
      activeNavEl = a;
    }
    li.appendChild(a);
    exhibitListEl.appendChild(li);
  }
  if (activeNavEl && exhibitListEl.scrollWidth > exhibitListEl.clientWidth) {
    activeNavEl.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  if (pagerEl && selectedExhibit) {
    pagerEl.replaceChildren();
    const idx = EXHIBITS.findIndex((ex) => ex.id === selectedExhibit.id);
    const prev = idx > 0 ? EXHIBITS[idx - 1] : null;
    const next = idx < EXHIBITS.length - 1 ? EXHIBITS[idx + 1] : null;

    if (prev) {
      const prevLink = document.createElement('a');
      prevLink.className = 'pager-link pager-prev';
      prevLink.href = `${BASE_PATH}${prev.slug}/`;
      prevLink.dataset.route = prev.slug;
      prevLink.textContent = `← Prev: ${prev.short}`;
      pagerEl.appendChild(prevLink);
    }

    const hubLink = document.createElement('a');
    hubLink.className = 'pager-link pager-hub';
    hubLink.href = BASE_PATH;
    hubLink.dataset.route = '';
    hubLink.textContent = 'All Illusions';
    pagerEl.appendChild(hubLink);

    if (next) {
      const nextLink = document.createElement('a');
      nextLink.className = 'pager-link pager-next';
      nextLink.href = `${BASE_PATH}${next.slug}/`;
      nextLink.dataset.route = next.slug;
      nextLink.textContent = `Next: ${next.short} →`;
      pagerEl.appendChild(nextLink);
    }
  }
}

function applyRoute(slug) {
  const target = slug ? EXHIBITS.find((ex) => ex.slug === slug) : null;
  const wasPlaying = isPlaying();

  if (!target) {
    // Hub directory view (/illusions/)
    if (wasPlaying) stopCurrent();
    selectedExhibit = null;
    hubView.hidden = false;
    workbenchView.hidden = true;
    backToHubLink.hidden = true;
    if (backToRoot) backToRoot.hidden = false;
    masterControlsEl.hidden = true;
    document.title = 'Audio Illusions Workbench | myles.dev';
    return;
  }

  // Exhibit workbench view (/illusions/<slug>/)
  if (wasPlaying) stopIllusion();
  selectedExhibit = target;
  hubView.hidden = true;
  workbenchView.hidden = false;
  backToHubLink.hidden = false;
  if (backToRoot) backToRoot.hidden = true;
  masterControlsEl.hidden = false;

  document.title = `${target.title} | Audio Illusions | myles.dev`;
  titleEl.textContent = target.title;
  taglineEl.textContent = target.tagline;
  scienceEl.textContent = target.science;
  if (creatorEl) creatorEl.textContent = `Attributed to: ${target.creator}`;
  if (historyEl) historyEl.textContent = target.history;
  if (refsEl) {
    refsEl.replaceChildren();
    for (const ref of (target.references || [])) {
      const li = document.createElement('li');
      if (ref.url) {
        const a = document.createElement('a');
        a.href = ref.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `${ref.label} `;
        const arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '↗';
        const sr = document.createElement('span');
        sr.className = 'visually-hidden';
        sr.textContent = ' (opens in a new tab)';
        a.append(arrow, sr);
        li.appendChild(a);
      } else {
        li.textContent = ref.label;
      }
      refsEl.appendChild(li);
    }
  }

  renderNavAndPager();
  renderControls();

  if (wasPlaying) {
    startCurrent();
  } else {
    updatePlayButton();
    renderOnce();
  }
}

function navigateTo(slug, { push = true } = {}) {
  const targetPath = slug ? `${BASE_PATH}${slug}/` : BASE_PATH;
  if (push && window.location.pathname !== targetPath) {
    history.pushState({ slug: slug || null }, '', targetPath);
  }

  const updateDom = () => {
    applyRoute(slug || null);
    if (push) window.scrollTo(0, 0);
  };
  if (document.startViewTransition && !reducedMotion.matches) {
    document.startViewTransition(updateDom);
  } else {
    updateDom();
  }
}

// Intercept internal SPA links (preserving modifier clicks / open-in-new-tab)
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  const link = e.target.closest('a[data-route]');
  if (!link) return;
  e.preventDefault();
  navigateTo(link.dataset.route || null, { push: true });
});

window.addEventListener('popstate', () => {
  navigateTo(slugFromLocation(), { push: false });
});

playBtn.addEventListener('click', () => {
  if (isPlaying()) stopCurrent();
  else startCurrent();
});

volumeSlider.addEventListener('input', () => {
  const pct = Number(volumeSlider.value);
  volumeReadout.textContent = `${pct}%`;
  setMasterVolume(pct / 100);
});

// Wheel interaction on CRT frame drives Zeno Riser just like myles.dev
crtFrame.addEventListener('wheel', (e) => {
  if (!selectedExhibit || selectedExhibit.id !== 'zeno' || !isPlaying()) return;
  e.preventDefault();
  triggerIllusion('scroll', e.deltaY);
  const state = getActiveState();
  if (state && zenoSliderRef) {
    exhibitParams.zeno.pixels = state.pixels;
    zenoSliderRef.value = String(Math.round(state.pixels));
    zenoReadoutRef.textContent = `${Math.round(state.pixels).toLocaleString()} px`;
  }
}, { passive: false });

// Keyboard shortcuts: Space to toggle Play/Stop, 1-9 to jump exhibits with ZERO reload
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (e.code === 'Space' && selectedExhibit && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault();
    if (isPlaying()) stopCurrent();
    else startCurrent();
  } else if (e.key >= '1' && e.key <= String(EXHIBITS.length)) {
    const idx = Number(e.key) - 1;
    const target = EXHIBITS[idx];
    if (target && (!selectedExhibit || target.id !== selectedExhibit.id)) {
      navigateTo(target.slug, { push: true });
    }
  }
});

window.addEventListener('pagehide', () => {
  stopCurrent();
});

// Initial route mount (zero reload!)
applyRoute(slugFromLocation());
