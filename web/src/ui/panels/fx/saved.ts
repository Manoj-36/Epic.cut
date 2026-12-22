// The person's own templates, kept on this device.
import { useSyncExternalStore } from 'react';
import { uid } from '../../../core/model.ts';
import type { Template } from '../../../core/template.ts';

const KEY = 'epic-templates';
let mine: Template[] = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((t) => t?.v === 1 && Array.isArray(t.slots)) : []; } catch { return []; } })();
const subs = new Set<() => void>();
/** False when the browser would not keep them: they then last until the page closes. */
const put = (v: Template[]) => { mine = v; for (const f of subs) f(); try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } };
export const useMine = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => mine);
export const saveTemplate = (t: Template) => { const c = { ...t, id: t.id && !t.id.startsWith('ready-') ? t.id : uid('m') }; return { t: c, kept: put([c, ...mine.filter((x) => x.id !== c.id)]) }; };
export const dropTemplate = (id: string) => put(mine.filter((x) => x.id !== id));
export const download = (t: Template) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(t, null, 1)], { type: 'application/json' })); a.download = `${t.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'template'}.epictemplate.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
