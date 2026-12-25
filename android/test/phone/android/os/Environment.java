package android.os;
import java.io.File;
public class Environment { public static File root; public static String DIRECTORY_MOVIES = "Movies", DIRECTORY_PICTURES = "Pictures", DIRECTORY_MUSIC = "Music", DIRECTORY_DOWNLOADS = "Download"; public static File getExternalStoragePublicDirectory(String s) { return new File(root, s); } }
