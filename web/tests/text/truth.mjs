// Compares found texts with the known ones of a test video, and makes the table for docs/text-accuracy.md.
const plain = (s) => s.normalize('NFC').toLowerCase().replace(/[\s\u200c\u200d]+/g, ' ').trim();
const edits = (a, b) => { const x = [...a], y = [...b]; let p = y.map((_, i) => i + 1); p.unshift(0); x.forEach((c, i) => { const q = [i + 1]; y.forEach((d, j) => q.push(Math.min(q[j] + 1, p[j + 1] + 1, p[j] + (c === d ? 0 : 1)))); p = q; }); return p[y.length]; };
const near = (a, b) => 1 - edits(plain(a), plain(b)) / Math.max(1, plain(a).length, plain(b).length);
const rgb = (h) => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, off = (a, b) => { const x = rgb(a), y = rgb(b); return (Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2])) / 3; };
export const langOf = (s) => (/[\u0c80-\u0cff]/.test(s) ? 'Kannada' : /[\u0900-\u097f]/.test(s) ? 'Hindi' : /[\u0b80-\u0bff]/.test(s) ? 'Tamil' : /[\u0c00-\u0c7f]/.test(s) ? 'Telugu' : /[\u0d00-\u0d7f]/.test(s) ? 'Malayalam' : 'English');
export const FAMILY = [['fade', 'nudgeU', 'nudgeD', 'nudgeL', 'nudgeR', 'softgrow', 'lfade', 'focus', 'flicker', 'glitch'], ['pop', 'softgrow', 'grow', 'elastic', 'bounce', 'tv', 'spin', 'spiral', 'flip', 'flipv', 'unfold', 'unfoldH', 'box', 'squash', 'swing', 'pendulum'], ['shrink', 'stomp', 'rush', 'spinzoom', 'stretch'], ['up', 'nudgeU', 'wrise', 'rows', 'frombottom', 'tilt', 'cornerBL', 'cornerBR'], ['down', 'nudgeD', 'fromtop', 'bounce', 'squash', 'cornerTL', 'cornerTR'], ['left', 'nudgeL', 'whip', 'cornerTR', 'cornerBR'], ['right', 'nudgeR', 'roll', 'cornerTL', 'cornerBL'], ['wipe', 'type', 'wipeR'], ['wipeU', 'wipeD', 'unfold'], ['type', 'lfade', 'lrise', 'lpop', 'ldrop', 'lspin', 'words', 'wfade', 'wrise', 'rows'], ['pulse', 'heart', 'beat', 'breathe', 'tada', 'jelly'], ['drift', 'driftout', 'panL', 'panR'], ['sway', 'swing', 'wiggle', 'sail'], ['float', 'hop', 'orbit', 'sail', 'wave'], ['blink', 'flicker', 'breathe', 'soft'], ['shake', 'jitter', 'glitch', 'wiggle'], ['karaoke', 'sing', 'wordpop'], ['coin', 'turn']];
const kin = (a, b) => a === b || FAMILY.some((f) => f.includes(a) && f.includes(b));
export const FONT_KIND = { condensed: ['Anton', 'Bebas Neue', 'Oswald'], sans: ['Geist', 'Poppins', 'Montserrat', 'Archivo Black', 'Baloo Tamma 2', 'Unbounded'], serif: ['Playfair Display', 'Lora', 'DM Serif Display', 'Cinzel'], script: ['Pacifico', 'Dancing Script', 'Great Vibes', 'Caveat', 'Permanent Marker'], round: ['Lilita One', 'Bangers', 'Baloo Tamma 2'], mono: ['JetBrains Mono'], kn: ['Noto Sans Kannada', 'Baloo Tamma 2'] };
const OUTSIDE = { LiberationSans: 'sans', LiberationSerif: 'serif', DejaVuSans: 'sans', DejaVuSerif: 'serif', FreeSans: 'sans', LiberationMono: 'mono', Carlito: 'sans', 'Liberation Sans': 'sans', 'Inter Display': 'sans', 'DejaVu Sans': 'sans', Caladea: 'serif' };
const kindOf = (f) => Object.entries(FONT_KIND).filter(([, v]) => v.includes(f)).map(([k]) => k);

/** Every true text with the found one that fits it best. */
export const judge = (c, found) => {
  const left = new Set(found), rows = [];
  for (const t of c.truth) {
    const text = t.style?.upper ? t.text.toUpperCase() : t.text, shown = (t.lines ?? text.split('\n')).join(' ');
    // A long title may come back as several texts; the best single match counts, and pieces of it are not false finds.
    const of = [...left].map((f) => { const lap = Math.min(f.end, t.end) - Math.max(f.start, t.start), dy = Math.abs(f.y - t.y); return { f, v: near(f.text.replace(/\n/g, ' '), shown) + (dy < 0.05 ? 0.3 : 0), ok: lap > Math.min(0.1, (t.end - t.start) / 3) && dy < 0.09 + (t.h ?? 0.05) / 2 && Math.abs(f.x - t.x) < 0.3 }; }).filter((q) => q.ok).sort((a, b) => b.v - a.v);
    const f = of[0]?.f, row = { lang: langOf(shown), chars: [...plain(shown)].length, want: shown }; rows.push(row);
    if (!f) { row.miss = 1; row.wrong = row.chars; continue; }
    left.delete(f); let pieces = 0; for (const q of of.slice(1)) if (near(shown, q.f.text) < 0.99 && q.f.text.split(/\s+/).some((w) => w.length > 1 && plain(shown).includes(plain(w)))) { left.delete(q.f); pieces++; }
    const s = t.style ?? { font: '', color: t.color, stroke: t.border ? 0.08 : 0, bgOn: !!t.box, shadow: 0, size: (t.size * 1080) / 720 }, g = f.style;
    Object.assign(row, { got: f.text.replace(/\n/g, ' '), wrong: Math.min(row.chars, edits(plain(f.text.replace(/\n/g, ' ')), plain(shown))), pieces, dx: Math.abs(f.x - (t.cx ?? t.x)), dy: Math.abs(f.y - (t.cy ?? t.y)), ds: Math.max(Math.abs(f.start - t.start), Math.abs(f.end - t.end)), start: f.start - t.start, end: f.end - t.end, sure: f.confidence });
    if (t.h) row.size = Math.abs(Math.log(f.h / t.h));
    row.colour = /^#.{6}00$/.test(s.color) ? null : off(t.animLoop === 'sing' ? g.highlight ?? g.color : g.color, s.color);
    row.stroke = (g.stroke > 0) === (s.stroke > 0) ? 1 : 0; row.box = !!g.bgOn === !!s.bgOn ? 1 : 0; row.shadow = s.bgOn ? null : (g.shadow > 0.1) === (s.shadow >= 0.2) ? 1 : 0; row.rot = Math.abs((f.rot ?? 0) - (t.rot ?? 0));
    const kind = s.font ? kindOf(s.font) : [OUTSIDE[t.family ?? t.file?.replace(/-.*|Bold.*/g, '')] ?? 'sans']; row.font = s.font ? (g.font === s.font ? 1 : 0) : null; row.kind = kindOf(g.font).some((k) => kind.includes(k)) || g.font === s.font ? 1 : 0; row.gotFont = `${g.font} ${g.weight}`;
    for (const k of ['animIn', 'animOut', 'animLoop']) { row[k] = f[k] === (t[k] ?? '') ? 1 : 0; row[`${k}Kin`] = kin(f[k], t[k] ?? '') ? 1 : 0; row[`${k}Got`] = f[k]; row[`${k}Want`] = t[k] ?? ''; }
    row.gradient = !!g.gradient === !!s.gradient ? 1 : 0;
  }
  const extra = [...left].map((f) => f.text), words = [...rows.map((r) => (r.miss ? `MISSED "${r.want}"` : `${r.wrong ? `"${r.want}" -> "${r.got}"` : `"${r.got}" ok`} ${r.gotFont}${r.font === 0 ? '(!)' : ''} s${r.start.toFixed(2)} e${r.end.toFixed(2)} y${r.dy.toFixed(3)}${r.size != null ? ` h${r.size.toFixed(2)}` : ''}${r.colour > 25 ? ` colour ${r.colour | 0}` : ''}${['stroke', 'box', 'shadow', 'gradient'].filter((k) => r[k] === 0).map((k) => ` !${k}`).join('')} ${['animIn', 'animOut', 'animLoop'].map((k) => (r[k] ? r[`${k}Got`] || '-' : `${r[`${k}Got`] || '-'}<>${r[`${k}Want`] || '-'}`)).join('/')}`)), ...(extra.length ? [`EXTRA ${JSON.stringify(extra)}`] : [])].join(' ; ');
  return { rows, extra: extra.length, words };
};
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN), mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? NaN; }, pc = (x) => (Number.isNaN(x) ? '-' : `${(x * 100).toFixed(1)}%`);
export const table = (all) => {
  const r = all.flatMap((c) => c.rows), hit = r.filter((x) => !x.miss), of = (k) => hit.map((x) => x[k]).filter((v) => v !== null && v !== undefined && !Number.isNaN(v)), lines = [];
  const add = (a, b) => lines.push(`| ${a} | ${b} |`);
  add('Videos, texts on them', `${all.length}, ${r.length}`); add('Texts found', pc(hit.length / r.length)); add('Things found that are not there', String(all.reduce((s, c) => s + c.extra, 0)));
  for (const l of [...new Set(r.map((x) => x.lang))]) { const q = hit.filter((x) => x.lang === l); add(`Wrong letters, ${l}`, `${pc(q.reduce((s, x) => s + x.wrong, 0) / q.reduce((s, x) => s + x.chars, 0))} of ${q.reduce((s, x) => s + x.chars, 0)}`); }
  add('Texts read without a mistake', pc(mean(hit.map((x) => (x.wrong ? 0 : 1)))));
  add('Place off by (middle value), share of width / height', `${mid(of('dx')).toFixed(3)} / ${mid(of('dy')).toFixed(3)}`); add('Height off by (middle value)', pc(mid(of('size'))));
  add('Start off by (middle value); within 0.1 s', `${mid(hit.map((x) => Math.abs(x.start))).toFixed(3)} s; ${pc(mean(hit.map((x) => (Math.abs(x.start) <= 0.1 ? 1 : 0))))}`); add('End off by (middle value); within 0.1 s', `${mid(hit.map((x) => Math.abs(x.end))).toFixed(3)} s; ${pc(mean(hit.map((x) => (Math.abs(x.end) <= 0.1 ? 1 : 0))))}`);
  add('Colour off by (middle value, of 255); within 25', `${mid(of('colour')).toFixed(0)}; ${pc(mean(of('colour').map((x) => (x <= 25 ? 1 : 0))))}`);
  add('Same font, of ours', pc(mean(of('font')))); add('Same kind of font', pc(mean(of('kind'))));
  for (const [k, n] of [['stroke', 'Outline or none'], ['box', 'Box or none'], ['shadow', 'Shadow or none'], ['gradient', 'Gradient or none']]) add(`${n}, right`, pc(mean(of(k))));
  for (const [k, n] of [['animIn', 'Way in'], ['animOut', 'Way out'], ['animLoop', 'Movement while it stands']]) { const some = hit.filter((x) => x[`${k}Want`]), none = hit.filter((x) => !x[`${k}Want`]); add(`${n}: exactly right / right family, of ${some.length} that have one`, `${pc(mean(some.map((x) => x[k])))} / ${pc(mean(some.map((x) => x[`${k}Kin`])))}`); add(`${n}: left alone, of ${none.length} without`, pc(mean(none.map((x) => x[k])))); }
  return ['| | |', '| --- | --- |', ...lines].join('\n');
};
