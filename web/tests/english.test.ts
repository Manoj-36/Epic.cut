import { describe, expect, it } from 'vitest';
import { English } from '../src/ai/speech/english.ts';

const e = new English({ v: 1, words: ['video color grading download link phone camera professional', 'cinematic later letter', 'colon', ''], own: { 'ಫೋನ್': 'phone', 'ವಿಡಿಯೋ': 'video', 'ಲಿಂಕ್': 'link' }, ends: ['ದಲ್ಲಿ', 'ಗೆ', 'ನ'], loose: ['ಗೆ', 'ದಲ್ಲಿ'], bent: [['ಲ್ಲಿ', 'ಅಲ್ಲಿ']] });
const say = (t: string) => e.tidy(t.split(' ').map((text, i) => ({ text, start: i, end: i + 0.9, p: 1 })));
const text = (t: string) => say(t).map((w) => w.text).join(' ');

describe('English words inside Kannada', () => {
  it('leaves what is right alone', () => expect(text('ನೀವು color grading ಮಾಡಿ')).toBe('ನೀವು color grading ಮಾಡಿ'));
  it('writes an English word in Kannada letters in its own', () => expect(text('ಈ ಫೋನ್ ಮತ್ತೆ ವಿಡಿಯೋ')).toBe('ಈ phone ಮತ್ತೆ video'));
  it('keeps the Kannada ending', () => { expect(text('ವಿಡಿಯೋದಲ್ಲಿ')).toBe('videoದಲ್ಲಿ'); expect(text('ಫೋನಲ್ಲಿ')).toBe('phoneಅಲ್ಲಿ'); });
  it('joins an ending that was written apart, and its time', () => { const [w, ...rest] = say('video ದಲ್ಲಿ'); expect(rest).toEqual([]); expect(w).toMatchObject({ text: 'videoದಲ್ಲಿ', start: 0, end: 1.9 }); });
  it('does not join an ending to a Kannada word', () => expect(text('ನೀವು ಗೆ')).toBe('ನೀವು ಗೆ'));
  it('mends a word that is a letter off', () => { expect(text('profesional')).toBe('professional'); expect(text('downlodದಲ್ಲಿ')).toBe('downloadದಲ್ಲಿ'); });
  it('leaves short, unknown and doubtful words as they were heard', () => { expect(text('luts')).toBe('luts'); expect(text('blackmagic')).toBe('blackmagic'); expect(text('leter')).toBe('leter'); });
  it('refuses a file it does not know', () => expect(() => new English({ v: 2 } as never)).toThrow());
});
