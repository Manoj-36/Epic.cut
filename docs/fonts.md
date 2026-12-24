# Fonts

An app hands its fonts to everybody who opens it, and this repository will be public. "Free to download" or "free for commercial use" is not enough for that. A font is added only when its own licence, read in the maker's files, allows passing it on: SIL Open Font License 1.1, Apache 2.0, MIT or CC0.

`src/engine/fonts.ts` holds the fonts that come with the first load, `src/engine/standins.ts` those for other scripts, and `src/engine/morefonts.ts` the ones below. Their files and licence texts are in `src/fonts/NAME/`. None is fetched before someone picks it or its name in the list comes into sight; the service worker then keeps it. All are woff2 with Latin letters (and Kannada where it says so), 45 files, 1.7 MB together.

To add one: a folder in `src/fonts` with `more-NAME-latin.woff2` and `LICENSE.txt`, a line in `morefonts.ts`, a line in `FONTS` (`core/catalog.ts`), then `node tools/licences.mjs`. `tests/e2e/scenarios/43-fonts.mjs` picks it up.

## Added on 24 December 2026

Files from the npm packages `@fontsource/NAME` and `@fontsource-variable/NAME` 5.x (built from github.com/google/fonts), unchanged, unless another place is named. SIL OFL 1.1 unless it says otherwise.

| Font | Maker | Kind, or the font of the two collections it stands in for |
|---|---|---|
| Absans | Collletttivo | awwwards list |
| Hanken Grotesk | the Hanken Grotesk authors; the later form of HK Grotesk | awwwards list (HK Grotesk Wide) |
| Junicode | Peter S. Baker, github.com/psb1558/Junicode-font; cut down to the condensed width and Latin letters | awwwards list (Junicode bold condensed) |
| League Gothic | The League of Moveable Type | narrow poster, for Galgo Condensed, Humane, Mango Grotesque |
| Big Shoulders Display | Patric King | narrow poster |
| Syne | Bonjour Monde | wide grotesk, for HK Grotesk Wide, Dirtyline |
| Dela Gothic One | artakana | heavy and wide |
| Michroma | Vernon Adams | wide, technical |
| Bricolage Grotesque | Atelier Triay | grotesk with character, for PP Mori, Ranade |
| Instrument Serif (upright, italic) | Instrument | serif display, for Bigilla, Harmond |
| Gloock | Duarte Pinto | serif display |
| Bodoni Moda | Owen Earl | high contrast, for Moniqa, Flaviotte |
| Fraunces | Undercase Type | soft serif |
| Caprasimo | Flavia Zimbardi and others | seventies, for Canobis |
| Shrikhand | Jonny Pinhorn | retro |
| Monoton | Vernon Adams | neon lines |
| Bungee | David Jonathan Ross | signs |
| Silkscreen | Jason Kottke | pixel, for OffBit |
| Pixelify Sans | Stefie Justprince | pixel |
| Press Start 2P | CodeMan38 | arcade |
| Space Mono (regular, bold) | Colophon Foundry | mono |
| Special Elite | Astigmatic | typewriter, Apache 2.0 |
| UnifrakturCook | j. "mach" wust | blackletter |
| Mr Dafoe | Alejandro Paul | brush script |
| Sacramento | Astigmatic | thin script, for Hendycroft and Pinkypie Signature |
| Rock Salt | Sideshow | felt pen, Apache 2.0 |
| Rubik Glitch | NaN | broken letters |

### Kannada

| Font | Maker | Kind |
|---|---|---|
| Anek Kannada | Ek Type | 100 to 800 |
| Anek Kannada Wide | Ek Type; our cut of the same font at its widest, 125% | 100 to 800, the nearest to a heavy wide Kannada display font |
| Padyakke Expanded One | James Puckett, Dunwich Type | heavy, wide |
| Akaya Kanadaka | Vaishnavi Murthy, Juan Luis Blanco | brush |
| Hubballi | Erin McLaughlin | thin, round |
| Benne | John Harrington | book |
| Tiro Kannada | Tiro Typeworks | book |
| Noto Serif Kannada | Google | 100 to 900 |

The joined letters ಕ್ಷ, ಸ್ತ್ರೀ, ಕ್ಕೆ, ಜ್ಞ and ರ್ಕ were shaped with HarfBuzz in every Kannada font: no missing sign, no dotted circle, all joined.

## Left out

**Fit and Fit Kannada** (DJR): a font that is sold. Anek Kannada Wide at weight 800 and Padyakke Expanded One come nearest.

From the awwwards collection:

| Font | Why not |
|---|---|
| Geist | already in the app (OFL) |
| Vercetti Regular | "Licence Amicale": may be shared with friends and colleagues, not handed out by an app |
| Mango Grotesque, Galgo Condensed | the pages only say "commercial use allowed"; no licence text that allows passing the files on |
| Ranade | from Fontshare, whose own licence is not an open one as far as we know; the text itself was not read this time |
| PP Mori, Pangram Sans Rounded | free versions of fonts that Pangram Pangram sells; no open licence found, their page was not read this time |
| Aalto Display, Unique, Round 8, Nohemi, Dirtyline 36Daysoftype, Humane, Saint Regus, Manuscribe, Harmond, Wagon, Milky Walky, Bigilla, Mamen Chisa, Vegawanty, Bosch Display, Neue Metana Next, Flaviotte, Canobis, IF Durer, OffBit, Wriggle, Moniqa | no open licence found so far; not every maker's page was read. Until one is found they stay out |

From allfreefonts.co, page 3 (Benifas, Hendycroft Signature, Fatrove, Alqest, Amazing, Estilo, Cafialent, Bayari, Morvik, Bolgek, Bastan, London, Wosh, Pinkypie Signature, Myope, Symphony Calligraphy, Eloires, Delight, Sylona, Prime Nordic, Roman Escort): the page names neither maker nor licence for any of them, only "free for personal and commercial use" by the site itself. None is added.

A person can still use any of these: download it, then **Add a font file** in the text panel. It stays on the device.
