# Custom point

Follow, next to Face, Body, Hands and Object: any spot of the picture. Tap it, or hold and drag to place it under a magnifying glass. Everything that can follow a face can follow it: texts, stickers, pictures, blur, effects.

## How it holds on

`web/src/ai/track/point.ts`, no model and nothing to download. Every picture of the clip is looked at in a copy 480 points wide (360 on weak phones), about 4 to 20 ms each on the build computer.

1. **Corners around the spot** are carried from picture to picture by light and shade (Lucas and Kanade's method, three to four sizes, checked forwards and back). They vote on where the spot went, how large it became and how it turned.
2. **The spot's own look**, a small colour patch, is searched for close to where they say, to a part of a pixel, and set against the first look, so small errors do not add up. When it turns or comes nearer, up to seven more looks are kept.
3. **Corners that go another way** than the spot belong to something else, such as the hill behind a hand, and lose their vote.
4. **Something passes in front:** the corners go one after the other and the patch no longer looks like itself. The spot is then hidden (or held, as the person likes) and searched for, wider and wider, in several sizes, along with the movement of the whole picture. It counts as found only when what lies around it fits too.

**Plain spots** such as sky are measured when the target is put down. The panel says that they will slip and offers the best place close by.

**Two points** on the same thing also tell its size and turn. **Four points** to pin a picture on a flat surface are not built: that needs pictures drawn in perspective.

**Wrong somewhere?** Go there, "Wrong or lost? Mark again", put the target right: it goes on from there, and what came before stays.

## Limits

- **On the very rim** of a thing the target can go with what lies behind it. A little inside the thing it holds: on a moving toy car before gravel, spots inside are off by 0.3 to 0.7 of 720 points, spots on its outline were lost.
- A very thin thing, such as a stick's tip in the grass, is lost within a second or two. Mark the whole stick with Object instead and choose Lower end. Swinging hands are the job of Hands.
