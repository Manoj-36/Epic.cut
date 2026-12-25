package android.app;
import android.content.*;
import android.os.Bundle;
import android.view.*;
import java.util.*;
/** One screen and what the phone would have been asked to do. */
public class Activity extends android.view.ContextThemeWrapper {
    public static final int RESULT_OK = -1; public Intent intent = new Intent("android.intent.action.MAIN"); public final Window window = new Window();
    public final List<Intent> started = new ArrayList<>(), services = new ArrayList<>(); public final List<Integer> asked = new ArrayList<>(); public final Set<String> granted = new HashSet<>(); public boolean ended, behind, nobody, refuses;
    protected void onCreate(Bundle b) { } protected void onStart() { } protected void onResume() { } protected void onPause() { } protected void onStop() { } protected void onDestroy() { } protected void onNewIntent(Intent i) { } protected void onActivityResult(int c, int r, Intent i) { } public void onRequestPermissionsResult(int c, String[] w, int[] h) { } public void onBackPressed() { }
    public Window getWindow() { return window; } public void setContentView(View v) { } public Intent getIntent() { return intent; } public void setIntent(Intent i) { intent = i; } public void finish() { ended = true; } public boolean moveTaskToBack(boolean b) { behind = true; return true; }
    @Override public void startActivity(Intent i) { if (nobody) throw new ActivityNotFoundException(); started.add(i); } public void startActivityForResult(Intent i, int code) { startActivity(i); }
    @Override public ComponentName startService(Intent i) { if (refuses) throw new IllegalStateException("not from the background"); services.add(i); return null; }
    @Override public int checkSelfPermission(String p) { return granted.contains(p) ? 0 : -1; } public final void requestPermissions(String[] p, int code) { asked.add(code); }
    @Override public Context getApplicationContext() { return this; } @Override public ContentResolver getContentResolver() { return new ContentResolver(); } @Override public android.content.res.AssetManager getAssets() { return new android.content.res.AssetManager(); } @Override public android.content.res.Resources getResources() { return new android.content.res.Resources(); }
    @Override public String getString(int id) { return speech; } public static String speech = "";
}
