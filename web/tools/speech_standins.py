"""Makes tiny ONNX graphs that "understand" a language of whistles, to test the caption code without a speech model.

Each token is a pure tone. The graphs are not neural networks: their weights are written by hand so that the right
answer is known exactly. They have the same inputs, outputs, cache and attention as real exports, so everything
around a model is proved end to end: log-mel, decoding, cache, word times, joining of pieces. They prove nothing
about how well a real model hears people.

  ctc.onnx          wave -> logits, like a wav2vec2 export (input_values -> logits)
  enc.onnx head.onnx  log-mel + length -> states -> log-probabilities of two languages side by side, like AI4Bharat's Indic Conformer
  sense.onnx words.json  tokens and mask -> chance of a text, as a sentence model has it: every token has a fixed price
  whisper-enc.onnx  log-mel [1,80,3000] -> states [1,1500,D]
  whisper-dec.onnx  merged decoder as optimum exports it: use_cache_branch, past_key_values, present, cross_attentions
  vocab.json, tokenizer.json, tones.json

Run: python tools/speech_standins.py tests/fixtures/speech      Needs: numpy, onnx.
"""
import json, os, sys
import numpy as np
import onnx
from onnx import TensorProto as P, helper as h, numpy_helper as nh

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
F, I = P.FLOAT, P.INT64
c = lambda n, v, t=np.float32: nh.from_array(np.asarray(v, dtype=t), n)
def save(name, nodes, ins, outs, init):
    m = h.make_model(h.make_graph(nodes, name, ins, outs, init), opset_imports=[h.make_opsetid('', 17)], ir_version=9)
    onnx.checker.check_model(m); onnx.save(m, f'{OUT}/{name}.onnx'); print(name, os.path.getsize(f'{OUT}/{name}.onnx'))
vi = h.make_tensor_value_info; N = h.make_node

# Bands of Whisper's 80-band log-mel, and tones in their middles.
hz = lambda m: 200 * m / 3 if m < 15 else 1000 * np.exp(np.log(6.4) * (m - 15) / 27)
top = 15 + np.log(8) * 27 / np.log(6.4)
centre = [hz(top * (i + 1) / 81) for i in range(80)]
bands = list(range(8, 8 + 3 * 16, 3)); tones = [float(round(centre[b], 2)) for b in bands]; K = len(tones)

# ---- CTC on the wave: 25 ms windows compared with each tone every 20 ms ----
WIN, HOP = 400, 320
t = np.arange(WIN) / 16000; w = np.hanning(WIN)
bank = np.stack([f(2 * np.pi * q * t) * w for q in tones for f in (np.cos, np.sin)])[:, None, :].astype(np.float32) / 100
save('ctc', [
    N('Unsqueeze', ['input_values', 'one'], ['x']),
    N('Conv', ['x', 'bank'], ['y'], strides=[HOP], pads=[WIN // 2, WIN // 2]),
    N('Mul', ['y', 'y'], ['y2']), N('Reshape', ['y2', 'pairs'], ['yp']), N('ReduceSum', ['yp', 'two'], ['e'], keepdims=0),
    N('Mul', ['e', 'gain'], ['g']), N('Transpose', ['g'], ['s'], perm=[0, 2, 1]),
    # Column 0 is "nothing", which wins when no tone is loud.
    N('Pad', ['s', 'left', 'blank'], ['logits']),
], [vi('input_values', F, ['batch', 'samples'])], [vi('logits', F, ['batch', 'time', K + 1])],
    [c('one', [1], np.int64), c('two', [2], np.int64), c('bank', bank), c('pairs', [0, K, 2, -1], np.int64), c('gain', 300), c('left', [0, 0, 1, 0, 0, 0], np.int64), c('blank', 6.0)])

# ---- sentence model: the price of each token, added up. Token 3 is dear, so a reading with it loses. ----
save('sense', [N('Gather', ['price', 'ids'], ['p']), N('Cast', ['mask'], ['m'], to=F), N('Mul', ['p', 'm'], ['pm']), N('ReduceSum', ['pm', 'one'], ['chance'], keepdims=0)],
     [vi('ids', I, ['texts', 'tokens']), vi('mask', I, ['texts', 'tokens'])], [vi('chance', F, ['texts'])], [c('price', [-3, -1, -1, -40, -2, 0, 0]), c('one', [1], np.int64)])
json.dump({'added_tokens': [{'id': 5, 'content': '[CLS]'}, {'id': 6, 'content': '[SEP]'}], 'model': {'type': 'Unigram', 'unk_id': 0, 'vocab': [['<unk>', 0], ['▁ನಮಸ್ಕಾರ', -4], ['▁', -3], ['ಸೂ', -5], ['ಮೈ', -5]]}}, open(f'{OUT}/words.json', 'w'), ensure_ascii=False)

# ---- encoder and head on log-mel of any length; the head writes two languages, 0..K for the first and K+1..2K+1 for the second ----
pick = np.zeros((80, K), np.float32)
for k, b in enumerate(bands): pick[b, k] = 1
save('enc', [N('Transpose', ['audio_signal'], ['f'], perm=[0, 2, 1]), N('MatMul', ['f', 'pick'], ['p']), N('Transpose', ['p'], ['pt'], perm=[0, 2, 1]),
             N('AveragePool', ['pt'], ['a'], kernel_shape=[2], strides=[2]), N('ReduceMax', ['audio_signal'], ['top'], keepdims=1), N('Sub', ['top', 'under'], ['thr']), N('Sub', ['a', 'thr'], ['o']), N('Relu', ['o'], ['outputs']),
             N('Div', ['length', 'two'], ['encoded_lengths'])],
     [vi('audio_signal', F, ['batch', 80, 'time']), vi('length', I, ['batch'])], [vi('outputs', F, ['batch', K, 'steps']), vi('encoded_lengths', I, ['batch'])], [c('pick', pick), c('under', 0.45), c('two', [2], np.int64)])
save('head', [N('Transpose', ['encoder_output'], ['e'], perm=[0, 2, 1]), N('Mul', ['e', 'gain'], ['g']),
              # The second language hears the same tones in the opposite order, so a wrong choice of columns shows at once.
              N('Gather', ['g', 'back'], ['r'], axis=2), N('Shape', ['g'], ['sh']), N('Slice', ['sh', 'zero', 'two'], ['bt']), N('Concat', ['bt', 'one'], ['bs'], axis=0), N('Expand', ['silence', 'bs'], ['b']),
              N('Concat', ['g', 'b', 'r', 'b'], ['all'], axis=2), N('LogSoftmax', ['all'], ['logprobs'], axis=2)],
     [vi('encoder_output', F, ['batch', K, 'steps'])], [vi('logprobs', F, ['batch', 'steps', 2 * K + 2])],
     [c('gain', 60), c('back', list(range(K))[::-1], np.int64), c('zero', [0], np.int64), c('two', [2], np.int64), c('one', [1], np.int64), c('silence', [[[9.0]]])])

# ---- Whisper: the states hold how much has been said so far, and which tone sounds now ----
D = K + 2
save('whisper-enc', [
    N('Transpose', ['input_features'], ['f'], perm=[0, 2, 1]), N('MatMul', ['f', 'pick'], ['p']), N('Transpose', ['p'], ['pt'], perm=[0, 2, 1]),
    N('AveragePool', ['pt'], ['a'], kernel_shape=[2], strides=[2]), N('Transpose', ['a'], ['at'], perm=[0, 2, 1]),
    N('ReduceMax', ['input_features'], ['top'], keepdims=1), N('Sub', ['top', 'under'], ['thr']), N('Sub', ['at', 'thr'], ['o']), N('Relu', ['o'], ['hot']),
    N('ReduceMax', ['hot'], ['most'], axes=[2], keepdims=1), N('Greater', ['most', 'little'], ['on']), N('Cast', ['on'], ['onf'], to=F),
    # Counts the tones begun so far. Silence lies halfway to the next, so whoever looks past the last tone sees nothing.
    N('Pad', ['onf', 'early'], ['d0']), N('Slice', ['d0', 'z', 'last', 'ax1'], ['before']), N('Sub', ['onf', 'before'], ['edge']), N('Relu', ['edge'], ['begin']), N('CumSum', ['begin', 'axis'], ['cum']),
    N('Sub', ['one', 'onf'], ['off']), N('Mul', ['off', 'half'], ['more']), N('Add', ['cum', 'more'], ['said']), N('Mul', ['said', 'said'], ['said2']),
    N('Concat', ['hot', 'said', 'said2'], ['last_hidden_state'], axis=2)],
    [vi('input_features', F, ['batch', 80, 3000])], [vi('last_hidden_state', F, ['batch', 1500, D])],
    [c('pick', pick), c('under', 0.45), c('little', 0.26), c('axis', 1, np.int64), c('early', [0, 1, 0, 0, 0, 0], np.int64), c('z', [0], np.int64), c('last', [1500], np.int64), c('ax1', [1], np.int64), c('one', 1.0), c('half', 0.5)])

SPECIAL = ['<|endoftext|>', '<|startoftranscript|>', '<|en|>', '<|kn|>', '<|transcribe|>', '<|nospeech|>', '<|notimestamps|>']
SPACE = K; TEXT = K + 1; V = TEXT + len(SPECIAL); EOT = TEXT
TONE = 0.24  # seconds each token sounds
BETA = 40.0
# Merged decoder. Head 0 looks everywhere and says nothing; head 1 looks at the tone after the ones already written.
def branch(cached):
    pre = 'c' if cached else 'f'
    if cached:
        nodes = [N('Identity', ['past_key_values.0.encoder.key'], [pre + 'k']), N('Identity', ['past_key_values.0.encoder.value'], [pre + 'v']),
                 N('Constant', [], [pre + 'pk'], value=nh.from_array(np.zeros((0, 2, 1, 2), np.float32))), N('Constant', [], [pre + 'pv'], value=nh.from_array(np.zeros((0, 2, 1, K), np.float32)))]
    else:
        nodes = [N('Slice', ['encoder_hidden_states', 'sK', 'sD', 'ax2'], [pre + 'a']), N('Slice', ['encoder_hidden_states', 's0', 'sK', 'ax2'], [pre + 'b']),
                 N('Unsqueeze', [pre + 'a', 'ax1'], [pre + 'a4']), N('Unsqueeze', [pre + 'b', 'ax1'], [pre + 'b4']), N('Concat', [pre + 'a4', pre + 'a4'], [pre + 'k'], axis=1), N('Concat', [pre + 'b4', pre + 'b4'], [pre + 'v'], axis=1),
                 N('Identity', [pre + 'k'], [pre + 'pk']), N('Identity', [pre + 'v'], [pre + 'pv'])]
    d = ['b', 2, 's', None]
    return h.make_graph(nodes, pre, [], [vi(pre + n, F, None) for n in ('k', 'v', 'pk', 'pv')])
logit = np.full((K, V), 0, np.float32)
for k in range(K): logit[k, k] = 60
bias = np.full(V, -30, np.float32); bias[:K] = 0; bias[EOT] = 9; bias[TEXT + 5] = -2
save('whisper-dec', [
    N('If', ['use_cache_branch'], ['K_', 'V_', 'present.0.encoder.key', 'present.0.encoder.value'], then_branch=branch(True), else_branch=branch(False)),
    # The self-attention cache carries a 1 for every piece of text written; its sum is the place in the sentence.
    N('Less', ['input_ids', 'eot'], ['istext']), N('Cast', ['istext'], ['tx'], to=F), N('Unsqueeze', ['tx', 'ax13'], ['tx4']), N('Concat', ['tx4', 'tx4'], ['mine'], axis=1),
    N('Concat', ['past_key_values.0.decoder.key', 'mine'], ['present.0.decoder.key'], axis=2), N('Concat', ['past_key_values.0.decoder.value', 'mine'], ['present.0.decoder.value'], axis=2),
    N('CumSum', ['present.0.decoder.value', 'two0'], ['cum']), N('Shape', ['input_ids'], ['ish']), N('Slice', ['ish', 'ax1', 'ax2'], ['L']), N('Neg', ['L'], ['nL']), N('Slice', ['cum', 'nL', 'big', 'ax2'], ['n']),
    N('Mul', ['n', 'tone'], ['n1']), N('Add', ['n1', 'half'], ['centre']), N('Mul', ['centre', 'beta2'], ['q0']), N('Expand', ['nbeta', 'shape1'], ['nb']), N('Shape', ['q0'], ['qs']), N('Expand', ['nbeta', 'qs'], ['q1']),
    N('Concat', ['q0', 'q1'], ['q'], axis=3), N('Mul', ['q', 'heads'], ['Q']), N('Transpose', ['K_'], ['Kt'], perm=[0, 1, 3, 2]), N('MatMul', ['Q', 'Kt'], ['s']), N('Softmax', ['s'], ['cross_attentions.0'], axis=3),
    N('MatMul', ['cross_attentions.0', 'V_'], ['r']), N('Slice', ['r', 'ax1', 'ax2', 'ax1'], ['r1']), N('Squeeze', ['r1', 'ax1'], ['r2']), N('MatMul', ['r2', 'logit'], ['l']), N('Add', ['l', 'bias'], ['logits']),
], [vi('input_ids', I, ['batch', 'seq']), vi('encoder_hidden_states', F, ['batch', 1500, D])] + [vi(f'past_key_values.0.{a}.{b}', F, ['batch', 2, f'past_{a}', {'decoder': 1, 'encoder': 2 if b == 'key' else K}[a]]) for a in ('decoder', 'encoder') for b in ('key', 'value')] + [vi('use_cache_branch', P.BOOL, [1])],
   [vi('logits', F, ['batch', 'seq', V])] + [vi(f'present.0.{a}.{b}', F, ['b', 2, 's', None]) for a in ('decoder', 'encoder') for b in ('key', 'value')] + [vi('cross_attentions.0', F, ['batch', 2, 'seq', 1500])],
   [c('eot', EOT, np.int64), c('ax1', [1], np.int64), c('ax2', [2], np.int64), c('ax13', [1, 3], np.int64), c('two0', 2, np.int64), c('big', [2 ** 40], np.int64), c('s0', [0], np.int64), c('sK', [K], np.int64), c('sD', [D], np.int64),
    c('tone', 1.0), c('half', 1.0), c('beta2', 2 * BETA), c('nbeta', [[[[-BETA]]]]), c('shape1', [1, 1, 1, 1], np.int64), c('heads', [[[[0.0]], [[1.0]]]]), c('logit', logit), c('bias', bias)])

# ---- the words behind the tones ----
def visible(b):
    bs = list(range(33, 127)) + list(range(161, 173)) + list(range(174, 256)); cs = bs[:]; n = 0
    for x in range(256):
        if x not in bs: bs.append(x); cs.append(256 + n); n += 1
    m = dict(zip(bs, map(chr, cs))); return ''.join(m[x] for x in b)
# Whisper cuts Kannada in the middle of letters: "ಕನ್ನಡ" here takes three tokens, none of them whole letters.
kn = 'ಕನ್ನಡ'.encode(); parts = [b' ' + kn[:4], kn[4:10], kn[10:]]
whisper = [*parts, ' ನಮ'.encode(), 'ಸ್ಕಾರ'.encode(), ' ನೀರು'.encode(), b' the', b' big', b' house', b'.', b',', b' cat', b's', b' ran', b' ', b'ing']
json.dump({'model': {'type': 'BPE', 'vocab': {visible(b): i for i, b in enumerate(whisper)} | {visible(b' '): SPACE}}, 'added_tokens': [{'id': TEXT + i, 'content': s, 'special': True} for i, s in enumerate(SPECIAL)]}, open(f'{OUT}/tokenizer.json', 'w'), ensure_ascii=False)
one = ['▁ನಮ', 'ಸ್ಕಾ', 'ರ', '▁ಮೈ', 'ಸೂ', 'ರು', '▁ಕ', 'ನ್ನ', 'ಡ', '▁ಅ', 'ರ', 'ಮ', 'ನೆ', '▁ನೀ', 'ರು', 'ಗೆ']
json.dump({'kn': one, 'ta': [f'▁{x}' for x in 'அஆஇஈஉஊஎஏஐஒஓகசதபம']}, open(f'{OUT}/vocab.json', 'w'), ensure_ascii=False)
json.dump(['<pad>'] + one, open(f'{OUT}/vocab-ctc.json', 'w'), ensure_ascii=False)
json.dump({'tones': tones, 'tone': TONE, 'tokens': K, 'whisper': [b.decode(errors='replace') for b in whisper]}, open(f'{OUT}/tones.json', 'w'), ensure_ascii=False)
