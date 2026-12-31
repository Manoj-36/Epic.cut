// The voice that reads a text: figures in words, letters in sounds, sentences in lines.
import { describe, expect, it } from 'vitest';
import { Latin } from '../src/ai/say/latin.ts';
import { wordOf } from '../src/ai/say/letters.ts';
import { inWords } from '../src/ai/say/numbers.ts';
import { idsOf, kindOf, lineOf, linesOf } from '../src/ai/say/read.ts';
const latin = new Latin('0hello h0xl1o\n0video v1idI2o\n0run R1xn');

describe('text to speech', () => {
  it('says figures and signs in words, in each language', () => {
    expect(inWords('₹1,250', 'kn')).toBe('ಸಾವಿರದ ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ'); expect(inWords('25ರಲ್ಲಿ, 10:30ಕ್ಕೆ', 'kn')).toBe('ಇಪ್ಪತ್ತೈದರಲ್ಲಿ, ಹತ್ತು ಮೂವತ್ತಕ್ಕೆ'); expect(inWords('೨೫', 'kn')).toBe('ಇಪ್ಪತ್ತೈದು');
    expect(inWords('45%', 'hi')).toBe('पैंतालीस प्रतिशत'); expect(inWords('345', 'ta')).toBe('முந்நூற்று நாற்பத்தி ஐந்து'); expect(inWords('2005', 'te')).toBe('రెండు వేల ఐదు'); expect(inWords('1000', 'ml')).toBe('ആയിരം');
    expect(inWords('In 1995 the 21st cost $20.50 at 10:05.', 'en')).toBe('In nineteen ninety five the twenty first cost twenty dollars fifty at ten oh five.'); expect(inWords('Call 9845012345', 'en')).toBe('Call nine eight four five zero, one two three four five'); expect(inWords('3.14', 'en')).toBe('three point one four');
  });
  it('knows how the letters of each language are said', () => {
    expect(wordOf('ನಮಸ್ಕಾರ', 'kn')).toBe('nˈamaskaːra'); expect(wordOf('ಹೊಸ', 'kn')).toBe('hˈosa'); expect(wordOf('ಬೆಂಗಳೂರು', 'kn')).toBe('bˈeŋɡaɭuːru');
    expect(wordOf('मौसम', 'hi')).toBe('mˈɔːsəm'); expect(wordOf('कितना', 'hi')).toBe('kˈɪtnaː'); expect(wordOf('पेड़', 'hi')).toMatch(/ɽ$/); // silent vowels stay silent
    expect(wordOf('தமிழ்', 'ta')).toBe('tˈamiɻ'); expect(wordOf('அகம்', 'ta')).toBe('ˈaɡam'); expect(wordOf('பக்கம்', 'ta')).toBe('pˈakkam'); expect(wordOf('பச்சை', 'ta')).toBe('pˈaʧʧaɪ');
    expect(wordOf('നന്ദി', 'ml')).toBe('nˈandi'); expect(wordOf('തെലുഗു', 'ml')).toBe('tˈeluɡu');
  });
  it('says English words by its list, by their endings and by rule', () => {
    expect(latin.word('Hello')).toBe('həlˈO'); expect(latin.word('videos')).toBe('vˈɪdiˌOz'); expect(latin.word('running')).toBe('ɹˈʌnɪŋ'); expect(latin.word('GPS')).toBe('ʤˈipˈiˈɛs'); expect(latin.word('Mysuru')).toMatch(/ˈ/);
  });
  it('has a number for every sound it writes', () => { for (const [w, l] of [['ಕ್ಷಮೆ', 'kn'], ['ಜ್ಞಾನ', 'kn'], ['ऋषि', 'hi'], ['आँख', 'hi'], ['ஞாயிறு', 'ta'], ['റ്റാറ്റാ', 'ml'], ['వృక్షం', 'te']] as const) { const s = wordOf(w, l); expect(idsOf(s).length, `${w} ${s}`).toBe([...s].length); } });
  it('keeps which word each sound belongs to', () => { const l = lineOf('ನಾನು, ನೀನು!', 'kn', latin); expect(l.words).toEqual(['ನಾನು,', 'ನೀನು!']); expect(l.ids[0]).toBe(0); expect(l.of.at(-1)).toBe(-1); expect(l.of.filter((x) => x === 1).length).toBeGreaterThan(5); expect(l.ids).toHaveLength(l.of.length); });
  it('cuts long texts between words and shows the words as they were written', () => {
    const t = 'ಈ video 25 ನಿಮಿಷ ಇದೆ. '.repeat(3) + 'ಒಂದು '.repeat(120), l = linesOf(t, 'kn', latin); expect(l.every((x) => x.text.length <= 190)).toBe(true); expect(l.length).toBeGreaterThan(5); expect(l[0].shown.join(' ')).toBe('ಈ video 25 ನಿಮಿಷ ಇದೆ.'); expect(linesOf('45 ಜನ', 'kn', latin)[0].shown).toEqual(['45', 'ಜನ']); expect(linesOf('In 1995', 'en', latin)[0].shown.filter(Boolean)).toEqual(['In', '1995']);
    expect(linesOf('😀 …', 'en', latin)).toEqual([]);
  });
  it('sees the language from the letters', () => { expect(kindOf('ಈ video ತುಂಬಾ super')).toBe('kn'); expect(kindOf('Hello there')).toBe('en'); expect(kindOf('123')).toBe('en'); });
});
