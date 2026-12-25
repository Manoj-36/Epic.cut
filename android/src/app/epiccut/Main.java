package app.epiccut;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The one screen: the system's WebView from edge to edge with the web app from the package in it. */
public final class Main extends Activity {
    /** Oldest WebView the app runs in: color-mix() in its style needs 111, private files in workers 109, WebCodecs 94. */
    static final int WEBVIEW = 111;
    private static final int PICK = 1;
    interface Told { void told(boolean yes); }

    private FrameLayout frame; private WebView web; private Bridge bridge; private Site site; private Shared shared;
    private ValueCallback<Uri[]> picking; private final List<Told> asked = new ArrayList<>();
    private boolean busy, away; // an export runs; another app is in front
    private int crashes; private long crashed;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        frame = new FrameLayout(this); frame.setBackgroundColor(Color.BLACK);
        frame.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        // The page is black like the bars, so keeping it clear of bars, notch and keyboard looks the same as going under them,
        // and works in every WebView. Newer ones only would tell the page about the bars themselves.
        frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() { @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets i) {
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom()); return i.consumeSystemWindowInsets();
        } });
        setContentView(frame);
        site = new Site(new Site.Files() {
            // Files lie in the package as they are and are read straight from it. Only the WebAssembly is squeezed; a fresh stream of those says how long they are.
            @Override public long size(String path) { try (AssetFileDescriptor f = getAssets().openFd("web/" + path)) { return f.getLength(); } catch (IOException e) { /* squeezed, or not there */ }
                try (InputStream f = getAssets().open("web/" + path)) { return f.available(); } catch (IOException e) { return -1; } }
            @Override public InputStream open(String path) throws IOException { return getAssets().open("web/" + path, android.content.res.AssetManager.ACCESS_STREAMING); }
        });
        shared = new Shared(this);
        // Opened again from the list of recent apps, Android hands over the old wish once more. Those files are here already.
        if (saved == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) shared.take(getIntent());
        if (Build.VERSION.SDK_INT >= 33) Back.listen(this);
        start();
    }

    private void start() {
        try { web = new WebView(this); } catch (RuntimeException e) { old("none"); return; } // switched off or being updated
        String agent = web.getSettings().getUserAgentString(); Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(agent == null ? "" : agent);
        int has = m.find() ? Integer.parseInt(m.group(1)) : 0;
        if (has < WEBVIEW) { web.destroy(); web = null; old(has == 0 ? "none" : "version " + has); return; }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false); s.setGeolocationEnabled(false); s.setTextZoom(100); s.setSupportZoom(false);
        web.setBackgroundColor(Color.BLACK); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new Client()); web.setWebChromeClient(new Chrome());
        if (bridge == null) bridge = new Bridge(this, shared);
        frame.removeAllViews(); frame.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        web.loadUrl(Site.ORIGIN + "/"); web.requestFocus();
    }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String url = r.getUrl().toString(), scheme = r.getUrl().getScheme();
            if ("blob".equals(scheme) || "data".equals(scheme)) return null; // the page's own memory
            String range = null; for (java.util.Map.Entry<String, String> h : r.getRequestHeaders().entrySet()) if (h.getKey().equalsIgnoreCase("Range")) range = h.getValue();
            String path = Site.path(url); if (path != null && path.startsWith("shared/")) return handed(path);
            if (path != null && path.startsWith("models/speech/") && site.answer("HEAD", url, null).status == 404) { WebResourceResponse f = fetched(path); if (f != null) return f; }
            Site.Answer a = site.answer(r.getMethod(), url, range);
            return new WebResourceResponse(a.type, a.charset, a.status, a.reason, a.headers, a.body);
        }
        /** A file that another app shared, straight from that app. */
        private WebResourceResponse handed(String path) {
            java.util.Map<String, String> h = new java.util.HashMap<>(); h.put("Cache-Control", "no-store"); h.put("X-Content-Type-Options", "nosniff");
            try {
                AssetFileDescriptor f = shared.open(path);
                if (f != null) { if (f.getLength() >= 0) h.put("Content-Length", Long.toString(f.getLength())); return new WebResourceResponse("application/octet-stream", null, 200, "OK", h, f.createInputStream()); }
            } catch (IOException e) { /* gone, or no longer allowed */ }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new java.io.ByteArrayInputStream(new byte[0]));
        }
        /**
         * Caption files that the package leaves out (FETCH in build.sh). Only a build made that way has an address here and the
         * internet permission. The page checks the fingerprint of every file and keeps it, so each is fetched once.
         */
        private WebResourceResponse fetched(String path) {
            String from = getString(R.string.speech_from); if (!from.startsWith("https://") || !path.matches("[\\w./-]+")) return null;
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(from + path.substring("models/speech/".length())).openConnection();
                c.setConnectTimeout(20000); c.setReadTimeout(30000); c.setRequestProperty("Accept-Encoding", "identity");
                if (c.getResponseCode() != 200) throw new IOException("no file");
                java.util.Map<String, String> h = new java.util.HashMap<>(); h.put("Cache-Control", "no-store"); if (c.getContentLength() >= 0) h.put("Content-Length", Integer.toString(c.getContentLength()));
                return new WebResourceResponse("application/octet-stream", null, 200, "OK", h, c.getInputStream());
            } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 503, "Not Reached", new java.util.HashMap<String, String>(), new java.io.ByteArrayInputStream(new byte[0])); } // the page tries again, then says so
        }
        /** The page never leaves its address. A link to a site that somebody pressed opens in the phone's browser. */
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { // Android 7, one newer than the jar we build with
            Uri u = r.getUrl(); if (!r.isForMainFrame()) return !Site.ours(u.toString());
            if (Site.ours(u.toString())) return false;
            if (r.hasGesture() && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))) see(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
            return true;
        }
        @Override public void onPageFinished(WebView v, String url) { if (v == web && Site.ours(url)) bridge.open(v); }
        /** The page's process was ended, on weak phones mostly for its memory. The page starts anew and opens the project where it was. */
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // Android 8 and newer
            if (v != web) return true;
            if (System.currentTimeMillis() - crashed > 60000) crashes = 0;
            crashed = System.currentTimeMillis(); bridge.hangUp(); busy(false); frame.removeAllViews(); web.destroy(); web = null; picked(null);
            if (++crashes > 3) finish(); else start();
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        /** The phone's own chooser. The page gets the addresses of the files and reads them from there; nothing is copied first. */
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            picked(null); picking = done;
            String[] types = types(p.getAcceptTypes());
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(types.length == 1 ? types[0] : "*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            if (types.length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types);
            try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picked(null); }
            return true;
        }
        /** The microphone, for our page only, asked for when Record is pressed. Nothing else is ever granted. */
        @Override public void onPermissionRequest(final PermissionRequest r) {
            String o = r.getOrigin().toString(); final String[] want = r.getResources();
            if (!Site.ours(o) || want.length != 1 || !PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(want[0])) { r.deny(); return; }
            may(Manifest.permission.RECORD_AUDIO, new Told() { @Override public void told(boolean yes) { if (yes) r.grant(want); else r.deny(); } });
        }
    }

    /** What an input accepts, as the phone's chooser wants it. An ending the phone does not know means every file. */
    private static String[] types(String[] accept) {
        List<String> out = new ArrayList<>();
        if (accept != null) for (String all : accept) for (String one : all.split(",")) {
            String t = one.trim().toLowerCase(java.util.Locale.ROOT); if (t.isEmpty()) continue;
            if (t.startsWith(".")) t = MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(t.lastIndexOf('.') + 1));
            if (t == null || t.indexOf('/') < 0) return new String[] {"*/*"};
            if (!out.contains(t)) out.add(t);
        }
        return out.isEmpty() ? new String[] {"*/*"} : out.toArray(new String[0]);
    }

    private void picked(Uri[] files) { ValueCallback<Uri[]> p = picking; picking = null; if (p != null) p.onReceiveValue(files); }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK) return;
        List<Uri> got = new ArrayList<>(); ClipData many = data == null || result != RESULT_OK ? null : data.getClipData();
        if (many != null) for (int i = 0; i < many.getItemCount(); i++) add(got, many.getItemAt(i).getUri());
        else if (data != null && result == RESULT_OK) add(got, data.getData());
        picked(got.isEmpty() ? null : got.toArray(new Uri[0]));
    }
    /** Another app answers the chooser, so only addresses of shared files count, never a path into our own folder. */
    private void add(List<Uri> to, Uri u) { if (u != null && "content".equals(u.getScheme()) && !to.contains(u)) to.add(u); }

    /** Asks for one permission, unless it was given already. */
    void may(String what, Told then) {
        if (checkSelfPermission(what) == PackageManager.PERMISSION_GRANTED) { then.told(true); return; }
        asked.add(then); requestPermissions(new String[] {what}, 99 + asked.size());
    }
    @Override public void onRequestPermissionsResult(int code, String[] what, int[] how) {
        int i = code - 100; if (i < 0 || i >= asked.size()) return;
        Told t = asked.get(i); asked.set(i, null); if (t != null) t.told(how.length > 0 && how[0] == PackageManager.PERMISSION_GRANTED);
    }

    void see(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException e) { /* no browser on this phone */ } }

    /** Back closes what is open in the page first. Where the page does not listen yet, the app steps aside, as every app does. */
    void back() { if (web == null || bridge == null || !bridge.back()) moveTaskToBack(true); }
    @SuppressWarnings("deprecation") @Override public void onBackPressed() { back(); }

    /** Another app shares files while this one is open. */
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (shared.take(i) && bridge != null) bridge.shared(); }

    /** In the background the page rests, except while it exports. The notice has to be asked for while the screen is still ours. */
    @Override protected void onPause() { super.onPause(); if (busy) Going.start(this); }
    @Override protected void onResume() { super.onResume(); Going.stop(); }
    @Override protected void onStop() { super.onStop(); away = true; if (web != null && !busy) web.onPause(); }
    @Override protected void onStart() { super.onStart(); if (web != null) web.onResume(); else if (away) start(); away = false; } // back from updating WebView
    /** The page tells when an export begins and ends. */
    void busy(boolean on) { busy = on; if (on) return; Going.stop(); if (away && web != null) web.onPause(); }
    @Override protected void onDestroy() { picked(null); Going.stop(); if (bridge != null) bridge.close(); if (web != null) { frame.removeAllViews(); web.destroy(); web = null; } super.onDestroy(); }

    private void old(String has) {
        int d = Math.round(getResources().getDisplayMetrics().density * 24);
        LinearLayout box = new LinearLayout(this); box.setOrientation(LinearLayout.VERTICAL); box.setGravity(Gravity.CENTER); box.setPadding(d, d, d, d);
        TextView title = new TextView(this), text = new TextView(this); Button go = new Button(this);
        title.setText(R.string.old_title); title.setTextSize(20); title.setTextColor(Color.WHITE); title.setGravity(Gravity.CENTER);
        text.setText(getString(R.string.old_text, WEBVIEW, has)); text.setTextSize(16); text.setTextColor(0xffc8c8c8); text.setGravity(Gravity.CENTER); text.setPadding(0, d / 2, 0, d);
        go.setText(R.string.old_button); go.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { see(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview"))); } });
        box.addView(title); box.addView(text); box.addView(go, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        frame.removeAllViews(); frame.addView(box);
    }
}
