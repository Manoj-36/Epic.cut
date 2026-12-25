package android.content;
import android.net.Uri;
import java.util.*;
public class Intent implements android.os.Parcelable {
    public String action, type; public Uri data; public int flags; public ClipData clip; public Class<?> to; public final Map<String, Object> extras = new HashMap<>(); public final Set<String> kinds = new HashSet<>();
    public Intent() { } public Intent(String a) { action = a; } public Intent(String a, Uri u) { action = a; data = u; } public Intent(Context c, Class<?> t) { to = t; }
    public static Intent createChooser(Intent i, CharSequence title) { Intent c = new Intent("android.intent.action.CHOOSER"); c.extras.put("android.intent.extra.INTENT", i); return c; }
    public Intent setAction(String a) { action = a; return this; } public String getAction() { return action; }
    public Intent setType(String t) { type = t; return this; } public String getType() { return type; } public Uri getData() { return data; } public Intent setData(Uri u) { data = u; return this; }
    public Intent addCategory(String c) { kinds.add(c); return this; } public Intent addFlags(int f) { flags |= f; return this; } public int getFlags() { return flags; }
    public void setClipData(ClipData c) { clip = c; } public ClipData getClipData() { return clip; }
    public Intent putExtra(String k, boolean v) { extras.put(k, v); return this; } public Intent putExtra(String k, String[] v) { extras.put(k, v); return this; } public Intent putExtra(String k, android.os.Parcelable v) { extras.put(k, v); return this; }
    @SuppressWarnings("unchecked") public <T extends android.os.Parcelable> T getParcelableExtra(String k) { return (T) extras.get(k); }
    @SuppressWarnings("unchecked") public <T extends android.os.Parcelable> ArrayList<T> getParcelableArrayListExtra(String k) { return (ArrayList<T>) extras.get(k); }
    @Override public int describeContents() { return 0; } @Override public void writeToParcel(android.os.Parcel p, int f) { }
}
