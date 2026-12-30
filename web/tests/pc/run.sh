#!/bin/bash
# Runs a part of the tests in a real Edge or Chrome on this PC: run.sh NAME, with BROWSER, SERVE (built or dev) and FILTER set. Results go to $EPIC_OUT.
cd "$(dirname "$0")/../.."; export EPIC_DRIVER=own EPIC_PC=1 EPIC_BUILT= ; [ -n "$EPIC_ARGS" ] || unset EPIC_ARGS
[ -n "$EPIC_TIER" ] || unset EPIC_TIER; export EPIC_ANGLE=${EPIC_ANGLE:-own} # as the browser chooses by itself: on these machines, which have no graphics chip, that is Direct3D in software
case "$BROWSER" in safari) export EPIC_PHONE=mac EPIC_DRIVER_LOG="$EPIC_OUT/driver.txt";; edge) export EPIC_CHROME='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe';; *) export EPIC_CHROME='C:\Program Files\Google\Chrome\Application\chrome.exe';; esac
[ -d ../pack/dist/models/speech ] && export EPIC_MODELS="$PWD/../pack/dist/models/speech" EPIC_SPEAK=en
if [ "$SERVE" = dev ]; then cp -r ../pack/dist/models/. public/models/; node node_modules/vite/bin/vite.js --port 5291 --strictPort > "$EPIC_OUT/server.txt" 2>&1 & S=$!
else export EPIC_BUILT=1; node tests/phones/serve.mjs ../pack/dist 5291 & S=$!; fi
for i in $(seq 60); do curl -s -o /dev/null http://127.0.0.1:5291/ && break; sleep 1; done; U=http://127.0.0.1:5291/
if [ "$BROWSER" = safari ]; then (sw_vers; defaults read /Applications/Safari.app/Contents/Info CFBundleShortVersionString; sysctl -n hw.ncpu machdep.cpu.brand_string) > "$EPIC_OUT/pc.txt"; else node tests/pc/what.mjs $U > "$EPIC_OUT/pc.txt" 2>&1; fi; cat "$EPIC_OUT/pc.txt" 2>/dev/null
(ls -l tests/media/track-hands.mp4; ffmpeg -v error -i tests/media/track-hands.mp4 -map 0:v -f md5 -) >> "$EPIC_OUT/pc.txt" 2>&1
[ "$SERVE" = dev ] && node tests/e2e/run.mjs '^00-smoke' --url=$U > /dev/null 2>&1 # the first visit makes the dev server prepare its parts and load the page twice
node tests/e2e/run.mjs "$FILTER" --device=${SIZE:-high} --url=$U --json="$EPIC_OUT/tests.json" 2>&1 | tee "$EPIC_OUT/log.txt"
kill $S; exit 0
