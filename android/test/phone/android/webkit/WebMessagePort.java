package android.webkit;
import java.util.*;
/** Both ends of a line in one: what the app says is kept, what the page says is given to the app. */
public class WebMessagePort {
    public final List<String> said = new ArrayList<>(); public boolean closed; private WebMessageCallback to;
    public void postMessage(WebMessage m) { if (closed) throw new IllegalStateException("closed"); said.add(m.getData()); }
    public void close() { closed = true; } public void setWebMessageCallback(WebMessageCallback c) { to = c; } public void setWebMessageCallback(WebMessageCallback c, android.os.Handler h) { to = c; }
    public void page(String s) { if (!closed) to.onMessage(this, new WebMessage(s)); }
    public static abstract class WebMessageCallback { public void onMessage(WebMessagePort p, WebMessage m) { } }
}
