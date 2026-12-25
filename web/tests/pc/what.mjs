// Says which browser this is and what it can do here: node what.mjs URL
import { launch } from './browser.mjs';
const own = process.env.EPIC_ANGLE === 'own', b = await launch({ executablePath: process.env.EPIC_CHROME, args: own ? [] : ['--use-gl=angle', `--use-angle=${process.env.EPIC_ANGLE || 'swiftshader'}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 60000 });
console.log(b.version(), b.agent(), process.platform, process.version);
const p = await (await b.createBrowserContext()).newPage(); await p.goto(process.argv[2]);
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = new OffscreenCanvas(8, 8).getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info'), v = async (codec) => VideoEncoder.isConfigSupported({ codec, width: 1280, height: 720, bitrate: 4e6 }).then((r) => r.supported, () => false), d = async (codec) => VideoDecoder.isConfigSupported({ codec }).then((r) => r.supported, () => false), a = async (codec) => AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }).then((r) => r.supported, () => false);
  return { webgl: x && g.getParameter(x.UNMASKED_RENDERER_WEBGL), gpu: !!(await navigator.gpu?.requestAdapter().catch(() => null)), cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory, write: { h264: await v('avc1.640028'), hevc: await v('hvc1.1.6.L93.B0'), vp9: await v('vp09.00.31.08'), av1: await v('av01.0.05M.08'), aac: await a('mp4a.40.2'), opus: await a('opus') }, read: { h264: await d('avc1.640028'), hevc: await d('hvc1.1.6.L93.B0'), av1: await d('av01.0.05M.08') } };
}), null, 1)); await b.close(); process.exit(0);
