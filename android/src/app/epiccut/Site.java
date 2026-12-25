package app.epiccut;

import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Answers the page's requests from the files in the package. Plain Java without Android, so that it is tested on any computer
 * (android/test). Nothing here can reach a file outside the folder it is given, and there is no way to the network.
 */
final class Site {
    /** An address that Google set aside for apps that carry their own pages. No request to it ever leaves the phone. Never change it: projects belong to it. */
    static final String ORIGIN = "https://appassets.androidplatform.net";
    /** What the page may do (link.html, a closed off frame that tries to read pasted links, has its own script and no part in the app). The same words as POLICY in web/vite.config.ts; a test compares them. */
    static final String POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; "
        + "img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        + "manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'self'; object-src 'none'";

    interface Files {
        /** The file's length, or -1 where there is none. */
        long size(String path);
        InputStream open(String path) throws IOException;
    }

    static final class Answer {
        int status; String reason, type, charset; InputStream body; long length;
        final Map<String, String> headers = new LinkedHashMap<>();
    }

    private final Files files;
    Site(Files files) { this.files = files; }

    static boolean ours(String url) { return url != null && (url.equals(ORIGIN) || url.startsWith(ORIGIN + "/")); }

    /** The file an address stands for, or null for anything that is not a plain path inside the site. */
    static String path(String url) {
        if (!ours(url)) return null;
        String p = url.substring(ORIGIN.length());
        for (char stop : new char[] {'#', '?'}) { int i = p.indexOf(stop); if (i >= 0) p = p.substring(0, i); }
        p = decode(p);
        if (p == null || p.indexOf('\\') >= 0 || p.indexOf('\0') >= 0) return null;
        if (p.isEmpty() || p.equals("/")) return "index.html";
        p = p.substring(1);
        for (String part : p.split("/", -1)) if (part.isEmpty() || part.equals(".") || part.equals("..")) return null;
        return p;
    }

    private static String decode(String s) {
        if (s.indexOf('%') < 0) return s;
        byte[] out = new byte[s.length() * 3]; int n = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '%') {
                int a = i + 2 < s.length() ? Character.digit(s.charAt(i + 1), 16) : -1, b = a < 0 ? -1 : Character.digit(s.charAt(i + 2), 16);
                if (a < 0 || b < 0) return null;
                out[n++] = (byte) (a * 16 + b); i += 2;
            } else if (c < 128) out[n++] = (byte) c; else return null; // a browser sends other letters as %XX
        }
        try { return new String(out, 0, n, "UTF-8"); } catch (IOException e) { return null; }
    }

    /** Scripts and WebAssembly are refused by the browser unless their type is exactly right. */
    static String type(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "txt": return "text/plain";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "wasm": return "application/wasm";
            case "woff2": return "font/woff2";
            case "ttf": return "font/ttf";
            case "mp4": return "video/mp4";
            case "webm": return "video/webm";
            case "mp3": return "audio/mpeg";
            case "m4a": return "audio/mp4";
            case "wav": return "audio/wav";
            default: return "application/octet-stream";
        }
    }

    static boolean words(String type) { return type.startsWith("text/") || type.endsWith("json") || type.endsWith("+xml"); }

    /**
     * First and last byte asked for by a Range header, for a file of this size. null: no usable range, so the whole file is sent,
     * as the rules of HTTP want it. An empty array: the range lies outside the file.
     */
    static long[] range(String header, long size) {
        if (header == null) return null;
        String h = header.trim().toLowerCase(Locale.ROOT);
        if (!h.startsWith("bytes=") || h.indexOf(',') >= 0) return null; // several ranges at once: nobody here asks for that
        h = h.substring(6).trim(); int dash = h.indexOf('-');
        if (dash < 0) return null;
        String a = h.substring(0, dash).trim(), b = h.substring(dash + 1).trim();
        try {
            if (a.isEmpty()) { if (b.isEmpty()) return null; long last = Long.parseLong(b); return last <= 0 || size == 0 ? new long[0] : new long[] {Math.max(0, size - last), size - 1}; }
            long from = Long.parseLong(a), to = b.isEmpty() ? size - 1 : Math.min(Long.parseLong(b), size - 1);
            if (!b.isEmpty() && Long.parseLong(b) < from || from < 0) return null;
            return from >= size ? new long[0] : new long[] {from, to};
        } catch (NumberFormatException e) { return null; }
    }

    Answer answer(String method, String url, String wanted) {
        if (!ours(url)) return none(403, "Forbidden");
        if (!"GET".equals(method) && !"HEAD".equals(method)) return none(405, "Method Not Allowed");
        String path = path(url); long size = path == null ? -1 : files.size(path);
        if (size < 0) return none(404, "Not Found");
        long[] r = range(wanted, size);
        if (r != null && r.length == 0) { Answer a = none(416, "Range Not Satisfiable"); a.headers.put("Content-Range", "bytes */" + size); return a; }
        Answer a = new Answer(); a.type = type(path); a.charset = words(a.type) ? "utf-8" : null;
        a.status = r == null ? 200 : 206; a.reason = r == null ? "OK" : "Partial Content"; a.length = r == null ? size : r[1] - r[0] + 1;
        a.headers.put("Accept-Ranges", "bytes"); a.headers.put("Content-Length", Long.toString(a.length));
        if (r != null) a.headers.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + size);
        a.headers.put("X-Content-Type-Options", "nosniff"); a.headers.put("Cache-Control", "no-cache"); a.headers.put("Referrer-Policy", "no-referrer");
        if (path.equals("index.html")) a.headers.put("Content-Security-Policy", POLICY);
        try { InputStream in = files.open(path); if (r != null) skip(in, r[0]); a.body = new Part(in, a.length); } catch (IOException e) { return none(404, "Not Found"); }
        return a;
    }

    private static Answer none(int status, String reason) {
        Answer a = new Answer(); a.status = status; a.reason = reason; a.type = "text/plain"; a.charset = "utf-8"; a.body = new java.io.ByteArrayInputStream(new byte[0]); return a;
    }

    private static void skip(InputStream in, long n) throws IOException {
        while (n > 0) { long k = in.skip(n); if (k <= 0) { if (in.read() < 0) throw new IOException("short file"); k = 1; } n -= k; }
    }

    /** At most so many bytes of a stream. It tells how many are left, which the browser takes for the length. */
    private static final class Part extends FilterInputStream {
        private long left;
        Part(InputStream in, long left) { super(in); this.left = left; }
        @Override public int available() { return (int) Math.min(Integer.MAX_VALUE, left); }
        @Override public int read() throws IOException { if (left <= 0) return -1; int b = in.read(); if (b >= 0) left--; return b; }
        @Override public int read(byte[] b, int at, int n) throws IOException { if (n == 0) return 0; if (left <= 0) return -1; int k = in.read(b, at, (int) Math.min(n, left)); if (k > 0) left -= k; return k; }
        @Override public long skip(long n) throws IOException { long k = in.skip(Math.min(n, left)); left -= k; return k; }
        @Override public boolean markSupported() { return false; }
    }
}
