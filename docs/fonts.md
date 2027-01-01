# Fonts

An app hands its fonts to everybody who opens it, and this repository will be public. "Free to download" or "free for commercial use" is not enough for that. A font is added only when its own licence, read in the maker's files, allows passing it on: SIL Open Font License 1.1, Apache 2.0, MIT or CC0.

`src/engine/fonts.ts` holds the fonts that come with the first load, `src/engine/standins.ts` those for other scripts, and `src/engine/morefonts.ts` the ones below. Their files and licence texts are in `src/fonts/NAME/`. None is fetched before someone picks it or its name in the list comes into sight; the service worker then keeps it. All are woff2 with Latin letters (and Kannada where it says so), 67 files, 2.4 MB together.

To add one: a folder in `src/fonts` with `more-NAME-latin.woff2` and `LICENSE.txt`, a line in `morefonts.ts`, a line in `FONTS` (`core/catalog.ts`), then `node tools/licences.mjs`. `tests/e2e/scenarios/43-fonts.mjs` picks it up.

## Added on 24 December 2026

Files from the npm packages `@fontsource/NAME` and `@fontsource-variable/NAME` 5.x (built from github.com/google/fonts), unchanged, unless another place is named. SIL OFL 1.1 unless it says otherwise.

| Font | Maker | Kind, or the font of the two collections it stands in for |
|---|---|---|
| Absans | Collletttivo | awwwards list |
| Hanken Grotesk | The Hanken Grotesk Project Authors (https://github.com/marcologous/hanken-grotesk) | awwwards list (HK Grotesk Wide) |
| Junicode | Peter S. Baker; from github.com/psb1558/Junicode-font, cut down to the condensed width and Latin letters | awwwards list (Junicode bold condensed) |
| League Gothic | The League Gothic Project Authors (https://github.com/theleagueof/league-gothic) | narrow poster, for Galgo Condensed, Humane, Mango Grotesque |
| Big Shoulders Display | The Big Shoulders Project Authors (https://github.com/xotypeco/big_shoulders) | narrow poster |
| Syne | The Syne Project Authors (https://gitlab.com/bonjour-monde/fonderie/syne-typeface) | wide grotesk, for HK Grotesk Wide, Dirtyline |
| Dela Gothic One | The Dela Gothic Project Authors (https://github.com/syakuzen/DelaGothic) | heavy and wide |
| Michroma | The Michroma Project Authors (https://github.com/googlefonts/Michroma-font) | wide, technical |
| Bricolage Grotesque | The Bricolage Grotesque Project Authors (https://github.com/ateliertriay/bricolage) | grotesk with character, for PP Mori, Ranade |
| Instrument Serif (upright, italic) | The Instrument Serif Project Authors (https://github.com/Instrument/instrument-serif) | serif display, for Bigilla, Harmond |
| Gloock | The Gloock Project Authors (https://github.com/duartp/gloock) | serif display |
| Bodoni Moda | The Bodoni Moda Project Authors (https://github.com/indestructible-type/Bodoni) | high contrast, for Moniqa, Flaviotte |
| Fraunces | The Fraunces Project Authors (github.com/undercasetype/Fraunces) | soft serif |
| Caprasimo | The Caprasimo Project Authors (https://github.com/docrepair-fonts/caprasimo-fonts) | seventies, for Canobis |
| Shrikhand | Jonny Pinhorn | retro |
| Monoton | Vernon Adams | neon lines |
| Bungee | The Bungee Project Authors (https://github.com/djrrb/Bungee) | signs |
| Silkscreen | The Silkscreen Project Authors (https://github.com/googlefonts/silkscreen) | pixel, for OffBit |
| Pixelify Sans | The Pixelify Sans Project Authors (https://github.com/eifetx/Pixelify-Sans) | pixel |
| Press Start 2P | The Press Start 2P Project Authors | arcade |
| Space Mono (regular, bold) | The Space Mono Project Authors (https://github.com/googlefonts/spacemono) | mono |
| Special Elite | Astigmatic | typewriter, Apache 2.0 |
| UnifrakturCook | j. "mach" wust | blackletter |
| Mr Dafoe | Alejandro Paul | brush script |
| Sacramento | Astigmatic | thin script, for Hendycroft and Pinkypie Signature |
| Rock Salt | Sideshow (Font Diner) | felt pen, Apache 2.0 |
| Rubik Glitch | The Rubik Filtered Project Authors (https://github.com/NaN-xyz/Rubik-Filtered) | broken letters |

## Added on 28 December 2026

The same packages and rules, Latin letters only, 22 files.

| Font | Maker | Kind |
|---|---|---|
| Inter | The Inter Project Authors (https://github.com/rsms/inter) | clean |
| Space Grotesk | The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) | clean, technical |
| Kosugi Maru | MOTOYA | round and clean, Apache 2.0 |
| Hammersmith One | Sorkin Type Co (www.sorkintype.com) | clean, sturdy |
| Staatliches | The Staatliches Authors (https://github.com/googlefonts/staatliches) | poster capitals |
| Secular One | The Secular One Project Authors (https://github.com/googlefonts/secular) | bold |
| Londrina Solid (weight 900) | The Londrina Solid Authors (https://github.com/marcelommp/Londrina-Typeface) | street signs |
| Black Ops One | The Black-Ops Project Authors (https://github.com/googlefonts/googlefonts-project-template) | stencil |
| Germania One | John Vargas Beltrán (www.johnvargasbeltran.com) | bold, angular |
| Lobster | The Lobster Project Authors (https://github.com/impallari/The-Lobster-Font) | brush script |
| Caveat Brush | Google Inc. | brush handwriting |
| Satisfy | Sideshow (Font Diner) | brush script, Apache 2.0 |
| Shadows Into Light Two | Kimberly Geswein (kimberlygeswein.com) | thin handwriting |
| Abril Fatface | TypeTogether (www.type-together.com) | fat serif |
| Atomic Age | Sorkin Type Co (www.sorkintype.com) | fifties |
| Rubik Scribble | The Rubik Filtered Project Authors (https://github.com/NaN-xyz/Rubik-Filtered) | scribbled |
| Emilys Candy | Font Diner (www.fontdiner.com) | curly |
| Creepster | Font Diner, Inc (diner@fontdiner.com) | horror |
| Frijole | Sideshow (a DBA of Font Diner, Inc) (www.fontdiner.com) | stamped |
| Mystery Quest | Font Diner (www.fontdiner.com) | crooked |
| Bungee Hairline | The Bungee Project Authors (https://github.com/djrrb/Bungee) | hair-thin capitals |
| Zen Tokyo Zoo | The TokyoZoo Project Authors (https://github.com/googlefonts/zen-tokyo-zoo) | striped |

### Kannada

| Font | Maker | Kind |
|---|---|---|
| Anek Kannada | The Anek Project Authors (https://github.com/EkType/Anek) | 100 to 800 |
| Anek Kannada Wide | The Anek Project Authors (https://github.com/EkType/Anek); our cut of it at its widest, 125% | 100 to 800, the nearest to a heavy wide Kannada display font |
| Padyakke Expanded One | The Padyakke Project Authors (https://github.com/DunwichType/Padyakke_Libre) | hair-thin, wide |
| Akaya Kanadaka | The Akaya Kanadaka Project Authors (https://github.com/vaishnavimurthy/Akaya-Kanadaka) | brush |
| Hubballi | The Hubballi Project Authors (https://github.com/erinmclaughlin/Hubballi) | thin, round |
| Benne | The Benne Project Authors (https://github.com/googlefonts/Benne) | book |
| Tiro Kannada | The Indigo Project Authors (https://github.com/TiroTypeworks/Indigo) | book |
| Noto Serif Kannada | The Noto Project Authors (https://github.com/notofonts/kannada) | 100 to 900 |

The joined letters ಕ್ಷ, ಸ್ತ್ರೀ, ಕ್ಕೆ, ಜ್ಞ and ರ್ಕ were shaped with HarfBuzz in every Kannada font: no missing sign, no dotted circle, all joined.

## Added on 1 January 2027

For captions in random places, which need several fonts that go together in every language. From the `@fontsource` packages, unchanged, SIL OFL 1.1. They lie in two packed files, `src/fonts/packs/fonts-north.bin` and `fonts-south.bin` (1.3 MB together, made by `tools/fontpack.mjs`, index in `src/engine/fontpacks.ts`); a font is cut out of its pack when it is first wanted, and nothing is fetched before.

| Font | Writing | Maker | Kind |
|---|---|---|---|
| Baloo 2 | Hindi | The Baloo 2 Project Authors (https://github.com/EkType/Baloo2) | round, heavy |
| Kalam | Hindi | Indian Type Foundry (info@indiantypefoundry.com) | handwriting |
| Tiro Devanagari Hindi | Hindi | The Indigo Project Authors (https://github.com/TiroTypeworks/Indigo) | book |
| Rozha One | Hindi | Indian Type Foundry (info@indiantypefoundry.com) | fat serif |
| Baloo Thambi 2 | Tamil | The Baloo 2 Project Authors (https://github.com/EkType/Baloo2) | round, heavy |
| Kavivanar | Tamil | Tharique Azeez (http://thariqueazeez.com, zeezat@gmail.com) | slanted handwriting |
| Noto Serif Tamil | Tamil | The Noto Project Authors (https://github.com/notofonts/tamil) | book |
| Coiny | Tamil | Marcelo Magalhaes (marcelommp@gmail.com @marcelommp) | round poster |
| Catamaran | Tamil | The Catamaran Authors (pria.ravichandran@gmail.com) | clean |
| Baloo Tammudu 2 | Telugu | The Baloo 2 Project Authors (https://github.com/EkType/Baloo2) | round, heavy |
| Ravi Prakash | Telugu | Silicon Andhra (fonts.siliconandhra.org). Copyright (c) 2012, Eduardo Tunni (http://www.tipo.net.ar), with Reserved Font Name 'Joti' | brush |
| Noto Serif Telugu | Telugu | The Noto Project Authors (https://github.com/notofonts/telugu) | book |
| Ramabhadra | Telugu | Andhra Pradesh Society for Knowledge Networks (fonts.siliconandhra.org). Digitized data copyright (c) 2010-2012 Google Corporation | poster |
| Tenali Ramakrishna | Telugu | Andhra Pradesh Society for Knowledge Networks (fonts.siliconandhra.org) | thin handwriting |
| Baloo Chettan 2 | Malayalam | The Baloo 2 Project Authors (https://github.com/EkType/Baloo2) | round, heavy |
| Chilanka | Malayalam | The Chilanka Project Authors (https://gitlab.com/smc/fonts/chilanka/) | handwriting |
| Noto Serif Malayalam | Malayalam | The Noto Project Authors (https://github.com/notofonts/malayalam) | book |
| Gayathri | Malayalam | The Gayathri Project Authors (https://gitlab.com/smc/fonts/gayathri) | clean, round |

## Left out

**Fit and Fit Kannada** (DJR): a font that is sold. Anek Kannada Wide at weight 800 comes nearest.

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
