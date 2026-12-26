#!/bin/bash
# flags.sh: which way of starting the old Chrome shows a bare canvas on this emulator? One picture for each, in out/. Row by row: red 2D, green WebGL, blue 2D off screen, yellow WebGL off screen.
D=$(mktemp -d); cat > $D/index.html <<'H'
<!doctype html><meta name=viewport content="width=device-width"><style>html,body{margin:0;background:#000;height:100%;display:grid;grid-template-rows:repeat(5,20vh)}canvas,p{width:100%;height:20vh;margin:0;color:#fff}</style><p id=p></p><canvas></canvas><canvas></canvas><canvas></canvas><canvas></canvas><script>
const c=[...document.querySelectorAll('canvas')];for(const x of c){x.width=200;x.height=80}
{const x=c[0].getContext('2d');x.fillStyle='#f00';x.fillRect(0,0,200,80)}
const say=(g)=>{const e=g&&g.getExtension('WEBGL_debug_renderer_info');return g?g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER):'none'};
{const g=c[1].getContext('webgl2');p.textContent=navigator.userAgent.match(/Chrome.\d+/)+' '+say(g);if(g){g.clearColor(0,1,0,1);g.clear(16384)}}
{const x=c[2].transferControlToOffscreen().getContext('2d');x.fillStyle='#00f';x.fillRect(0,0,200,80)}
{const o=c[3].transferControlToOffscreen(),w=new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>{const g=e.data.getContext("webgl2");if(g){g.clearColor(1,1,0,1);g.clear(16384)}}'])));w.postMessage(o,[o])}
</script>
H
node "$(dirname "$0")/serve.mjs" $D 5290 & S=$!; adb reverse tcp:5290 tcp:5290; i=0
B='--disable-fre --no-first-run --no-default-browser-check'
while IFS= read -r F; do i=$((i+1)); adb shell "echo 'chrome $B $F' > /data/local/tmp/chrome-command-line" < /dev/null; adb shell am force-stop com.android.chrome < /dev/null; sleep 1
  adb shell am start -n com.android.chrome/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d "http://127.0.0.1:5290/?$i" < /dev/null > /dev/null; sleep 11; adb exec-out screencap -p < /dev/null > "$EPIC_OUT/flags-$(printf %02d $i).png"; echo "$i $F"; done > "$EPIC_OUT/flags.txt" <<'F'

--disable-features=AndroidSurfaceControl
--disable-features=AndroidSurfaceControl,AImageReader
--disable-gpu-rasterization
--disable-features=Vulkan,SkiaGraphite,AndroidSurfaceControl
--disable-gpu-memory-buffer-compositor-resources --disable-features=AndroidSurfaceControl
--disable-features=UseSkiaRenderer,AndroidSurfaceControl
--disable-gpu
--disable-accelerated-2d-canvas
--in-process-gpu
--use-gl=angle --use-angle=gles
--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader
--use-gl=angle --use-angle=vulkan
--ignore-gpu-blocklist --disable-gpu-driver-bug-workarounds
--disable-gpu-compositing
--enable-features=Vulkan --use-vulkan=native
F
kill $S
