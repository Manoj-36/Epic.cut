#!/bin/bash
# Tests Site.java (addresses, types, ranges, policy) on this computer. No Android needed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
javac -nowarn -d "$d" "$here/src/app/epiccut/Site.java" "$here"/test/app/epiccut/*.java 2> >(grep -v '^Picked up' >&2)
java -cp "$d" app.epiccut.SiteTest "$here/../web/vite.config.ts" 2> >(grep -v '^Picked up' >&2)
