package android.widget;
import android.view.*;
import java.util.*;
public class FrameLayout extends ViewGroup { public final List<View> on = new ArrayList<>(); public FrameLayout(android.content.Context c) { super(c); } public void addView(View v) { on.add(v); } public void addView(View v, ViewGroup.LayoutParams p) { on.add(v); } public void removeAllViews() { on.clear(); } @Override protected void onLayout(boolean b, int l, int t, int r, int d) { } public static class LayoutParams extends ViewGroup.MarginLayoutParams { public LayoutParams(int w, int h) { super(w, h); } } }
