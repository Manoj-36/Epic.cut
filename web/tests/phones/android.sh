#!/bin/bash
# Starts an Android emulator: android.sh API WIDTHxHEIGHT DENSITY RAM_MB CORES. Uses only what Google's own SDK on the runner offers; no licence is accepted here.
set -e; API=$1; SIZE=$2; export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
IMG="system-images;android-$API;google_apis;x86_64"
sdkmanager --install "$IMG" emulator platform-tools < /dev/null | tail -2
echo no | avdmanager create avd -n p -k "$IMG" --force > /dev/null
C=$(find ~/.android ~/.config/.android -name config.ini -path '*p.avd*' 2>/dev/null | head -1)
cat >> "$C" <<X
hw.lcd.width=${SIZE%x*}
hw.lcd.height=${SIZE#*x}
hw.lcd.density=$3
hw.ramSize=$4
hw.cpu.ncore=$5
hw.keyboard=yes
disk.dataPartition.size=6G
X
nohup emulator -avd p -no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim -cores "$5" -memory "$4" > "$EPIC_OUT/emulator.txt" 2>&1 &
timeout 420 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
adb root > /dev/null; sleep 4; adb wait-for-device
for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 0; done
adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check --remote-allow-origins=*' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
{ adb shell getprop ro.product.model; adb shell getprop ro.build.version.release; adb shell wm size; adb shell wm density; adb shell dumpsys package com.android.chrome | grep -m1 versionName; adb shell grep MemTotal /proc/meminfo; } | tee "$EPIC_OUT/phone.txt"
