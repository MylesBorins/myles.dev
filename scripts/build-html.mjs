import fs from 'node:fs/promises';
import path from 'node:path';
import { minify } from 'html-minifier-terser';

const config = JSON.parse(await fs.readFile('.htmlminrc.json', 'utf8'));

async function walkHtml(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await walkHtml(full));
    } else if (entry.name.endsWith('.html')) {
      files.push(full);
    }
  }
  return files;
}

const htmlFiles = await walkHtml('public');
for (const src of htmlFiles) {
  const rel = path.relative('public', src);
  const dest = path.join('dist', rel);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const raw = await fs.readFile(src, 'utf8');
  const out = await minify(raw, config);
  await fs.writeFile(dest, out, 'utf8');
}
