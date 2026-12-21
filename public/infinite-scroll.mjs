/*
Copyright 2021 Myles Borins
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
const content = document.getElementById('content');
const EASTER_EGG_LINE = 50; // Begins right after the first normal diamond
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const CRAWL_LINES = [
  { text: 'a long scroll ago, in a browser tab far away...' },
  { text: 'EPISODE ∞ — ZENO\'S PITCH PARADOX', bold: true },
  { text: 'if you scrolled this far, your ears are being tricked.' },
  { text: 'what you hear is not quite a shepard tone.' },
  { text: 'ten square waves, spaced 0.1111 hz apart,' },
  { text: 'climb linearly at 0.01 hz per pixel.' },
  { text: 'because human pitch is logarithmic,' },
  { text: 'each octave takes 2x more scrolling.' },
  { text: 'hard clipping & 1 hz phase beating' },
  { text: 'keep the crunchy sound alive.' },
  { text: '2.4 million pixels to the top.' },
  { text: 'until then, it climbs forever.' },
  { text: 'curious what else breaks your ears?' },
  { linkText: 'explore more audio illusions ->', href: './illusions/' }
];

let count = 0;
let easterEggInserted = false;
const crawlLineEls = [];
let pinnedLink = null;
let pinStartY = null;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function createMeasurer() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const bodyStyle = window.getComputedStyle(document.body);
  const basePx = parseFloat(bodyStyle.fontSize) || 16;
  const family = bodyStyle.fontFamily || 'sans-serif';

  return (text, remScale = 1, bold = false) => {
    if (!ctx) return text.length * basePx * remScale * 0.55;
    ctx.font = `${bold ? '700 ' : ''}${(basePx * remScale).toFixed(2)}px ${family}`;
    return ctx.measureText(text).width;
  };
}

function createParagraph(text, extraClass = 'diamond') {
  const p = document.createElement('p');
  p.className = extraClass;
  p.setAttribute('aria-hidden', 'true');
  p.textContent = text;
  return p;
}

function createFullWidthCrawl() {
  const fragment = document.createDocumentFragment();
  const measure = createMeasurer();
  const usableWidth = Math.max(280, window.innerWidth - 40);
  const dashPx1 = Math.max(4, measure('-', 1));
  const bracketPx1 = measure('<>', 1);
  const fullDashes = Math.max(28, Math.floor((usableWidth - bracketPx1) / dashPx1));

  // 1. Smooth organic wave swelling from <> all the way out to the full screen width
  const rampSteps = 34;
  let prevDashes = -1;
  for (let i = 1; i <= rampSteps; i++) {
    const t = i / rampSteps;
    // Gentle ease-in swell so it naturally expands beyond 25 dashes to full width
    const eased = 0.25 * t + 0.75 * (t * t);
    const dashes = Math.max(prevDashes + 1, Math.round(eased * fullDashes));
    if (dashes > fullDashes) break;
    prevDashes = dashes;
    fragment.appendChild(createParagraph(`<${'-'.repeat(dashes)}>`, 'diamond wave-full'));
  }
  if (prevDashes < fullDashes) {
    fragment.appendChild(createParagraph(`<${'-'.repeat(fullDashes)}>`, 'diamond wave-full'));
  }

  // 2. Story lines start at full screen width & larger type, then taper cleanly
  //    into a crisp, perfectly symmetric narrowing ASCII funnel (zero wrapping!)
  const textItems = CRAWL_LINES.filter((item) => !item.linkText);
  const linkItem = CRAWL_LINES.find((item) => item.linkText);

  // Measure the link width so the funnel narrows cleanly down to meet it
  const minTargetPx = Math.min(usableWidth * 0.9, Math.max(usableWidth * 0.34, measure(`<---- [ ${linkItem.linkText} ] ----> `, 1, true)));

  textItems.forEach((item, idx) => {
    const t = textItems.length > 1 ? idx / (textItems.length - 1) : 1;
    // Smooth font taper: 1.25rem at wide top -> 0.92rem at tapered end
    let fontRem = 1.25 - t * 0.33;
    const targetPx = usableWidth - t * (usableWidth - minTargetPx);

    // Guarantee exact 1-line fit even on narrow mobile screens
    const rawTextPx = measure(`<-- ${item.text} -->`, fontRem, Boolean(item.bold));
    if (rawTextPx > usableWidth) {
      fontRem *= (usableWidth / rawTextPx) * 0.96;
    }

    const corePx = measure(`< ${item.text} >`, fontRem, Boolean(item.bold));
    const dashPx = Math.max(4, measure('-', fontRem, Boolean(item.bold)));
    const remainingPx = Math.max(0, targetPx - corePx);
    const sideDashes = Math.max(2, Math.floor(remainingPx / (2 * dashPx)));
    const side = '-'.repeat(sideDashes);

    const p = document.createElement('p');
    p.className = 'crawl-line';
    if (item.bold) p.classList.add('crawl-title');
    p.style.fontSize = `${fontRem.toFixed(3)}rem`;
    p.textContent = `<${side} ${item.text} ${side}>`;

    crawlLineEls.push(p);
    fragment.appendChild(p);
  });

  // 3. Pinned wave-riding link right at the narrow tip of the funnel
  if (linkItem) {
    const p = document.createElement('p');
    p.className = 'crawl-line crawl-link-line';
    p.dataset.isLink = 'true';

    const baseDashes = 4;
    const side = '-'.repeat(baseDashes);

    const inner = document.createElement('span');
    inner.className = 'crawl-link-inner';

    const leftText = document.createTextNode(`<${side} [ `);
    const a = document.createElement('a');
    a.className = 'illusions-link';
    a.href = linkItem.href;
    a.textContent = linkItem.linkText;
    const rightText = document.createTextNode(` ] ${side}>`);

    inner.append(leftText, a, rightText);
    p.appendChild(inner);

    pinnedLink = {
      el: p,
      inner,
      leftText,
      rightText,
      baseDashes
    };

    crawlLineEls.push(p);
    fragment.appendChild(p);
  }

  // 4. Smoothly taper back down from the link width to <> before normal diamonds resume
  const tailStart = Math.max(10, Math.round(minTargetPx / dashPx1 * 0.45));
  for (let d = tailStart; d >= 1; d -= 2) {
    fragment.appendChild(createParagraph(`<${'-'.repeat(d)}>`, 'diamond'));
  }

  return fragment;
}

function updateCrawl() {
  if (!crawlLineEls.length) return;

  const vh = window.innerHeight || 1;
  const isReduced = reducedMotion.matches;

  for (const el of crawlLineEls) {
    const rect = el.getBoundingClientRect();
    const isLink = el.dataset.isLink === 'true';

    if (isLink && pinnedLink) {
      const isPinned = rect.top <= 1;
      el.classList.toggle('is-pinned', isPinned);

      if (isReduced) {
        pinnedLink.inner.style.opacity = '1';
        pinnedLink.inner.style.transform = '';
        continue;
      }

      if (isPinned) {
        if (pinStartY === null) {
          pinStartY = window.scrollY;
        }
        const delta = Math.max(0, window.scrollY - pinStartY);
        const wave = 0.5 * (1 - Math.cos((Math.PI * delta) / 900));
        const bobY = wave * 18;
        const maxExtra = window.innerWidth < 520 ? 3 : (window.innerWidth < 760 ? 7 : 12);
        const dashCount = Math.round(pinnedLink.baseDashes + wave * maxExtra);
        const dashes = '-'.repeat(dashCount);

        pinnedLink.leftText.textContent = `<${dashes} [ `;
        pinnedLink.rightText.textContent = ` ] ${dashes}>`;
        pinnedLink.inner.style.opacity = '1';
        pinnedLink.inner.style.transform = `translate3d(0, ${bobY.toFixed(1)}px, 0)`;
      } else {
        pinStartY = null;
        const dashes = '-'.repeat(pinnedLink.baseDashes);
        pinnedLink.leftText.textContent = `<${dashes} [ `;
        pinnedLink.rightText.textContent = ` ] ${dashes}>`;

        const centerNorm = (rect.top + rect.height * 0.5) / vh;
        const enterP = clamp((0.94 - centerNorm) / 0.14, 0, 1);
        pinnedLink.inner.style.opacity = enterP.toFixed(3);
        pinnedLink.inner.style.transform = `translate3d(0, ${((1 - enterP) * 8).toFixed(1)}px, 0)`;
      }
      continue;
    }

    if (isReduced) {
      el.style.opacity = '1';
      el.style.transform = '';
      continue;
    }

    // Gentle bottom reveal — stays 100% flat, crisp & readable once on screen
    const centerNorm = (rect.top + rect.height * 0.5) / vh;
    const enterP = clamp((0.94 - centerNorm) / 0.14, 0, 1);
    el.style.opacity = enterP.toFixed(3);
    el.style.transform = `translate3d(0, ${((1 - enterP) * 8).toFixed(1)}px, 0)`;
  }
}

function step(i, maxWidth = 50) {
  const halfWidth = Math.floor(maxWidth / 2);
  const j = i % maxWidth;
  const k = i % halfWidth;
  const width = j === k ? k : halfWidth - k;
  return '-'.repeat(width);
}

function appendLines(lines = 1) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < lines; i++) {
    if (!easterEggInserted && count === EASTER_EGG_LINE) {
      fragment.appendChild(createFullWidthCrawl());
      easterEggInserted = true;
    }
    fragment.appendChild(createParagraph(`<${step(count)}>`));
    count++;
  }
  content.appendChild(fragment);
  updateCrawl();
}

function stepScroll() {
  appendLines(1);
}

function ensureScrollRunway(bufferScreens = 1.5, batchSize = 25) {
  if (!content || content.hidden) return;
  let guard = 0;
  const threshold = window.innerHeight * bufferScreens;
  while (
    document.documentElement.scrollHeight - (window.scrollY + window.innerHeight) < threshold &&
    guard < 10
  ) {
    appendLines(batchSize);
    guard++;
  }
  updateCrawl();
}

function initScroll() {
  content.hidden = false;
  content.classList.add('active');
  appendLines(40);
  ensureScrollRunway();
}

export {
  initScroll,
  stepScroll,
  ensureScrollRunway,
  updateCrawl
};
