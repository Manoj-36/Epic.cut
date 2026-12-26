#!/usr/bin/env python3
"""How much every layer of a network matters: pack-feel.py NET.onnx OUT.json PICTURE.png...   (for pack-models.py)

One layer after the other is made coarse, all others stay, and the answer is held against the true one. What comes out for a layer is the
squared error of the answer for a step of 1; halving the step quarters it. The pictures should be of many kinds; free ones, never a person's own."""
import importlib, json, sys
import numpy as np, onnx, onnxruntime as ort
from PIL import Image
from onnx import numpy_helper as nh
P = importlib.import_module('pack-models'); net, out, pics = sys.argv[1], sys.argv[2], sys.argv[3:]; STEP = 0.05
m = onnx.load(net); s = ort.InferenceSession(net); i = s.get_inputs()[0]; sh = [d if isinstance(d, int) else 512 for d in i.shape]; first = sh[1] == 3; h, w = (sh[2], sh[3]) if first else (sh[1], sh[2])
def numbers(f):
    x = np.asarray(Image.open(f).convert('RGB').resize((w, h)), np.float32) / 255
    if first: x = ((x - [.485, .456, .406]) / [.229, .224, .225]).transpose(2, 0, 1) # the cut-out's own way
    return x[None].astype(np.float32)
X = [numbers(f) for f in pics]; true = [s.run(None, {i.name: x}) for x in X]
def off():
    t = ort.InferenceSession(m.SerializeToString()); e = [[float(((a - c) ** 2).sum() / max((c ** 2).sum(), 1e-3 * c.size)) for a, c in zip(t.run(None, {i.name: x}), r)] for x, r in zip(X, true)]; return float(np.mean(e))
feel = {}
for j, name, ax, a in P.layers(m):
    k, st = P.steps(a, ax, STEP); t = m.graph.initializer[j]; b = np.moveaxis(k, ax, 0); r = np.moveaxis((b.reshape(b.shape[0], -1) * st[:, None]).reshape(b.shape), 0, ax).astype(a.dtype)
    t.CopyFrom(nh.from_array(r, name)); feel[name] = off() / STEP ** 2; t.CopyFrom(nh.from_array(a, name))
json.dump(feel, open(out, 'w'))
