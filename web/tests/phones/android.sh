#!/bin/bash
# Starts an Android emulator: android.sh API WIDTHxHEIGHT DENSITY RAM_MB CORES. Uses only what Google's own SDK on the runner offers; no licence is accepted here.
set -e; API=$1; SIZE=$2; export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_AVD_HOME="$HOME/avd"; mkdir -p "$ANDROID_AVD_HOME"
IMG="system-images;android-$API;google_apis;x86_64"
sdkmanager --install "$IMG" < /dev/null | tr '\r' '\n' | tail -2; df -h / /mnt | cat
echo no | avdmanager create avd -n p -k "$IMG" --force > /dev/null
C="$ANDROID_AVD_HOME/p.avd/config.ini"
cat >> "$C" <<X
hw.lcd.width=${SIZE%x*}
hw.lcd.height=${SIZE#*x}
hw.lcd.density=$3
hw.ramSize=$4
hw.cpu.ncore=$5
hw.keyboard=yes
disk.dataPartition.size=9G
X
export CORES=$5 RAM=$4; { echo "export API=$1 CORES=$5 RAM=$4 EPIC_OUT='$EPIC_OUT' ANDROID_AVD_HOME='$ANDROID_AVD_HOME' PATH='$PATH'"; } > "$HOME/emu.env"; bash "$(dirname "$0")/emu.sh"
{ adb shell getprop ro.product.model; adb shell getprop ro.build.version.release; adb shell wm size; adb shell wm density; adb shell dumpsys package com.android.chrome | grep -m1 versionName; adb shell grep MemTotal /proc/meminfo; adb shell df -h /data; nproc; free -m; } | tee "$EPIC_OUT/phone.txt"
