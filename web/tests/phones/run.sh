#!/bin/bash
# Runs the tests on the phone that is up: run.sh NAME. Needs the built app in $SITE and the test clips in tests/media. Results go to $EPIC_OUT.
cd "$(dirname "$0")/../.."; mkdir -p "$EPIC_OUT"
node tests/phones/serve.mjs "$SITE" 5291 & S=$!; sleep 1
FILTER=${FILTER:-'^05-keep/(reload|chooseAgain|oneOfTwo|secondCopy)|^10|^20|^40|^80|^95|^97|^98-places'}
part() { perl -e 'alarm shift; exec @ARGV' "$2" node tests/e2e/run.mjs "$1" --device="$NAME" --url=http://127.0.0.1:5291/ --json="$EPIC_OUT/$3.json" 2>&1 | tee -a "$EPIC_OUT/log.txt"; }
<<<<<<< HEAD
# Beside the tests on Android: how much memory is left and what the browser holds, every two seconds, and everything the system says about programs it ends.
case "$1" in android*) (adb logcat -v time -s ActivityManager:I lowmemorykiller:I libc:F DEBUG:F chromium:F > "$EPIC_OUT/why.txt" 2>/dev/null &)
  (while sleep 2; do adb shell 'date +%T; grep -E "MemAvailable|SwapFree" /proc/meminfo; ps -A -o RSS,NAME | grep -E "chrome|webview"' 2>/dev/null | tr '\n' ' ' | tr -s ' '; echo; done > "$EPIC_OUT/mem.txt" &);; esac
case "$WALK" in *98-*) export EPIC_WAIT=2400000 EVERY_LOG=1 EVERY_MIN=${EVERY_MIN:-8};; esac # a whole edit, or every button, takes its time by a finger
=======
case "$WALK" in *97-decoder*) export EPIC_LAB=1;; esac # Chrome's own video reader alone: only when asked for
>>>>>>> 217b915f273ebdf9dfa25c206495db843c73aa70
NAME=$1; case "$WALK" in *cutout*) export EPIC_WATCH=1;; esac; part "${WALK:-^99-phone}" "${LIMIT:-1500}" walk; [ -n "$SHORT" ] || part "$FILTER" "${LIMIT:-1200}" suite
kill $S; exit 0
