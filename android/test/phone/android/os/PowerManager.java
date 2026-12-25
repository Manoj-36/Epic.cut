package android.os;
public class PowerManager {
    public static int held;
    public WakeLock newWakeLock(int kind, String tag) { return new WakeLock(); }
    public class WakeLock { private boolean on; public void setReferenceCounted(boolean b) { } public void acquire(long ms) { if (!on) held++; on = true; } public boolean isHeld() { return on; } public void release() { on = false; held--; } }
}
