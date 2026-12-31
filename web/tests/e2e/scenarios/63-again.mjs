// Only for the search: the same project, without any separated voice, opened again six times.
import { sleep } from '../lib.mjs';
const until = async (t, f, s) => { for (let i = 0; i < s * 4; i++) { if (await t.ev(f).catch(() => false)) return true; await sleep(250); } return false; };
export default { async plain(t) {
  await t.ev(() => epic.set({ view: 'home' })); await t.ev(async () => { await epic.createProject('9:16', [await T.file('noisy.mp4')]); }); await sleep(4000); const said = [];
  for (let i = 0; i < 6; i++) { await t.page.reload({ waitUntil: 'load' }); await until(t, () => !!window.epic, 40); const ok = await until(t, () => epic.get().view === 'editor' && epic.get().project.assets.length === 1 && epic.player.blobs.has(epic.get().project.assets[0].id) && !document.querySelector('.st-gone'), 25); await sleep(3000); said.push(await t.ev(() => [...(epic.tries ?? []), document.querySelector('.st-gone') ? 'GONE' : 'fine'])); t.check(`time ${i + 1}`, ok); }
  t.measure('said', said);
} };
