"""Turns MediaPipe's selfie_segmenter.tflite (Apache-2.0) into web/public/models/segmenter.bin,
the small format that web/src/engine/cutout.ts runs on the GPU.

  pip install tflite numpy
  python tools/convert_segmenter.py selfie_segmenter.tflite web/public/models/segmenter.bin [photo.png]

With a photo it also runs a plain NumPy version of the network and writes photo.mask.png and
photo.mask.f32, which the browser test compares with the GPU result.

File layout: uint32 header length, JSON header, padding to 4 bytes, float16 weights.
"""
import json, struct, sys
import numpy as np
import tflite

src, dst = sys.argv[1:3]
buf = open(src, 'rb').read()
model = tflite.Model.GetRootAsModel(buf, 0)
g = model.Subgraphs(0)
names = {v: k for k, v in vars(tflite.BuiltinOperator).items() if isinstance(v, int)}

def opts(o, cls):
    t = cls(); q = o.BuiltinOptions(); t.Init(q.Bytes, q.Pos); return t

def shape(i): return [int(x) for x in g.Tensors(i).ShapeAsNumpy()] if g.Tensors(i).ShapeLength() else []

def const(i):
    t = g.Tensors(i); d = model.Buffers(t.Buffer()).DataAsNumpy()
    if isinstance(d, int) or len(d) == 0: return None
    dt = {0: np.float32, 1: np.float16, 2: np.int32}[t.Type()]
    return np.frombuffer(d.tobytes(), dt).reshape(shape(i))

consts, ops = {}, []
for i in range(g.OperatorsLength()):
    o = g.Operators(i); c = model.OperatorCodes(o.OpcodeIndex())
    n = names[max(c.BuiltinCode(), c.DeprecatedBuiltinCode())]
    ins = [int(x) for x in o.InputsAsNumpy() if x >= 0]; out = int(o.Outputs(0))
    if n == 'DEQUANTIZE': consts[out] = const(ins[0]).astype(np.float32); continue
    w = lambda k: consts[ins[k]] if ins[k] in consts else const(ins[k])
    r = dict(i=ins[0], o=out, s=shape(out))
    if n == 'CONV_2D': q = opts(o, tflite.Conv2DOptions); r.update(op='conv', w=w(1), b=w(2), stride=q.StrideW())
    elif n == 'DEPTHWISE_CONV_2D': q = opts(o, tflite.DepthwiseConv2DOptions); r.update(op='dw', w=w(1), b=w(2), stride=q.StrideW())
    elif n == 'CUSTOM': r.update(op='up2', w=w(1), b=w(2))
    elif n in ('RELU', 'HARD_SWISH', 'LOGISTIC'): r.update(op={'RELU': 'relu', 'HARD_SWISH': 'hswish', 'LOGISTIC': 'sigmoid'}[n])
    elif n in ('MEAN', 'AVERAGE_POOL_2D'): r.update(op='mean')
    elif n in ('ADD', 'MUL'): r.update(op=n.lower(), j=ins[1])
    elif n == 'RESIZE_BILINEAR': r.update(op='resize')
    else: raise SystemExit('unknown op ' + n)
    ops.append(r)
inp, outp = int(g.Inputs(0)), int(g.Outputs(0))

# Fold an activation into the layer before it when nothing else reads that layer.
uses = {}
for r in ops:
    for k in ('i', 'j'):
        if k in r: uses[r[k]] = uses.get(r[k], 0) + 1
folded, by = [], {}
for r in ops:
    if r['op'] in ('relu', 'hswish', 'sigmoid') and r['i'] in by and uses[r['i']] == 1 and by[r['i']]['op'] in ('conv', 'dw', 'up2') and 'act' not in by[r['i']]:
        p = by.pop(r['i']); p['act'] = r['op']; p['o'] = r['o']; by[r['o']] = p; continue
    folded.append(r); by[r['o']] = r

if len(sys.argv) > 3:
    from PIL import Image
    H, W = shape(inp)[1:3]
    x = np.asarray(Image.open(sys.argv[3]).convert('RGB').resize((W, H), Image.BILINEAR), np.float32) / 255
    act = dict(relu=lambda v: np.maximum(v, 0), hswish=lambda v: v * np.clip(v + 3, 0, 6) / 6, sigmoid=lambda v: 1 / (1 + np.exp(-v)))
    T = {inp: x}
    def same(v, k, s):
        ps = []
        for n in v.shape[:2]:
            t = max((-(-n // s) - 1) * s + k - n, 0); ps.append((t // 2, t - t // 2))
        return np.pad(v, ps + [(0, 0)])
    for r in folded:
        a = T[r['i']]; op = r['op']
        if op in ('conv', 'dw'):
            k = r['w'].shape[1]; s = r['stride']; a = same(a, k, s) if k > 1 else a
            oh, ow = r['s'][1:3]; y = np.zeros(r['s'][1:], np.float32)
            for dy in range(k):
                for dx in range(k):
                    v = a[dy:dy + oh * s:s, dx:dx + ow * s:s]
                    y += v @ r['w'][:, dy, dx, :].T if op == 'conv' else v * r['w'][0, dy, dx]
            y += r['b']
        elif op == 'up2':
            y = np.zeros(r['s'][1:], np.float32)
            for dy in range(2):
                for dx in range(2): y[dy::2, dx::2, 0] = a @ r['w'][0, dy, dx] + r['b'][0]
        elif op == 'mean': y = a.mean((0, 1), keepdims=True)
        elif op == 'add': y = a + T[r['j']]
        elif op == 'mul': y = a * T[r['j']]
        elif op == 'resize':
            oh, ow = r['s'][1:3]
            def ax(n, m): p = np.clip((np.arange(m) + .5) * n / m - .5, 0, n - 1); lo = np.floor(p).astype(int); return lo, np.minimum(lo + 1, n - 1), (p - lo)
            a0, a1, fy = ax(a.shape[0], oh); b0, b1, fx = ax(a.shape[1], ow); fy = fy[:, None, None]; fx = fx[None, :, None]
            y = (a[a0][:, b0] * (1 - fx) + a[a0][:, b1] * fx) * (1 - fy) + (a[a1][:, b0] * (1 - fx) + a[a1][:, b1] * fx) * fy
        else: y = act[op](a)
        assert list(y.shape) == r['s'][1:], (op, y.shape, r['s'])
        T[r['o']] = act[r['act']](y) if 'act' in r else y
    m = T[outp][..., 0]
    Image.fromarray((m * 255).astype(np.uint8)).save(sys.argv[3] + '.mask.png'); m.astype(np.float32).tofile(sys.argv[3] + '.mask.f32')
    Image.fromarray((x * 255).round().astype(np.uint8)).save(sys.argv[3] + '.in.png')

blob, head = [], []
off = 0
for r in folded:
    h = {k: v for k, v in r.items() if k not in ('w', 'b', 's')}
    h['s'] = r['s'][1:]
    for k in ('w', 'b'):
        if k in r: a = r[k].astype(np.float16).ravel(); h[k] = [off, list(r[k].shape)]; blob.append(a); off += a.size
    head.append(h)
j = json.dumps(dict(source='MediaPipe selfie_segmenter, Apache-2.0', input=inp, output=outp, size=shape(inp)[1:3], ops=head), separators=(',', ':')).encode()
j += b' ' * (-(len(j) + 4) % 4)
open(dst, 'wb').write(struct.pack('<I', len(j)) + j + np.concatenate(blob).tobytes())
print(len(ops), 'ops,', len(head), 'after folding,', off, 'weights')
