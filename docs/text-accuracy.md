# How well the text reader reads

Numbers for `web/src/ai/text/`, measured on videos whose texts are known. "Before" is the reader before it was made faster (commit dfa7185), "now" is the reader of 22 December. Both ran on the same 105 videos and the same build computer (4 cores, no graphics chip, headless Chrome). **None of this was measured on a phone.**

## The videos

`node web/tests/text/cases.mjs` lists them; the same list comes out every time. 210 videos of 4 to 5 seconds, half for tuning, half (`--set=held`) only for these numbers. Most are drawn by our own text engine over moving pictures, with every font, preset and move; one in seven is drawn by ffmpeg and libass with fonts we do not have; some hold no text. The colours are picked at random, so a few are close to unreadable for people too (black letters with a black outline).

```
node tests/text/score.mjs CASES --set=held --url=http://127.0.0.1:5213/ --save=out.jsonl
```

## Words, by script

| Script | Texts in the held half | Wrong letters before | Wrong letters now |
| --- | --- | --- | --- |
| English | 123, about 1590 letters | 9.2% | 7.5% |
| Kannada | 4, 36 letters | 2.8% | 2.8% (one gap between words lost) |
| Malayalam | 2, 29 letters | 0% | 0% |
| Telugu | 1, 13 letters | 0% | 0% |
| Hindi | 3, 31 letters | 45%: two without a mistake, one all wrong | two without a mistake, that one is no longer found |
| Tamil | 2, 26 letters | 65% | 65%: one without a mistake, one all wrong |

The Hindi and the Tamil failure are both near-black letters with a black outline. The samples of the Indian scripts are small and all in our own fonts, so these numbers say "it works", not "it is this good on real reels". Other scripts (Bengali, Gujarati, Arabic and so on) are not read at all.

## Everything else, all scripts together (105 videos, 135 texts)

| | Before | Now |
| --- | --- | --- |
| Texts found | 88.1% | 88.9% |
| Things found that are not there | 19 | 15 |
| Texts read without a mistake | 67.2% | 75.0% |
| Place off by (middle value), share of width / height | 0.001 / 0.001 | 0.001 / 0.001 |
| Height off by (middle value) | 3.6% | 3.1% |
| Start off by (middle value); within 0.1 s | 0.019 s; 75.6% | 0.007 s; 84.2% |
| End off by (middle value); within 0.1 s | 0.000 s; 84.0% | 0.000 s; 84.2% |
| Colour off by (middle value, of 255); within 25 | 2; 88.0% | 2; 89.8% |
| Same font, of ours | 86.1% | 87.3% |
| Same kind of font | 92.4% | 93.3% |
| Outline or none, right | 80.7% | 84.2% |
| Box or none, right | 99.2% | 100.0% |
| Shadow or none, right | 70.3% | 67.9% |
| Gradient or none, right | 95.0% | 95.8% |
| Way in: exactly right / right family, of 67 that have one | 37.3% / 52.2% | 53.0% / 62.1% |
| Way in: left alone, of 52 without | 96.2% | 100.0% |
| Way out: exactly right / right family, of 16 that have one | 62.5% / 62.5% | 68.8% / 68.8% |
| Way out: left alone, of 103 without | 86.4% | 85.6% |
| Movement while it stands: exactly right / right family, of 16 that have one | 25.0% / 25.0% | 25.0% / 25.0% |
| Movement while it stands: left alone, of 103 without | 83.5% | 88.5% |

"Things found that are not there" are mostly patterns in the picture taken for a few letters, or a second reading of a real text. Shadows and slow movements while a text stands are the weakest parts.

## The owner's reference reel

22.5 seconds, 720 x 1280, 60 frames a second, one title whose fonts change every tenth of a second.

| Text | Read as |
| --- | --- |
| FT KERALA | FT KERALA, 1.30 to 4.00 s |
| SHORT | SHORT, seven looks one after the other, 1.30 to 4.03 s |
| ESCAPE | ESCAPE, six looks, 1.27 to 4.03 s |
| FROM SOCIETY | FROM SCCIETY, 1.63 to 4.18 s: one wrong letter. It is 20 pixels high in the file |

Nothing was found that is not there.

## Time

The whole study of the reel ("template from video"), old and new one after the other on the same computer: before 93, 99, 99 and 86 seconds, now 48, 50 and 47. Of the 47: walking through the video 10, reading 15, a second look 3, moves 10. The short test videos gained only about 10%, because loading the nets is a large part of their time.

What made the difference: the nets run in their own worker and search while the video is still being walked through; only the rows where something changed are searched; with 4 cores and 4 GB of memory a second worker reads too, and up to three lines are worked on at once; lines that are hardly letters are given up earlier. And a decoder that swallowed a picture held up each such picture for six seconds; now it takes a tenth of a second (`FrameSource.exact` in `engine/media.ts`), which also helps the editor and the export with such files.
