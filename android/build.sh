#!/bin/bash
# Builds the Android app from the web app: one signed test APK. Needs no Android Studio, no Google account and no Google SDK,
# only free packages of Ubuntu 24.04 or Debian (once, as root):
#   apt-get install --no-install-recommends default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
# Then:  android/build.sh [OUT]      OUT is a folder outside the repo, /tmp/epic-cut-android if left out
# Settings: MODELS=folder with the cut-out files (see docs/cutout.md), SPEECH=folder with caption files to build in (docs/android.md says how to make it),
#           FETCH=https://…/ leaves those files out of the package; the app loads them once from there and gets the internet permission,
#           KEY=keystore that signs (made once if missing; keep it, a phone takes an update only from the same key), SITE=ready build
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); web=$here/../web; out=$(mkdir -p "${1:-/tmp/epic-cut-android}" && cd "${1:-/tmp/epic-cut-android}" && pwd); key=${KEY:-$out/debug.keystore}
platform=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; looks=${FRAMEWORK_RES:-/usr/share/android-framework-res/framework-res.apk}
case "$out/" in "$(cd "$here/.." && pwd)/"*) echo "Choose a folder outside the repo."; exit 1;; esac
for t in javac jar aapt dalvik-exchange zipalign apksigner keytool; do command -v $t >/dev/null || { echo "Missing: $t. The line at the top of this file installs it."; exit 1; }; done
[ -f "$platform" ] && [ -f "$looks" ] || { echo "Missing: libandroid-23-java or android-framework-res."; exit 1; }
rm -rf "$out/work"; mkdir -p "$out/work/"{gen,classes,stubs,assets,dex,res}; w=$out/work

echo "1 The checks of the shell"
"$here/test.sh"; "$here/phone.sh"

echo "2 The web app"
if [ -n "${SITE:-}" ]; then cp -r "$SITE" "$w/assets/web"; else (cd "$web" && nice npx vite build --mode page --outDir "$w/assets/web" --emptyOutDir --logLevel error); fi
[ -z "${MODELS:-}" ] || (cd "$MODELS" && cp -r . "$w/assets/web/models/cutout/")
if [ -n "${FETCH:-}" ]; then
  case "$FETCH" in https://*/) ;; *) echo "FETCH must start with https:// and end with /"; exit 1;; esac
  [ -n "${SPEECH:-}" ] || { echo "FETCH needs SPEECH as well, for the list of files."; exit 1; }
  cp "$SPEECH/manifest.json" "$w/assets/web/models/speech/manifest.json"
elif [ -n "${SPEECH:-}" ]; then (cd "$SPEECH" && cp -r . "$w/assets/web/models/speech/"); fi
find "$w/assets/web" -name '*.map' -delete

echo "3 The shell"
cp -r "$here/res/." "$w/res/"; cp "$here/AndroidManifest.xml" "$w/AndroidManifest.xml"
if [ -n "${FETCH:-}" ]; then sed -i "s|<string name=\"speech_from\"></string>|<string name=\"speech_from\">$FETCH</string>|" "$w/res/values/values.xml"; sed -i '0,/<uses-permission/s||<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission|' "$w/AndroidManifest.xml"; fi
mkdir -p "$w/res/mipmap-xxxhdpi"; cp "$web/public/icons/icon-192.png" "$w/res/mipmap-xxxhdpi/ic_launcher.png"
code=$(git -C "$here" rev-list --count HEAD 2>/dev/null || echo 1); name=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' "$web/package.json" | head -1)
pack() { aapt package -f -M "$w/AndroidManifest.xml" -S "$w/res" -I "$looks" --version-code "$code" --version-name "$name" "$@"; }
pack -m -J "$w/gen"
java8() { javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$platform" "$@" 2> >(grep -v '^Picked up\|^Note:' >&2); }
java8 -d "$w/stubs" $(find "$here/stubs" -name '*.java')
java8 -cp "$w/stubs" -d "$w/classes" $(find "$here/src" "$w/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output="$w/dex/classes.dex" "$w/classes" 2> >(grep -v '^Picked up' >&2)

echo "4 The package"
# Files are not squeezed, so that they are read straight from the package: a larger download, a quicker start. Only the WebAssembly
# is, which shrinks to a quarter and is not needed for the start. The site is added by
# jar and not by aapt, because aapt unpacks files that end in .gz and changes their names.
pack -0 '' -F "$w/raw.apk"
(cd "$w" && find assets -name '*.wasm' > wasm.txt && tar cf - -T wasm.txt | (mkdir tight && tar xf - -C tight) && xargs rm < wasm.txt
 jar --update --file raw.apk --no-compress --no-manifest -C dex classes.dex -C . assets 2> >(grep -v '^Picked up' >&2)
 jar --update --file raw.apk --no-manifest -C tight assets 2> >(grep -v '^Picked up' >&2))
zipalign -f -p 4 "$w/raw.apk" "$w/even.apk"
[ -f "$key" ] || keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias debug -dname "CN=Epic Cut test build" -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1
apksigner sign --ks "$key" --ks-pass pass:android --ks-key-alias debug --min-sdk-version 24 --out "$out/epic-cut-test.apk" "$w/even.apk" 2> >(grep -v '^Picked up' >&2)

echo "5 A look at the result"
apksigner verify --min-sdk-version 24 "$out/epic-cut-test.apk" 2>/dev/null && echo "signature good"
zipalign -c -p 4 "$out/epic-cut-test.apk" && echo "files on even places"
aapt dump badging "$out/epic-cut-test.apk" 2>/dev/null | grep -E '^(package|sdkVersion|targetSdkVersion|uses-permission|launchable|application:)'
want=$(find "$w/assets/web" "$w/tight" -type f | wc -l); have=$(unzip -l "$out/epic-cut-test.apk" | grep ' assets/web/' | grep -vc '/$'); [ "$want" = "$have" ] || { echo "Only $have of $want files are in the package."; exit 1; }
squeezed=$(unzip -v "$out/epic-cut-test.apk" | grep -E ' (assets/|resources.arsc)' | grep -v '/$\|\.wasm$' | grep -vc ' Stored ' || true); [ "$squeezed" = 0 ] || { echo "$squeezed files are squeezed and could not be read."; exit 1; }
[ -n "${KEEP:-}" ] || rm -rf "$w"
echo "$have files, $(du -h "$out/epic-cut-test.apk" | cut -f1): $out/epic-cut-test.apk"
