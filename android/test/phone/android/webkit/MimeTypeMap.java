package android.webkit;
public class MimeTypeMap { public static MimeTypeMap getSingleton() { return new MimeTypeMap(); } public String getMimeTypeFromExtension(String e) { return e.equals("mov") ? "video/quicktime" : e.equals("mp4") ? "video/mp4" : null; } }
