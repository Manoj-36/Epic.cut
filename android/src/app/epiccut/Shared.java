package app.epiccut;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Videos, pictures and sounds that another app shares to Epic Cut. The page asks for the list once, then reads each file from
 * its own address, /shared/NUMBER/PLACE. Only files that this person shared can be read there, and only the last lot.
 */
final class Shared {
    private final ContentResolver from; private List<Uri> files = new ArrayList<>(); private int lot; private boolean told = true;
    Shared(Context c) { from = c.getContentResolver(); }

    /** Takes the files out of what started the app. False: there are none. */
    synchronized boolean take(Intent i) {
        String act = i == null ? null : i.getAction(); List<Uri> got = new ArrayList<>();
        try {
            if (Intent.ACTION_SEND.equals(act)) add(got, i.getParcelableExtra(Intent.EXTRA_STREAM));
            else if (Intent.ACTION_SEND_MULTIPLE.equals(act)) { ArrayList<?> all = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (all != null) for (Object o : all) add(got, o); }
        } catch (RuntimeException e) { return false; } // another app wrote something unreadable
        if (got.isEmpty()) return false;
        files = got; lot++; told = false; return true;
    }
    private static void add(List<Uri> to, Object o) { if (o instanceof Uri && "content".equals(((Uri) o).getScheme()) && !to.contains(o) && to.size() < 100) to.add((Uri) o); }

    /** What waits, as the page wants it. Told once, so that a page started anew does not add everything again. */
    String list() throws JSONException {
        List<Uri> now; int n; synchronized (this) { now = told ? new ArrayList<Uri>() : files; n = lot; told = true; }
        JSONArray out = new JSONArray();
        for (int i = 0; i < now.size(); i++) {
            Uri u = now.get(i); String name = null, type = null;
            try { type = from.getType(u); } catch (RuntimeException e) { /* then without */ }
            try (Cursor c = from.query(u, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) name = c.getString(0); } catch (RuntimeException e) { /* then without */ }
            out.put(new JSONObject().put("at", "shared/" + n + "/" + i).put("name", name == null ? "Shared " + (i + 1) : name).put("type", type == null ? "" : type));
        }
        return out.toString();
    }

    /** The file behind an address of ours, or null. */
    AssetFileDescriptor open(String path) throws IOException {
        String[] p = path.split("/"); Uri u;
        synchronized (this) { if (p.length != 3 || !p[1].equals(String.valueOf(lot)) || !p[2].matches("\\d{1,3}") || Integer.parseInt(p[2]) >= files.size()) return null; u = files.get(Integer.parseInt(p[2])); }
        try { return from.openAssetFileDescriptor(u, "r"); } catch (RuntimeException e) { throw new IOException(e); }
    }
}
