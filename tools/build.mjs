// Bundles everything (code, CSS, PNGs) into one dist/index.html that opens with a double-click.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';

const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false });
const assets = {};
for (const f of readdirSync('assets/garments').filter((f) => /\.(png|webp)$/.test(f)))
  assets[`assets/garments/${f}`] = `data:image/${f.split('.').pop()};base64,` + readFileSync(`assets/garments/${f}`).toString('base64');
const html = readFileSync('index.html', 'utf8')
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>${readFileSync('style.css', 'utf8')}</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () =>
    `<script>window.__ASSETS__=${JSON.stringify(assets)}</script>\n<script>${r.outputFiles[0].text}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log('dist/index.html', (html.length / 1e6).toFixed(1), 'MB');
