package android.content;
import android.net.Uri;
import java.util.*;
public class ClipData {
    private final List<Item> items = new ArrayList<>(); public ClipData(Uri... all) { for (Uri u : all) items.add(new Item(u)); }
    public static ClipData newRawUri(CharSequence label, Uri u) { return new ClipData(u); } public int getItemCount() { return items.size(); } public Item getItemAt(int i) { return items.get(i); }
    public static class Item { private final Uri u; public Item(Uri u) { this.u = u; } public Uri getUri() { return u; } }
}
