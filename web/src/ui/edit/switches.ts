// The two rules of the main track, kept in the project and changed from the toolbar, the phone sheet and the keyboard.
import { edit, get, settle, toast } from '../store.ts';

const SAY = {
  linked: ['Texts, sounds and overlays now stay where they are when the main track changes.', 'Texts, sounds and overlays now follow the main clip under them.'],
  gaps: ['The main track closes its gaps again.', 'Main clips can now be moved apart. Gaps show the background.'],
};
export const flipProject = (k: 'linked' | 'gaps') => { edit((p) => { p[k] = !p[k]; }); settle(); toast(SAY[k][+get().project[k]]); };
