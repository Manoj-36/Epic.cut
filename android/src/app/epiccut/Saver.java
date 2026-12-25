package app.epiccut;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Writes one file at a time into the phone's own albums: videos to Movies, pictures to Pictures, sound to Music, the rest to
 * Downloads, each in a folder "Epic Cut". The file comes in pieces, so a long 4K video needs no more memory than a short one.
 * Others see it once it is whole; a broken off one is removed.
 */
final class Saver {
    private final Context context; private final ContentResolver albums;
    private OutputStream out; private Uri uri; private File file; private String mime; private long want, had;
    /** The last finished file, for the share sheet. */
    Uri last; String lastMime;

    Saver(Context c) { context = c; albums = c.getContentResolver(); }

    /** A name every phone accepts. */
    static String name(String s) {
        String n = s.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", " ").trim();
        while (n.startsWith(".")) n = n.substring(1);
        if (n.length() > 120) n = n.substring(0, 80) + n.substring(n.length() - 40);
        return n.isEmpty() ? "Epic Cut" : n;
    }

    void begin(String wanted, String type, long size) throws IOException {
        drop();
        int semi = type.indexOf(';'); mime = (semi < 0 ? type : type.substring(0, semi)).trim(); want = size; had = 0;
        String name = name(wanted), folder; Uri list;
        boolean video = mime.startsWith("video/"), image = mime.startsWith("image/"), sound = mime.startsWith("audio/"), now = Build.VERSION.SDK_INT >= 29;
        String where = now ? "external_primary" : "external";
        if (video) { folder = Environment.DIRECTORY_MOVIES; list = MediaStore.Video.Media.getContentUri(where); }
        else if (image) { folder = Environment.DIRECTORY_PICTURES; list = MediaStore.Images.Media.getContentUri(where); }
        else if (sound) { folder = Environment.DIRECTORY_MUSIC; list = MediaStore.Audio.Media.getContentUri(where); }
        else { folder = Environment.DIRECTORY_DOWNLOADS; list = now ? Uri.parse("content://media/external_primary/downloads") : MediaStore.Files.getContentUri(where); }
        ContentValues v = new ContentValues(); v.put("_display_name", name); v.put("mime_type", mime);
        if (now) {
            v.put("relative_path", folder + "/Epic Cut"); v.put("is_pending", 1);
            uri = albums.insert(list, v); if (uri == null) throw new IOException("The phone gave no place for the file.");
            out = albums.openOutputStream(uri, "w"); if (out == null) throw new IOException("The phone gave no place for the file.");
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(folder), "Epic Cut");
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("The phone gave no place for the file.");
            int dot = name.lastIndexOf('.'); String stem = dot > 0 ? name.substring(0, dot) : name, end = dot > 0 ? name.substring(dot) : "";
            file = new File(dir, name); for (int i = 2; file.exists(); i++) file = new File(dir, stem + " (" + i + ")" + end);
            out = new FileOutputStream(file); this.list = list;
        }
    }
    private Uri list;

    void piece(byte[] b) throws IOException { if (out == null) throw new IOException("Nothing is being saved."); out.write(b); had += b.length; }

    void end() throws IOException {
        if (out == null) throw new IOException("Nothing is being saved.");
        if (had != want) { drop(); throw new IOException("The file did not arrive whole."); }
        out.close(); out = null;
        ContentValues v = new ContentValues();
        if (file == null) { v.put("is_pending", 0); if (albums.update(uri, v, null, null) < 1) throw new IOException("The file was removed while it was being saved."); }
        else { v.put("_data", file.getPath()); v.put("_display_name", file.getName()); v.put("mime_type", mime); v.put("_size", had); uri = albums.insert(list, v); }
        last = uri; lastMime = mime; uri = null; file = null;
    }

    /** Gives up what is being written, if anything. */
    void drop() {
        try { if (out != null) out.close(); } catch (IOException e) { /* it goes away below */ }
        out = null;
        try { if (file != null) file.delete(); else if (uri != null) albums.delete(uri, null, null); } catch (RuntimeException e) { /* somebody else removed it */ }
        file = null; uri = null;
    }
}
