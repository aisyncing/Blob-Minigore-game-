import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
// The game's fonts are embedded in the page (no network needed): SF Fedora (ShyFonts, noncommercial freeware, embedded unmodified) for titles,
// Josefin Sans (Kabel-like art deco geometric) for headers, Special Elite (typewriter) and Caveat (handwriting) for notes, Nunito Sans for body text.
const FONTS = [['SF Fedora', 400, 'SFFedora.ttf', 'truetype', 'font/ttf'], ['Josefin Sans', 700, 'josefin-700.woff2', 'woff2', 'font/woff2'], ['Special Elite', 400, 'special-elite-400.woff2', 'woff2', 'font/woff2'],
  ['Caveat', 700, 'caveat-700.woff2', 'woff2', 'font/woff2'], ['Nunito Sans', 400, 'nunito-400.woff2', 'woff2', 'font/woff2'], ['Nunito Sans', 700, 'nunito-700.woff2', 'woff2', 'font/woff2']];
const fontCss = () => FONTS.map(([fam, w, file, fmt, mime]) => `@font-face{font-family:'${fam}';font-weight:${w};font-style:normal;font-display:block;src:url(data:${mime};base64,${readFileSync('src/assets/fonts/' + file).toString('base64')}) format('${fmt}')}`).join('\n') + '\n';
const template = readFileSync('src/template.html', 'utf8');

// Each entry becomes (a) an artifact fragment for publishing and (b) a standalone page to open locally.
const entries = [
  { name: 'lab',  src: 'src/lab/main.js',  css: ['src/style.css'], title: 'Blob Shooter Lab', fragment: 'dist/game.html',          full: 'dist/index.html', minify: false },
  { name: 'hero', src: 'src/hero/main.js', css: ['src/hero/hero.css', 'src/hero/ui.css'], title: 'Blob Shooter', fragment: 'dist/hero-artifact.html', full: 'dist/hero.html',  minify: true },
];
for (const e of entries) {
  const out = await build({ entryPoints: [e.src], bundle: true, format: 'esm', minify: e.minify, write: false, target: 'es2022', legalComments: 'none', define: { __DEATH_STYLES__: 'true', __DEATH_LAB__: 'false' }, loader: { '.glb': 'binary', '.webp': 'dataurl', '.png': 'dataurl' } });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const page = template.replace('Blob Shooter Lab', e.title).replace('/*__CSS__*/', () => (e.name === 'hero' ? fontCss() : '') + e.css.map(f => readFileSync(f, 'utf8')).join('\n')).replace(e.name === 'hero' ? /<link rel="stylesheet" href="https:\/\/fonts[^>]*>\n?/ : '\0', '').replace('/*__JS__*/', () => js);
  writeFileSync(e.fragment, page);
  writeFileSync(e.full, '<!doctype html><html lang="en"><head><meta charset="utf-8">' + page + '</body></html>');
  console.log('built', e.name, Math.round(page.length / 1024) + ' KB');
}
