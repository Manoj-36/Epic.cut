#!/bin/bash
# Checks what can be checked without an iPhone: the policy is word for word the one of the web app, Info.plist is whole, and,
# where a Swift toolchain is installed (swift.org), the unit tests of the parts without UIKit.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
python3 -I - "$here" <<'P'
import plistlib, re, sys
here = sys.argv[1]; read = lambda f: open(here + '/' + f, encoding='utf-8').read()
ts = re.search(r'const POLICY = \[(.*?)\]\.join\((.*?)\)', read('../web/vite.config.ts'), re.S)
want = ts.group(2)[1:-1].join(a or b for a, b in re.findall(r'"([^"\n]*)"|`([^`]*)`', ts.group(1)))
have = ''.join(re.findall(r'"([^"]*)"', re.search(r'static let policy = (.*?)\n\n', read('Sources/Shell/Site.swift'), re.S).group(1)))
if have != want: sys.exit(f'The policy differs from web/vite.config.ts:\n{have}\n{want}')
info = plistlib.loads(read('Info.plist').encode()); scene = info['UIApplicationSceneManifest']['UISceneConfigurations']['UIWindowSceneSessionRoleApplication'][0]['UISceneDelegateClassName']
if f'@objc({scene})' not in read('Sources/EpicCut/Scene.swift'): sys.exit('Info.plist names a scene the code does not have.')
print('policy and Info.plist good')
P
if command -v swift >/dev/null; then swift test --package-path "$here" --scratch-path "${TMPDIR:-/tmp}/epic-cut-ios-tests"; else echo "No Swift here: the unit tests did not run."; fi
