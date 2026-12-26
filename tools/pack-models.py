#!/usr/bin/env python3
"""Makes the files of Cut out small for the way to the phone: pack-models.py IN.onnx OUT.pack [WEIGHTS.json GOAL]

A network file holds its weights as 16 or 32 bit numbers. Here each weight becomes a whole number of steps, one step for each channel,
and the size of the steps follows from how much a layer matters: WEIGHTS.json (tools/pack-feel.py) says how far the network's answer moves
when one layer alone is made coarse. GOAL is the squared error of the answer that all layers together may bring. Without them only zip.
The page puts the same network file together again (web/src/ai/pack.ts), byte for byte but for the rounded weights."""
import gzip, json, struct, sys
import numpy as np, onnx
from onnx import numpy_helper as nh

def layers(m):
    use = {}
    for n in m.graph.node:
        for i, x in enumerate(n.input): use.setdefault(x, []).append((n, i))
    out = []
    for j, t in enumerate(m.graph.initializer):
        a = nh.to_array(t)
        if a.dtype not in (np.float16, np.float32) or a.size < 512 or a.ndim < 2 or t.name not in use: continue
        n, i = use[t.name][0]
        while n.op_type == 'Cast': n, i = use[n.output[0]][0]
        if n.op_type not in ('Conv', 'MatMul', 'Gemm', 'ConvTranspose'): continue
        out.append((j, t.name, {'Conv': 0, 'Gemm': 0, 'ConvTranspose': 1}.get(n.op_type, a.ndim - 1), a))
    return out

def steps(a, ax, c):
    b = np.moveaxis(a.astype(np.float32), ax, 0); f = b.reshape(b.shape[0], -1)
    s = np.maximum(np.sqrt((f * f).mean(1)) * c, 1e-7).astype(np.float32)
    return np.moveaxis(np.round(f / s[:, None]).reshape(b.shape), 0, ax).astype(np.int32), s

def coarse(names, sizes, feel, goal, most=0.4):
    """The step of every layer: the same total error for the fewest bits."""
    A = np.array([feel[n] for n in names]); A = np.maximum(A, A.max() * 1e-9); c = np.sqrt(np.array(sizes, float) / A)
    return np.minimum(c * np.sqrt(goal / (A * c * c).sum()), most)

def pack(src, dst, feel=None, goal=0):
    raw = open(src, 'rb').read()
    if feel is None: open(dst, 'wb').write(gzip.compress(raw, 9, mtime=0)); return
    m = onnx.load(src); L = layers(m); short = lambda n: n[:-2] if n.endswith('_h') else n; feel = {short(k): v for k, v in feel.items()}
    L = [l for l in L if short(l[1]) in feel]; C = coarse([short(l[1]) for l in L], [l[3].size for l in L], feel, goal)
    parts, scales, nums, at = [], [], [], 0
    for (j, name, ax, a), c in sorted(zip(L, C), key=lambda q: raw.find(m.graph.initializer[q[0][0]].raw_data)):
        d = m.graph.initializer[j].raw_data; o = raw.find(d, at); assert o >= at, name; k, s = steps(a, ax, c); k = k.ravel(); wide = int(np.abs(k).max() > 127)
        if np.abs(k).max() > 32767: continue # it matters so much that it stays as it is
        nums.append(k.astype(np.int16).astype('<i2').view(np.uint8).reshape(-1, 2).T.tobytes() if wide else k.astype(np.int8).tobytes()); scales.append(s.tobytes())
        parts.append([o, a.size, 2 if a.dtype == np.float16 else 4, len(s), int(np.prod(a.shape[ax + 1:])), 1 + wide]); at = o + len(d)
    rest, at = [], 0
    for o, n, w, *_ in parts: rest.append(raw[at:o]); at = o + n * w
    rest.append(raw[at:]); head = json.dumps({'size': len(raw), 'parts': parts}, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    body = b'EPK1' + struct.pack('<I', len(head)) + head + b''.join(scales) + b''.join(nums) + b''.join(rest); open(dst, 'wb').write(gzip.compress(body, 9, mtime=0))

if __name__ == '__main__':
    a = sys.argv; pack(a[1], a[2], json.load(open(a[3])) if len(a) > 4 else None, float(a[4]) if len(a) > 4 else 0)
    print(a[2], len(open(a[1], 'rb').read()), '->', len(open(a[2], 'rb').read()))
