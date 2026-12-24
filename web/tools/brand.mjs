// Makes the app icons and the brand files from the two paths in src/ui/Brand.tsx: node tools/brand.mjs
// Needs the Chrome and puppeteer-core of the browser tests (EPIC_CHROME, EPIC_PUPPETEER, see docs/testing.md).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const here = path.join(import.meta.dirname, '..'), src = fs.readFileSync(path.join(here, 'src/ui/Brand.tsx'), 'utf8'), at = (n) => src.match(new RegExp(`${n} = '([^']+)'`))[1];
const LETTER = at('LETTER'), CUT = at('CUT'), BLUES = src.match(/BLUES = \['([^']+)', '([^']+)'\]/).slice(1), INK = '#f2f2f2', DARK = '#000000';
const DEFS = `<defs><linearGradient id="b" x1="0" y1="0" x2="0.35" y2="1"><stop stop-color="${BLUES[0]}"/><stop offset="1" stop-color="${BLUES[1]}"/></linearGradient></defs>`, HOT = 'url(#b)';
const icons = path.join(here, 'public/icons'), brand = path.join(here, '../docs/brand');
const mark = (k, ink = INK, hot = HOT) => `<g transform="translate(256 256) scale(${k}) translate(-268 -256)"><path d="${LETTER}" fill="${ink}"/><path d="${CUT}" fill="${hot}"/></g>`;
const svg = (body, box = '0 0 512 512') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${DEFS}${body}</svg>\n`;
const tile = (r, k) => svg(`<rect width="512" height="512" rx="${r}" fill="${DARK}"/>${mark(k)}`);
const face = fs.readFileSync(path.join(here, 'node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')).toString('base64');
const word = (ink) => svg(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${face});font-weight:100 900}</style><g transform="translate(-101 -106)">${`<path d="${LETTER}" fill="${ink}"/><path d="${CUT}" fill="${HOT}"/>`}</g><text x="366" y="236" font-family="G" font-weight="680" font-size="248" letter-spacing="-7" fill="${ink}">Epic Cut</text>`, '0 0 1370 300');
const round = tile(116, 1), full = tile(0, 1), safe = tile(0, 0.86);
fs.writeFileSync(path.join(icons, 'icon.svg'), round);
fs.mkdirSync(brand, { recursive: true });
fs.writeFileSync(path.join(brand, 'mark.svg'), svg(mark(1.5)));
fs.writeFileSync(path.join(brand, 'mark-one-colour.svg'), svg(mark(1.5, '#141414', '#141414')));
fs.writeFileSync(path.join(brand, 'wordmark-on-dark.svg'), word(INK));
fs.writeFileSync(path.join(brand, 'wordmark-on-light.svg'), word('#141414'));
const pup = createRequire((process.env.EPIC_PUPPETEER ?? '/root/work/node_modules') + '/')('puppeteer-core');
const b = await pup.launch({ executablePath: process.env.EPIC_CHROME ?? '/root/browser/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] }), g = await b.newPage();
const png = async (file, s, w, h = w) => { await g.setViewport({ width: w, height: h }); await g.setContent(`<style>*{margin:0}svg{display:block;width:${w}px;height:${h}px}</style>${s}`); await g.evaluate(() => document.fonts.ready); await g.screenshot({ path: file, omitBackground: true }); };
for (const n of [16, 32, 48, 192, 512]) await png(path.join(icons, `icon-${n}.png`), round, n);
await png(path.join(icons, 'apple-180.png'), full, 180); // iPhones round the corners themselves
for (const n of [192, 512]) await png(path.join(icons, `maskable-${n}.png`), safe, n);
await png(path.join(brand, 'icon-1024.png'), full, 1024);
await png(path.join(brand, 'wordmark-on-dark.png'), word(INK), 1370, 300);
await b.close();
