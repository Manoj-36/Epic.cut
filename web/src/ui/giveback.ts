/** Gives back the address of a picture a moment later: one that is still being loaded from it would fail with an error. */
export const giveBack = (url: string) => { if (url) setTimeout(() => URL.revokeObjectURL(url), 1500); };
