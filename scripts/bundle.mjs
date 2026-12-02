// Builds a single self-contained HTML file (JS, CSS and fonts inlined).
//   node scripts/bundle.mjs                 -> dist/exploding-pool.html   (open straight from disk)
//   node scripts/bundle.mjs --fragment out  -> an html fragment (no doctype/head/body) for embedding
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const fragIdx = args.indexOf('--fragment');
const fragmentOut = fragIdx >= 0 ? args[fragIdx + 1] : null;

const bundle = await build({
  entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'esm', minify: true, write: false, target: 'es2022', legalComments: 'none',
});
const worker = await build({ entryPoints: [join(root, 'src/ai/aiWorker.js')], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', legalComments: 'none' });
const workerSrc = worker.outputFiles[0].text;
const esc = (t) => t.replace(/<\/script/gi, '<\\/script');
// the music and sound effects ride along as base64, so the single file never streams audio from anywhere
const audioDir = join(root, 'assets/audio');
const audio = {};
for (const f of readdirSync(audioDir)) if (/\.(wav|mp3)$/.test(f)) audio[f] = readFileSync(join(audioDir, f)).toString('base64');
const titleArt = 'data:image/webp;base64,' + readFileSync(join(root, 'assets/title/title-burst.webp')).toString('base64');
const js = `globalThis.__EP_AUDIO=${JSON.stringify(audio)};\nglobalThis.__EP_TITLE=${JSON.stringify(titleArt)};\n` + `globalThis.__RAILCLUB_AI_WORKER_SRC=${esc(JSON.stringify(workerSrc))};\n` + esc(bundle.outputFiles[0].text);

const font = (f) => `data:font/${f.endsWith('.ttf') ? 'ttf' : 'woff2'};base64,${readFileSync(join(root, 'assets/fonts', f)).toString('base64')}`;
const css = readFileSync(join(root, 'src/ui/style.css'), 'utf8')
  .replace(/url\("\.\.\/\.\.\/assets\/fonts\/([^"]+)"\)/g, (_, f) => `url("${font(f)}")`);

const src = readFileSync(join(root, 'index.html'), 'utf8');
const body = src.slice(src.indexOf('<body>') + 6, src.indexOf('</body>'))
  .replace(/<script[^>]*src=[^>]*><\/script>/g, '')
  .trim();

if (fragmentOut) {
  const frag = `<title>Exploding Pool</title>\n<style>:root{color-scheme:dark}\n${css}</style>\n${body}\n<script type="module">${js}</script>\n`;
  mkdirSync(dirname(fragmentOut), { recursive: true });
  writeFileSync(fragmentOut, frag);
  console.log(`fragment -> ${fragmentOut} (${(frag.length / 1024).toFixed(0)} KB)`);
} else {
  const html = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">\n<meta name="theme-color" content="#070a09">\n<title>Exploding Pool</title>\n<style>:root{color-scheme:dark}\n${css}</style>\n</head>\n<body>\n${body}\n<script type="module">${js}</script>\n</body>\n</html>\n`;
  const out = join(root, 'dist/exploding-pool.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  if (existsSync(join(audioDir, 'CREDITS.md'))) copyFileSync(join(audioDir, 'CREDITS.md'), join(dirname(out), 'CREDITS.md'));     // the credits travel with the build
  console.log(`dist/exploding-pool.html (${(html.length / 1024).toFixed(0)} KB)`);
}
