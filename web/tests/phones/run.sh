#!/bin/bash
# Runs the tests on the phone that is up: run.sh NAME. Needs the built app in $SITE and the test clips in tests/media. Results go to $EPIC_OUT.
cd "$(dirname "$0")/../.."; mkdir -p "$EPIC_OUT"
node tests/phones/serve.mjs "$SITE" 5291 & S=$!; sleep 1
FILTER=${FILTER:-'^05-keep/(reload|chooseAgain|oneOfTwo|secondCopy)|^10|^20|^40|^80|^95|^97|^98-places'}
part() { perl -e 'alarm shift; exec @ARGV' "$2" node tests/e2e/run.mjs "$1" --device="$NAME" --url=http://127.0.0.1:5291/ --json="$EPIC_OUT/$3.json" 2>&1 | tee -a "$EPIC_OUT/log.txt"; }
case "$WALK" in *97-decoder*) export EPIC_LAB=1;; esac # Chrome's own video reader alone: only when asked for
NAME=$1; case "$WALK" in *cutout*) export EPIC_WATCH=1;; esac; part "${WALK:-^99-phone}" "${LIMIT:-1500}" walk; [ -n "$SHORT" ] || part "$FILTER" "${LIMIT:-1200}" suite
kill $S; exit 0
