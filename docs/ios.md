# The iPhone and iPad app

A thin shell, the twin of the Android one (`docs/android.md`): one screen with the system's own web view, and the very same web app inside the package. No second code base, no network, no account, no library. Folder `ios/`, about 500 lines of Swift. Built from Linux or Windows with [xtool](https://github.com/xtool-org/xtool), no Mac needed.

**State, 25 December: the code is written, and a small part of the web side was tested on a computer, without a browser. The Swift code has never been compiled, let alone run on an iPhone.** Compiling needs Apple's SDK, which only the owner can get. Expect the first build to show some mistakes to fix.

## What only you can do

Everything here is free. The agreements and the sign-in are yours to read and accept; nobody has done that for you. You need a Windows or Linux PC, your iPhone (iOS 17 or later, better 18.4 or later), its cable, and a good deal of free disk space, because Xcode is very large (keep 60 GB free; that number is our guess). Commands and versions are from xtool's own guide as it stood in November 2026. [Read it](https://xtool.sh/documentation/xtooldocs/installation-linux) first, it may have moved on.

1. **Windows only:** install WSL with Ubuntu (`wsl --install` in PowerShell), then USB passthrough (`usbipd`), so that Ubuntu sees the iPhone. xtool's guide links to both. All commands below go into the Ubuntu window.
2. **Swift:** install the version xtool's guide names (6.4 at the time) from [swift.org](https://swift.org/install/linux). `swift --version` must answer.
3. **The cable:** `sudo apt-get install usbmuxd`
4. **Xcode, only as a file:** in your browser open [Apple's download page](https://developer.apple.com/download/all/?q=Xcode), sign in with your free Apple account, and download the Xcode version the guide names (27.1 at the time). It is not installed. xtool only takes the iOS parts out of it.
5. **xtool:** the guide has the three lines that fetch it and put it in its place. `xtool --help` must answer.
6. **`xtool setup`:** choose the password way (the other needs the paid programme). It asks for your Apple account, its password and the code on your phone, then for the path of the Xcode file. xtool says these go to Apple only. That way of signing in uses doors Apple has not opened officially, so a second Apple account just for this is the careful choice.
7. **Build:** in the repo `ios/build.sh`, then `cd /tmp/epic-cut-ios/app` and `xtool dev` with the iPhone at the cable. The first time takes some minutes. Send us whatever errors it prints.
8. **On the iPhone**, at the first start: Settings, General, VPN & Device Management, your address, Trust. If it asks for Developer Mode: Settings, Privacy & Security, Developer Mode, on; the phone restarts. Then `xtool dev` again.

**Limits of a free account** ([Apple's list](https://developer.apple.com/support/compare-memberships/)): the app opens for **7 days**, then it must be put on again with step 7. At most **3 apps** of this kind on a phone, 3 devices, 10 app names within 7 days. No TestFlight, no App Store. Put the new one **over** the old one; deleting the app deletes its projects. Always use the same Apple account: another one makes another app with empty shelves. Back up from the project menu before the first try.

## What is where

| File | Does |
| --- | --- |
| `ios/Sources/Shell/Site.swift` | Addresses, types, ranges, policy. Plain Swift, twin of `Site.java` |
| `ios/Sources/Shell/Line.swift` | Messages, safe file names, where a file goes, counting crashes |
| `ios/Sources/EpicCut/Page.swift` | The screen: web view, where it may go, permissions, start after a crash |
| `…/Files.swift` | Hands the page its files, piece by piece |
| `…/Phone.swift`, `…/Saver.swift` | The line between page and phone; saving into Photos or Files |
| `…/Picker.swift` | Choosing from Photos and Files |
| `…/Scene.swift` | The window, and the folders for files that pass through |
| `ios/Info.plist`, `ios/xtool.yml` | Permission texts, name, icon |
| `ios/build.sh`, `ios/test.sh` | Build, checks |
| `web/src/ui/home/shell.ts` | The page's side, shared with Android |

## The hard points and what was decided

**The address: our own scheme with the host `localhost`, no server.** WebCodecs and private files exist only in a "secure context". The page lives at `epiccut://localhost`.

| | Own scheme (chosen) | Small server on 127.0.0.1 |
| --- | --- | --- |
| Secure | Yes, by two roads: WebKit counts custom schemes an app answers as secure since 2021 ([bug 223423](https://bugs.webkit.org/show_bug.cgi?id=223423)), and the host `localhost` for older ones ([bug 220184](https://bugs.webkit.org/show_bug.cgi?id=220184)) | Yes, as a loopback address |
| Speed | Not plain HTTP | iOS 27 runs scripts and WebAssembly without the fast compiler on plain HTTP pages that are not secure ([bug 324968](https://bugs.webkit.org/show_bug.cgi?id=324968)). Whether 127.0.0.1 is spared is not known |
| Projects | The address never changes | Belong to address **and port**. If another app holds the port one day, all projects seem gone |
| Background | Nothing to wake | iOS takes sockets away from a sleeping app |
| Other apps | Cannot reach it | Can ask it for files |
| Weak side | No service worker (not needed, all is in the package). Ranges work only if WebKit passes the header on | More code |

A third way gives a true `https://` address through a proxy inside the app (iOS 17). It needs a key in the package and much more code; keep it in mind if the first way fails. At the start the app checks secure context, WebCodecs, OffscreenCanvas and private files, and says so in plain words if one is missing.

**Isolation headers (COOP, COEP): left out**, as on Android. The app does not need shared memory. Captions, cutout and tracking could use more threads with it, but it is not known that WebKit grants it to a custom scheme.

**iOS version: 17 or later.** WebCodecs for video is there since 16.4, WebGL in a worker since 17, encoding sound since 26 (before that the app's own AAC encoder works). From 18.4 the app may open its own chooser, see below.

**Storage.** The page keeps projects as in the browser, but inside the app's own container, which iOS does not empty while the app is installed. WebKit has rules of its own on top ([its post](https://webkit.org/?p=14403)): an address in an app may use up to 15 % of the phone's disk (19 GB of 128) and may be emptied when the disk runs short or after a long time without use. **So "never cleared" is not proven.** The backup of a project is the safe copy. The certain way would be to keep projects in the app's own folder by native code; worth doing if tests show a loss, not before.

**Choosing videos.** Up to iOS 18.3 WebKit's own chooser opens, which may convert a video first. From 18.4 ours opens: Photos (several, in the order tapped, the original file, no permission needed) or Files. iOS puts the video into a passing folder; the shell **moves** it and hands WebKit its place, then the web app makes the one lasting copy, as in a browser. So for a while the video is there twice, not three times. The passing folder is emptied at the next start. iOS does not tell the app what a file field accepts, so a small script hears the tap and says it first.

**Saving.** Pieces of 786 KB, the next one sent when the last is on the disk. Then the file is **moved** into Photos (permission to add only). Sound, subtitles, WebM and project copies go to Files, folder "Epic Cut", and so does a video that Photos refuses. **Share** opens the share sheet without saving first, because that sheet offers "Save Video" itself.

**The line** has eight words: begin, piece, end, drop, share, awake, leave, tap. It runs through a script in a world of its own (`WKContentWorld`), so neither the page's scripts nor a frame see the phone, only their end of the line.

**Memory.** iOS allows the page's process much less than the phone has, and ends it without a word. The page then starts anew and opens the project where it was; after four times within a minute the app asks instead of trying on. Files are read in pieces of 1 MB.

**Background.** iOS stops the page some seconds after the app is left, and takes the video encoder away. An export does not survive that, as in Safari; the export window says so. While it runs the screen stays on. No honest way round it is known: the longer background tasks of iOS 26 are for the app's own code, not for a web page's.

**Edges, keyboard, touch.** The page draws under notch and bars and keeps clear by `env(safe-area-inset-…)`. After the keyboard the view is set back to the top. Ticks: WebKit has no `navigator.vibrate`, so the shell puts one there. The swipe from the lower edge needs two goes, because the timeline lies there.

**Files that come later** (caption models): the address `models/…` is answered from the package first, then from `Application Support/more`. Fetching them is **not built**: it needs a host and the owner's yes. It would be done by the shell, never by the page, whose policy allows no other address.

## Checks

- `ios/test.sh`: the policy is word for word the one of the web app, Info.plist is whole. Where Swift is installed also `ShellTests` (addresses, ranges, answers, names, messages). **They have not run yet:** Ubuntu's archive, pip and npm offer no Swift.
- All Swift files were parsed without a mistake by `tree-sitter-swift`. That finds a missing bracket, not a wrong type or name.
- `web/tests/browser/shell-ios.mjs`: Chrome on the computer opens the folder `build.sh` made; the script of `Phone.swift` runs in a world of its own; a stand-in plays the phone. **Written, but not run yet:** on 25 December no browser slot came free. Run it before relying on it.
- `web/tests/shell-ios.test.ts` (part of `npx vitest run`, passes): share and save send the right files down the line, a second share sends nothing again, ticks arrive.

## First things to try on an iPhone

Start without the "lacks something" message. New project with two videos from Photos, one of them in iCloud. Play, turn the phone, keyboard in a text. Export 720p, Save, look in Photos; Share to WhatsApp. Record a voice. Leave during an export and come back. Close the app, open it again: is the project there? Airplane mode. Compare the speed of an export with the same one in Safari: much slower means the fast compiler is off.

Also unproven: that xtool copies the folder `web` whole into the app (`resources` in `xtool.yml`), and that `script-src 'self'` holds for our scheme.

## Licences

The shell is our own. xtool is MIT, Swift Apache 2.0; neither goes into the app beyond Swift's own library, which iOS has. Apple's SDK and account come with Apple's agreements, which only the owner can accept. `tree-sitter-swift` (MIT) was used for the check only and is not in the repo.
