#!/bin/bash
# Makes the iPhone and iPad app from the web app, on Linux or in WSL on Windows, with xtool (free, github.com/xtool-org/xtool).
#   ios/build.sh [OUT]      OUT is a folder outside the repo, /tmp/epic-cut-ios if left out
# Without xtool it still prepares everything in OUT/app, ready for the computer that has it. It deletes nothing: after a file of the
# shell was renamed, or a model left out, start with a new OUT.
# What only the owner can do (Apple's SDK, his own Apple account, his iPhone) is written down in docs/ios.md.
# Settings: MODELS=folder with the cut-out files (docs/cutout.md), SPEECH=folder with speech files, SITE=ready web build.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); web=$here/../web; mkdir -p "${1:-/tmp/epic-cut-ios}"; out=$(cd "${1:-/tmp/epic-cut-ios}" && pwd); app=$out/app
case "$out/" in "$(cd "$here/.." && pwd)/"*) echo "Choose a folder outside the repo."; exit 1;; esac

echo "1 The checks"
"$here/test.sh"

echo "2 The web app"
mkdir -p "$app/web"
if [ -n "${SITE:-}" ]; then cp -r "$SITE/." "$app/web/"; else (cd "$web" && nice npx vite build --mode page --outDir "$app/web" --emptyOutDir --sourcemap false --logLevel error); fi
[ -z "${MODELS:-}" ] || { mkdir -p "$app/web/models/cutout"; cp -r "$MODELS/." "$app/web/models/cutout/"; }
[ -z "${SPEECH:-}" ] || { mkdir -p "$app/web/models/speech"; cp -r "$SPEECH/." "$app/web/models/speech/"; }
[ -f "$app/web/index.html" ] || { echo "The web app is missing."; exit 1; }
echo "$(find "$app/web" -type f | wc -l) files, $(du -sh "$app/web" | cut -f1)"

echo "3 The shell"
cp -r "$here"/{Package.swift,xtool.yml,Info.plist,Sources,Tests} "$app/"; cp "$here/../docs/brand/icon-1024.png" "$app/icon.png"
code=$(git -C "$here" rev-list --count HEAD 2>/dev/null || echo 1); name=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' "$web/package.json" | head -1)
python3 -I - "$app/Info.plist" "$name" "$code" <<'P'
import plistlib, sys
f, name, code = sys.argv[1:]; i = plistlib.load(open(f, 'rb')); i['CFBundleShortVersionString'] = name or '0.1'; i['CFBundleVersion'] = code; plistlib.dump(i, open(f, 'wb'))
P

echo "4 The app"
if ! command -v xtool >/dev/null || ! swift sdk list 2>/dev/null | grep -q darwin; then
  echo "xtool or Apple's SDK is not set up here. Everything is ready in $app"; echo "Next: docs/ios.md, \"What only you can do\". Then in that folder: xtool dev"; exit 0
fi
(cd "$app" && xtool dev build --ipa)
echo "Built. To put it on the iPhone at the cable: cd $app && xtool dev"
