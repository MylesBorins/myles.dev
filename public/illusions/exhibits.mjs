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
    title: 'Zeno\'s Pitch Paradox',
    tagline: '10 hard-clipped square waves climbing linearly against logarithmic pitch.',
    hint: 'SCROLL OVER THE STAGE OR TOGGLE HARD-CLIP TO HEAR THE SECRET CRUNCH',
    glyph: '═███▀▀███══███▀▀███═  +0.01 Hz/px',
    cardCopy: 'Ten hard-clipped square waves climbing linearly against logarithmic pitch so each octave takes 2x more scrolling.',
    defaults: { pixels: 0, autoClimb: true, hardClip: true },
    science:
      'Like Zeno\'s dichotomy paradox in pitch space, ten square waves spaced 0.1111 Hz apart climb at a flat +0.01 Hz per pixel. Because human pitch is logarithmic, every octave takes twice as much scrolling as the last (4k, 8k, 16k, 32k px) — so it feels endlessly rising while hard-clipping and 1 Hz phase beating morph the crunch.',
    creator: 'Ernst Weber (1834) & Gustav Fechner (1860, logarithmic perception) · Zeno of Elea (~450 BCE, metaphor) · myles.dev (2019)',
    history:
      'There is no formal psychoacoustic effect named "Zeno\'s Pitch Paradox" — it\'s just a playful name for what happens when linear frequency meets the Weber-Fechner law (Ernst Weber, 1834; Gustav Fechner, 1860), which established that human pitch perception is logarithmic. In 2019, while trying to code a Shepard tone for myles.dev, Myles Borins wired ten slightly detuned Web Audio square waves linearly to scroll depth (+0.01 Hz/px). Because each octave requires doubling frequency, every octave takes twice as much scrolling as the last — echoing Zeno\'s dichotomy paradox (~450 BCE) in pitch space.',
    references: [
      {
        label: 'Weber–Fechner law — Logarithmic sensory scaling (Wikipedia)',
        url: 'https://en.wikipedia.org/wiki/Weber%E2%80%93Fechner_law'
      },
      {
        label: 'Huggett, N. — "Zeno\'s Paradoxes", Stanford Encyclopedia of Philosophy',
        url: 'https://plato.stanford.edu/entries/paradox-zeno/'
      },
      {
        label: 'Borins, M. (2019) — Original myles.dev Web Audio synth source on GitHub',
        url: 'https://github.com/mylesborins/myles.dev'
      }
    ]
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
    defaults: { mode: 'glissando', direction: 1, rate: 0.08 },
    science:
      'Nine pure sine waves spaced exactly one octave apart (13.75 Hz to 7,040 Hz) glide continuously inside a sample-accurate AudioWorklet with per-partial phase accumulation. A fixed Gaussian loudness envelope centered at 311 Hz keeps the spectral centroid stationary while partials vanish silently at one edge and re-enter at the other.',
    creator: 'Roger N. Shepard (1964, Bell Labs) · Jean-Claude Risset (1969, Bell Labs)',
    history:
      'Cognitive psychologist Roger Shepard first synthesized the discrete 12-step endless scale at Bell Labs in 1964, demonstrating that pitch has a circular dimension (chroma) separate from pitch height. French composer and physicist Jean-Claude Risset — also at Bell Labs — generalized it in 1969 into a smooth, continuous glissando, an effect later famously used in Super Mario 64\'s endless staircase and Hans Zimmer\'s score for Dunkirk.',
    references: [
      {
        label: 'Shepard, R. N. (1964). "Circularity in Judgments of Relative Pitch." J. Acoust. Soc. Am. 36(12), 2346–2353',
        url: 'https://doi.org/10.1121/1.1919362'
      },
      {
        label: 'Risset, J.-C. (1969). "Pitch control and pitch paradoxes demonstrated with computer-synthesized sounds." J. Acoust. Soc. Am. 46(1A), 88',
        url: 'https://doi.org/10.1121/1.1973626'
      },
      {
        label: 'Shepard tone — Overview & notable examples in music and film (Wikipedia)',
        url: 'https://en.wikipedia.org/wiki/Shepard_tone'
      }
    ]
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
    defaults: { rateHz: 2.5, ratioNum: 3, ratioDen: 2, autoAccel: true },
    science:
      'Rhythm and harmony are the exact same physical phenomenon separated only by speed. Two identical 1.5 ms impulse trains clicking in a 3:2 polyrhythm sound like two drums below ~15 Hz, blur into a low buzz around 20 Hz, and fuse into a genuine Perfect Fifth chord (or Major Third at 5:4!) above 40 Hz — with zero synthetic sine-wave crossfade.',
    creator: 'Robert Hooke (1681) · Félix Savart (1830) · Henry Cowell (1930) · Karlheinz Stockhausen (1957–60)',
    history:
      'Spinning toothed brass wheels built by Robert Hooke (1681) and refined by French physicist Félix Savart (1830) first showed that rapid mechanical clicks fuse into pitch. American composer Henry Cowell\'s New Musical Resources (1930) formalized the exact equivalence between polyrhythmic ratios and harmonic intervals (leading to the Rhythmicon with Léon Theremin), and Karlheinz Stockhausen\'s 1957 essay "...wie die Zeit vergeht..." and electronic work Kontakte (1959–60) made the rhythm-to-pitch threshold a cornerstone of electronic music.',
    references: [
      {
        label: 'Cowell, H. (1930). New Musical Resources. Alfred A. Knopf (Overview)',
        url: 'https://en.wikipedia.org/wiki/New_Musical_Resources'
      },
      {
        label: 'Stockhausen, K. (1957 / 1959–60). "...wie die Zeit vergeht..." & Kontakte (Overview)',
        url: 'https://en.wikipedia.org/wiki/Kontakte_(Stockhausen)'
      },
      {
        label: 'Savart wheel — Robert Hooke (1681) & Félix Savart (1830)',
        url: 'https://en.wikipedia.org/wiki/Savart_wheel'
      }
    ]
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
    defaults: { direction: 1, speed: 4.0, pattern: 'pulse', solo: false },
    science:
      'Five sample-locked copies of the exact same rhythm run simultaneously at 1x, 2x, 4x, 8x, and 16x speed under a tight Gaussian loudness bell centered at 130 BPM. Because every beat of a slower layer lands on the exact same microsecond as every second beat of the layer above it, your brain fuses them into one beat that accelerates forever — toggle "Solo 1 Layer" to hear a single layer fade out and restart!',
    creator: 'Jean-Claude Risset (1986)',
    history:
      'Building on his Shepard-Risset pitch glissando from Bell Labs, French composer and physicist Jean-Claude Risset described its temporal analog in 1986: applying the same bell-curve octave crossfade to tempo instead of frequency so a rhythm accelerates or decelerates endlessly in place. Computer music researcher Dan Stowell (2011) later formalized real-time analytical scheduling for eternal accelerando drum loops.',
    references: [
      {
        label: 'Risset, J.-C. (1986). "Pitch and rhythm paradoxes: Comments on \'Auditory paradox based on fractal waveform\'." J. Acoust. Soc. Am. 80(3), 961–962',
        url: 'https://doi.org/10.1121/1.393919'
      },
      {
        label: 'Stowell, D. (2011). "Scheduling and Composing with Risset Eternal Accelerando Rhythms." Proc. ICMC 2011, pp. 474–477'
      }
    ]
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
    defaults: { pitchClass: 9, loop: true },
    science:
      'Because Shepard tones contain every octave equally under a fixed spectral envelope, jumping by an exact tritone (6 semitones — half an octave) is physically neither up nor down. Your brain resolves the ambiguity using an internal pitch template often shaped by your native dialect and vocal range.',
    creator: 'Diana Deutsch (1986, UC San Diego)',
    history:
      'Cognitive psychologist Diana Deutsch discovered the tritone paradox in 1986 at the University of California, San Diego while studying Shepard tones. Defying the textbook assumption that transposing a melody preserves its direction, transposing a tritone pair flips whether a listener hears it ascend or descend — and Deutsch\'s landmark 1991 study showed that listeners\' flip points correlate with their native language and regional dialect (such as California vs. southern England).',
    references: [
      {
        label: 'Deutsch, D. (1986). "A musical paradox." Music Perception 3(3), 275–280',
        url: 'https://doi.org/10.2307/40285337'
      },
      {
        label: 'Deutsch, D. (1991). "The tritone paradox: An influence of language on music perception." Music Perception 8(4), 335–347',
        url: 'https://doi.org/10.2307/40285517'
      }
    ]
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
    defaults: { rate: 5.5, semitones: 4 },
    science:
      'A repeating A-B-A-(rest) pattern sounds like a single galloping rhythm when A and B are close in pitch or slow. Increase the pitch separation or speed and your auditory system can no longer bind them together, snapping the sequence into two independent streams: A-A-A- and -B---B-.',
    creator: 'George A. Miller & George A. Heise (1950) · Leon van Noorden (1975) · Albert S. Bregman (1990)',
    history:
      'As Albert Bregman notes in Auditory Scene Analysis (1990), Baroque composers like J.S. Bach were already exploiting this "implied polyphony" in solo violin and cello works to make one instrument sound like two interwoven voices. George A. Miller and George A. Heise (1950) first quantified the "trill threshold," Leon van Noorden\'s 1975 Eindhoven dissertation mapped the A-B-A-(rest) galloping coherence and fission boundaries, and Bregman unified the field in 1990.',
    references: [
      {
        label: 'Miller, G. A. & Heise, G. A. (1950). "The trill threshold." J. Acoust. Soc. Am. 22(5), 637–638',
        url: 'https://doi.org/10.1121/1.1906663'
      },
      {
        label: 'van Noorden, L. P. A. S. (1975). Temporal Coherence in the Perception of Tone Sequences (Ph.D. dissertation, TU Eindhoven)',
        url: 'https://doi.org/10.6100/IR152538'
      },
      {
        label: 'Bregman, A. S. (1990). Auditory Scene Analysis: The Perceptual Organization of Sound. MIT Press',
        url: 'https://doi.org/10.7551/mitpress/1486.001.0001'
      }
    ]
  }
];
