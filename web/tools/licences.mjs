// Gathers the licence texts of everything the app is built with into public/licences.txt, shown under "About and licences".
// Run from web/ after adding a package: node tools/licences.mjs
import fs from 'node:fs';
import path from 'node:path';
const deps = Object.keys(JSON.parse(fs.readFileSync('package.json', 'utf8')).dependencies), read = (f) => fs.readFileSync(f, 'utf8').replace(/\r/g, '').trim();
const texts = new Map(); // one text, and whom it stands for with their copyright lines
const add = (name, text) => { const own = text.split('\n').filter((l) => /^\s*copyright (\(c\) )?\d{4}|^\s*copyright \(c\) [A-Z]/i.test(l)).map((l) => l.trim()), body = text.split('\n').filter((l) => !own.includes(l.trim())).join('\n').trim(), k = body.replace(/\s+/g, ' ').toLowerCase().replace(/https?:\/\/\S+/g, ''); if (!texts.has(k)) texts.set(k, { body, who: [] }); texts.get(k).who.push([name, own]); };
const none = [];
for (const d of deps) { const f = fs.readdirSync(`node_modules/${d}`).find((x) => /^licen[cs]e/i.test(x) && fs.statSync(`node_modules/${d}/${x}`).isFile()); if (f) add(d, read(`node_modules/${d}/${f}`)); else none.push(d); }
for (const d of fs.readdirSync('src/fonts').filter((d) => d !== 'packs')) add(`Font ${d}`, read(`src/fonts/${d}/LICENSE.txt`));
const l = 'public/models/tracking/licenses'; add('YuNet', read(`${l}/YuNet-MIT.txt`)); add('EdgeTAM, PP-HumanSeg, LocoTrack, MediaPipe, VitTrack, Omnilingual ASR, Whisper, PaddleOCR and Tesseract models', read(`${l}/Apache-2.0.txt`)); add('SCOWL word list', read('src/ai/text/english.LICENCE.txt')); add('RNNoise', read('src/engine/clean.LICENCE.txt'));
add('TinyASR (Telegram)', read('src/ai/speech/tinyasr.LICENCE.txt')); add('DPDFNet (Ceva), weights stored in 8 bits and the graph put together anew for Epic Cut', read(`${l}/Apache-2.0.txt`)); add('Mithi Tiny (Oomni), with Kokoro-82M (hexgrad) and Maya2-native (Maya Research) in it, packed into one file for Epic Cut', read(`${l}/Apache-2.0.txt`)); add('Silero VAD', read('src/ai/speech/silero.LICENCE.txt')); add('CMU Pronouncing Dictionary', read('src/ai/speech/cmudict.LICENCE.txt'));
add('ONNX Runtime Web', `MIT License\n\nCopyright (c) Microsoft Corporation\n\n${read('node_modules/react/LICENSE').split('\n').slice(4).join('\n')}`);
const { GLT } = await import('../src/engine/shaders.glt.ts');
add(`Transitions from gl-transitions, changed: ${Object.values(GLT).map((g) => `${g.of} by ${g.by}`).join(', ')}`, `MIT License\n\nCopyright (c) 2017-present gl-transitions contributors\n\n${read('node_modules/react/LICENSE').split('\n').slice(4).join('\n')}`);
const out = [...texts.values()].map(({ body, who }) => `${who.map(([n, own]) => [n, ...own.map((o) => `  ${o}`)].join('\n')).join('\n')}\n\n${body}`).join(`\n\n${'='.repeat(60)}\n\n`);
fs.writeFileSync('public/licences.txt', `${out}\n`); console.log(texts.size, 'texts,', Math.round(out.length / 1024), 'KB; no text in the package:', none.join(', '));
