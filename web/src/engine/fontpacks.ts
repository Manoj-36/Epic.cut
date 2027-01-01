// Made by tools/fontpack.mjs: several fonts in one file, with the place of each. Letters, where its piece begins, how long it is.
export const PACK_LETTERS: Record<string, string> = {
  devanagari: 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF',
  tamil: 'U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC',
  telugu: 'U+0951-0952,U+0964-0965,U+0C00-0C7F,U+1CDA,U+1CF2,U+200C-200D,U+25CC',
  malayalam: 'U+0307,U+0323,U+0951-0952,U+0964-0965,U+0D00-0D7F,U+1CDA,U+1CF2,U+200C-200D,U+20B9,U+25CC,U+A830-A832',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-200B,U+200E-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
};
export const PACKED: [name: string, pack: 'north' | 'south', parts: [letters: string, at: number, size: number][]][] = [
  ['Baloo 2', 'north', [['devanagari', 0, 53996], ['latin', 53996, 19904]]],
  ['Kalam', 'north', [['devanagari', 73900, 108356], ['latin', 182256, 21964]]],
  ['Tiro Devanagari Hindi', 'north', [['devanagari', 204220, 96188], ['latin', 300408, 25720]]],
  ['Rozha One', 'north', [['devanagari', 326128, 70600], ['latin', 396728, 17728]]],
  ['Baloo Thambi 2', 'north', [['tamil', 414456, 17916], ['latin', 432372, 18772]]],
  ['Kavivanar', 'north', [['tamil', 451144, 13440], ['latin', 464584, 10924]]],
  ['Noto Serif Tamil', 'north', [['tamil', 475508, 14304], ['latin', 489812, 12076]]],
  ['Coiny', 'north', [['tamil', 501888, 15192], ['latin', 517080, 16432]]],
  ['Catamaran', 'north', [['tamil', 533512, 10756], ['latin', 544268, 8616]]],
  ['Baloo Tammudu 2', 'south', [['telugu', 0, 43088], ['latin', 43088, 18896]]],
  ['Ravi Prakash', 'south', [['telugu', 61984, 76792], ['latin', 138776, 10376]]],
  ['Noto Serif Telugu', 'south', [['telugu', 149152, 37764], ['latin', 186916, 11832]]],
  ['Ramabhadra', 'south', [['telugu', 198748, 134368], ['latin', 333116, 9808]]],
  ['Baloo Chettan 2', 'south', [['malayalam', 342924, 21116], ['latin', 364040, 19900]]],
  ['Chilanka', 'south', [['malayalam', 383940, 103960], ['latin', 487900, 17200]]],
  ['Noto Serif Malayalam', 'south', [['malayalam', 505100, 21836], ['latin', 526936, 11724]]],
  ['Gayathri', 'south', [['malayalam', 538660, 48088], ['latin', 586748, 8796]]],
  ['Tenali Ramakrishna', 'south', [['telugu', 595544, 150936], ['latin', 746480, 10296]]],
];
