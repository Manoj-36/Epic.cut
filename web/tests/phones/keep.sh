#!/bin/bash
# Puts the results of a run into the branch phones-results-NAME of this repository (one commit, always replaced).
D=$(mktemp -d); cp -r "$EPIC_OUT"/. "$D"; cd "$D" || exit 1; find . -name '*.png' -size +150k -print0 | while IFS= read -r -d '' f; do ffmpeg -v error -y -nostdin -i "$f" -vf "scale='min(540,iw)':-2" -q:v 4 "${f%.png}.jpg" && rm "$f"; done; find . -size +20M -delete
git init -q -b r && git add -A && git -c user.name=phones -c user.email=noreply@anthropic.com commit -qm "Results of run $GITHUB_RUN_ID on $1" && git push -qf "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "r:refs/heads/phones-results-$1"
