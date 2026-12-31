// Audio effects: what a clip's own sound can be turned into. How each one is made is in engine/voices.ts.
import type { Clip } from './model.ts';

export type VoiceKind = 'Voice' | 'Room' | 'Lo-fi' | 'Tone' | 'Motion';
/** `a`: name and start of the first slider, `b`: of a second one where it matters. Both run from 0 to 1. */
export interface VoiceFx { id: string; name: string; kind: VoiceKind; words: string; a: [string, number]; b?: [string, number] }
const v = (id: string, name: string, kind: VoiceKind, words: string, a: number | [string, number], b?: [string, number]): VoiceFx => ({ id, name, kind, words, a: Array.isArray(a) ? a : ['Strength', a], b });

export const VOICES: VoiceFx[] = [
  v('high', 'Chipmunk', 'Voice', 'high squeaky helium squirrel cartoon funny mouse', 1), v('kid', 'Kid', 'Voice', 'child baby young small boy girl', 0.6), v('deep', 'Deep', 'Voice', 'low bass man trailer villain', 1), v('monster', 'Monster', 'Voice', 'demon beast horror scary devil', 0.7, ['Growl', 0.5]), v('giant', 'Giant', 'Voice', 'huge slow big troll titan', 0.6), v('robot', 'Robot', 'Voice', 'machine metal cyborg', 1),
  v('android', 'Android', 'Voice', 'robot monotone vocoder flat computer assistant', 0.9, ['Pitch', 0.35]), v('alien', 'Alien', 'Voice', 'space ufo martian extraterrestrial', 0.7, ['Wobble', 0.5]), v('ghost', 'Ghost', 'Voice', 'spirit haunted halloween horror spooky', 0.7), v('whisper', 'Whisper', 'Voice', 'secret quiet breath asmr', 0.9), v('sweet', 'Sweet', 'Voice', 'soft girl cute light female woman', 0.6), v('pitch', 'Pitch', 'Voice', 'tune key semitones higher lower change', ['Pitch', 0.7]),
  v('echo', 'Echo', 'Room', 'delay repeat mountains', 1, ['Time', 0.4]), v('micecho', 'Mic echo', 'Room', 'karaoke ktv microphone singing stage', 0.5), v('room', 'Room', 'Room', 'small space reverb natural', 0.5, ['Size', 0.4]), v('bathroom', 'Bathroom', 'Room', 'tiles shower reverb bright', 0.5), v('hall', 'Hall', 'Room', 'reverb big concert auditorium', 0.5, ['Size', 0.5]), v('cathedral', 'Cathedral', 'Room', 'church temple holy huge reverb', 0.5, ['Size', 0.6]),
  v('stadium', 'Stadium', 'Room', 'arena announcer sports crowd speaker', 0.6), v('concert', 'Concert', 'Room', 'live stage show music venue', 0.5), v('cave', 'Cave', 'Room', 'cavern rock drip dark echo', 0.6, ['Size', 0.5]), v('tunnel', 'Tunnel', 'Room', 'pipe subway metal tube', 0.6), v('plate', 'Plate', 'Room', 'studio singer vocal reverb', 0.45), v('air', 'Air', 'Room', 'open light breath wide', 0.5), v('dream', 'Dream', 'Room', 'dreamy memory flashback heaven soft', 0.6),
  v('telephone', 'Telephone', 'Lo-fi', 'phone call cell', 1), v('megaphone', 'Megaphone', 'Lo-fi', 'loudspeaker bullhorn protest police', 0.7), v('walkie', 'Walkie-talkie', 'Lo-fi', 'radio police army soldier transceiver', 0.7, ['Noise', 0.4]), v('radio', 'Radio', 'Lo-fi', 'old am station', 1), v('broadcast', 'Broadcast', 'Lo-fi', 'news anchor tv host podcast fm studio', 0.7), v('lofi', 'Lo-fi', 'Lo-fi', 'lofi chill tape cassette warm wobble', 0.6),
  v('vinyl', 'Vinyl', 'Lo-fi', 'record player crackle old turntable lp', 0.6, ['Crackle', 0.5]), v('gramophone', 'Gramophone', 'Lo-fi', 'antique horn 1920s phonograph vintage', 0.8, ['Crackle', 0.5]), v('arcade', 'Arcade', 'Lo-fi', '8 bit game retro pixel gameboy bitcrush', 0.6), v('distorted', 'Distorted', 'Lo-fi', 'distortion broken overdrive loud meme earrape fuzz', 0.5),
  v('muffled', 'Muffled', 'Tone', 'behind wall next door pillow low pass', 0.7), v('underwater', 'Underwater', 'Tone', 'sea pool diving bubble ocean', 0.7), v('warm', 'Warm', 'Tone', 'soft tube analog cozy', 0.6), v('bright', 'Bright', 'Tone', 'clear shine', 0.6), v('crisp', 'Crisp', 'Tone', 'sharp detail asmr clear', 0.6), v('bass', 'Bass boost', 'Tone', 'low heavy booster', 0.6), v('sub', 'Sub boost', 'Tone', 'deep low rumble 808 subwoofer', 0.6), v('treble', 'Treble', 'Tone', 'high tinny boost', 0.6),
  v('chorus', 'Chorus', 'Motion', 'double choir many wide', 0.5, ['Speed', 0.3]), v('flanger', 'Flanger', 'Motion', 'jet sweep swirl', 0.6, ['Speed', 0.25]), v('phaser', 'Phaser', 'Motion', 'swirl sweep psychedelic', 0.7, ['Speed', 0.3]), v('tremolo', 'Tremolo', 'Motion', 'shake pulse volume helicopter fan', 0.7, ['Speed', 0.4]), v('vibrato', 'Vibrato', 'Motion', 'shaky wavering nervous singing', 0.5, ['Speed', 0.5]), v('orbit', 'Orbit', 'Motion', '8d audio around head headphones pan rotate', 0.8, ['Speed', 0.3]),
];
export const voiceOf = (id: string) => VOICES.find((x) => x.id === id);
export const VOICE_KINDS: VoiceKind[] = ['Voice', 'Room', 'Lo-fi', 'Tone', 'Motion'];
/** The five sounds from before there were sliders. Untouched, they play just as they did. */
const FIRST = new Set(['deep', 'high', 'echo', 'robot', 'radio']);
export const LOUDEST = 10;
/** Whether the sound of a clip goes through the newer tools at all: anything else is mixed as it always was. */
export const worked = (c: Clip) => (c.voice !== 'none' && (!FIRST.has(c.voice) || c.voiceAmount !== undefined || c.voiceMore !== undefined)) || !!c.clean || !!c.enhance || !!c.even || pushed(c);
/** Louder than twice the file: held under full level so that it does not crackle. */
export const pushed = (c: Clip) => !!c.even || (!!c.guard && Math.max(c.volume, ...(c.kf.volume ?? []).map((k) => k.v)) > 2.0001);
/** All that shapes a clip's sound, apart from volume and fades. */
export const treated = (c: Clip) => JSON.stringify([c.voice, c.voiceAmount, c.voiceMore, c.clean, c.enhance, c.even?.gain, c.parts]);
