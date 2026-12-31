#!/bin/bash
# Starts the emulator that android.sh made, also a second time when it went away. Android 16 does that on GitHub's machines now and then.
. "$HOME/emu.env"; pkill -f qemu-system; sleep 2
# On Android 13 and 14 with their old Chrome not even a plain canvas showed on this emulator, until its graphics ran inside the browser's own process (flags.sh tried sixteen ways).
GPU=swiftshader_indirect; [ "$API" != 35 ] && [ -z "$PLAIN" ] && GPU=swangle_indirect # with the plain one the whole emulator fell over on 13 and 16 during Cut out
nohup emulator -avd p -no-window -gpu $GPU -no-snapshot -noaudio -no-boot-anim -cores "$CORES" -memory "$RAM" >> "$EPIC_OUT/emulator.txt" 2>&1 &
E=$!; for i in $(seq 1 60); do [ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; kill -0 $E 2>/dev/null || { [ $GPU = swiftshader_indirect ] || { echo "not with $GPU"; PLAIN=1 exec bash "$0"; }; echo "the emulator stopped"; tail -40 "$EPIC_OUT/emulator.txt"; exit 1; }; [ $i = 60 ] && { echo "no start in 5 minutes"; adb devices; tail -40 "$EPIC_OUT/emulator.txt"; exit 1; }; sleep 5; done
adb root > /dev/null; sleep 4; adb wait-for-device
for k in window_animation_scale transition_animation_scale animator_duration_scale; do adb shell settings put global $k 0; done
adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check --remote-allow-origins=*$([ "$API" -lt 35 ] && echo ' --in-process-gpu')' > /data/local/tmp/chrome-command-line"
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS 2>/dev/null || true # else Chrome's own question lies over every picture
adb shell am set-debug-app --persistent com.android.chrome
# A few minutes after its first start Google Play services put in their own updates and end themselves, and Android ends Chrome with them when it is just using a font of theirs ("depends on provider ...FontsProvider in dying proc"). That has nothing to do with what is tested.
adb shell pm disable-user --user 0 com.google.android.gms > /dev/null 2>&1 || true
