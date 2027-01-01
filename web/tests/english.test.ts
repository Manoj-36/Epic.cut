import { describe, expect, it } from 'vitest';
import { English } from '../src/ai/speech/english.ts';

const e = new English({ v: 1, words: ['video color grading download link phone camera professional', 'cinematic later letter', 'colon', ''], own: { 'ಫೋನ್': 'phone', 'ವಿಡಿಯೋ': 'video', 'ಲಿಂಕ್': 'link', 'ಕಾರ್': 'car', 'ಬಾರ್': 'bar', 'ಬಸ್': 'bus', 'ಹಿಟ್': 'hit', 'ಎಂಜಿನ್': 'engine' }, ends: ['ದಲ್ಲಿ', 'ಗೆ', 'ನ', 'ಯ'], loose: ['ಗೆ', 'ದಲ್ಲಿ'], bent: [['ಲ್ಲಿ', 'ನಲ್ಲಿ'], ['ಿಗೆ', 'ಗೆ']], keep: ['ಬಾರಿಗೆ'], twice: ['ಬಸ್'] });
const say = (t: string) => e.tidy(t.split(' ').map((text, i) => ({ text, start: i, end: i + 0.9, p: 1 })));
const text = (t: string) => say(t).map((w) => w.text).join(' ');

describe('English words inside Kannada', () => {
  it('leaves what is right alone', () => expect(text('ನೀವು color grading ಮಾಡಿ')).toBe('ನೀವು color grading ಮಾಡಿ'));
  it('writes an English word in Kannada letters in its own', () => expect(text('ಈ ಫೋನ್ ಮತ್ತೆ ವಿಡಿಯೋ')).toBe('ಈ phone ಮತ್ತೆ video'));
  it('keeps the Kannada ending', () => { expect(text('ವಿಡಿಯೋದಲ್ಲಿ')).toBe('videoದಲ್ಲಿ'); expect(text('ಫೋನಲ್ಲಿ')).toBe('phoneನಲ್ಲಿ'); expect(text('ಕಾರಿಗೆ')).toBe('carಗೆ'); });
  it('leaves Kannada words that only look like an English one with an ending', () => { expect(text('ಮೊದಲ ಬಾರಿಗೆ')).toBe('ಮೊದಲ ಬಾರಿಗೆ'); expect(text('ಈ ಕಾರ್ಯ')).toBe('ಈ ಕಾರ್ಯ'); });
  it('knows a doubled last letter, but not in short words that are Kannada', () => { expect(text('ಬಸ್ಸಲ್ಲಿ')).toBe('busನಲ್ಲಿ'); expect(text('ಎಂಜಿನ್ನಿಗೆ')).toBe('engineಗೆ'); expect(text('ಹಿಟ್ಟಿಗೆ')).toBe('ಹಿಟ್ಟಿಗೆ'); });
  it('joins an ending that was written apart, and its time', () => { const [w, ...rest] = say('video ದಲ್ಲಿ'); expect(rest).toEqual([]); expect(w).toMatchObject({ text: 'videoದಲ್ಲಿ', start: 0, end: 1.9 }); });
  it('does not join an ending to a Kannada word', () => expect(text('ನೀವು ಗೆ')).toBe('ನೀವು ಗೆ'));
  it('mends a word that is a letter off', () => { expect(text('profesional')).toBe('professional'); expect(text('downlodದಲ್ಲಿ')).toBe('downloadದಲ್ಲಿ'); expect(text('Profesional')).toBe('Professional'); expect(text('USB')).toBe('USB'); expect(text('Leter')).toBe('Leter'); });
  it('leaves short, unknown and doubtful words as they were heard', () => { expect(text('luts')).toBe('luts'); expect(text('blackmagic')).toBe('blackmagic'); expect(text('leter')).toBe('leter'); });
  it('refuses a file it does not know', () => expect(() => new English({ v: 2 } as never)).toThrow());
});
