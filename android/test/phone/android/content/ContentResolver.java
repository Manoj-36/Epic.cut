package android.content;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.net.Uri;
import java.io.*;
import java.util.*;
/** The phone's albums, as files in a folder, and files of other apps. */
public class ContentResolver {
    public static File root; public static boolean full, refuses; public static final Map<Uri, ContentValues> rows = new LinkedHashMap<>(); public static final Map<Uri, File> others = new HashMap<>(); private static int count;
    public static File file(Uri u) { return new File(root, "row" + u.toString().replaceAll("\\W", "_")); }
    public final Uri insert(Uri list, ContentValues v) { if (refuses) return null; Uri u = Uri.parse(list + "/" + ++count); rows.put(u, v); return u; }
    public final int update(Uri u, ContentValues v, String w, String[] a) { if (!rows.containsKey(u)) return 0; rows.get(u).all.putAll(v.all); return 1; }
    public final int delete(Uri u, String w, String[] a) { if (rows.remove(u) == null) throw new SecurityException("not yours"); file(u).delete(); return 1; }
    public final OutputStream openOutputStream(Uri u, String how) throws FileNotFoundException { return new FileOutputStream(file(u)) { @Override public void write(byte[] b) throws IOException { if (full) throw new IOException("write failed: ENOSPC (No space left on device)"); super.write(b); } }; }
    public final String getType(Uri u) { if (!others.containsKey(u)) throw new SecurityException("not allowed"); return "video/mp4"; }
    public final AssetFileDescriptor openAssetFileDescriptor(Uri u, String how) throws FileNotFoundException { if (!others.containsKey(u)) throw new SecurityException("not allowed"); return new AssetFileDescriptor(others.get(u)); }
    public final Cursor query(Uri u, String[] what, String a, String[] b, String c) {
        if (!others.containsKey(u)) throw new SecurityException("not allowed"); String name = others.get(u).getName();
        return (Cursor) java.lang.reflect.Proxy.newProxyInstance(Cursor.class.getClassLoader(), new Class<?>[] {Cursor.class}, (p, m, x) -> m.getName().equals("moveToFirst") ? (Object) true : m.getName().equals("getString") ? name : null);
    }
}
