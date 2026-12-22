// How far written text is from what was said. WER counts words, CER letters. For Kannada and its relatives CER says
// more: one wrong vowel sign makes a long word wrong.
/** Only what is heard counts: marks, capitals and invisible joiners are left out. */
export const plain = (s) => s.normalize('NFC').toLowerCase().replace(/[\u200b-\u200d\ufeff]/g, '').replace(/['’]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** Fewest changes, additions and losses that turn one list into the other. */
export const distance = (a, b) => {
  const v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let p = v[0]; v[0] = i; for (let j = 1; j <= b.length; j++) { const q = v[j]; v[j] = Math.min(q + 1, v[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } }
  return v[b.length];
};
/** Over many clips, each counted by its length. `pairs`: [said, written]. */
export const score = (pairs) => {
  let we = 0, w = 0, ce = 0, c = 0;
  for (const [said, got] of pairs) { const a = plain(said), b = plain(got), x = a ? a.split(' ') : [], y = b ? b.split(' ') : []; we += distance(x, y); w += x.length; const p = [...a.replaceAll(' ', '')], q = [...b.replaceAll(' ', '')]; ce += distance(p, q); c += p.length; }
  return { wer: we / Math.max(1, w), cer: ce / Math.max(1, c), words: w, clips: pairs.length };
};
