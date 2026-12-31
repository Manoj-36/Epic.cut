// Packs the finished pictures of the pickers (previews/filter|effect|transition/ID.webp, 240 x 240) into a few files the app reads:
// (vite.config.ts runs it before every start and build, so public/previews is not kept in the repo)
//   node tools/cards.mjs            writes public/previews/*.bin and public/previews/index.json, and says what has no picture yet
// previews/bands.json      {"filterId":"#rrggbb"}, the colour under a filter's picture
// previews/KIND/ID.loop.webp frames in one sheet, and beside it ID.loop.json {"n":frames,"cols":columns,"fps":12}
// The first tabs of a picker come first in the files, so they are there first. Names carry a fingerprint, so an update only fetches what changed.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SHELVES } from '../src/core/shelves.ts';

const web = path.join(import.meta.dirname, '..'), from = path.join(web, 'previews'), to = path.join(web, 'public/previews'), MOST = 300 * 1024;
const json = (f) => { try { return JSON.parse(fs.readFileSync(path.join(from, f), 'utf8')); } catch { return {}; } };
fs.mkdirSync(to, { recursive: true });
const write = (f, b) => { const at = path.join(to, f); if (!fs.existsSync(at) || !fs.readFileSync(at).equals(b)) { fs.writeFileSync(`${at}.new`, b); fs.renameSync(`${at}.new`, at); } };

// Each file starts with a mark of its own: it is a pack, not the first picture in it.
const MARK = Buffer.from('EPICTILE');
const files = [], pack = (name, list) => {
  const at = {}; let parts = [MARK], size = MARK.length, n = 1;
  const close = () => { if (parts.length < 2) return; const b = Buffer.concat(parts), f = `${name}${n++}-${createHash('sha256').update(b).digest('hex').slice(0, 8)}.bin`; write(f, b); files.push(f); parts = [MARK]; size = MARK.length; };
  for (const [key, file] of list) { const b = fs.readFileSync(file); if (parts.length > 1 && size + b.length > (name.startsWith('loop') ? 1100 * 1024 : MOST)) close(); /* the test page holds 256 files */ at[key] = [files.length, size, b.length]; parts.push(b); size += b.length; }
  close(); return at;
};
const tiles = {}, loops = {}, sheets = {}, missing = {};
for (const [kind, sets] of [['filter', ['filter']], ['effect', ['effect', 'body']], ['transition', ['transition']]]) {
  const ids = [...new Set(sets.flatMap((s) => SHELVES[s].flatMap((q) => q.ids)))], pic = (id, end) => path.join(from, kind, `${id}${end}`), has = ids.filter((id) => fs.existsSync(pic(id, '.webp')));
  missing[kind] = ids.filter((id) => !has.includes(id));
  Object.assign(tiles, pack(kind, has.map((id) => [`${kind}/${id}`, pic(id, '.webp')])));
  const moving = ids.filter((id) => fs.existsSync(pic(id, '.loop.webp')) && (sheets[`${kind}/${id}`] = json(`${kind}/${id}.loop.json`)).n);
  for (const [k, v] of Object.entries(pack(`loop-${kind}`, moving.map((id) => [`${kind}/${id}`, pic(id, '.loop.webp')])))) loops[k] = [...v, sheets[k].n, sheets[k].cols, sheets[k].fps];
}
write('index.json', Buffer.from(JSON.stringify({ files, tiles, loops, bands: json('bands.json') })));
for (const f of fs.readdirSync(to)) if (f !== 'index.json' && !files.includes(f) && !f.endsWith('.new')) fs.rmSync(path.join(to, f), { force: true });
const kb = files.reduce((n, f) => n + fs.statSync(path.join(to, f)).size, 0) >> 10;
console.log(`${Object.keys(tiles).length} pictures, ${Object.keys(loops).length} moving, in ${files.length} files, ${kb} KB`);
for (const [k, l] of Object.entries(missing)) if (l.length) console.log(`${k}: ${l.length} without a picture: ${l.slice(0, 12).join(' ')}${l.length > 12 ? ' …' : ''}`);
