"""Writes the four pieces as ONNX for onnxruntime-web and shrinks them.  export.py MODEL SIZE OUTDIR [half|eight]
half  = 16-bit weights and sums (WebGPU with shader-f16)      eight = 8-bit weights, 32-bit sums (WASM, and WebGPU without f16)"""
import sys, os, json, numpy as np, torch, onnx, onnxslim
from onnx import numpy_helper as nh, helper as oh, TensorProto as T
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parts


def save(mod, args, path, ins, outs, dyn=None):
    torch.onnx.export(mod, args, path, input_names=ins, output_names=outs, dynamic_axes=dyn, opset_version=18, dynamo=False, do_constant_folding=True)
    m = onnxslim.slim(onnx.load(path)); once(m); onnx.save(m, path); return m


def once(m):
    """The same table written several times is kept once."""
    seen, to, keep = {}, {}, []
    for w in m.graph.initializer:
        key = (w.data_type, tuple(w.dims), nh.to_array(w).tobytes())
        if key in seen: to[w.name] = seen[key]
        else: seen[key] = w.name; keep.append(w)
    del m.graph.initializer[:]; m.graph.initializer.extend(keep)
    for n in m.graph.node:
        for i, x in enumerate(n.input): n.input[i] = to.get(x, x)


def half_store(m, least=1024):
    """Weights kept as 16-bit numbers, turned back into 32-bit when loading. Runs everywhere, same sums as before."""
    keep, casts = [], []
    for w in m.graph.initializer:
        a = nh.to_array(w)
        if w.data_type == T.FLOAT and a.size >= least:
            name = w.name + '_h'; keep.append(nh.from_array(a.astype(np.float16), name)); casts.append(oh.make_node('Cast', [name], [w.name], to=T.FLOAT))
        else: keep.append(w)
    del m.graph.initializer[:]; m.graph.initializer.extend(keep)
    nodes = list(m.graph.node); del m.graph.node[:]; m.graph.node.extend(casts + nodes); return m


def eight_store(m, least=4096):
    """Weights kept as 8-bit numbers with one scale per row, turned back into 32-bit when loading (the runtime folds this away once)."""
    keep, back = [], []
    for w in m.graph.initializer:
        a = nh.to_array(w)
        if w.data_type != T.FLOAT or a.size < least or a.ndim < 2:
            keep.append(w); continue
        user = [(n.op_type, list(n.input).index(w.name)) for n in m.graph.node if w.name in n.input]
        axis = 1 if user and user[0][0] == 'MatMul' and user[0][1] == 1 else 0
        red = tuple(i for i in range(a.ndim) if i != axis)
        s = np.maximum(np.abs(a).max(red) / 127, 1e-12).astype(np.float32); sh = [1] * a.ndim; sh[axis] = -1
        q = np.clip(np.round(a / s.reshape(sh)), -127, 127).astype(np.int8); n = w.name
        keep += [nh.from_array(q, n + '_q'), nh.from_array(s, n + '_s')]
        back.append(oh.make_node('DequantizeLinear', [n + '_q', n + '_s'], [n], axis=axis))
    del m.graph.initializer[:]; m.graph.initializer.extend(keep)
    nodes = list(m.graph.node); del m.graph.node[:]; m.graph.node.extend(back + nodes); return m


if __name__ == '__main__':
    name, S, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]; os.makedirs(out, exist_ok=True); g = S // 16
    with torch.inference_mode():
        m = parts.load(name, S); k = parts.constants(m, S)
        I, P, R, A = parts.Image(m), parts.Point(m), parts.Remember(m, S), parts.Attend(m, S)
        f = I(torch.randn(1, 3, S, S))
        save(I, (torch.randn(1, 3, S, S),), out + '/encoder.onnx', ['pixels'], ['feats0', 'feats1', 'feats2'], {'pixels': {2: 'size', 3: 'size'}} if name == 'edge' else None)   # EdgeTAM's encoder is the same file at every size
        pt = (torch.rand(1, 1, 3, 2) * S, torch.tensor([[[1, 0, 1]]], dtype=torch.int32), torch.zeros(1, 1, 4 * g, 4 * g), torch.zeros(1), torch.zeros(1))
        save(P, (*f, *pt), out + '/decoder.onnx', ['feats0', 'feats1', 'feats2', 'points', 'labels', 'prior', 'use_prior', 'multi'], ['mask', 'iou', 'score', 'pointer'], {'points': {2: 'n'}, 'labels': {2: 'n'}})
        r = P(*f, *pt)
        save(R, (f[2], r[0], r[2], torch.ones(1)), out + '/memory-encoder.onnx', ['feats2', 'mask', 'score', 'from_click'], ['tokens', 'tokens_pos'])
        n = len(k['places']); M = 2 * n + 8
        save(A, (f[2], torch.randn(1, M, 64), torch.randn(1, M, 64), torch.cat([torch.tensor(k['places'] * 2), torch.full((8,), k['none'])]).int()), out + '/memory-attention.onnx', ['feats2', 'memory', 'memory_pos', 'memory_index'], ['conditioned'], {'memory': {1: 'm'}, 'memory_pos': {1: 'm'}, 'memory_index': {0: 'm'}})
        k['tokens'] = n; json.dump({a: ([[round(x, 6) for x in b] for b in v] if isinstance(v, list) and isinstance(v[0], list) else [round(x, 6) for x in v] if isinstance(v, list) and isinstance(v[0], float) else v) for a, v in k.items()}, open(out + '/constants.json', 'w'))
    for f in sorted(os.listdir(out)):
        if f.endswith('.onnx'): print(f, os.path.getsize(out + '/' + f) // 1000, 'kB', sorted({n.op_type for n in onnx.load(out + '/' + f).graph.node}))
