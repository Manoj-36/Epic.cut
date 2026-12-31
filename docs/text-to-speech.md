# Text to speech

Under **Audio > Text to speech** (a text of its own, up to 600 letters) and as a tool of every text and caption. Six languages, also mixed in one sentence: Kannada, Tamil, Telugu, Malayalam, Hindi, English. Two voices, Charvi and Satvik; speed 0.6 to 1.6; Listen before anything is added; the words can come along as captions, each at the moment it is said. "Read all captions" reads every caption where it stands, a little faster where the next one is near.

**The voice** is Mithi Tiny by Oomni (Apache 2.0, with parts of Kokoro-82M and Maya2-native, both Apache 2.0). Its six files are packed into one, `src/ai/say/say.bin`, 10.8 MB, fetched at the first use and kept. Only the networks are theirs; how they are run (`net.ts`) and everything before them is written here, without espeak-ng (GPL) and without their Python:

- `numbers.ts`: figures, money, times, percent, years and long numbers in words, for each language.
- `letters.ts`: the five Indian scripts in sounds. One table by the place of a letter in its block, then the rules of each language: silent vowels in Hindi, hard and soft consonants in Tamil and Malayalam, nasals like the sound that follows.
- `latin.ts`: English by the CMU Pronouncing Dictionary (BSD; 95,000 words, 560 kB, what an ending explains is left out), two words written as one, letters spelled out, and rules for the rest.
- `read.ts`: sentences, words and which sound belongs to which word.

**How well it is understood.** 20 sentences of the FLEURS test set for each language, read by the voice and written down by our own caption model (`tools/say/try.mjs`, then `tools/wer.mjs`):

| Language | Letters right | Words right |
|---|---|---|
| Kannada | 95.4 % | 84.9 % |
| Tamil | 94.3 % | 79.2 % |
| Telugu | 97.3 % | 89.1 % |
| Malayalam | 96.3 % | 77.1 % |
| Hindi | 92.9 % | 90.9 % |
| English | 96.0 % | 94.2 % |

The same caption model gets about 81 % of the words of the people who read the Kannada sentences, so what is missing is mostly the listener, not the voice. How natural it sounds was not judged by anybody yet.

**Speed:** one processor core of the build computer makes 1.3 to 1.6 seconds of speech in a second, with other work beside it. On the five virtual Androids the first sound of a first try came after 11 to 21 seconds, the file and opening the networks included; since then the voice gets ready while one types.

**New voice file:** `node tools/say/words.mjs cmudict.dict words.txt`, then `node tools/say/pack.mjs FOLDER words.txt src/ai/say/say.bin`.
