// Makes the text reader's test videos and their truth. node tests/text/make.mjs OUTDIR [REGEX] [PART/PARTS] --url=…
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { MEDIA, start } from '../e2e/lib.mjs';
import { model, catalog } from '../e2e/build.mjs';
import { cases } from './cases.mjs';

const a = process.argv.slice(2), url = a.find((x) => x.startsWith('--url='))?.slice(6), [dir, re = '.', part = '1/1'] = a.filter((x) => !x.startsWith('--')), [n, of] = part.split('/').map(Number);
fs.mkdirSync(dir, { recursive: true });
const ff = (...x) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...x]);
const enc = (c) => ['-t', String(c.dur), '-an', '-c:v', 'libx264', '-preset', 'medium', '-b:v', `${c.kbit}k`, '-maxrate', `${c.kbit * 1.5}k`, '-bufsize', `${c.kbit * 2}k`, '-pix_fmt', 'yuv420p', '-r', String(c.fps)];
const all = cases({ ...catalog, DEFAULT_TEXT: model.DEFAULT_TEXT }).filter((c) => new RegExp(re).test(c.id) && !fs.existsSync(path.join(dir, `${c.id}.json`))).filter((_, i) => i % of === n - 1);
console.log(all.length, 'to make');
let env, t; const t0 = Date.now(), limit = +(process.env.LIMIT ?? 540) * 1000;
for (const c of all) {
  if (Date.now() - t0 > limit) break;
  const out = path.join(dir, `${c.id}.mp4`), bg = path.join(MEDIA, `${c.bg}.mp4`);
  try {
    if (c.kind === 'engine') {
      if (!env) { env = await start({ url }); t = await env.browser.newPage(); await t.goto(`${url}tests/text/draw.html`); await t.waitForFunction('window.ready', { timeout: 60000 }); }
      // The page draws the words, ffmpeg lays them over the moving picture.
      const f = spawn('ffmpeg', ['-v', 'error', '-y', '-ss', String(c.at), '-i', bg, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '720x1280', '-r', String(c.fps), '-i', '-', '-filter_complex', `[0:v]fps=${c.fps}[b];[b][1:v]overlay=format=auto`, ...enc(c), out], { stdio: ['pipe', 'inherit', 'inherit'] });
      const s = http.createServer((q, r) => { q.on('data', (d) => f.stdin.write(d)); q.on('end', () => { const go = () => r.writeHead(204).end(); if (f.stdin.writableNeedDrain) f.stdin.once('drain', go); else go(); }); }).listen(0, '127.0.0.1');
      await once(s, 'listening');
      const ink = await t.evaluate((q, to) => window.draw(q, to), c, `http://127.0.0.1:${s.address().port}/`);
      s.closeAllConnections(); s.close(); f.stdin.end(); await once(f, 'close');
      c.truth = c.texts.map((x, i) => ({ ...x, ...ink[i], end: x.start + x.dur, cx: x.x + 0.5, cy: x.y + 0.5 }));
    } else if (c.kind === 'ffmpeg') {
      const x = c.texts[0], font = x && execFileSync('fc-list', [':', 'file']).toString().split('\n').map((q) => q.replace(/:.*$/, '')).find((q) => path.basename(q).startsWith(`${x.file}.`));
      const f = x ? `drawtext=fontfile=${font}:text='${x.text}':fontsize=${x.size}:fontcolor=${x.color.replace('#', '0x')}:x=(w-text_w)/2:y=h*${0.5 + x.y}-text_h/2:borderw=${x.border}:bordercolor=black${x.box ? `:box=1:boxcolor=${x.box.replace('#', '0x')}:boxborderw=14` : ''}:enable='between(t,${x.start},${x.start + x.dur})'${x.fade ? `:alpha='min(1,min((t-${x.start})/${x.fade},(${x.start + x.dur}-t)/${x.fade}))'` : ''}` : 'null';
      ff('-ss', String(c.at), '-i', bg, '-vf', f, ...enc(c), out);
      c.truth = c.texts.map((q) => ({ ...q, end: q.start + q.dur, x: 0.5, y: 0.5 + q.y, animIn: q.fade ? 'fade' : '', animOut: q.fade ? 'fade' : '', animLoop: '' }));
    } else {
      const x = c.texts[0], tm = (s) => `0:00:${s.toFixed(2).padStart(5, '0')}`, bgr = (h) => `&H00${h.slice(5, 7)}${h.slice(3, 5)}${h.slice(1, 3)}`, y = Math.round(1280 * (0.5 + x.y));
      const tag = { fade: '\\fad(400,400)', pop: '\\fscx0\\fscy0\\t(0,250,\\fscx115\\fscy115)\\t(250,400,\\fscx100\\fscy100)', up: `\\move(360,${y + 160},360,${y},0,400)\\fad(200,0)`, karaoke: '', none: '' }[x.move], ws = x.text.split(' ');
      const body = x.move === 'karaoke' ? ws.map((w) => `{\\k${Math.round((x.dur * 100) / ws.length)}}${w}`).join(' ') : x.text, sub = path.join(dir, `${c.id}.ass`);
      fs.writeFileSync(sub, `[Script Info]\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: A,${x.family},${x.size},${bgr(x.color)},&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,${x.border},0,5,20,20,20,1\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\nDialogue: 0,${tm(x.start)},${tm(x.start + x.dur)},A,,0,0,0,,{\\pos(360,${y})${tag}}${body}\n`);
      ff('-ss', String(c.at), '-i', bg, '-vf', `ass=${sub}`, ...enc(c), out);
      c.truth = [{ ...x, end: x.start + x.dur, x: 0.5, y: 0.5 + x.y, animIn: { fade: 'fade', pop: 'pop', up: 'up' }[x.move] ?? '', animOut: x.move === 'fade' ? 'fade' : '', animLoop: x.move === 'karaoke' ? 'karaoke' : '' }];
    }
    fs.writeFileSync(path.join(dir, `${c.id}.json`), JSON.stringify(c));
  } catch (e) { console.log(c.id, String(e.message ?? e).slice(0, 300)); if (c.kind === 'engine') { await env?.stop(); env = null; } }
}
await env?.stop();
console.log('left', all.filter((c) => !fs.existsSync(path.join(dir, `${c.id}.json`))).length);
