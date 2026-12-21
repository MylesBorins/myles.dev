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
export const EXHIBITS = [
  {
    id: 'zeno',
    slug: 'zeno-riser',
    num: '01 // ZENO\'S PARADOX',
    short: '1. Zeno\'s Paradox',
    title: 'Zeno\'s Pitch Paradox (myles.dev)',
    tagline: '10 hard-clipped square waves climbing linearly against logarithmic pitch.',
    hint: 'SCROLL OVER THE STAGE OR TOGGLE HARD-CLIP TO HEAR THE SECRET CRUNCH',
    glyph: '═███▀▀███══███▀▀███═  +0.01 Hz/px',
    cardCopy: 'Ten hard-clipped square waves climbing linearly against logarithmic pitch so each octave takes 2x more scrolling.',
    headphones: false,
    defaults: { pixels: 0, autoClimb: true, hardClip: true },
    science:
      'Like Zeno\'s dichotomy paradox in pitch space, ten square waves spaced 0.1111 Hz apart climb at a flat +0.01 Hz per pixel. Because human pitch is logarithmic, every octave takes twice as much scrolling as the last (4k, 8k, 16k, 32k px) — so it feels endlessly rising while hard-clipping and 1 Hz phase beating morph the crunch.'
  },
  {
    id: 'shepard',
    slug: 'shepard-risset',
    num: '02 // SHEPARD-RISSET',
    short: '2. Shepard-Risset',
    title: 'Shepard-Risset Glissando & Scale',
    tagline: 'Sample-accurate 9-octave sine stack gliding endlessly under a fixed Gaussian bell.',
    hint: 'COMPARE CONTINUOUS GLISSANDO VS 12-STEP SCALE, ASCENDING OR DESCENDING',
    glyph: '_..▄▆█▆▄.._  9 octaves @ 311Hz',
    cardCopy: 'Sample-accurate AudioWorklet sine stack gliding endlessly under a fixed Gaussian bell curve with zero wrap clicks.',
    headphones: false,
    defaults: { mode: 'glissando', direction: 1, rate: 0.08 },
    science:
      'Nine pure sine waves spaced exactly one octave apart (13.75 Hz to 7,040 Hz) glide continuously inside a sample-accurate AudioWorklet with per-partial phase accumulation. A fixed Gaussian loudness envelope centered at 311 Hz keeps the spectral centroid stationary while partials vanish silently at one edge and re-enter at the other.'
  },
  {
    id: 'rhythm-to-pitch',
    slug: 'rhythm-to-pitch',
    num: '03 // POLYRHYTHM -> CHORD',
    short: '3. Rhythm -> Pitch',
    title: 'Rhythm -> Pitch Continuum (Polyrhythm becomes a Chord)',
    tagline: 'Speed up a 3:2 polyrhythm past 20 clicks/sec and hear individual beats fuse into a musical chord!',
    hint: 'DRAG THE SPEED SLIDER PAST 20 Hz -- ZERO SYNTH CHEAT, PURE 1.5ms IMPULSES!',
    glyph: '│   │   │ -> ││││││ -> ▀▄█▀▄█ 3:2',
    cardCopy: 'Speed up a 3:2 (or 5:4) polyrhythm until the clicks cross 20 Hz and literally transform into a musical chord before your ears.',
    headphones: false,
    defaults: { rateHz: 2.5, ratioNum: 3, ratioDen: 2, autoAccel: true },
    science:
      'Rhythm and harmony are the exact same physical phenomenon separated only by speed. Two identical 1.5 ms impulse trains clicking in a 3:2 polyrhythm sound like two drums below ~15 Hz, blur into a low buzz around 20 Hz, and fuse into a genuine Perfect Fifth chord (or Major Third at 5:4!) above 40 Hz — with zero synthetic sine-wave crossfade.'
  },
  {
    id: 'risset-rhythm',
    slug: 'risset-rhythm',
    num: '04 // ACCELERANDO',
    short: '4. Risset Rhythm',
    title: 'Risset Rhythm (Endless Accelerando)',
    tagline: 'Sample-accurate self-similar beat layers that rush faster forever without ever getting faster.',
    hint: 'LISTEN 5 SECONDS TO FEEL IT RUSH -- CLICK "SOLO 1 LAYER" TO REVEAL THE TRICK!',
    glyph: '(( ( + ) ))  1x 2x 4x 8x 16x >>>',
    cardCopy: 'Five sample-locked rhythmic octaves under a tight Gaussian bell that feel like a runaway train accelerating forever.',
    headphones: false,
    defaults: { direction: 1, speed: 4.0, pattern: 'pulse', solo: false },
    science:
      'Five sample-locked copies of the exact same rhythm run simultaneously at 1x, 2x, 4x, 8x, and 16x speed under a tight Gaussian loudness bell centered at 130 BPM. Because every beat of a slower layer lands on the exact same microsecond as every second beat of the layer above it, your brain fuses them into one beat that accelerates forever — toggle "Solo 1 Layer" to hear a single layer fade out and restart!'
  },
  {
    id: 'tritone',
    slug: 'tritone-paradox',
    num: '05 // DIANA DEUTSCH',
    short: '5. Tritone Paradox',
    title: 'The Tritone Paradox (Diana Deutsch)',
    tagline: 'Two tones a half-octave apart — log UP vs DOWN across all 12 keys to map your brain!',
    hint: 'PLAY EACH KEY AND CLICK "I HEARD UP" OR "I HEARD DOWN" TO MAP YOUR FLIP POINT',
    glyph: '[ A ]  ======>  [ D# ]  UP or DOWN?',
    cardCopy: 'Two Shepard tones a half-octave apart — half of listeners swear it goes up, half swear it goes down. Map all 12 keys.',
    headphones: false,
    defaults: { pitchClass: 9, loop: true },
    science:
      'Because Shepard tones contain every octave equally under a fixed spectral envelope, jumping by an exact tritone (6 semitones — half an octave) is physically neither up nor down. Your brain resolves the ambiguity using an internal pitch template often shaped by your native dialect and vocal range.'
  },
  {
    id: 'streaming',
    slug: 'auditory-streaming',
    num: '06 // FISSION',
    short: '6. Streaming',
    title: 'Auditory Streaming / Fission (Galloping Illusion)',
    tagline: 'One galloping melody suddenly snaps into two separate simultaneous rhythms.',
    hint: 'SLIDE TEMPO OR PITCH GAP UP UNTIL THE GALLOP FRACTURES IN TWO',
    glyph: '█ / █ \\ █  -->  █─█─█  /  █───█',
    cardCopy: 'One galloping A-B-A melody suddenly fractures in your brain into two separate simultaneous rhythms as speed or pitch gap rises.',
    headphones: false,
    defaults: { rate: 5.5, semitones: 4 },
    science:
      'A repeating A-B-A-(rest) pattern sounds like a single galloping rhythm when A and B are close in pitch or slow. Increase the pitch separation or speed and your auditory system can no longer bind them together, snapping the sequence into two independent streams: A-A-A- and -B---B-.'
  }
];
