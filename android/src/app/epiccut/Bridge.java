package app.epiccut;

import android.Manifest;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Everything the page can ask of the phone, eight words in all: begin, piece, end (save a file), drop, share, awake, leave, shared.
 * The page gets one end of a private line, handed to the main page of our own address only. Frames, other addresses and
 * scripts from elsewhere never see it, which an object added to every page (addJavascriptInterface) could not promise.
 * A message is "number|word|rest", an answer "number|ok|" or "number|no|why". Web side: web/src/ui/home/shell.ts.
 */
final class Bridge extends WebMessagePort.WebMessageCallback {
    static final String HELLO = "epic-cut-shell-1";
    private final Main main; private final Saver saver; private final Shared shared;
    private final Handler screen = new Handler(Looper.getMainLooper());
    private final ExecutorService disk = Executors.newSingleThreadExecutor();
    private WebMessagePort port;

    Bridge(Main m, Shared s) { main = m; shared = s; saver = new Saver(m.getApplicationContext()); }

    /** Called when the page has loaded. A page loaded anew gets a new line, and the old one ends. */
    void open(WebView web) {
        hangUp(); awake(false);
        WebMessagePort[] two = web.createWebMessageChannel(); port = two[0]; port.setWebMessageCallback(this, screen);
        web.postWebMessage(new WebMessage(HELLO, new WebMessagePort[] {two[1]}), Uri.parse(Site.ORIGIN));
    }
    void hangUp() { if (port != null) try { port.close(); } catch (IllegalStateException e) { /* it went with its page */ } port = null; }
    void close() { hangUp(); disk.execute(new Runnable() { @Override public void run() { saver.drop(); } }); disk.shutdown(); }
    boolean on() { return port != null; }

    /** Tells the page that Back was pressed. It closes what is open, or answers "leave". */
    boolean back() { return say("0|back|"); }
    /** Tells the page that another app shared something. The page then asks for the list. */
    void shared() { say("0|shared|"); }
    private boolean say(String s) { if (port == null) return false; try { port.postMessage(new WebMessage(s)); return true; } catch (IllegalStateException e) { return false; } }

    @Override public void onMessage(WebMessagePort from, WebMessage m) {
        String s = m.getData(); int a = s == null ? -1 : s.indexOf('|'), b = a < 0 ? -1 : s.indexOf('|', a + 1);
        if (b < 0) return;
        final String id = s.substring(0, a), word = s.substring(a + 1, b), rest = s.substring(b + 1);
        switch (word) {
            case "awake": awake(rest.equals("1")); say(id + "|ok|"); break;
            case "leave": main.moveTaskToBack(true); break;
            case "share": say(share() ? id + "|ok|" : id + "|no|There is nothing to share yet."); break;
            case "begin":
                // Android 9 and older ask before an app may add to the albums.
                if (Build.VERSION.SDK_INT < 29) main.may(Manifest.permission.WRITE_EXTERNAL_STORAGE, new Main.Told() { @Override public void told(boolean yes) { if (yes) write(id, word, rest); else say(id + "|no|Epic Cut may not save to this phone. Allow storage for it in the phone's settings."); } });
                else write(id, word, rest);
                break;
            case "piece": case "end": case "drop": case "shared": write(id, word, rest); break;
            default: say(id + "|no|unknown");
        }
    }

    /** Files are written beside the screen, one step after the other. The page sends the next piece when this one is on the disk. */
    private void write(final String id, final String word, final String rest) {
        final WebMessagePort line = port;
        disk.execute(new Runnable() { @Override public void run() {
            String answer = id + "|ok|";
            try {
                if (word.equals("begin")) { JSONObject o = new JSONObject(rest); saver.begin(o.getString("name"), o.getString("mime"), o.getLong("size")); }
                else if (word.equals("piece")) saver.piece(Base64.decode(rest, Base64.NO_WRAP));
                else if (word.equals("end")) saver.end();
                else if (word.equals("shared")) answer += shared.list();
                else saver.drop();
            } catch (Exception e) {
                if (!word.equals("shared")) saver.drop(); String why = String.valueOf(e.getMessage());
                answer = id + "|no|" + (why.contains("ENOSPC") || why.contains("No space") || why.contains("EDQUOT") ? "There is not enough free space on this phone." : why);
            }
            final String text = answer;
            screen.post(new Runnable() { @Override public void run() { if (port == line) say(text); } });
        } });
    }

    private void awake(boolean on) { if (on) main.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else main.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); main.busy(on); }

    /** Shares the file saved last. It is in the album already, so nothing is copied and the other app may read just this one. */
    private boolean share() {
        if (saver.last == null) return false;
        Intent i = new Intent(Intent.ACTION_SEND).setType(saver.lastMime).putExtra(Intent.EXTRA_STREAM, saver.last).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setClipData(ClipData.newRawUri(null, saver.last));
        try { main.startActivity(Intent.createChooser(i, null)); return true; } catch (RuntimeException e) { return false; }
    }
}
