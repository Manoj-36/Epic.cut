#!/bin/bash
# Beside a run: everything the phone says, and every three seconds how much memory is free and what the browser holds.
adb logcat -G 16M; (while :; do adb logcat -b main,system,crash,events -v threadtime -T 1 2>/dev/null; sleep 1; done) >> "$RUNNER_TEMP/full.txt" &
while :; do timeout 10 adb shell 'date +"%H:%M:%S.%N"; grep -E "MemAvailable|MemFree|SwapFree" /proc/meminfo; ps -A -o PID,RSS,SWAP,NAME | grep -E "chrome|gms|WebView"' 2>/dev/null; sleep 3; done >> "$EPIC_OUT/mem.txt"
