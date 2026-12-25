// The lists of what is kept (projects, their cards, how each file is kept) lie in the browser's database. Some browsers empty that
// database for a page shown inside another page when the app around it closes, while the file area stays. So the lists lie a second
// time in the file area and in the cache, and come back from there. Also here: which of the four places remembers how many visits,
// and which files were found missing and why, for the person to read in About and licences.
import { keys, read as readDb, readAll, write } from './db.ts';
import { type FileRecord, area, disk, root, worth } from './keep.ts';

interface Lists { v: 1; at: number; projects: { id: string }[]; cards: { id: string }[]; files: FileRecord[] }
const NAME = 'lists', CACHE = 'epic-lists', page = (n: string) => new URL(`epic-${n}.json`, document.baseURI).href;
const gather = async (): Promise<Lists> => ({ v: 1, at: Date.now(), projects: await readAll('projects'), cards: (await readAll<{ id: string }>('cards')).map((c) => ({ ...c, cover: null })), files: (await readAll<FileRecord>('files')).filter((r) => r.where !== 'folder') });
/** Written at every start. Not there any more means that the browser emptied the database, not the person. */
const MARK = '~visits', marked = () => readDb<number>('sounds', MARK);
let timer = 0, line: Promise<unknown> = Promise.resolve(), on = false, last = '';
/** Writes the lists again, now. Two files take turns, so that one is always whole. */
export const mirrorNow = () => {
  clearTimeout(timer); timer = 0; if (!on) return line;
  return (line = line.then(async () => {
    if (!(await marked())) return; // emptied while the page was open: the second list is the one to keep
    const l = await gather(), text = JSON.stringify(l), body = text.slice(text.indexOf('"projects"')); if (body === last) return; last = body; const b = new Blob([text], { type: 'application/json' }), turn = Math.floor(l.at / 1000) % 2;
    if (area.ok) await disk(`${NAME}/${turn}.json`, b).catch(() => {}); try { await (await caches.open(CACHE)).put(page(NAME), new Response(b)); } catch { /* no cache here */ }
  }).catch(() => {}));
};
/** Soon, so that a row of changes is one writing. */
export const mirror = () => { if (on && !timer) timer = window.setTimeout(() => void mirrorNow(), 6000); };

const fromArea = async (path: string) => { const [d, n] = path.split('/'); return (await (await (await root()).getDirectoryHandle(d)).getFileHandle(n)).getFile(); };
const newest = async (): Promise<Lists | null> => {
  const all: Lists[] = [], take = async (f: () => Promise<Blob | null | undefined>) => { try { const b = await f(), l = b && b.size ? (JSON.parse(await b.text()) as Lists) : null; if (l?.v === 1 && Array.isArray(l.projects)) all.push(l); } catch { /* not there, or cut short */ } };
  if (area.ok) for (const i of [0, 1]) await take(() => fromArea(`${NAME}/${i}.json`)); await take(async () => (await (await caches.open(CACHE)).match(page(NAME)))?.blob());
  return all.sort((a, b) => b.at - a.at)[0] ?? null;
};
/** At the start: when the database is empty and a second list is not, everything comes back. Returns how many projects did. */
export const bringLists = async (): Promise<number> => {
  on = true; if ((await keys('projects')).length || (await keys('files')).length || (await marked())) return 0; const l = await newest(); if (!l?.projects.length) return 0;
  for (const p of l.projects) await write('projects', p.id, p); for (const c of l.cards) await write('cards', c.id, c); for (const f of l.files) await write('files', f.id, f); return l.projects.length;
};

// ---- what this browser remembers ----
export interface Lost { t: number; name: string; why: string; kept?: number }
const MEMO = 'epic.lost', VISITS = 'epic.visits', read = <T,>(k: string, no: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? no; } catch { return no; } }, put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };
export const lostFiles = () => read<Lost[]>(MEMO, []);
export const noteLost = (x: Omit<Lost, 't'>) => { put(MEMO, [{ t: Date.now(), ...x }, ...lostFiles().filter((y) => y.name !== x.name || y.why !== x.why)].slice(0, 8)); };
/** How many visits each place remembers. All are counted up together, so a lower number is a place that was emptied. */
export const visits: { files: number; database: number; cache: number; notes: number; since: number } = { files: 0, database: 0, cache: 0, notes: 0, since: 0 };
export const noteVisit = async () => {
  const n = read<{ n: number; since: number }>(VISITS, { n: 0, since: Date.now() }); visits.notes = n.n + 1; visits.since = n.since; put(VISITS, { n: visits.notes, since: n.since });
  const num = async (f: () => Promise<Blob | null | undefined>) => { try { return +(await (await f())!.text()) || 0; } catch { return 0; } };
  if (area.ok) { visits.files = (await num(() => fromArea(`${NAME}/visits`))) + 1; await disk(`${NAME}/visits`, new Blob([String(visits.files)])).catch(() => { visits.files = 0; }); }
  try { const c = await caches.open(CACHE); visits.cache = (await num(async () => (await c.match(page('visits')))?.blob())) + 1; await c.put(page('visits'), new Response(String(visits.cache))); } catch { visits.cache = 0; }
  try { visits.database = ((await marked()) ?? 0) + 1; await write('sounds', MARK, visits.database); } catch { visits.database = 0; }
  // Told by what stayed: a place that was emptied is no place for a further copy, and after a few visits a place that never was is enough alone.
  if (visits.cache > visits.database && visits.cache > 1) { worth.database = false; worth.cache = true; } else if (visits.database > visits.cache) worth.cache = false; else if (visits.cache > 5) worth.cache = false;
};
