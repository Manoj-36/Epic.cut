package android.os;
import java.util.concurrent.LinkedBlockingQueue;
/** Work for the screen waits here until the test lets it run. */
public class Handler { public static final LinkedBlockingQueue<Runnable> WAITS = new LinkedBlockingQueue<>(); public Handler(Looper l) { } public final boolean post(Runnable r) { return WAITS.add(r); } }
