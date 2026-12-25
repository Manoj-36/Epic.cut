#!/bin/bash
# Puts the results of a run into the branch pc-results-NAME of this repository (one commit, always replaced). Exported videos stay behind.
D=$(mktemp -d); cp -r "$EPIC_OUT"/. "$D"; cd "$D" || exit 1; find . -type f ! -name '*.txt' ! -name '*.json' ! -name 'fail-*' -delete; for f in fail-*.png; do [ -s "$f" ] && ffmpeg -v error -y -nostdin -i "$f" -vf "scale='min(900,iw)':-2" -q:v 5 "${f%.png}.jpg" && rm "$f"; done; find . -size +10M -delete
git init -q -b r && git add -A && git -c user.name=pc -c user.email=noreply@anthropic.com commit -qm "Results of run $GITHUB_RUN_ID on $1" && git push -qf "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "r:refs/heads/pc-results-$1"
