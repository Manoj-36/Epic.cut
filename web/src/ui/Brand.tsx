// The mark: a letter E built from three clips on a timeline, with one slanted cut through all of them. What lies
// behind the cut is the selected part, so it carries the accent: a mix of blues, light at the top. tools/brand.mjs makes the app icons from these paths.
export const LETTER = 'M137 126H337L306 188H183V225H287.5L256.5 287H183V324H238L207 386H137Q121 386 121 370V142Q121 126 137 126Z';
export const CUT = 'M370 126H399Q415 126 415 142V172Q415 188 399 188H339ZM320.5 225H399Q415 225 415 241V271Q415 287 399 287H289.5ZM271 324H399Q415 324 415 340V370Q415 386 399 386H240Z';
export const BLUES = ['#35c4ff', '#2b57ff'];
export const Mark = ({ s = 26 }: { s?: number }) => <svg className="mark" width={s} height={s} viewBox="103 101 330 310" aria-hidden="true"><path d={LETTER} fill="var(--ink)" /><path d={CUT} fill="url(#ec-blue)" /><defs><linearGradient id="ec-blue" x1="0" y1="0" x2="0.35" y2="1"><stop stopColor={BLUES[0]} /><stop offset="1" stopColor={BLUES[1]} /></linearGradient></defs></svg>;
/** Mark and name side by side. */
export const Brand = ({ s = 26, tag: T = 'span' }: { s?: number; tag?: 'span' | 'h1' }) => <T className="brand"><Mark s={s} />Epic Cut</T>;
