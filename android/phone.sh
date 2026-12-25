#!/bin/bash
# Runs the app's own Java (Main, Bridge, Saver, Shared, Going) on this computer, on a phone made of stand-ins. No Android needed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); jar=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; d=$(mktemp -d); trap 'rm -rf "$d"' EXIT; t=$here/test/phone; asm="--add-exports java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED"
quiet() { "$@" 2> >(grep -v '^Picked up\|^Note:\|^warning\|Xverify' >&2); }
mkdir -p "$d"/{gen,tool,stand,own,app}; aapt package -f -m -J "$d/gen" -M "$here/AndroidManifest.xml" -S "$here/res" -I "${FRAMEWORK_RES:-/usr/share/android-framework-res/framework-res.apk}" --auto-add-overlay 2>/dev/null || true
quiet javac $asm -nowarn -d "$d/tool" "$t/Soft.java"; quiet java $asm -cp "$d/tool" Soft "$jar" "$d/soft.jar"
quiet javac -nowarn -Xlint:none -cp "$d/soft.jar" -d "$d/stand" $(find "$t/android" "$t/org" "$here/stubs" -name '*.java')
[ -n "$(find "$d/gen" -name R.java)" ] || { mkdir -p "$d/gen"; { echo 'package app.epiccut; final class R { static final class string { static final int '; grep -o 'string name="[a-z_]*"' "$here/res/values/values.xml" | sed 's/.*"\(.*\)"/\1/' | awk '{printf "%s%s = %d", NR > 1 ? ", " : "", $0, NR}'; echo '; } static final class drawable { static final int mark_one = 1; } }'; } > "$d/gen/R.java"; }
# The app itself is compiled as for the package.
quiet javac -nowarn -Xlint:none -source 8 -target 8 -bootclasspath "$jar" -d "$d/own" $(find "$here/stubs" -name '*.java')
quiet javac -nowarn -Xlint:none -d "$d/app" -source 8 -target 8 -bootclasspath "$jar" -cp "$d/own" $(find "$here/src" "$d/gen" -name '*.java')
quiet javac -nowarn -Xlint:none -cp "$d/app:$d/stand:$d/soft.jar" -d "$d/app" $(find "$t/app" -name '*.java')
quiet java -Xverify:none -cp "$d/app:$d/stand:$d/soft.jar" app.epiccut.PhoneTest "$here/AndroidManifest.xml"
