package android.webkit;
import java.io.InputStream;
import java.util.Map;
public class WebResourceResponse { public final String type, charset, reason; public final int status; public final Map<String, String> headers; public final InputStream body; public WebResourceResponse(String t, String c, int s, String r, Map<String, String> h, InputStream b) { type = t; charset = c; status = s; reason = r; headers = h; body = b; if (s < 100 || s > 599 || (s >= 300 && s < 400) || r.isEmpty()) throw new IllegalArgumentException("refused by Android"); } }
