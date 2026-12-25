import { describe, expect, it } from 'vitest';
import { figures } from '../src/ai/speech/figures.ts';

const words = (s: string) => s.split(' ').map((text, i) => ({ text, start: i, end: i + 0.8, p: 0.9 }));
const w = (s: string) => figures('kn', words(s)).map((x) => x.text).join(' ');

describe('Kannada numbers in captions', () => {
  it.each([
    ['ಎರಡು ಸಾವಿರದ ಐದರಲ್ಲಿ ನಡೆಯಿತು', '2005ರಲ್ಲಿ ನಡೆಯಿತು'], ['ಸಾವಿರದ ಒಂಬೈನೂರ ನಲವತ್ತೇಳು', '1947'], ['ಹತ್ತೊಂಬತ್ತು ನೂರ ನಲವತ್ತೇಳರಲ್ಲಿ', '1947ರಲ್ಲಿ'],
    ['ಎಂಬತ್ತು ಕಿಲೋಮೀಟರ್ ಎಂದರೆ ಐವತ್ತು ಮೈಲಿ', '80 ಕಿಲೋಮೀಟರ್ ಎಂದರೆ 50 ಮೈಲಿ'], ['ಮೂರು ಲಕ್ಷದ ಮೂವತ್ತು ಸಾವಿರ ಜನ', '3,30,000 ಜನ'], ['ಮುನ್ನೂರೈವತ್ತು ರೂಪಾಯಿ', '350 ರೂಪಾಯಿ'],
    ['ಹದಿನೆಂಟನೇ ಶತಮಾನ', '18ನೇ ಶತಮಾನ'], ['ನಲವತ್ತು ಸಾವಿರಕ್ಕಿಂತಲೂ ಹೆಚ್ಚು', '40,000ಕ್ಕಿಂತಲೂ ಹೆಚ್ಚು'], ['ಇಪ್ಪತ್ತರಿಂದ ಮೂವತ್ತರವರೆಗೆ', '20ರಿಂದ 30ರವರೆಗೆ'], ['ಹದಿನೈದು ಕೋಟಿ ರೂಪಾಯಿ', '15 ಕೋಟಿ ರೂಪಾಯಿ'], ['ಎರಡು ಸಾವಿರದ ನೋಟು', '2000ರ ನೋಟು'],
    ['ಐವತ್ತು ಮೂರು ವರ್ಷ', '53 ವರ್ಷ'], ['ಎರಡ್ ಸಾವಿರ್ದಾ ಇಪ್ಪತ್ತರ', '2020ರ'], ['ಸಾವಿರದ ಒಂಬೈನೂರ ಎಪ್ಪತ್ತ್ ಒಂದರ', '1971ರ'], ['ಎರಡು ಸಾವಿರದ ಒಂಬತ್ತರಲ್ಲಿದ್ದಂತೆ', '2009ರಲ್ಲಿದ್ದಂತೆ'], ['ಎರಡು ಸೊನ್ನೆ ಸೊನ್ನೆ ಐದರ', '2005ರ'], ['ಸಂಜೆ ಆರು ಮೂವತ್ತಕ್ಕೆ', 'ಸಂಜೆ ಆರು ಮೂವತ್ತಕ್ಕೆ'],
  ])('%s', (said, written) => expect(w(said)).toBe(written));
  it('leaves words that read better as words, and what only looks like a number', () => {
    for (const s of ['ಎರಡು ಮೂರು ದಿನ', 'ಹತ್ತು ಹದಿನೈದು ಜನ', 'ಸಾವಿರ ಜನ ನೂರು ದಾರಿ', 'ಐದು ಲಕ್ಷ', 'ಆರು ಗಂಟೆಗೆ ಏಳು', 'ನೂರಾರು ಜನ ಸಾವಿರಾರು ಮನೆ', 'ಲಕ್ಷ್ಮಿ ಮತ್ತು ಲಕ್ಷಣ', 'ಒಂದು ಊರು']) expect(w(s)).toBe(s);
  });
  it('gives the figure the time of all its words, and touches no other language', () => {
    expect(figures('kn', words('ಇದು ಎರಡು ಸಾವಿರದ ಐದು ಇಸವಿ'))[1]).toEqual({ text: '2005', start: 1, end: 3.8, p: 0.9 });
    const hi = words('ಎಂಬತ್ತು'); expect(figures('hi', hi)).toBe(hi);
  });
  it('writes every number up to 9999 as it is said', () => {
    const ones = 'ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು'.split(' '), tens = 'ಇಪ್ಪತ್ತ ಮೂವತ್ತ ನಲವತ್ತ ಐವತ್ತ ಅರವತ್ತ ಎಪ್ಪತ್ತ ಎಂಬತ್ತ ತೊಂಬತ್ತ'.split(' '), grown = 'ೊಂದು ೆರಡು ಮೂರು ನಾಲ್ಕು ೈದು ಾರು ೇಳು ೆಂಟು ೊಂಬತ್ತು'.split(' '), hundreds = 'ನೂರ ಇನ್ನೂರ ಮುನ್ನೂರ ನಾನೂರ ಐನೂರ ಆರುನೂರ ಏಳುನೂರ ಎಂಟುನೂರ ಒಂಬೈನೂರ'.split(' ');
    const low = (n: number) => (n < 20 ? ones[n - 1] : n % 10 ? tens[Math.floor(n / 10) - 2] + grown[(n % 10) - 1] : `${tens[n / 10 - 2]}ು`);
    const say = (n: number) => { const t = Math.floor(n / 1000), h = Math.floor(n / 100) % 10, u = n % 100; return [t && `${ones[t - 1]} ${n % 1000 ? 'ಸಾವಿರದ' : 'ಸಾವಿರ'}`, h && (u ? hundreds[h - 1] : `${hundreds[h - 1]}ು`), u && low(u)].filter(Boolean).join(' '); };
    for (let n = 11; n < 10000; n++) if (n !== 100) expect(w(say(n))).toBe(String(n));
  });
});
