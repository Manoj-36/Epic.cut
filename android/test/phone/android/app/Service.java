package android.app;
import android.content.*;
public class Service extends ContextWrapper {
    public static Service last; public int notices; public boolean stopped;
    public Service() { super(null); last = this; }
    public final void startForeground(int id, Notification n) { notices++; } public final void stopSelf() { if (!stopped) { stopped = true; onDestroy(); } }
    @Override public Object getSystemService(String n) { return n.equals("power") ? new android.os.PowerManager() : new NotificationManager(); }
    public int onStartCommand(Intent i, int f, int id) { return 0; } public void onDestroy() { } public android.os.IBinder onBind(Intent i) { return null; }
}
