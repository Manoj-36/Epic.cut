// Wraps the parts of the packed speech models as text files, for a page host that takes only text (see src/ai/speech/wrap.ts).
//   node tools/speech-wrap.mjs OUT            writes OUT/<sha256>.txt for every part in public/models/speech/manifest.json
//   node tools/speech-wrap.mjs OUT urls.json DIST   writes DIST/models/speech/manifest.json that names the addresses in
//                                                   urls.json ({ sha256: url }) and takes the wrapped parts out of DIST
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
export const widen = (b) => {
  const out = Buffer.alloc(Math.ceil((b.length * 8) / 7)); let held = 0, bits = 0, o = 0;
  for (let i = 0; i < b.length; i++) { held = (held << 8) | b[i]; bits += 8; while (bits >= 7) { bits -= 7; out[o++] = (held >> bits) & 127; held &= (1 << bits) - 1; } }
  if (bits) out[o++] = (held << (7 - bits)) & 127;
  return out;
};
const [, me, out, urls, dist] = process.argv;
if (me.endsWith('speech-wrap.mjs') && out) {
  const from = new URL('../public/models/speech/', import.meta.url), m = JSON.parse(readFileSync(new URL('manifest.json', from), 'utf8'));
  mkdirSync(out, { recursive: true });
  const parts = m.models.flatMap((x) => Object.values(x.files).flatMap((f) => f.parts)), at = urls && JSON.parse(readFileSync(urls, 'utf8'));
  for (const p of parts) {
    const f = `${out}/${p.sha256}.txt`;
    if (!existsSync(f)) writeFileSync(f, widen(gzipSync(readFileSync(new URL(p.path, from)), { level: 9 })));
    if (at?.[p.sha256]) { p.wrapped = { url: at[p.sha256], size: statSync(f).size }; rmSync(`${dist}/models/speech/${p.path}`, { force: true }); }
  }
  if (at) writeFileSync(`${dist}/models/speech/manifest.json`, JSON.stringify(m));
  console.log(`${parts.length} parts, ${(parts.reduce((n, p) => n + statSync(`${out}/${p.sha256}.txt`).size, 0) / 1e6).toFixed(0)} MB as text`);
}
