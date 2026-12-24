// What each file of a folder is, read from its name: `cam1`, `wide`, `mic-asha`, `overlay-logo`. Only a first guess: the
// person sees it as a table and can change every line.
export type Role = 'camera' | 'wide' | 'mic' | 'overlay' | 'music' | 'skip';
export type Kind = 'video' | 'audio' | 'image';
export interface Named { id: string; name: string; kind: Kind; hasAudio?: boolean }
/** `who`: the person it belongs to, '' for nobody. Files of one camera with the same `source` follow each other. */
export interface Understood { id: string; role: Role; who: string; source: string }

const CAM = /^(cam|camera|kamera|angle|view|gopro|iphone|sony|canon|nikon|dji|c)$/, WIDE = /^(wide|full|all|both|group|master|total|room|long|everyone|two|twoshot)$/;
const MIC = /^(mic|mike|microphone|audio|sound|voice|lav|lapel|rec|recorder|zoom|track|tr|vocal)$/, OVER = /^(overlay|overlays|logo|title|titles|name|names|lower|lowerthird|graphic|graphics|banner|card|watermark|broll|insert)$/;
const MUSIC = /^(music|song|bgm|intro|outro|theme|jingle)$/, NOISE = /^(the|of|and|final|copy|new|part|pt|clip|video|movie|file|mvi|img|dsc|gx|gh|gopr|take|wav|mp\d|mov|host|guest|speaker|person)$/;
const parts = (name: string) => name.replace(/\.[^.]+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\p{L})(\d)/gu, '$1 $2').replace(/(\d)(\p{L})/gu, '$1 $2').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const nice = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export const understand = (files: Named[]): Understood[] => {
  const rows = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((f) => {
    const ws = parts(f.name), has = (r: RegExp) => ws.some((w) => r.test(w));
    const role: Role = f.kind === 'image' ? 'overlay' : f.kind === 'audio' ? (has(MUSIC) && !has(MIC) ? 'music' : 'mic') : has(OVER) && !has(CAM) ? 'overlay' : has(WIDE) ? 'wide' : 'camera';
    // The number next to "cam" or "mic" tells which one; a later number tells the part of a long recording.
    const at = ws.findIndex((w) => CAM.test(w) || MIC.test(w)), no = at >= 0 && /^\d+$/.test(ws[at + 1] ?? '') ? Number(ws[at + 1]) : 0;
    const person = ws.find((w) => /\p{L}{2,}/u.test(w) && ![CAM, WIDE, MIC, OVER, MUSIC, NOISE].some((r) => r.test(w))) ?? '', talks = /^(host|guest|speaker|person)$/, seat = ws.findIndex((w) => talks.test(w));
    return { f, role, person: person || (seat >= 0 ? ws[seat] + (/^\d+$/.test(ws[seat + 1] ?? '') ? ` ${Number(ws[seat + 1])}` : '') : ''), no };
  });
  // People: named ones first, then numbers. "mic 2" and "cam 2" belong to the same person, also when only one has a name.
  const byNo = new Map<number, string>(); for (const r of rows) if (r.no && r.person && (r.role === 'mic' || r.role === 'camera') && !byNo.has(r.no)) byNo.set(r.no, r.person);
  const people: string[] = []; for (const r of rows) if (r.role === 'mic' && r.person && !people.includes(r.person)) people.push(r.person); for (const r of rows) if (r.role === 'camera' && r.person && !people.includes(r.person)) people.push(r.person);
  const counted = (role: Role) => new Set(rows.filter((r) => r.role === role && !r.person).map((r) => r.no)).size, cams = counted('camera') + new Set(rows.filter((r) => r.role === 'camera' && r.person).map((r) => r.person)).size, mics = counted('mic') + new Set(rows.filter((r) => r.role === 'mic' && r.person).map((r) => r.person)).size;
  const seen: Partial<Record<Role, string[]>> = {};
  const out = rows.map(({ f, role, person, no }): Understood => {
    if (role !== 'camera' && role !== 'mic') return { id: f.id, role, who: role === 'overlay' && people.includes(person) ? nice(person) : '', source: role === 'wide' ? 'wide' : f.id };
    const key = person || (no ? `#${no}` : f.id), list = (seen[role] ??= []); if (!list.includes(key)) list.push(key);
    const who = person || byNo.get(no) || people[list.indexOf(key)] || `person ${no || list.indexOf(key) + 1}`;
    return { id: f.id, role, who: nice(who), source: `${role}:${key}` };
  });
  // One camera more than there are microphones, and none called wide: the last one shows everybody.
  if (mics > 1 && cams > mics && !out.some((r) => r.role === 'wide')) { const known = new Set(out.filter((r) => r.role === 'mic').map((r) => r.who)), extra = out.filter((r) => r.role === 'camera' && !known.has(r.who)).at(-1); if (extra) for (const r of out) if (r.source === extra.source) { r.role = 'wide'; r.who = ''; } }
  return files.map((f) => out.find((r) => r.id === f.id)!);
};
