package app.epiccut;

import android.app.Activity;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

/** Back on Android 13 and newer, which no longer calls onBackPressed for apps made for Android 16. Loaded there only. */
final class Back {
    static void listen(final Main main) {
        try {
            OnBackInvokedDispatcher d = (OnBackInvokedDispatcher) Activity.class.getMethod("getOnBackInvokedDispatcher").invoke(main);
            d.registerOnBackInvokedCallback(0, new OnBackInvokedCallback() { @Override public void onBackInvoked() { main.back(); } });
        } catch (ReflectiveOperationException e) { /* then onBackPressed does it */ }
    }
}
