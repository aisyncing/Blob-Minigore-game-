import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

mkdirSync('dist', { recursive: true });
const template = readFileSync('src/template.html', 'utf8');

// Each entry becomes (a) an artifact fragment for publishing and (b) a standalone page to open locally.
const entries = [
  { name: 'lab',  src: 'src/lab/main.js',  css: 'src/style.css', title: 'Blob Shooter Lab', fragment: 'dist/game.html',          full: 'dist/index.html', minify: false },
  { name: 'hero', src: 'src/hero/main.js', css: 'src/hero/hero.css', title: 'Blob Shooter', fragment: 'dist/hero-artifact.html', full: 'dist/hero.html',  minify: true },
  { name: 'hero-fire', src: 'src/hero/main.js', css: 'src/hero/hero.css', title: 'Blob Shooter (flamethrower preview)', fragment: 'dist/hero-fire-artifact.html', full: 'dist/hero-fire-preview.html', minify: true, fire: true },   // the same game with the new realistic flamethrower switched on, for approval
];
for (const e of entries) {
  const out = await build({ entryPoints: [e.src], bundle: true, format: 'esm', minify: e.minify, write: false, target: 'es2022', legalComments: 'none', define: { __FIRE__: e.fire ? 'true' : 'false' }, plugins: e.fire ? [] : [{ name: 'no-flame', setup(b) { b.onResolve({ filter: /engine\/flame\.js$/ }, () => ({ path: resolve('src/engine/flame.stub.js') })); } }], loader: { '.glb': 'binary', '.webp': 'dataurl', '.png': 'dataurl' } });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const page = template.replace('Blob Shooter Lab', e.title).replace('/*__CSS__*/', () => readFileSync(e.css, 'utf8')).replace('/*__JS__*/', () => js);
  writeFileSync(e.fragment, page);
  writeFileSync(e.full, '<!doctype html><html lang="en"><head><meta charset="utf-8">' + page + '</body></html>');
  console.log('built', e.name, Math.round(page.length / 1024) + ' KB');
}
