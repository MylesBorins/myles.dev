import fs from 'node:fs/promises';
import path from 'node:path';
import { EXHIBITS } from '../public/illusions/exhibits.mjs';

function esc(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderRefs(references = []) {
  return references.map((ref) => (ref.url
    ? `            <li><a href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">${esc(ref.label)} <span aria-hidden="true">↗</span><span class="visually-hidden"> (opens in a new tab)</span></a></li>`
    : `            <li>${esc(ref.label)}</li>`)).join('\n');
}

function renderHubCards() {
  return EXHIBITS.map((ex) => `          <li>
            <a class="hub-card" href="/illusions/${ex.slug}/" data-route="${ex.slug}">
              <span class="hub-num">${esc(ex.num)}</span>
              <h2>${esc(ex.title)}</h2>
              <pre class="hub-glyph" aria-hidden="true">${esc(ex.glyph)}</pre>
              <p>${esc(ex.cardCopy)}</p>
              <span class="hub-cta">OPEN LAB -&gt;</span>
            </a>
          </li>`).join('\n');
}

function renderPage(exhibit = null) {
  const isSubpage = Boolean(exhibit);
  const assetPrefix = '/illusions/';
  const rootHref = '/';
  const hubHref = '/illusions/';

  const pageTitle = isSubpage
    ? `${exhibit.title} | Audio Illusions | myles.dev`
    : 'Audio Illusions Workbench | myles.dev';
  const description = isSubpage
    ? exhibit.cardCopy
    : 'Six pure Web Audio psychoacoustic illusions with real-time ASCII art visualizations.';
  const canonical = isSubpage
    ? `https://myles.dev/illusions/${exhibit.slug}/`
    : 'https://myles.dev/illusions/';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(pageTitle)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:title" content="${esc(pageTitle)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="https://myles.dev/images/illusions-og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Audio Illusions Workbench on myles.dev showing ASCII visualizers for Zeno's Pitch Paradox and Shepard-Risset Bell">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:url" content="${esc(canonical)}">
  <meta name="twitter:title" content="${esc(pageTitle)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="https://myles.dev/images/illusions-og.png">
  <meta name="twitter:image:alt" content="Audio Illusions Workbench on myles.dev showing ASCII visualizers for Zeno's Pitch Paradox and Shepard-Risset Bell">
  <meta name="color-scheme" content="light dark">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Comic+Neue:wght@400;700&display=swap" rel="stylesheet">
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&amp;text=%20%21%22%23%24%25%26%27%28%29%2A%2B%2C-.%2F0123456789%3A%3B%3C%3D%3E%3F%40ABCDEFGHIJKLMNOPQRSTUVWXYZ%5B%5C%5D%5E_%60abcdefghijklmnopqrstuvwxyz%7B%7C%7D~%C2%B7%E2%94%80%E2%94%82%E2%94%8C%E2%94%90%E2%94%94%E2%94%98%E2%94%9C%E2%94%A4%E2%94%B4%E2%94%BC%E2%95%90%E2%95%91%E2%96%80%E2%96%81%E2%96%82%E2%96%83%E2%96%84%E2%96%85%E2%96%86%E2%96%87%E2%96%88%E2%96%91&amp;display=swap" rel="stylesheet">
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="${assetPrefix}index.css">
  <link rel="modulepreload" href="${assetPrefix}index.mjs">
</head>
<body${isSubpage ? ` data-exhibit="${exhibit.id}"` : ''}>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <a id="back-to-hub" class="back-link" href="${hubHref}" data-route=""${isSubpage ? '' : ' hidden'}>← All Illusions</a>
        <a id="back-to-root" class="back-link" href="${rootHref}"${isSubpage ? ' hidden' : ''}>← myles.dev</a>
        <h1>AUDIO ILLUSIONS WORKBENCH</h1>
      </div>
      <div id="master-controls" class="master-controls"${isSubpage ? '' : ' hidden'}>
        <label for="master-volume">VOL <span id="volume-readout">70%</span></label>
        <input id="master-volume" type="range" min="0" max="100" value="70">
      </div>
    </header>

    <main>
      <div id="hub-view" class="hub"${isSubpage ? ' hidden' : ''}>
        <nav aria-label="Audio illusion exhibits">
          <ul class="hub-grid">
${renderHubCards()}
          </ul>
        </nav>
      </div>

      <div id="workbench-view" class="workbench"${isSubpage ? '' : ' hidden'}>
        <nav class="exhibit-nav" aria-label="Audio illusions">
          <ul id="exhibit-list" class="exhibit-list"></ul>
        </nav>

        <section class="exhibit-header">
          <div>
            <h2 id="exhibit-title">${isSubpage ? esc(exhibit.title) : ''}</h2>
            <p id="exhibit-tagline" class="tagline">${isSubpage ? esc(exhibit.tagline) : ''}</p>
          </div>
          <div class="transport">
            <button id="play-btn" class="play-btn" type="button">▶ PLAY</button>
          </div>
        </section>

        <div id="crt-frame" class="crt-frame">
          <pre id="ascii-stage" class="ascii-stage" aria-hidden="true"></pre>
          <p id="sr-status" class="visually-hidden" aria-live="polite"></p>
        </div>

        <section class="panel" aria-label="Synth controls">
          <h3 class="panel-heading">CONTROLS</h3>
          <div id="controls-mount" class="controls-grid"></div>
        </section>

        <section class="panel" aria-label="Psychoacoustic explanation">
          <h3 class="panel-heading">HOW YOUR BRAIN GETS TRICKED</h3>
          <p id="exhibit-science" class="science-copy">${isSubpage ? esc(exhibit.science) : ''}</p>
        </section>

        <section class="panel" aria-label="History and references">
          <h3 class="panel-heading">HISTORY &amp; ATTRIBUTION</h3>
          <p id="exhibit-creator" class="creator-line">${isSubpage ? `Attributed to: ${esc(exhibit.creator)}` : ''}</p>
          <p id="exhibit-history" class="science-copy">${isSubpage ? esc(exhibit.history) : ''}</p>
          <h4 class="refs-heading">REFERENCES</h4>
          <ul id="exhibit-refs" class="refs-list">
${isSubpage ? renderRefs(exhibit.references) : ''}
          </ul>
        </section>

        <nav id="pager" class="pager" aria-label="Exhibit pagination"></nav>
      </div>
    </main>

    <footer class="foot">
      <span>Synthesized live with Web Audio · Keys: <kbd>Space</kbd> Play/Stop, <kbd>1</kbd>–<kbd>6</kbd> Switch exhibit</span>
      <a href="https://github.com/mylesborins/myles.dev">Source on GitHub</a>
    </footer>
  </div>
  <script src="${assetPrefix}index.mjs" type="module"></script>
</body>
</html>
`;
}

// Write Hub index.html
await fs.writeFile('public/illusions/index.html', renderPage(null), 'utf8');

// Write each exhibit subpage
for (const ex of EXHIBITS) {
  const dir = path.join('public/illusions', ex.slug);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'index.html'), renderPage(ex), 'utf8');
}

console.log(`Generated hub + ${EXHIBITS.length} illusion subpages.`);
