package app.epiccut;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Plain checks without a test library: prints what is wrong and ends with 1. */
public final class SiteTest {
    static int bad, all;
    static void same(String what, Object got, Object want) { all++; if (got == null ? want != null : !got.equals(want)) { bad++; System.out.println("WRONG " + what + ": " + got + ", not " + want); } }
    static String at(String path) { return Site.path(Site.ORIGIN + path); }
    static String range(String h, long size) { return Arrays.toString(Site.range(h, size)); }
    static String text(Site.Answer a) throws Exception { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[3]; for (int n; (n = a.body.read(b)) >= 0; ) o.write(b, 0, n); return o.toString("UTF-8"); }

    public static void main(String[] args) throws Exception {
        same("home", at("/"), "index.html"); same("bare", at(""), "index.html"); same("query", at("/?shared#x"), "index.html");
        same("file", at("/assets/a-1.js?v=2"), "assets/a-1.js"); same("letters", at("/a%20b/%E0%B2%95.txt"), "a b/\u0c95.txt");
        for (String s : new String[] {"/../x", "/a/../../x", "/a/%2e%2e/x", "/%2E%2E%2fx", "/a//b", "//x", "/./a", "/a%5c..%5cx", "/a%00.js", "/a%", "/a%g1", "/folder/"}) same("refused " + s, at(s), null);
        same("other host", Site.path("https://example.com/index.html"), null);
        same("look-alike host", Site.path(Site.ORIGIN + ".example.com/index.html"), null); same("look-alike user", Site.path(Site.ORIGIN + "@example.com/"), null);
        same("no lock", Site.path("http://appassets.androidplatform.net/"), null);

        String[][] types = {{"a.js", "text/javascript"}, {"a.mjs", "text/javascript"}, {"a.wasm", "application/wasm"}, {"a.css", "text/css"}, {"a.HTML", "text/html"}, {"a.woff2", "font/woff2"}, {"a.json", "application/json"},
            {"a.webp", "image/webp"}, {"a.svg", "image/svg+xml"}, {"a.onnx", "application/octet-stream"}, {"a.traineddata.gz", "application/octet-stream"}, {"plain", "application/octet-stream"}};
        for (String[] t : types) same("type of " + t[0], Site.type(t[0]), t[1]);

        same("no range", range(null, 10), "null"); same("first", range("bytes=0-3", 10), "[0, 3]"); same("open end", range("bytes=4-", 10), "[4, 9]"); same("beyond the end", range("bytes=4-99", 10), "[4, 9]");
        same("last three", range("bytes=-3", 10), "[7, 9]"); same("more than all", range("bytes=-30", 10), "[0, 9]"); same("one byte", range("Bytes = 9-9", 10), "null"); same("one byte", range("BYTES=9-9", 10), "[9, 9]");
        same("outside", range("bytes=10-", 10), "[]"); same("none", range("bytes=-0", 10), "[]"); same("empty file", range("bytes=0-", 0), "[]");
        for (String s : new String[] {"bytes=5-2", "bytes=a-b", "bytes=-", "bytes=3", "items=0-3", "bytes=0-1,4-5", "bytes=99999999999999999999-"}) same("nonsense " + s, range(s, 10), "null");
        same("large", range("bytes=3000000000-", 5000000000L), "[3000000000, 4999999999]");

        Site s = new Site(new Site.Files() {
            public long size(String p) { return p.equals("index.html") || p.equals("a.txt") ? 10 : -1; }
            public InputStream open(String p) { return new ByteArrayInputStream("0123456789".getBytes()) { @Override public synchronized long skip(long n) { return super.skip(Math.min(2, n)); } }; }
        });
        Site.Answer a = s.answer("GET", Site.ORIGIN + "/", null);
        same("status", a.status, 200); same("policy on pages", a.headers.get("Content-Security-Policy"), Site.POLICY); same("told length", a.body.available(), 10); same("body", text(a), "0123456789");
        a = s.answer("GET", Site.ORIGIN + "/a.txt", "bytes=3-6");
        same("part", a.status, 206); same("part place", a.headers.get("Content-Range"), "bytes 3-6/10"); same("part length", a.headers.get("Content-Length"), "4"); same("part body", text(a), "3456"); same("no policy on files", a.headers.get("Content-Security-Policy"), null);
        a = s.answer("GET", Site.ORIGIN + "/a.txt", "bytes=20-"); same("outside", a.status, 416); same("outside size", a.headers.get("Content-Range"), "bytes */10");
        same("missing", s.answer("GET", Site.ORIGIN + "/sw.js", null).status, 404); same("climbing", s.answer("GET", Site.ORIGIN + "/../a.txt", null).status, 404);
        same("sending", s.answer("POST", Site.ORIGIN + "/", null).status, 405); same("elsewhere", s.answer("GET", "https://example.com/", null).status, 403);

        String config = new String(Files.readAllBytes(Paths.get(args[0])), "UTF-8"); Matcher m = Pattern.compile("const POLICY = \\[(.*?)\\]\\.join", Pattern.DOTALL).matcher(config);
        same("policy found", m.find(), true); StringBuilder p = new StringBuilder(); Matcher q = Pattern.compile("\"([^\"]*)\"").matcher(m.group(1)); while (q.find()) p.append(p.length() > 0 ? "; " : "").append(q.group(1));
        same("policy as in the web app", Site.POLICY, p.toString());

        System.out.println(bad == 0 ? all + " checks good" : bad + " of " + all + " checks wrong"); if (bad > 0) System.exit(1);
    }
}
