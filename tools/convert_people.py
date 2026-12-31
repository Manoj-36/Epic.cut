"""Turns PaddleSeg's PP-HumanSeg v2 Lite (Apache-2.0) into web/public/models/people.bin, the small format that
web/src/engine/cutout.ts runs on the graphics chip.

  pip install onnx onnxruntime numpy
  python tools/convert_people.py model.onnx web/public/models/people.bin [CHECK.json]

model.onnx: https://huggingface.co/clickup/pp-humansegv2-lite-onnx (192 by 192, weights unchanged from PaddleSeg).
The network only ever looks at neighbours, so it can look at a picture of any shape: sizes are not in the file, every step says
instead how much smaller than the picture its result is. Weights are whole numbers from -127 to 127 with one step a channel.
CHECK.json gets what the original network answers to a made-up picture, for tests/people.test.ts.

File layout, all of it zipped: uint32 header length, JSON header, padding to 4 bytes, float32 numbers (steps and biases), int8 weights.
"""
import base64, gzip, json, struct, sys
import numpy as np, onnx, onnxruntime as ort
from onnx import numpy_helper as nh

src, dst = sys.argv[1:3]; SIDE = 192
m = onnx.load(src); g = m.graph
const = {n.output[0]: nh.to_array(n.attribute[0].t) for n in g.node if n.op_type == 'Constant'}
nodes = [n for n in g.node if n.op_type != 'Constant']

# How large each result is: the network is run once and asked for all of them.
names = [n.output[0] for n in nodes if n.op_type not in ('Shape', 'Cast', 'Slice', 'Gather')]
seen = onnx.ModelProto(); seen.CopyFrom(m); seen.graph.output.extend(onnx.ValueInfoProto(name=n) for n in names if n != g.output[0].name)
s = ort.InferenceSession(seen.SerializeToString()); made = np.random.default_rng(5).random((1, 3, SIDE, SIDE), np.float32)
shape = {o.name: v.shape for o, v in zip(s.get_outputs(), s.run(None, {'x': made * 2 - 1}))}
down = lambda n: SIDE // shape[n][2] if shape[n][2] > 1 else 0   # 0: one value for the whole picture

ops, by, same, floats, bytes8 = [], {}, {}, [], []
real = lambda n: same.get(n, n)
def put(r): ops.append(r); by[r['o']] = r
attr = lambda n, k, d=None: next((list(a.ints) or a.i for a in n.attribute if a.name == k), d)
for n in nodes:
    i, o, t = [real(x) for x in n.input], n.output[0], n.op_type
    if t == 'Conv':
        w = const[i[1]]; b = const[i[2]] if len(i) > 2 else np.zeros(w.shape[0], np.float32); deep = attr(n, 'group', 1) > 1
        put(dict(op='dw' if deep else 'conv', i=i[0], o=o, k=w.shape[2], stride=attr(n, 'strides')[0], w=w.astype(np.float64), b=b.astype(np.float64)))
    elif t == 'BatchNormalization':
        a, b, mean, var = [const[x].astype(np.float64) for x in i[1:]]; r = by[i[0]]; k = a / np.sqrt(var + next(q.f for q in n.attribute if q.name == 'epsilon'))
        r['w'] = r['w'] * k[:, None, None, None]; r['b'] = (r['b'] - mean) * k + b; same[o] = r['o']
    elif t in ('Relu', 'HardSwish', 'HardSigmoid'):
        by[i[0]]['act'] = {'Relu': 'relu', 'HardSwish': 'hswish', 'HardSigmoid': 'hsig'}[t]; same[o] = i[0]
    elif t == 'GlobalAveragePool': put(dict(op='pool', i=i[0], o=o, n=1))
    elif t == 'AveragePool': put(dict(op='pool', i=i[0], o=o, n={3: 2, 2: 4}[attr(n, 'kernel_shape')[0]]))   # as Paddle parts a picture into n by n fields
    elif t == 'Gather': same[o] = i[0]
    elif t in ('Add', 'Mul'): put(dict(op=t.lower(), i=i[0], j=i[1], o=o))
    elif t == 'Resize': put(dict(op='resize', i=i[0], o=o, d=down(o)))
    elif t == 'Concat' and attr(n, 'axis') == 1: put(dict(op='cat', i=i[0], all=i, o=o))
    elif t == 'Softmax':
        # Of two answers, ground and person, only their difference counts.
        z = by[i[0]]; c = by[z['i']]; assert z['op'] == 'resize' and c['op'] == 'conv' and c['w'].shape[0] == 2
        c['w'] = c['w'][1:] - c['w'][:1]; c['b'] = c['b'][1:] - c['b'][:1]; z['op'] = 'out'; z.pop('d')
    elif t not in ('Shape', 'Cast', 'Slice', 'Concat'): raise SystemExit(f'unknown step {t}')

no = {'x': 0}; nf = nb = 0; head = []
for r in ops:
    h = dict(op=r['op'], i=no[r['i']]); no[r['o']] = len(no)
    if 'j' in r: h['j'] = no[r['j']]
    if 'all' in r: h['all'] = [no[x] for x in r['all']]
    for k in ('k', 'stride', 'act', 'n', 'd'):
        if k in r: h[k] = r[k]
    if 'w' in r:
        w = r['w'].astype(np.float32); step = np.maximum(np.abs(w).reshape(len(w), -1).max(1) / 127, 1e-9).astype(np.float32); h['c'] = len(w); h['w'] = nb; h['f'] = nf
        q = np.clip(np.round(w / step[:, None, None, None]), -127, 127).astype(np.int8); bytes8.append(q.ravel()); nb += q.size; floats += [step, r['b'].astype(np.float32)]; nf += 2 * len(w)
    head.append(h)
j = json.dumps(dict(source='PaddleSeg PP-HumanSeg v2 Lite, Apache-2.0', floats=nf, ops=head), separators=(',', ':')).encode(); j += b' ' * (-(len(j) + 4) % 4)
raw = struct.pack('<I', len(j)) + j + np.concatenate(floats).tobytes() + np.concatenate(bytes8).tobytes()
open(dst, 'wb').write(gzip.compress(raw, 9, mtime=0)); print(len(nodes), 'steps,', len(head), 'after folding,', nb, 'weights,', len(open(dst, 'rb').read()), 'bytes')

if len(sys.argv) > 3:
    # A picture that is easy to make again anywhere, and the answer of the original.
    y, x = np.mgrid[0:SIDE, 0:SIDE]; p = np.stack([(x * 5 + y * 3) % 256, (x * y // 32) % 256, (y * 7) % 256], -1).astype(np.uint8); d = np.hypot((x - 96) / 40, (y - 118) / 78) < 1; p[d] = (90, 60, 50); d = np.hypot(x - 96, y - 42) < 22; p[d] = (200, 150, 130)
    out = ort.InferenceSession(src).run(None, {'x': (p.astype(np.float32) / 127.5 - 1).transpose(2, 0, 1)[None]})[0][0, 1]
    json.dump(dict(side=SIDE, answer=base64.b64encode((out[2::4, 2::4] * 255).round().astype(np.uint8).tobytes()).decode()), open(sys.argv[3], 'w'))
