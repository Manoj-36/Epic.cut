package app.epiccut;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpsConfigurator;
import com.sun.net.httpserver.HttpsServer;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.security.KeyStore;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

/** For web/tests/browser/shell.mjs: gives a browser on this computer the site out of a built APK, through the same Site.java the phone runs. */
public final class SiteServer {
    public static void main(String[] a) throws Exception { // APK PORT KEYSTORE
        final ZipFile apk = new ZipFile(a[0]);
        final Site site = new Site(new Site.Files() {
            public long size(String p) { ZipEntry e = apk.getEntry("assets/web/" + p); return e == null || e.isDirectory() ? -1 : e.getSize(); }
            public InputStream open(String p) throws IOException { return apk.getInputStream(apk.getEntry("assets/web/" + p)); }
        });
        KeyStore k = KeyStore.getInstance("PKCS12"); try (InputStream in = new FileInputStream(a[2])) { k.load(in, "android".toCharArray()); }
        KeyManagerFactory f = KeyManagerFactory.getInstance("SunX509"); f.init(k, "android".toCharArray()); SSLContext t = SSLContext.getInstance("TLS"); t.init(f.getKeyManagers(), null, null);
        HttpsServer s = HttpsServer.create(new InetSocketAddress("127.0.0.1", Integer.parseInt(a[1])), 0); s.setHttpsConfigurator(new HttpsConfigurator(t)); s.setExecutor(Executors.newFixedThreadPool(8));
        s.createContext("/", new HttpHandler() { @Override public void handle(HttpExchange x) throws IOException {
            Site.Answer r = site.answer(x.getRequestMethod(), "https://" + x.getRequestHeaders().getFirst("Host") + x.getRequestURI(), x.getRequestHeaders().getFirst("Range"));
            for (Map.Entry<String, String> h : r.headers.entrySet()) if (!h.getKey().equals("Content-Length")) x.getResponseHeaders().set(h.getKey(), h.getValue());
            x.getResponseHeaders().set("Content-Type", r.charset == null ? r.type : r.type + "; charset=" + r.charset);
            x.sendResponseHeaders(r.status, r.length == 0 ? -1 : r.length); if (r.length > 0) { r.body.transferTo(x.getResponseBody()); } r.body.close(); x.close();
        } });
        s.start(); System.out.println("ready");
    }
}
