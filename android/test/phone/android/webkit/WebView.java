package android.webkit;
import java.util.*;
public class WebView extends android.widget.FrameLayout {
    public static String agent; public static boolean missing; public static final List<WebView> ALL = new ArrayList<>();
    public WebViewClient client; public WebChromeClient chrome; public String url; public boolean dead, rests; public WebMessagePort line; public String hello;
    public WebView(android.content.Context c) { super(c); if (missing) throw new RuntimeException("no WebView installed"); ALL.add(this); }
    private void live() { if (dead) throw new IllegalStateException("destroyed"); }
    public WebSettings getSettings() { live(); return new WebSettings(); } public void setWebViewClient(WebViewClient c) { client = c; } public void setWebChromeClient(WebChromeClient c) { chrome = c; }
    public void loadUrl(String u) { live(); url = u; } public void destroy() { live(); dead = true; } public void onPause() { live(); rests = true; } public void onResume() { live(); rests = false; }
    public WebMessagePort[] createWebMessageChannel() { live(); line = new WebMessagePort(); return new WebMessagePort[] {line, new WebMessagePort()}; } public void postWebMessage(WebMessage m, android.net.Uri to) { live(); hello = m.getData() + " " + to; }
}
