// A field that goes away while its words are marked leaves the phone's own row "Copy, Share, Select all" behind, on top of everything.
// So when another panel comes or something else is chosen, the field is let go first, while it is still there.
import { get, subscribe } from './store.ts';

export const letGo = () => {
  const at = () => { const s = get(); return `${s.view} ${s.sheet} ${s.exportOpen}`; }; let was = at();
  return subscribe(() => {
    const now = at(); if (now === was) return; was = now; const e = document.activeElement; if (!(e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && /^(text|search|number|)$/.test(e.type)))) return;
    try { e.setSelectionRange(0, 0); } catch { /* a field for numbers has none */ } e.blur();
  });
};
