"""Makes the reference numbers for tests/speech.test.ts: log-mel pictures from the original code.

Whisper: transformers' WhisperFeatureExtractor. NeMo: its FilterbankFeatures recipe written out with numpy and
transformers' mel filters (librosa's scale and areas). Needs: numpy, transformers. No torch.
Run: python tools/mel_reference.py tests/fixtures/mel.json
"""
import json, sys
import numpy as np
from transformers import WhisperFeatureExtractor
from transformers.audio_utils import mel_filter_bank

def wave(seconds):
    """A sound both sides can make without a file: a gliding, pulsing tone with overtones and seeded noise."""
    n = int(16000 * seconds); t = np.arange(n) / 16000
    seed, noise = 1, np.empty(n)
    for i in range(n):
        seed = seed * 16807 % 2147483647; noise[i] = seed / 2147483647 - 0.5
    x = sum(np.sin(2 * np.pi * (140 * k * t + 30 * k * t * t)) / k for k in range(1, 9))
    return (0.12 * x * (0.55 + 0.45 * np.sin(2 * np.pi * 3 * t)) + 0.02 * noise).astype(np.float32)

def nemo(x, mels=80, mode='reflect'):
    x = np.concatenate([x[:1], x[1:] - np.float32(0.97) * x[:-1]]).astype(np.float64)
    pad = np.pad(x, 256, mode=mode)
    win = np.zeros(512); win[56:456] = 0.5 - 0.5 * np.cos(2 * np.pi * np.arange(400) / 399)
    f = np.stack([pad[i:i + 512] * win for i in range(0, len(pad) - 511, 160)])
    p = np.abs(np.fft.rfft(f)) ** 2
    b = mel_filter_bank(257, mels, 0, 8000, 16000, norm='slaney', mel_scale='slaney')
    y = np.log(p @ b + 2 ** -24).T
    n = len(x) // 160; m = y[:, :n].mean(1, keepdims=True); s = y[:, :n].std(1, ddof=1, keepdims=True) + 1e-5
    y = (y - m) / s; y[:, n:] = 0
    return y

pick = lambda y: {'shape': list(y.shape), 'at': [[int(m), int(t), round(float(y[m, t]), 6)] for m in range(0, y.shape[0], 7) for t in sorted({0, 1, 2, 57, 100, 199, 200, 201, 202, min(y.shape[1] - 1, 2999)}) if t < y.shape[1]], 'mean': float(y.mean()), 'std': float(y.std())}
x = wave(2.013)
out = {'seconds': 2.013, 'samples': len(x), 'first': [round(float(v), 7) for v in x[:4]]}
for m in (80, 128):
    out[f'whisper{m}'] = pick(WhisperFeatureExtractor(feature_size=m)(x, sampling_rate=16000, return_tensors='np').input_features[0])
out['nemo'] = pick(nemo(x)); out['nemoZero'] = pick(nemo(x, mode='constant'))
json.dump(out, open(sys.argv[1], 'w'))
print({k: v['shape'] for k, v in out.items() if isinstance(v, dict)})
