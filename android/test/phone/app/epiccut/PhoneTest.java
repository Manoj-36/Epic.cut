package app.epiccut;

import android.app.Activity;
import android.app.Service;
import android.content.*;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import java.io.*;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.util.*;
import java.util.concurrent.TimeUnit;

/** Main, Bridge, Saver, Shared and Going from start to end on a phone made of stand-ins (the folder android beside this one). */
public final class PhoneTest {
    private static int good, bad;
    private static void is(String what, Object got, Object want) { if (Objects.equals(got, want)) good++; else { bad++; System.out.println("FAIL " + what + ": " + got + ", not " + want); } }
    private static final String NEW = "Mozilla/5.0 (Linux; Android 14) Chrome/131.0.6778.39 Mobile";
    private static File dir;

    private static Main open(int sdk, Intent i, Bundle saved) {
        android.os.Build.VERSION.SDK_INT = sdk; Handler.WAITS.clear(); WebView.ALL.clear(); ContentResolver.rows.clear(); ContentResolver.full = ContentResolver.refuses = false; Service.last = null;
        Main m = new Main(); if (i != null) m.intent = i; m.onCreate(saved); m.onStart(); m.onResume(); return m;
    }
    private static WebView web() { return WebView.ALL.get(WebView.ALL.size() - 1); }
    private static WebView loaded() { WebView w = web(); w.client.onPageFinished(w, w.url); return w; }
    /** Says something as the page and waits for the answer, which comes over the disk's own thread. */
    private static String say(WebView w, String s) throws Exception { int n = w.line.said.size(); w.line.page(s); for (int i = 0; i < 50 && w.line.said.size() == n; i++) pump(40); return w.line.said.size() == n ? null : w.line.said.get(n); }
    private static void pump(int ms) throws Exception { Runnable r = Handler.WAITS.poll(ms, TimeUnit.MILLISECONDS); if (r != null) r.run(); }
    private static String b64(byte[] b) { return Base64.getEncoder().encodeToString(b); }
    private static WebResourceResponse get(WebView w, String url, String range) {
        Map<String, String> h = new HashMap<>(); if (range != null) h.put("range", range);
        return w.client.shouldInterceptRequest(w, (WebResourceRequest) Proxy.newProxyInstance(PhoneTest.class.getClassLoader(), new Class<?>[] {WebResourceRequest.class}, (p, m, a) -> { switch (m.getName()) { case "getUrl": return Uri.parse(url); case "getMethod": return "GET"; case "getRequestHeaders": return h; default: return false; } }));
    }
    private static String text(WebResourceResponse r) throws IOException { return new String(r.body.readAllBytes()); }
    private static Intent answer(Uri... many) { Intent i = new Intent(); if (many.length == 1) i.setData(many[0]); else i.setClipData(new ClipData(many)); return i; }
    private static final class Picked implements ValueCallback<Uri[]> { int times; Uri[] got; @Override public void onReceiveValue(Uri[] u) { times++; got = u; } }
    private static WebChromeClient.FileChooserParams wish(boolean many, String... types) { return new WebChromeClient.FileChooserParams() { @Override public int getMode() { return many ? 1 : 0; } @Override public String[] getAcceptTypes() { return types; } }; }
    private static final class Mic extends PermissionRequest { String said = ""; final String from; final String[] what; Mic(String f, String... w) { from = f; what = w; } @Override public Uri getOrigin() { return Uri.parse(from); } @Override public String[] getResources() { return what; } @Override public void grant(String[] r) { said += "yes"; } @Override public void deny() { said += "no"; } }

    public static void main(String[] a) throws Exception {
        dir = Files.createTempDirectory("phone").toFile(); AssetManager.root = new File(dir, "assets"); ContentResolver.root = new File(dir, "albums"); Environment.root = new File(dir, "sd"); new File(AssetManager.root, "web").mkdirs(); ContentResolver.root.mkdirs();
        Files.writeString(new File(AssetManager.root, "web/index.html").toPath(), "<title>Epic Cut</title>"); Files.writeString(new File(AssetManager.root, "web/a.wasm").toPath(), "machine"); WebView.agent = NEW;
        // Turning cannot be tried here. What can go wrong is a change that the manifest forgets: Android would then start the screen anew.
        String manifest = Files.readString(new File(a[0]).toPath()); for (String c : "orientation screenSize smallestScreenSize screenLayout keyboardHidden uiMode density fontScale locale layoutDirection".split(" ")) is("handles " + c, manifest.matches("(?s).*configChanges=\"[^\"]*\\b" + c + "\\b.*"), true);
        for (int sdk : new int[] {24, 28, 29, 34, 36}) { start(sdk); choose(sdk); save(sdk); }
        files(); microphone(); back(); leave(); crash(); old(); share();
        System.out.println(good + " checks good, " + bad + " bad"); System.exit(bad == 0 ? 0 : 1);
    }

    private static void start(int sdk) throws Exception {
        Main m = open(sdk, null, null); WebView w = web(); is(sdk + " opens our page", w.url, "https://appassets.androidplatform.net/"); is("one page", WebView.ALL.size(), 1);
        is("the page from the package", text(get(w, w.url, null)), "<title>Epic Cut</title>"); is("a piece", text(get(w, w.url + "index.html", "bytes=1-5")), "title"); is("a squeezed file", text(get(w, w.url + "a.wasm", null)), "machine"); is("its length", get(w, w.url + "a.wasm", null).headers.get("Content-Length"), "7"); is("nothing else", get(w, "https://example.com/", null).status, 403); is("no such file", get(w, w.url + "nope", null).status, 404); is("own memory", get(w, "blob:https://appassets.androidplatform.net/1", null), null);
        loaded(); is("the line goes to our address only", w.hello, "epic-cut-shell-1 https://appassets.androidplatform.net");
        is("rests behind", w.rests, false); m.onPause(); m.onStop(); is("rests behind", w.rests, true); m.onStart(); m.onResume(); is("goes on", w.rests, false); is("the same page", WebView.ALL.size(), 1);
        m.onDestroy(); is("page ended", w.dead, true); is("line ended", w.line.closed, true);
    }

    private static void choose(int sdk) {
        Main m = open(sdk, null, null); WebView w = loaded(); Uri a = Uri.parse("content://one/1"), b = Uri.parse("content://two/2");
        Picked p = new Picked(); w.chrome.onShowFileChooser(w, p, wish(true, "video/*,image/*", ".mov")); Intent i = m.started.get(0);
        is("asks for several", i.extras.get("android.intent.extra.ALLOW_MULTIPLE"), true); is("of these kinds", Arrays.asList((String[]) i.extras.get("android.intent.extra.MIME_TYPES")), Arrays.asList("video/*", "image/*", "video/quicktime"));
        m.onPause(); m.onStop(); m.onStart(); m.onActivityResult(1, Activity.RESULT_OK, answer(a, b, a, Uri.parse("file:///data/data/app.epiccut/x"))); m.onResume(); is("several files, none twice, no paths", Arrays.asList(p.got), Arrays.asList(a, b)); is("told once", p.times, 1);
        p = new Picked(); w.chrome.onShowFileChooser(w, p, wish(false, ".cube")); is("an unknown ending means every file", m.started.get(1).type, "*/*"); m.onActivityResult(1, Activity.RESULT_OK, answer(b)); is("one file", Arrays.asList(p.got), Arrays.asList(b));
        p = new Picked(); w.chrome.onShowFileChooser(w, p, wish(true)); m.onActivityResult(1, 0, null); is("cancelled is told", p.times, 1); is("cancelled", p.got, null);
        Picked q = new Picked(); p = new Picked(); w.chrome.onShowFileChooser(w, p, wish(true)); w.chrome.onShowFileChooser(w, q, wish(true)); is("a second question ends the first", p.times, 1); m.onDestroy(); is("closed with the chooser open", q.times, 1);
        m = open(sdk, null, null); w = loaded(); m.nobody = true; p = new Picked(); w.chrome.onShowFileChooser(w, p, wish(true)); is("no chooser on the phone", p.times, 1); m.onActivityResult(1, Activity.RESULT_OK, answer(a)); is("an answer nobody waits for", p.times, 1); m.onDestroy();
    }

    private static void save(int sdk) throws Exception {
        Main m = open(sdk, null, null); WebView w = loaded(); boolean now = sdk >= 29; byte[] one = new byte[786432], two = new byte[1000]; new Random(1).nextBytes(one); new Random(2).nextBytes(two); int all = one.length + two.length;
        String begin = "|begin|{\"name\":\"My: film?.mp4\",\"mime\":\"video/mp4;codecs=avc1\",\"size\":" + all + "}";
        is("nothing to share yet", say(w, "1|share|"), "1|no|There is nothing to share yet.");
        if (!now) {
            w.line.page("2" + begin); is("asks for storage", ((Activity) m).asked, Arrays.asList(100)); is("and waits", w.line.said.size(), 1); m.onRequestPermissionsResult(100, null, new int[] {-1}); is("refused is said", w.line.said.get(1).startsWith("2|no|Epic Cut may not save"), true);
            w.line.page("3" + begin); m.onRequestPermissionsResult(101, null, new int[] {0}); m.granted.add("android.permission.WRITE_EXTERNAL_STORAGE"); for (int i = 0; i < 50 && w.line.said.size() < 3; i++) pump(40); is("allowed", w.line.said.get(2), "3|ok|");
        } else is("begins without a question", say(w, "3" + begin) + ((Activity) m).asked.size(), "3|ok|0");
        is("first piece", say(w, "4|piece|" + b64(one)), "4|ok|"); if (now) is("nobody sees it yet", ContentResolver.rows.values().iterator().next().all.get("is_pending"), 1);
        is("second piece", say(w, "5|piece|" + b64(two)), "5|ok|"); is("done", say(w, "6|end|"), "6|ok|");
        Uri u = ContentResolver.rows.keySet().iterator().next(); Map<String, Object> row = ContentResolver.rows.get(u).all; File f = now ? ContentResolver.file(u) : new File(Environment.root, "Movies/Epic Cut/My  film .mp4"); byte[] got = Files.readAllBytes(f.toPath());
        is("whole", got.length, all); is("the same", Arrays.equals(Arrays.copyOf(got, one.length), one) && Arrays.equals(Arrays.copyOfRange(got, one.length, all), two), true); is("name", row.get("_display_name"), "My  film .mp4"); is("kind", row.get("mime_type"), "video/mp4");
        if (now) { is("to see now", row.get("is_pending"), 0); is("album", row.get("relative_path"), "Movies/Epic Cut"); }
        is("shares", say(w, "7|share|"), "7|ok|"); Intent s = (Intent) m.started.get(0).extras.get("android.intent.extra.INTENT"); is("that file", s.extras.get("android.intent.extra.STREAM"), u); is("readable for the other app", s.flags & 1, 1);
        // Given up, broken off, no room, taken away, no place.
        say(w, "8" + begin); say(w, "9|piece|" + b64(two)); is("given up", say(w, "10|drop|"), "10|ok|"); is("and gone", ContentResolver.rows.size(), 1);
        say(w, "11" + begin); say(w, "12|piece|" + b64(two)); is("not whole", say(w, "13|end|"), "13|no|The file did not arrive whole."); is("and gone", ContentResolver.rows.size(), 1);
        if (now) {
            say(w, "14" + begin); ContentResolver.full = true; is("no room", say(w, "15|piece|" + b64(one)), "15|no|There is not enough free space on this phone."); is("and gone", ContentResolver.rows.size(), 1); ContentResolver.full = false;
            say(w, "16" + begin); ContentResolver.rows.keySet().removeIf(x -> !x.equals(u)); is("removed by somebody else", say(w, "17|end|").startsWith("17|no|"), true); say(w, "18" + begin); say(w, "18|piece|" + b64(one)); say(w, "18|piece|" + b64(two)); ContentResolver.rows.keySet().removeIf(x -> !x.equals(u)); is("removed at the end", say(w, "19|end|"), "19|no|The file was removed while it was being saved.");
            ContentResolver.refuses = true; is("no place", say(w, "20" + begin), "20|no|The phone gave no place for the file."); ContentResolver.refuses = false;
        } else { say(w, "14" + begin); say(w, "15|piece|" + b64(one)); say(w, "16|piece|" + b64(two)); say(w, "17|end|"); is("the older one stays", new File(Environment.root, "Movies/Epic Cut/My  film  (2).mp4").length(), (long) all); }
        is("nonsense", say(w, "21|format|c:"), "21|no|unknown"); is("a broken piece", say(w, "22|piece|%%%").startsWith("22|no|"), true); w.line.page(null); w.line.page("x"); is("still works", say(w, "23" + begin), "23|ok|");
        say(w, "24|piece|" + b64(two)); int rows = ContentResolver.rows.size(); m.onDestroy(); Thread.sleep(80); if (now) is("closed in the middle of saving", ContentResolver.rows.size(), rows - 1); for (File x : new File(Environment.root, "Movies/Epic Cut").exists() ? new File(Environment.root, "Movies/Epic Cut").listFiles() : new File[0]) x.delete();
    }

    /** Files from the package that a build leaves out are fetched only where that build has an address. */
    private static void files() { Main m = open(34, null, null); is("captions left out", get(web(), "https://appassets.androidplatform.net/models/speech/kn/a.bin", null).status, 404); Activity.speech = "https://127.0.0.1:1/x/"; is("no network", get(web(), "https://appassets.androidplatform.net/models/speech/kn/a.bin", null).status, 503); Activity.speech = ""; m.onDestroy(); }

    private static void microphone() {
        Main m = open(34, null, null); WebView w = loaded(); String us = "https://appassets.androidplatform.net/", mic = PermissionRequest.RESOURCE_AUDIO_CAPTURE;
        Mic r = new Mic(us, mic); w.chrome.onPermissionRequest(r); is("waits for the answer", r.said, ""); m.onRequestPermissionsResult(100, null, new int[] {-1}); is("refused", r.said, "no"); m.onRequestPermissionsResult(100, null, new int[] {0}); is("answered once", r.said, "no");
        r = new Mic(us, mic); w.chrome.onPermissionRequest(r); m.onRequestPermissionsResult(101, new String[0], new int[0]); is("closed without an answer", r.said, "no");
        r = new Mic(us, mic); w.chrome.onPermissionRequest(r); m.onRequestPermissionsResult(102, null, new int[] {0}); is("allowed", r.said, "yes"); m.granted.add("android.permission.RECORD_AUDIO"); r = new Mic(us, mic); w.chrome.onPermissionRequest(r); is("allowed before", r.said, "yes");
        r = new Mic(us, PermissionRequest.RESOURCE_VIDEO_CAPTURE); w.chrome.onPermissionRequest(r); is("no camera", r.said, "no"); r = new Mic("https://example.com/", mic); w.chrome.onPermissionRequest(r); is("nobody else", r.said, "no"); m.onRequestPermissionsResult(999, null, new int[] {0}); m.onDestroy();
    }

    @SuppressWarnings("deprecation") private static void back() throws Exception {
        Main m = open(24, null, null); m.onBackPressed(); is("before the page listens", m.behind, true); m.behind = false; WebView w = loaded(); m.onBackPressed(); is("the page is asked", w.line.said, Arrays.asList("0|back|")); is("and stays", m.behind, false); w.line.page("0|leave|"); is("until it says so", m.behind, true);
        m.behind = false; w.client.onPageFinished(w, w.url); is("loaded anew: one new line", w.line.said.size(), 0); m.onBackPressed(); is("which works", w.line.said.size(), 1); m.onDestroy();
    }

    private static void leave() throws Exception {
        for (int sdk : new int[] {24, 34, 36}) {
            Main m = open(sdk, null, null); WebView w = loaded(); is("awake", say(w, "1|awake|1"), "1|ok|"); is("the screen stays on", m.window.flags & 128, 128); is("no notice in front", m.services.size(), 0);
            m.onPause(); is(sdk + " notice when left", m.services.size(), 1); is("leads to it", m.services.get(0).to, Going.class); Going g = new Going(); g.onStartCommand(m.services.get(0), 0, 1); is("shown", g.notices, 1); is("processor stays on", PowerManager.held, 1); m.onStop(); is("the page works on", w.rests, false);
            m.onStart(); m.onResume(); is("back in front: gone", g.stopped, true); is("processor free", PowerManager.held, 0);
            m.onPause(); g = new Going(); g.onStartCommand(null, 0, 2); m.onStop(); say(w, "2|awake|0"); is("done: gone", g.stopped, true); is("done: the page rests", w.rests, true); is("the screen may go off", m.window.flags & 128, 0); m.onStart(); m.onResume(); is("goes on", w.rests, false);
            // Left and back before the notice is up. It must still be shown once, or Android ends the app.
            say(w, "3|awake|1"); m.onPause(); m.onResume(); g = new Going(); g.onStartCommand(null, 0, 3); is("late, shown", g.notices, 1); is("late, gone", g.stopped, true); is("processor free", PowerManager.held, 0);
            m.onPause(); g = new Going(); g.onStartCommand(null, 0, 4); g.onTimeout(4, 1); is("six hours", g.stopped, true); m.onResume(); int n = m.services.size(); m.refuses = true; m.onPause(); m.onStop(); is("refused: goes on without", w.rests, false); m.onStart(); m.onResume(); m.refuses = false; m.onPause(); is("asked again next time", m.services.size(), n + 1);
            g = new Going(); g.onStartCommand(null, 0, 5); m.onDestroy(); is("closed: gone", g.stopped, true); is("processor free", PowerManager.held, 0);
        }
    }

    private static void crash() throws Exception {
        Main m = open(34, null, null); WebView w = loaded(); say(w, "1|awake|1"); Picked p = new Picked(); w.chrome.onShowFileChooser(w, p, wish(true)); RenderProcessGoneDetail d = null;
        w.client.getClass().getMethod("onRenderProcessGone", WebView.class, RenderProcessGoneDetail.class); is("handled", gone(w, d), true); is("ended", w.dead, true); is("a new page", WebView.ALL.size(), 2); is("the chooser is told", p.times, 1); is("the old one gone twice", gone(w, d), true); is("still one new page", WebView.ALL.size(), 2);
        m.onPause(); is("no notice for a lost export", m.services.size(), 0); m.onStop(); is("a new line", loaded().line.said.size(), 0); m.onStart(); gone(web(), d); gone(web(), d); is("goes on three times", m.ended, false); gone(web(), d); is("then closes", m.ended, true); m.onStop(); m.onDestroy();
    }
    private static Object gone(WebView w, RenderProcessGoneDetail d) throws Exception { java.lang.reflect.Method g = w.client.getClass().getMethod("onRenderProcessGone", WebView.class, RenderProcessGoneDetail.class); g.setAccessible(true); return g.invoke(w.client, w, d); }

    private static void old() {
        for (String s : new String[] {"Chrome/110.0.1 Mobile", "nothing", null, "missing"}) {
            WebView.missing = "missing".equals(s); WebView.agent = s; Main m = open(24, null, null); is(s + " is too old", WebView.ALL.isEmpty() || WebView.ALL.get(0).dead, true); m.onPause(); m.onStop(); WebView.missing = false; WebView.agent = NEW; m.onStart(); m.onResume(); is("updated and back", web().url, "https://appassets.androidplatform.net/");
            m.onDestroy(); WebView.agent = "Chrome/90"; m = open(24, null, null); m.onBackPressed(); is("Back leaves", m.behind, true); m.onDestroy(); WebView.agent = NEW;
        }
    }

    private static void share() throws Exception {
        Uri a = Uri.parse("content://chat/1"), b = Uri.parse("content://chat/2"), no = Uri.parse("content://secret/3"); File f = new File(dir, "Holiday.mp4"); Files.writeString(f.toPath(), "moving"); ContentResolver.others.put(a, f); ContentResolver.others.put(b, f);
        Intent one = new Intent("android.intent.action.SEND").putExtra("android.intent.extra.STREAM", a); Main m = open(34, one, null); WebView w = loaded(); String s = say(w, "1|shared|"); is("told", s.contains("name=Holiday.mp4") && s.contains("type=video/mp4"), true);
        String at = "https://appassets.androidplatform.net/" + s.replaceAll(".*at=([^,]*),.*", "$1"); is("read", text(get(w, at, null)), "moving"); is("told once", say(w, "2|shared|"), "2|ok|[]"); is("not the next one", get(w, at.replaceAll("\\d$", "1"), null).status, 404); is("no way up", get(w, "https://appassets.androidplatform.net/shared/1/..", null).status, 404);
        Intent two = new Intent("android.intent.action.SEND_MULTIPLE"); two.extras.put("android.intent.extra.STREAM", new ArrayList<>(Arrays.asList(a, b, no, Uri.parse("file:///data/data/app.epiccut/x")))); m.onNewIntent(two); is("the page is told", w.line.said.get(w.line.said.size() - 1), "0|shared|");
        s = say(w, "3|shared|"); is("three", s.split("at=").length - 1, 3); is("the first lot is over", get(w, at, null).status, 404); is("a file it may not read", get(w, "https://appassets.androidplatform.net/shared/2/2", null).status, 404); is("the second", text(get(w, "https://appassets.androidplatform.net/shared/2/1", null)), "moving");
        m.onNewIntent(new Intent("android.intent.action.MAIN")); is("opened from its icon: nothing new", say(w, "4|shared|"), "4|ok|[]"); m.onDestroy();
        m = open(34, one, new Bundle()); is("after Android ended the app", say(loaded(), "1|shared|"), "1|ok|[]"); m.onDestroy(); one.addFlags(0x100000); m = open(34, one, null); is("from the list of recent apps", say(loaded(), "1|shared|"), "1|ok|[]"); m.onDestroy();
        one = new Intent("android.intent.action.SEND"); m = open(34, one, null); is("text only", say(loaded(), "1|shared|"), "1|ok|[]"); m.onDestroy();
    }
}
