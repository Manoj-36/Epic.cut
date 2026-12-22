"""Makes the clips that the test videos of the study are cut from: photos with a moving camera, and pieces of real video.
Usage: python pool.py OUT PHOTOS_DIR VIDEO... (photos: the sample pictures of scikit-image; videos: those of scikit-video)"""
import sys, subprocess, random
from pathlib import Path
import numpy as np
from PIL import Image
out, photos, videos = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
W, H, FPS, SEC = 540, 960, 30, 4.5
random.seed(7)
def save(name, frames):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-g', '30', str(out / name)], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(f)
    p.stdin.close(); p.wait()
def camera(img, cx, cy, view, seed):
    """A window on a photo that drifts, zooms a little and shakes as a hand does."""
    r = random.Random(seed); iw, ih = img.size; n = int(FPS * SEC); dx, dy, dz = r.uniform(-.05, .05), r.uniform(-.05, .05), r.uniform(-.07, .07); ph = [r.uniform(0, 6.28) for _ in range(6)]
    if r.random() < .25: dx = dy = dz = 0
    for i in range(n):
        k = i / n; t = i / FPS; still = dx == dy == dz == 0
        jx = 0 if still else .0035 * np.sin(t * 5.1 + ph[0]) + .002 * np.sin(t * 9.7 + ph[1]); jy = 0 if still else .003 * np.sin(t * 4.3 + ph[2]) + .002 * np.sin(t * 11 + ph[3])
        vh = view * (1 + dz * k) * ih; vw = vh * W / H
        if vw > iw: vw = iw; vh = vw * H / W
        x = min(max((cx + dx * k + jx) * iw - vw / 2, 0), iw - vw); y = min(max((cy + dy * k + jy) * ih - vh / 2, 0), ih - vh)
        yield img.transform((W, H), Image.AFFINE, (vw / W, 0, x, 0, vh / H, y), Image.BICUBIC).tobytes()
shots = [('astronaut.png', .45, .25, .5), ('astronaut.png', .8, .5, .8), ('astronaut.png', .15, .55, .7), ('chelsea.png', .5, .5, .95), ('chelsea.png', .25, .4, .7), ('coffee.png', .5, .5, .95), ('coffee.png', .85, .4, .8),
         ('rocket.jpg', .5, .5, .95), ('motorcycle_left.png', .3, .5, .95), ('motorcycle_left.png', .75, .5, .8), ('hubble_deep_field.jpg', .4, .5, .6), ('retina.jpg', .5, .5, .6), ('ihc.png', .5, .5, .9), ('camera.png', .45, .4, .8), ('gravel.png', .5, .5, .9), ('color.png', .5, .5, .9)]
n = 0
for i, (f, cx, cy, v) in enumerate(shots):
    save(f'p{n:02d}.mp4', camera(Image.open(photos / f).convert('RGB'), cx, cy, v, i)); n += 1
for v, starts in zip(videos, ([0, 5], [0, 4.8], [0, 5], [0, 5])):
    for s in starts:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(s), '-t', '4.5', '-i', v, '-vf', f'scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},fps=30', '-an', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-g', '30', str(out / f'p{n:02d}.mp4')], check=True); n += 1
print(n, 'clips')
