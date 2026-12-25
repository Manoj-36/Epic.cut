package app.epiccut;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Keeps an export going while another app is in front or the screen is off, with a quiet notice that leads back.
 * Started when the app is left during an export, over when the export ends or the app is in front again. It does no work itself.
 */
public final class Going extends Service {
    private static boolean wanted; private static Going up;
    private PowerManager.WakeLock wake;

    /** From the screen only, while it is still in front: later Android refuses. Without the notice the export goes on as long as the phone lets it. */
    static void start(Context c) {
        if (wanted) return; wanted = true; Intent i = new Intent(c, Going.class);
        try { if (Build.VERSION.SDK_INT >= 26) Context.class.getMethod("startForegroundService", Intent.class).invoke(c, i); else c.startService(i); }
        catch (Exception e) { wanted = false; }
    }
    /** Android ends an app whose service is stopped before it has shown its notice, so one that is not up yet stops itself. */
    static void stop() { wanted = false; if (up != null) up.stopSelf(); }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        try { startForeground(1, notice()); } catch (RuntimeException e) { wanted = false; } // refused by the phone
        up = this;
        if (!wanted) { stopSelf(); return START_NOT_STICKY; }
        if (wake == null) { wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "epiccut:export"); wake.setReferenceCounted(false); }
        wake.acquire(3 * 3600 * 1000L); return START_NOT_STICKY;
    }

    @SuppressWarnings("deprecation") private Notification notice() {
        Notification.Builder b = new Notification.Builder(this).setSmallIcon(R.drawable.mark_one).setContentTitle(getString(R.string.going)).setOngoing(true).setShowWhen(false).setPriority(Notification.PRIORITY_LOW)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, Main.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), 0x04000000)); // may not be changed by others
        if (Build.VERSION.SDK_INT >= 26) try { // newer than the jar we build with: a channel without sound (2 is "low")
            Class<?> channel = Class.forName("android.app.NotificationChannel");
            NotificationManager.class.getMethod("createNotificationChannel", channel).invoke(getSystemService(NOTIFICATION_SERVICE), channel.getConstructor(String.class, CharSequence.class, int.class).newInstance("export", getString(R.string.going_kind), 2));
            Notification.Builder.class.getMethod("setChannelId", String.class).invoke(b, "export");
        } catch (ReflectiveOperationException e) { /* the phone refuses a notice without a channel, which is caught above */ }
        return b.build();
    }

    /** Android 15 and newer end this kind of service after six hours a day. */
    public void onTimeout(int id, int type) { stopSelf(); }
    @Override public void onDestroy() { if (up == this) { up = null; wanted = false; } if (wake != null && wake.isHeld()) wake.release(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
