"""Practice videos that are mostly drawn lines: rings, underlines, arrows, ticks, crosses, waves, frames, scribbles, thin and thick, slow and quick,
on words and on bare film, some wiped away before the scene ends, next to scenes that hold no line at all, where a find is a false one.
The recipe also says how wide each line is, how long it took to draw and the way of the pen. `held` has other colours, widths, times, films and fonts.
Usage: python3 tests/practice/pens.py OUT [REGEX] [--n=6]"""
import math, numpy as np, make as M
from make import Edit, HEX, N, PICK
HEX |= {'blue': '#2864ff', 'orange': '#ff8c1e', 'pink': '#ff50aa', 'sky': '#46c8ff', 'lime': '#b4f028', 'cream': '#fff5dc', 'wine': '#aa1432'}
for q in (M.SAY, M.QUICK, M.KNW, M.FONTS): q['more'] = q['tune']
for q in (M.SAY, M.QUICK, M.KNW, M.FONTS): q['dark'] = q['tune']
for q in (M.SAY, M.QUICK, M.KNW, M.FONTS): q['mix'] = q['tune']
M.FILMS['mix'] = [*M.FILMS['tune'], 'b_still', 'b_bikes']  # from the thirtieth on: the pens of the exam, the films and words of the practice set
M.FILMS['dark'] = ['b_gravel', 'b_carphone_pristine', 'b_still', 'b_moto', 'b_bikes']
M.FILMS['more'] = ['b_gravel', 'b_carphone_pristine', 'b_still', 'b_moto', 'b_cat']
INK = {'dark': ['ink', 'ink', 'wine', 'wine', 'blue', 'red'], 'more': ['red', 'red', 'white', 'white', 'yellow', 'sky', 'lime', 'pink', 'blue', 'cream'], 'tune': ['red', 'red', 'yellow', 'white', 'white', 'green', 'blue', 'orange', 'ink'], 'held': ['red', 'white', 'cream', 'pink', 'sky', 'lime', 'wine', 'yellow', 'ink']}
WIDE = {'dark': [3, 5, 7, 10], 'more': [3, 4, 5, 7, 8, 11], 'tune': [3, 4, 6, 9, 13], 'held': [3, 5, 7, 10, 12]}; TOOK = {'dark': [0.25, 0.4, 0.6], 'more': [0.25, 0.4, 0.55, 0.8], 'tune': [0.2, 0.35, 0.5, 0.8], 'held': [0.25, 0.4, 0.6, 0.7]}
old = M.curve
def curve(kind, r, x0, y0, x1, y1):
    cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0; u = np.linspace(0, 1, 60)
    if kind == 'loops': a0, n = r.uniform(0, 6.28), r.uniform(1.8, 2.4); return [(cx + w / 2 * (0.9 + 0.1 * t) * math.cos(a0 + 6.28 * n * t), cy + h / 2 * (0.86 + 0.14 * t) * math.sin(a0 + 6.28 * n * t)) for t in np.linspace(0, 1, 140)]
    if kind == 'wave': n = r.uniform(2.5, 4); return [(x0 + w * t, cy + h / 2 * math.sin(6.28 * n * t)) for t in u]
    if kind == 'under2': return [(x0 + w * t, y0 + h * 0.1 * math.sin(3 * t)) for t in np.linspace(0, 1, 30)] + [(x1 - w * 0.85 * t, y0 + h * (0.15 + 0.85 * min(1, t * 1.6))) for t in np.linspace(0.1, 1, 30)]
    if kind == 'frame': return [(x0 + w * a, y0 + h * b) for a, b in [(t, 0.02 * math.sin(5 * t)) for t in u[::4]] + [(1, t) for t in u[4::6]] + [(1 - t, 1 + 0.02 * math.sin(4 * t)) for t in u[3::4]] + [(0, 1 - t) for t in u[4::6]]]
    if kind == 'swoop': return [(x0 + w * t, y0 + h * (t ** 2) + h * 0.12 * math.sin(6 * t)) for t in u]
    return old(kind, r, x0, y0, x1, y1)
def even(p, n=90):
    """The same way in even steps, so that corners do not make the pen jump."""
    p = np.array(p); at = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); u = np.sort(np.concatenate([np.linspace(0, at[-1], n), at])); return list(zip(np.interp(u, at, p[:, 0]).tolist(), np.interp(u, at, p[:, 1]).tolist()))
M.curve = lambda *a: even(curve(*a))
for q in (INK, WIDE, TOOK): q['mix'] = q['held']
class Pens(Edit):
    def __init__(s, name, half, seed):
        super().__init__(name, half, seed)
        # from the eighth practice video on, other films and colours than in the first seven: what is learned from one kind of picture must hold for others
        if half == 'tune' and int(name.split('-p')[1]) > 6: s.half = 'more' if int(name.split('-p')[1]) < 13 else 'dark' if int(name.split('-p')[1]) < 20 else ['tune', 'more'][int(name.split('-p')[1]) % 2] if int(name.split('-p')[1]) < 30 else 'mix'; s.r.shuffle(s.say)
    def pen(s, kind, a, b, *box):
        col, thick, took = s.r.choice(INK[s.half]), s.r.choice(WIDE[s.half]), s.r.choice(TOOK[s.half]); b = min(b, M.DUR)
        if b - a > 0.45: s.draw(kind, a, b, *box, col, thick, min(took, (b - a) * 0.7))  # every line is finished and then stands for a moment
    def noted(s, t, d):
        """Two lines of words, one ringed or underlined, and something drawn on the film beside them."""
        r, W, H = s.r, s.W, s.H; ws = s.say.pop().split(); c = len(ws) // 2; size = int(W * r.choice([0.06, 0.08])); col = r.choice(['white', 'white', 'yellow'])
        boxes = [s.word(' '.join(p), r.choice(['plain', 'bold', 'serif', 'thin']), size, W / 2, H * 0.42 + i * size * 2, t + 0.1 + i * 0.2, t + d, col, 0, r.choice(['cut', 'fade'])) for i, p in enumerate([ws[:c], ws[c:]])]
        x0, y0, x1, y1 = r.choice(boxes); w = (x1 - x0) * r.uniform(0.4, 0.8); x = x0 + (x1 - x0 - w) * r.random(); g = r.choice([4, 12, 20]); k = r.choice(['ring', 'loops', 'line', 'under2', 'wave', 'frame', 'zig']); a, b = t + r.uniform(0.5, 0.9), t + d if r.random() < 0.7 else t + d - r.uniform(0.3, 0.5)
        s.pen(k, a, b, *((x - g, y0 - g, x + w + g, y1 + g) if k in ('ring', 'loops', 'frame') else (x, y1 + g, x + w, y1 + g + (10 if k == 'line' else 22))))
        if r.random() < 0.75: X, Y = W * r.uniform(0.1, 0.6), H * r.choice([0.12, 0.7]); s.pen(r.choice(['arrow', 'tick', 'swoop', 'ring']), a + r.uniform(0.1, 0.5), t + d, X, Y, X + W * r.uniform(0.16, 0.3), Y + W * r.uniform(0.12, 0.2))
    def film(s, t, d):
        """Lines on bare film: round things, at things, across the picture."""
        r, W, H = s.r, s.W, s.H; a = t + r.uniform(0.15, 0.5)
        for i, k in enumerate(r.sample(['ring', 'arrow', 'swoop', 'wave', 'tick', 'loops', 'frame', 'zig'], r.choice([1, 2, 3]))): X, Y = W * r.uniform(0.08, 0.4), H * (0.12 + 0.27 * i); s.pen(k, a, t + d, X, Y, X + W * r.uniform(0.2, 0.5), Y + H * r.uniform(0.06, 0.18)); a += r.uniform(0.15, 0.4)
    def plan(s):
        own = {k: getattr(Edit, k) for k in ('marked', 'quick', 'bare', 'kannada')}; none = s.r.sample(['lean', 'crowd', 'small', 'hidden', 'flicker'], 2)
        order = ['noted', 'film', none[0], 'noted', 'film', none[1]] if s.r.random() < 0.5 else ['film', 'noted', none[0], 'film', 'noted', none[1]]; it = iter(order * 3)
        # the plan of make.py walks through its own list of scenes; here each of them is the next one of ours
        for k in ('crowd', 'quick', 'marked', 'lean', 'hidden', 'flicker', 'small', 'bare', 'kannada'): setattr(s, k, lambda t, d: (lambda q: getattr(s, q)(t, d) if q in ('noted', 'film') else getattr(Edit, q)(s, t, d))(next(it)))
        super().plan()
for h, half in enumerate(['tune', 'held']):
    for n in range(N):
        if PICK.search(f'{half}-p{n}'): Pens(f'{half}-p{n}', half, 777 + 1000 * h + n * 13).make(); print(half, n, flush=True)
