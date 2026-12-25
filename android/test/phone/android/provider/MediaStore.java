package android.provider;
import android.net.Uri;
public class MediaStore {
    public static class Video { public static class Media { public static Uri getContentUri(String v) { return Uri.parse("content://media/" + v + "/video/media"); } } }
    public static class Images { public static class Media { public static Uri getContentUri(String v) { return Uri.parse("content://media/" + v + "/images/media"); } } }
    public static class Audio { public static class Media { public static Uri getContentUri(String v) { return Uri.parse("content://media/" + v + "/audio/media"); } } }
    public static class Files { public static Uri getContentUri(String v) { return Uri.parse("content://media/" + v + "/file"); } }
}
