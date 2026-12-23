"""f16.py FROM.onnx TO.onnx : EdgeTAM's encoder with 16-bit sums, for WebGPU with shader-f16. Pixels go in and features come out as 32-bit."""
import sys, numpy as np, onnx
from onnx import numpy_helper as nh, helper as oh, TensorProto as T
m = onnx.load(sys.argv[1]); g = m.graph
stay = {x for n in g.node if n.op_type == 'Resize' for x in n.input[1:]}
for w in g.initializer:
    if w.data_type == T.FLOAT and w.name not in stay:
        a = nh.to_array(w); small = (a != 0) & (abs(a) < 6e-8); a = np.where(small, np.sign(a) * 6e-8, a)   # nothing may turn into a division by zero
        w.CopyFrom(nh.from_array(a.astype(np.float16), w.name))
assert not any(n.op_type in ('Constant', 'Cast') for n in g.node)
ins, outs = [i.name for i in g.input], [o.name for o in g.output]
for n in g.node:
    for i, x in enumerate(n.input): n.input[i] = x + '_16' if x in ins or x in outs else x
    for i, x in enumerate(n.output): n.output[i] = x + '_16' if x in outs else x
nodes = [oh.make_node('Cast', [x], [x + '_16'], to=T.FLOAT16) for x in ins] + list(g.node) + [oh.make_node('Cast', [x + '_16'], [x], to=T.FLOAT) for x in outs]
del g.node[:]; g.node.extend(nodes); del g.value_info[:]
onnx.checker.check_model(m); onnx.save(m, sys.argv[2])
