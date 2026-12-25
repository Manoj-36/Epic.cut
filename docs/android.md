# The Android app

## For a friend who tries it

**Install.** Android 7 or newer.
1. Open the file `epic-cut-test.apk` on the phone (from a chat, Drive or a cable).
2. Android asks whether this app may install others. Allow it, once.
3. If Play Protect warns about an unknown maker: "More details", then "Install anyway". It is a test version that is not in the store.
4. An older test version is replaced and your projects stay. If you remove the app, its projects go too.

**Ten things to try.** Write down the first one that does not work.
1. Open the app. Does it start within a few seconds?
2. Start a project with two or three videos at once.
3. Play it and drag along the timeline. Is it smooth?
4. Turn the phone sideways and back.
5. Add a filter, a text and music.
6. Export in 720p, press Save, look in the gallery for the album "Epic Cut".
7. Export again and go to another app meanwhile. Come back after a minute: did it go on?
8. Share the finished video to WhatsApp.
9. In the gallery, share a video **to** Epic Cut.
10. Record your voice, go Back from every screen, then switch on airplane mode and do it all once more.

**If something goes wrong,** send four things: the phone and its Android version (Settings, About phone), the number of the step, what you saw and what you expected, and a screenshot or screen recording. If the screen says that WebView is too old, update "Android System WebView" and "Chrome" in the Play Store first.

# How it is made

A thin shell: one screen with the phone's own WebView, and the very same web app inside the package. No second code base, no network, no account. Folder `android/`, about 650 lines of Java without any library.

**State, 25 December: it builds, is signed with a test key and passes every check that a computer without a phone can make. Its Java runs on stand-ins that we wrote ourselves. It has never run on a phone, an emulator or real Android code.** See "Not tested" below before believing any promise here.

## Build

Ubuntu 24.04 or Debian, no Android Studio, no Google SDK, nothing to accept:

```bash
sudo apt-get install --no-install-recommends default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java android-framework-res
MODELS=/path/to/models/cutout android/build.sh /tmp/epic-cut-android
```

The result is `epic-cut-test.apk` in that folder (never in the repo). `MODELS` holds the cut-out files (`docs/cutout.md` says how to make them); without it everything but Cutout works. `SPEECH` adds caption files, see "Captions". The other settings are at the top of the script. It takes one to two minutes.

**Keep the key.** The first build makes `debug.keystore`. A phone takes an update only from the same key; with another one the app has to be removed first, and its projects go with it. The key is a test key with a known password. A store needs its own key, kept secret.

## What is where

| File | Does |
| --- | --- |
| `src/…/Main.java` | The screen: WebView, file chooser, microphone, Back, bars, turning, background, crashes, message for an old WebView |
| `src/…/Site.java` | Answers the page's requests from the package: addresses, types, ranges, policy. Plain Java, tested without Android |
| `src/…/Bridge.java` | The line between page and phone |
| `src/…/Saver.java` | Writes a file into the albums piece by piece |
| `src/…/Shared.java` | Files that another app shares to Epic Cut |
| `src/…/Going.java` | The quiet notice that keeps an export going when the app is left |
| `src/…/Back.java`, `stubs/` | Back on Android 13 and newer; names the packaged Android 6 jar does not know, for the compiler only |
| `web/src/ui/home/shell.ts` | The page's side: save, share, keep awake, Back, shared files. Does nothing in a browser |
| `web/src/ui/home/where.ts` | Tells app from browser, for the words on the screens |

- **Address.** `https://appassets.androidplatform.net`, set aside by Google for this. Every request is answered from the package or refused. Projects belong to that address, so it must never change; the same goes for the name `app.epiccut` once people use it.
- **No internet permission.** Android itself then guarantees that nothing leaves the phone. The price: a video cannot be fetched from a pasted link (picking and sharing files is not touched), and caption files cannot be downloaded.
- **Files coming in.** The phone's chooser, several at once. The page gets the addresses of the files and reads them there. The shell copies nothing; the web app then makes its own copy, as it does in a browser.
- **Files going out.** Videos to Movies, pictures to Pictures, sound to Music, the rest to Downloads, each in "Epic Cut". Pieces of 786 KB, the next one sent when the last is on the disk. An unfinished file never shows and is removed.
- **Share** first saves to the album, then opens the phone's share sheet with that one file.
- **The line** is a message port, given only to the main page at our own address. It knows eight words: begin, piece, end, drop, share, awake, leave, shared. Frames never see it. An object added with `addJavascriptInterface` would have been visible to them.
- **Back** closes menu or window, then the sheet, then lets go of the chosen clip, then goes to the projects, then leaves the app in the background. It never breaks a running export.
- **Permissions.** Microphone when Record is pressed. Up to Android 9 storage at the first save. The app has no use for the camera, so it does not ask for it.
- **Shared to Epic Cut.** The app is offered for videos, pictures and sounds, one or several. They go into the open project, or a new one. The page asks for the list once and reads each file from `/shared/…`, straight from the other app. Only addresses of shared files count (`content:`), never paths.
- **In the background** the page rests, except during an export. When the app is left then, a quiet notice ("Exporting your video") starts, keeps the processor awake for at most three hours, and ends with the export or when the app is in front again. On Android 13 and newer the notice shows only if notifications are allowed for Epic Cut. The app does not ask; the export goes on either way. If Android refuses the notice, the export goes on for as long as the phone lets it. A store asks for a reason for this kind of service (`dataSync`).
- **If the page's process is ended** for memory, the page starts anew and opens the project where it was; after four times within a minute the app closes.
- **Weak phones.** The window is drawn by the graphics chip. The WebView gets no extra layer of its own: that would copy every picture once more. Files are read straight from the package. No service worker, no second copy of the app.
- **No headers for shared memory** between threads (COOP, COEP). The app does not need it, only the captions, cutout and tracking engines would use a second thread, and WebView is not known to grant it.

## Which phones

Android 7 or newer (`minSdk 24`) with **WebView 111 or newer** (spring 2023). `color-mix()` in the style decides that; private files in workers need 109, WebCodecs 94. Android 7 can get WebView up to 119, Android 8 and 9 up to 138. Android 6 stops at 106, so it is left out. Below 111 a plain message says what to update. WebView updates itself through the Play Store. `targetSdk` is 36.

## Size

217 MB with Cutout and English captions (the test build), about 138 MB without captions, about 80 MB without Cutout too. Largest parts: English captions (79 MB), cutout files (57 MB), tracking (23 MB), reading text (22 MB), the two WebAssembly runtimes (11 MB; WebAssembly is the one thing that is squeezed in the package, everything else is read as it lies).

## Captions

The files are large, so the owner chooses what a build holds. Pack the wanted languages into one folder first (`docs/captions.md`):

```bash
cd web; node tools/speech-pack.mjs tools/speech/english-base.json --from=/path/to/captions --dir=/tmp/speech
```

| Way | Settings | Adds to the package | |
| --- | --- | --- | --- |
| English built in (default test build) | `SPEECH=/tmp/speech` | 79 MB | works offline at once |
| Kannada built in, an extra build | the same after packing `tools/speech/kannada.json` as well | about 376 MB more, about 0.6 GB in all | too large for most people and for a store |
| Fetched once | `SPEECH=/tmp/speech FETCH=https://…/` | next to nothing | needs a free host for the files and gives the app the internet permission, so "nothing can leave the phone" is then our promise and no longer Android's |

With `FETCH` only the list of files is in the package. `Main.java` loads what is missing under `models/speech/` from that one address and nothing else; the page checks each file's fingerprint and keeps it. Without `FETCH` there is no address and no internet permission. Files that Cutout or captions use are copied once more into the app's storage at their first use. Fetching was tried only without a network.

## Checks

- `android/test.sh`: 69 checks of addresses, types, ranges and the policy, which must be word for word the one in `vite.config.ts`. Part of every build.
- `android/phone.sh`: 398 checks of `Main`, `Bridge`, `Saver`, `Shared` and `Going`, compiled as for the package and run on stand-ins for Android 7, 9, 10, 14 and 16: start, leaving and return, chooser with several files, cancelled, saving in pieces, given up, broken off, full, removed by others, refused, share, microphone, Back, an export that goes on, page process ended, old or missing WebView, shared files. `test/phone/Soft.java` makes the stand-ins from the compiler's jar, `test/phone/android` holds those that do something. They behave as the documentation says, not as a phone does. Part of every build. Robolectric (MIT) would run real Android code; its jars could not be loaded that day because Maven Central limited the downloads (it also needs small stand-ins for `androidx.test`).
- `build.sh` itself: signature (v2, v3), alignment, every web file present and, but for WebAssembly, unsqueezed.
- `web/tests/browser/shell.mjs`: Chrome on the computer opens the site **out of the built APK** through the real `Site.java`; a stand-in plays the phone. Several files at once, Back at every step, save in pieces compared by fingerprint, full phone, share, screen kept on, a frame that tries to get the line, 50 MB in one go. **Its last full pass was on the build before shared files, the new home screen and the squeezed WebAssembly; it has to be run again** (it now also tells start size and time).

## Not built yet

- The full screen button of the finished video in the export window.
- Asking for notifications, so that the notice of a running export shows on Android 13 and newer.

## Not tested, because there is no phone here

On a real phone nothing at all: that the app starts, the look around notch, bars and keyboard, turning, background, chooser, albums, share sheet, microphone, Back gestures, speed, heat, and hardware decoding and encoding in WebView. Also open:

- Ranges. WebView may cut a range out of the answer once more by itself. The app reads no file by range today, so nothing depends on it. Check before that changes.
- Which codecs a phone's WebView encodes. The app asks and offers only what works; AAC falls back to its own encoder.
- `dalvik-exchange` and `aapt` are the older, free versions of Google's tools. Android reads what they make, but a store may ask for newer ones.

What to try first is at the top of this page. Later versions go over the old one if they are signed with the same key.

## Licences

| Part | Licence | In the APK |
| --- | --- | --- |
| Shell | our own | yes |
| `libandroid-23-java`, `android-framework-res` (Android 6 jar, Android 13 resources) | Apache 2.0, small parts BSD, MIT, OpenSSL | no, only to build |
| `aapt`, `apksigner`, `zipalign`, `dalvik-exchange` | Apache 2.0, small parts BSD | no |
| OpenJDK | GPL 2 with Classpath Exception | no |
| The web app's own parts | `web/public/licences.txt`, shown under About and licences | yes |

All come from the Ubuntu archive (section universe). No licence had to be accepted, and nothing came from Google's servers.
