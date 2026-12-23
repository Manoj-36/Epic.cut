"""shrink.py FROM TO kind[,file=kind..]   kind: half (16-bit weights), eight (8-bit weights), pack (8-bit sums in the big matrix products, for WASM), full"""
import sys, os, shutil, onnx
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export import half_store, eight_store
src, to, kinds = sys.argv[1:4]; os.makedirs(to, exist_ok=True); shutil.copy(src + '/constants.json', to); total = 0
kinds = kinds.split(','); own = dict(k.split('=') for k in kinds[1:])
for f in ('encoder', 'decoder', 'memory-encoder', 'memory-attention'):
    m = onnx.load(f'{src}/{f}.onnx'); k = own.get(f, kinds[0])
    if k == 'half': m = half_store(m)
    if k == 'eight': m = half_store(eight_store(m))
    if k == 'pack':
        from onnxruntime.quantization import quantize_dynamic, QuantType
        quantize_dynamic(f'{src}/{f}.onnx', f'{to}/{f}.onnx', op_types_to_quantize=['MatMul', 'Gemm'], per_channel=True, weight_type=QuantType.QInt8, reduce_range=True); m = half_store(onnx.load(f'{to}/{f}.onnx'))
    onnx.checker.check_model(m); onnx.save(m, f'{to}/{f}.onnx'); n = os.path.getsize(f'{to}/{f}.onnx'); total += n; print(f, k, round(n / 1e6, 1), 'MB')
print('all', round(total / 1e6, 1), 'MB')
