# The Android app

A thin shell: one screen with the phone's own WebView, and the very same web app inside the package. No second code base, no network, no account. Folder `android/`, about 500 lines of Java without any library.

**State, 25 December: it builds, is signed with a test key and passes every check that a computer without a phone can make. It has never run on a phone or an emulator.** See "Not tested" below before believing any promise here.

## Build

Ubuntu 24.04 or Debian, no Android Studio, no Google SDK, nothing to accept:

```bash
sudo apt-get install --no-install-recommends default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
MODELS=/path/to/models/cutout android/build.sh /tmp/epic-cut-android
```

The result is `epic-cut-test.apk` in that folder (never in the repo). `MODELS` holds the cut-out files (`docs/cutout.md` says how to make them); without it everything but Cutout works. `SPEECH` adds caption files the same way. The other settings are at the top of the script. It takes about 20 seconds.

**Keep the key.** The first build makes `debug.keystore`. A phone takes an update only from the same key; with another one the app has to be removed first, and its projects go with it. The key is a test key with a known password. A store needs its own key, kept secret.

## What is where

| File | Does |
| --- | --- |
| `src/…/Main.java` | The screen: WebView, file chooser, microphone, Back, bars, turning, background, crashes, message for an old WebView |
| `src/…/Site.java` | Answers the page's requests from the package: addresses, types, ranges, policy. Plain Java, tested without Android |
| `src/…/Bridge.java` | The line between page and phone |
| `src/…/Saver.java` | Writes a file into the albums piece by piece |
| `src/…/Back.java`, `stubs/` | Back on Android 13 and newer; names the packaged Android 6 jar does not know, for the compiler only |
| `web/src/ui/home/shell.ts` | The page's side: save, share, keep awake, Back. Does nothing in a browser |

- **Address.** `https://appassets.androidplatform.net`, set aside by Google for this. Every request is answered from the package or refused. Projects belong to that address, so it must never change; the same goes for the name `app.epiccut` once people use it.
- **No internet permission.** Android itself then guarantees that nothing leaves the phone. The price: a video cannot be fetched from a pasted link (picking and sharing files is not touched), and caption files cannot be downloaded.
- **Files coming in.** The phone's chooser, several at once. The page gets the addresses of the files and reads them there. The shell copies nothing; the web app then makes its own copy, as it does in a browser.
- **Files going out.** Videos to Movies, pictures to Pictures, sound to Music, the rest to Downloads, each in "Epic Cut". Pieces of 786 KB, the next one sent when the last is on the disk. An unfinished file never shows and is removed.
- **Share** first saves to the album, then opens the phone's share sheet with that one file.
- **The line** is a message port, given only to the main page at our own address. It knows seven words: begin, piece, end, drop, share, awake, leave. Frames never see it. An object added with `addJavascriptInterface` would have been visible to them.
- **Back** closes menu or window, then the sheet, then lets go of the chosen clip, then goes to the projects, then leaves the app in the background. It never breaks a running export.
- **Permissions.** Microphone when Record is pressed. Up to Android 9 storage at the first save. The app has no use for the camera, so it does not ask for it.
- **In the background** the page rests, except during an export. That goes on as long as Android lets it. A lasting notice (foreground service) that would secure it is not built.
- **If the page's process is ended** for memory, the page starts anew and opens the project where it was; after four times within a minute the app closes.
- **Weak phones.** The window is drawn by the graphics chip. The WebView gets no extra layer of its own: that would copy every picture once more. Files lie unsqueezed in the package and are read straight from it. No service worker, no second copy of the app.
- **No headers for shared memory** between threads (COOP, COEP). The app does not need it, only the captions, cutout and tracking engines would use a second thread, and WebView is not known to grant it.

## Which phones

Android 7 or newer (`minSdk 24`) with **WebView 111 or newer** (spring 2023). `color-mix()` in the style decides that; private files in workers need 109, WebCodecs 94. Android 7 can get WebView up to 119, Android 8 and 9 up to 138. Android 6 stops at 106, so it is left out. Below 111 a plain message says what to update. WebView updates itself through the Play Store. `targetSdk` is 36.

## Size

161 MB with Cutout, 106 MB without. Largest parts: the two WebAssembly runtimes (44 MB), cutout files (55 MB), tracking (23 MB), reading text (22 MB), fonts.

Captions are **not** in it: the Kannada files are 298 MB, the small English ones 76 MB. With `SPEECH=` they go into the package (about 540 MB with both). The other way, one download by the app itself, needs a host and the internet permission; both are the owner's decision. Files that Cutout or captions use are copied once more into the app's storage at their first use.

## Checks

- `android/test.sh`: 69 checks of addresses, types, ranges and the policy, which must be word for word the one in `vite.config.ts`. Part of every build.
- `build.sh` itself: signature (v2, v3), alignment, every web file present and unsqueezed.
- `web/tests/browser/shell.mjs`: Chrome on the computer opens the site **out of the built APK** through the real `Site.java`; a stand-in plays the phone. Several files at once, Back at every step, save in pieces compared by fingerprint, full phone, share, screen kept on, a frame that tries to get the line, 50 MB in one go.

## Not built yet

- Taking a video that another app shares to Epic Cut (the web app does it with its service worker, which the shell does not have).
- A lasting notice that keeps an export going in the background for certain.
- The full screen button of the finished video in the export window.
- The export window's words are still those for a browser ("Keep this page open").

## Not tested, because there is no phone here

Everything in `Main.java`, `Bridge.java` and `Saver.java`: that the app starts at all, the look around notch, bars and keyboard, turning, background, chooser, albums, share sheet, microphone, Back gestures, speed, heat, and hardware decoding and encoding in WebView. Also open:

- Ranges. WebView may cut a range out of the answer once more by itself. The app reads no file by range today, so nothing depends on it. Check before that changes.
- Which codecs a phone's WebView encodes. The app asks and offers only what works; AAC falls back to its own encoder.
- `dalvik-exchange` and `aapt` are the older, free versions of Google's tools. Android reads what they make, but a store may ask for newer ones.

First things to try on a phone: start, new project with two videos, play, turn the phone, export 720p, Save, look in the gallery, Share to WhatsApp, record a voice, Back from everywhere, leave during an export and come back, airplane mode.

## Installing the test file

1. Get `epic-cut-test.apk` onto the phone (cable, Drive, chat) and tap it.
2. Android asks to allow installs from that app: allow it, once.
3. Play Protect may warn about an unknown maker. That is expected for a test key: "More details", "Install anyway".
4. Remove it like any app. Its projects are removed with it; back them up from the project menu first.

Later versions go over the old one if they are signed with the same key.

## Licences

| Part | Licence | In the APK |
| --- | --- | --- |
| Shell | our own | yes |
| `libandroid-23-java`, `android-framework-res` (Android 6 jar, Android 13 resources) | Apache 2.0, small parts BSD, MIT, OpenSSL | no, only to build |
| `aapt`, `apksigner`, `zipalign`, `dalvik-exchange` | Apache 2.0, small parts BSD | no |
| OpenJDK | GPL 2 with Classpath Exception | no |
| The web app's own parts | `web/public/licences.txt`, shown under About and licences | yes |

All come from the Ubuntu archive (section universe). No licence had to be accepted, and nothing came from Google's servers.
