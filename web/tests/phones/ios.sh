#!/bin/bash
# Boots an iPhone Simulator: ios.sh "iPhone SE (3rd generation)" 18. Prints its UDID on the last line.
set -e; xcrun simctl list runtimes | grep iOS >&2
L=$(xcrun simctl list -j runtimes devicetypes | python3 -c '
import json,sys
d=json.load(sys.stdin);want,major=sys.argv[1:3]
r=sorted([x for x in d["runtimes"] if x.get("isAvailable") and "iOS" in x["name"]],key=lambda x:[int(n) for n in x["version"].split(".")])
r=[x for x in r if x["version"].split(".")[0]==major] or r
r=r[-1];t={x["name"]:x["identifier"] for x in r.get("supportedDeviceTypes") or d["devicetypes"]}
n=want if want in t else [k for k in t if k.startswith("iPhone")][-1]
print(n+"|"+t[n]+"|"+r["identifier"]+"|"+r["version"])' "$1" "$2")
echo "$L" | tee "$EPIC_OUT/phone.txt" >&2; IFS='|' read -r N T R V <<< "$L"
U=$(xcrun simctl create epic "$T" "$R"); xcrun simctl boot "$U"; open -a Simulator --args -CurrentDeviceUDID "$U" || true; xcrun simctl bootstatus "$U" > /dev/null
# Safari must have been open once, and allow to be driven, before safaridriver finds it.
for k in RemoteAutomationEnabled RemoteInspectorEnabled; do xcrun simctl spawn "$U" defaults write com.apple.webinspector $k -bool true >&2 || true; done
xcrun simctl launch "$U" com.apple.mobilesafari >&2 || true; sleep 25; xcrun simctl io "$U" screenshot "$EPIC_OUT/safari-first.png" >&2 || true; xcrun simctl terminate "$U" com.apple.mobilesafari >&2 || true
echo "$U"
