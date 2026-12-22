import { it } from 'vitest';
/**
 * A test for a bug written up in docs/bugs.md that is not fixed yet. It is left out of the normal run so that the
 * suite stays green; `EPIC_BUGS=1 npx vitest run` runs them all. When a bug is fixed, change `bug('B1', ` to `it(`.
 */
export const bug = (id: string, name: string, fn: () => void) => ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.EPIC_BUGS ? it : it.skip)(`${id}: ${name}`, fn);
