// Whole-text tools, for the phone's bar and the computer's panel.
import { autoSplit, lasting } from '../../../core/textedit.ts';
import { edit, set, settle, toast } from '../../store.ts';

export const lastingText = (id: string) => { let did = false; edit((p) => ((did = lasting(p, id)) ? undefined : false)); settle(); toast(did ? 'The text now lasts the whole video' : 'It already lasts the whole video'); };
export const splitText = (id: string) => { let made: string[] = []; edit((p) => ((made = autoSplit(p, id)).length ? undefined : false)); settle(); if (made.length) set({ sel: [made[0]] }); toast(made.length ? `${made.length} texts, one after the other` : 'Write it on two lines or in two sentences first'); };
