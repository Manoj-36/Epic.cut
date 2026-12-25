/** Where the time of a cut-out goes, for the line in the console at its end. */
export const laps: Record<string, number> = {};
export const lap = (what: string, since: number) => { const now = performance.now(); laps[what] = (laps[what] ?? 0) + now - since; return now; };
export const lapsSay = (n: number) => Object.entries(laps).map(([k, v]) => `${k} ${Math.round(v / Math.max(1, n))}`).join(', ');
export const lapsClear = () => { for (const k of Object.keys(laps)) delete laps[k]; };
