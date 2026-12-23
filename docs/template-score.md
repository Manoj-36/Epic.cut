# How well a template matches the video it was made from

"Turn a finished video into a template" is scored on two real reels that the owner supplied. They are other people's work: the reels, the lists of what is in them, and all pictures stay outside this repository. This page says how the score is made, so that it can be repeated with any video.

## The measure

For each reel a person writes down, from pictures ten to twelve times a second, what is really there: every cut (time, kind), every picture laid on top (time, box), every line of text (words, first and last moment, box, kind of letters, weight, italic, colour, and how it comes in where that is plain to see), and every line drawn by hand (time, box, colour). The list was written before any tuning. A script then compares the finished template with it. Each part is a number from 0 to 100, and the score of a reel is their plain mean, over the parts that the reel has.

| Part | What counts as right |
| --- | --- |
| Cuts | A cut within 0.1 s. Twice the hits, over the cuts in the list plus the cuts in the template, so made-up cuts cost as much as missed ones |
| Transitions | For every cut in the list: the template has it, and with the same kind of change (hard, flash, light leak, dissolve, dropping in). The opening and the ending count too, where they are more than a cut |
| Layers | Start and end within 0.1 s, and the two boxes share more than 0.6 of their area. Made-up ones cost |
| Words | Single words, small and capital letters treated alike, no other mistake allowed, seen at the right time and place. Made-up words cost |
| Text timing | Half for a start, half for an end within 0.1 s |
| Text place and size | Half for a middle within 3% of the picture, half for a width within 15% |
| Text look | Share of: serif or not, weight (light, regular, bold), italic, colour within 48 of 255 in every channel, and coming in at once where the list says so |
| Drawn lines | A quarter each for start, end (0.12 s), box (more than half shared) and colour. Made-up ones cost |
| Picture by picture | The template is filled with the reel's own moments and drawn at 90 times; the share of points that differ by no more than 32 of 255 in every channel |

A line of text that was not found gets nothing in timing, place and look as well. So one missed line costs four times, which is what a person feels who has to add it by hand.

Weak spots of the measure: the reel's own words and transitions are still in the pictures that the template is filled with, so the last part says nothing about missed words, and it counts a transition twice (the lowest pictures are all in the middle of one). Text printed on paper in the scene is not in the list, and neither are texts of a tenth of a second that nobody can read.
