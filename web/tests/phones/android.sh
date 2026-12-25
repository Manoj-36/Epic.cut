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
nohup emulator -avd p -no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim -cores "$5" -memory "$4" > "$EPIC_OUT/emulator.txt" 2>&1 &
E=$!; for i in $(seq 1 60); do [ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; kill -0 $E 2>/dev/null || { echo "the emulator stopped"; tail -40 "$EPIC_OUT/emulator.txt"; exit 1; }; [ $i = 60 ] && { echo "no start in 5 minutes"; adb devices; tail -40 "$EPIC_OUT/emulator.txt"; exit 1; }; sleep 5; done
adb root > /dev/null; sleep 4; adb wait-for-device
for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 0; done
adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check --remote-allow-origins=*' > /data/local/tmp/chrome-command-line"
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS 2>/dev/null || true # else Chrome's own question lies over every picture
adb shell am set-debug-app --persistent com.android.chrome
{ adb shell getprop ro.product.model; adb shell getprop ro.build.version.release; adb shell wm size; adb shell wm density; adb shell dumpsys package com.android.chrome | grep -m1 versionName; adb shell grep MemTotal /proc/meminfo; adb shell df -h /data; nproc; free -m; } | tee "$EPIC_OUT/phone.txt"
