'use strict';
// Assemble tomapant.html from src/ and data/.
const fs = require('fs');
const path = require('path');
const { ROOT, CATS, loadCategory } = require('./datalib.js');

const problems = [];
const packed = {};
CATS.forEach((cat) => {
  const entries = loadCategory(cat, problems);
  packed[cat] = entries.map((e) => [e.canonical].concat(e.variants).join('=')).join('|');
});
if (problems.length) {
  problems.forEach((p) => console.error('! ' + p));
  console.error(`Build aborted: ${problems.length} data problem(s).`);
  process.exit(1);
}

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const peer = fs.readFileSync(path.join(ROOT, 'node_modules/peerjs/dist/peerjs.min.js'), 'utf8')
  .replace(/\/\/# sourceMappingURL=.*$/m, '');
const engine = read('src/engine.js');
const app = read('src/app.js');
const css = read('src/styles.css');
let html = read('src/template.html');

const dataJs = 'var TOMAPANT_DATA = ' + JSON.stringify(packed) + ';';
const b64 = (f) => fs.readFileSync(path.join(ROOT, 'src/fonts', f)).toString('base64');
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';
const face = (family, weight, file, range) => `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${weight};src:url(data:font/woff2;base64,${b64(file)}) format('woff2');unicode-range:${range}}`;
const fonts = [
  face('Baloo 2', '400 800', 'baloo-2-latin-wght-normal.woff2', LATIN),
  face('Baloo 2', '400 800', 'baloo-2-latin-ext-wght-normal.woff2', LATIN_EXT),
  face('Patrick Hand', '400', 'patrick-hand-latin-400-normal.woff2', LATIN),
  face('Patrick Hand', '400', 'patrick-hand-latin-ext-400-normal.woff2', LATIN_EXT)
].join('\n');
const guard = (s) => s.replace(/<\/script/gi, '<\\/script');
html = html
  .replace('/*__CSS__*/', () => fonts + '\n' + css)
  .replace('/*__PEERJS__*/', () => guard(peer))
  .replace('/*__DATA__*/', () => guard(dataJs))
  .replace('/*__ENGINE__*/', () => guard(engine))
  .replace('/*__APP__*/', () => guard(app));
if (/__(CSS|PEERJS|DATA|ENGINE|APP)__/.test(html)) { console.error('Template placeholder left unfilled'); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'tomapant.html'), html, 'utf8');
fs.writeFileSync(path.join(ROOT, 'index.html'), '<!DOCTYPE html>\n<html lang="ro"><head><meta charset="utf-8"><title>Țomapant</title>\n' +
  '<script>location.replace("tomapant.html" + location.search + location.hash);</script>\n' +
  '<meta http-equiv="refresh" content="1; url=tomapant.html"></head>\n<body><a href="tomapant.html">Țomapant</a></body></html>\n', 'utf8');
const size = fs.statSync(path.join(ROOT, 'tomapant.html')).size;
console.log(`tomapant.html written (${(size / 1024).toFixed(0)} KB). Entries: ` +
  CATS.map((c) => `${c} ${packed[c].split('|').length}`).join(', '));
