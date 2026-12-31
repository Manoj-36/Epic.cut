"""Packs the small LocoTrack network (Apache-2.0) into web/public/models/tracking/dots.bin for web/src/ai/track/net/spots.ts.

  pip install onnx numpy
  python tools/convert_dots.py locotrack-s-fp16.safetensors web/public/models/tracking/dots.bin

The weights: https://huggingface.co/fastforks/locotrack-s-fp16 (the authors' own in 16 bits), "Local All-Pair Correspondence for Point
Tracking", Cho and others. Only the numbers are taken: the network itself is written out in spots.ts, and what lies between its two halves
(where the point could be, what its neighbourhood looks like, the rounds) in dots.ts. Weights are kept in 8 bits, one step for each
output. The file is a zipped ONNX file without a network in it, which readNet in net.ts can read.
"""
import gzip, json, struct, sys
import numpy as np, onnx
from onnx import helper as h, numpy_helper as nh

b = open(sys.argv[1], 'rb').read(); n = struct.unpack('<Q', b[:8])[0]; nodes, init = [], []
for k, v in json.loads(b[8:8 + n]).items():
    if k == '__metadata__': continue
    a = np.frombuffer(b[8 + n + v['data_offsets'][0]:8 + n + v['data_offsets'][1]], {'F32': np.float32, 'F16': np.float16}[v['dtype']]).astype(np.float32).reshape(v['shape'])
    if a.ndim < 2 or a.size < 64: init.append(nh.from_array(a, k)); continue
    m = np.maximum(np.abs(a.reshape(len(a), -1)).max(1) / 127, 1e-9).astype(np.float32)
    init += [nh.from_array(np.clip(np.round(a / m.reshape([-1] + [1] * (a.ndim - 1))), -127, 127).astype(np.int8), k), nh.from_array(m, k + '.s')]
    nodes.append(h.make_node('DequantizeLinear', [k, k + '.s'], [k + '.w'], axis=0))
f = h.make_model(h.make_graph(nodes, 'dots', [], [], init), opset_imports=[h.make_opsetid('', 17)], ir_version=8).SerializeToString()
open(sys.argv[2], 'wb').write(gzip.compress(f, 9, mtime=0)); print(len(f), 'zipped', len(open(sys.argv[2], 'rb').read()))
